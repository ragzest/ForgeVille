import { useGLTF } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { AnimationMixer, Bone, LoopRepeat, Mesh, MeshStandardMaterial, Quaternion, Vector3, type AnimationAction, type Material, type Object3D } from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { clipsUrl, personUrl, type Activity, type Clip, type PersonAsset } from './cast.ts';
import { blinkAt, ease, EYE_BONES, eyesFor, gazeTarget, HEAD_BONE, LID_BONES, LID_TRAVEL, NECK_BONE, splitGaze, type Gaze } from './face.ts';
import { KEYBOARD_POSE, KEYBOARD_REACH, typingPose, TYPING_BONES } from './typing.ts';

/** Seconds to blend from one clip to the next. */
const BLEND = 0.45;

interface PersonProps {
  person: PersonAsset;
  /** Read every frame, so errands can change it without a render. */
  activity: RefObject<Activity>;
  /** Offsets the clip so neighbours do not move in step. */
  phase: number;
  /** Reduced motion: hold the clip's first frame. */
  still: boolean;
  /** A point in the world to look at (whoever is talking in a meeting), read every frame. */
  lookAt?: RefObject<Vector3 | null>;
}

// Scratch objects for the face, shared by everyone (frames run one at a time).
const UP = new Vector3(0, 1, 0);
const LEFT = new Vector3(1, 0, 0);
const axis = new Vector3();
const eye = new Vector3();
const parentTurn = new Quaternion();
const rootTurn = new Quaternion();
const turn = new Quaternion();

/** Turns `bone` by yaw and pitch about the person's own up and left axes. */
function look(bone: Bone | undefined, root: Object3D, by: Gaze) {
  if (!bone?.parent) return;
  bone.parent.getWorldQuaternion(parentTurn).invert();
  root.getWorldQuaternion(rootTurn);
  axis.copy(UP).applyQuaternion(rootTurn).applyQuaternion(parentTurn);
  bone.quaternion.premultiply(turn.setFromAxisAngle(axis, by.yaw));
  axis.copy(LEFT).applyQuaternion(rootTurn).applyQuaternion(parentTurn);
  bone.quaternion.premultiply(turn.setFromAxisAngle(axis, -by.pitch));
  bone.updateMatrixWorld(true);
}

interface Lid {
  readonly bone: Bone;
  readonly rest: number;
  readonly travel: number;
}

/** Slides the eyelids `shut` of the way closed (0 open, 1 shut). */
function closeLids(lids: readonly Lid[], shut: number) {
  for (const lid of lids) lid.bone.position.setX(lid.rest + lid.travel * shut);
}

/**
 * Hair and lashes are cut-out cards. With the canvas's multisampling, alpha to
 * coverage gives their edges soft, strand-like falloff instead of a hard cut,
 * and fully rough, dimmer reflections stop the cards reading as shiny plates.
 */
function softenHair(material: Material | Material[]) {
  for (const m of Array.isArray(material) ? material : [material]) {
    if (!(m instanceof MeshStandardMaterial) || m.alphaTest === 0) continue;
    m.alphaToCoverage = true;
    m.alphaTest = 0.2;
    m.roughness = 1;
    m.envMapIntensity = 0.4;
  }
}

/**
 * One realistic, rigged office worker playing motion-captured clips. The
 * clips blend into each other when the activity changes; typing adds small
 * wrist and finger movements on top of the seated clip. Presentation only.
 */
export function Person({ person, activity, phase, still, lookAt }: PersonProps) {
  const model = useGLTF(personUrl(person));
  const clips = useGLTF(clipsUrl(person.body));

  const { root, bones, lids } = useMemo(() => {
    const root = clone(model.scene);
    const bones = new Map<string, Bone>();
    root.traverse((o: Object3D) => {
      if (o instanceof Mesh) {
        o.castShadow = true;
        o.receiveShadow = true;
        // Skinned bounds come from the T-pose; the posed body can leave them.
        o.frustumCulled = false;
        softenHair(o.material as Material | Material[]);
      }
      if (o instanceof Bone) bones.set(o.name, o as Bone);
    });
    const lids: Lid[] = [...LID_BONES.top, ...LID_BONES.bottom].flatMap((name) => {
      const bone = bones.get(name);
      return bone ? [{ bone, rest: bone.position.x, travel: name.endsWith('Top') ? LID_TRAVEL.top : LID_TRAVEL.bottom }] : [];
    });
    return { root, bones, lids };
  }, [model.scene]);
  /** Where they are looking now, eased toward where they want to look. */
  const gaze = useRef({ yaw: 0, pitch: 0 });
  /** How far the hands are onto the keyboard (0 at rest, 1 typing). */
  const onKeys = useRef(0);

  const mixer = useMemo(() => new AnimationMixer(root), [root]);
  const actions = useMemo(() => {
    const map = new Map<Clip, AnimationAction>();
    for (const clip of clips.animations) map.set(clip.name as Clip, mixer.clipAction(clip));
    return map;
  }, [clips.animations, mixer]);
  const current = useRef<AnimationAction | null>(null);

  useEffect(() => () => void mixer.stopAllAction(), [mixer]);
  useEffect(() => {
    // Stopped actions (a remount in development stops them all) start again on the next frame.
    current.current = null;
  }, [mixer]);

  useFrame(({ clock, camera }, delta) => {
    const { clip, typing } = activity.current;
    const next = actions.get(clip);
    if (next && current.current !== next) {
      next.reset().setLoop(LoopRepeat, Infinity);
      next.time = (phase * 1.7) % next.getClip().duration;
      next.play();
      // The first clip starts at once; later ones blend in.
      if (current.current) current.current.crossFadeTo(next, BLEND, false);
      current.current = next;
    }
    // Walking plays at the person's own pace, so feet keep pace with the ground.
    if (current.current) current.current.timeScale = activity.current.rate ?? 1;
    mixer.update(still ? 0 : Math.min(delta, 0.1));
    // Hands move onto the keyboard while typing, and back to rest after.
    onKeys.current = still ? (typing ? 1 : 0) : ease(onKeys.current, typing ? 1 : 0, Math.min(delta, 0.1), KEYBOARD_REACH / 3);
    if (onKeys.current > 0.01) {
      for (const { bone, x, y } of KEYBOARD_POSE) bones.get(bone)?.rotateY(y * onKeys.current).rotateX(x * onKeys.current);
    }
    if (typing && !still) {
      const t = clock.elapsedTime + phase;
      for (const name of TYPING_BONES) {
        const bone = bones.get(name);
        const turn = typingPose(name, t);
        if (bone && turn) bone.rotateX(turn);
      }
    }
    if (still) return;
    // The face: look toward the player when they are close and in front, glance around otherwise.
    const t = clock.elapsedTime + phase * 3.1;
    const head = bones.get(HEAD_BONE);
    let toPlayer = null;
    let focus = null;
    if (head) {
      root.worldToLocal(head.getWorldPosition(eye));
      const at = root.worldToLocal(camera.getWorldPosition(axis)).sub(eye);
      toPlayer = { x: at.x, y: at.y, z: at.z };
      const point = lookAt?.current;
      if (point) {
        const to = root.worldToLocal(axis.copy(point)).sub(eye);
        focus = { x: to.x, y: to.y, z: to.z };
      }
    }
    const want = gazeTarget(toPlayer, t, phase, typing, focus);
    const dt = Math.min(delta, 0.1);
    gaze.current.yaw = ease(gaze.current.yaw, want.yaw, dt, 0.25);
    gaze.current.pitch = ease(gaze.current.pitch, want.pitch, dt, 0.25);
    const split = splitGaze(gaze.current);
    look(bones.get(NECK_BONE), root, { yaw: split.head.yaw * 0.35, pitch: split.head.pitch * 0.35 });
    look(head, root, { yaw: split.head.yaw * 0.65, pitch: split.head.pitch * 0.65 });
    // Eyes jump straight to their target, as eyes do; the head follows more slowly.
    const eyes = eyesFor(want, split.head);
    for (const name of EYE_BONES) look(bones.get(name), root, eyes);
    const shut = blinkAt(t, phase);
    closeLids(lids, shut);
  });

  return <primitive object={root} />;
}
