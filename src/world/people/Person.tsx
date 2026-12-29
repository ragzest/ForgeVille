import { useGLTF } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { AnimationMixer, Bone, LoopRepeat, Mesh, MeshStandardMaterial, type AnimationAction, type Material, type Object3D } from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { clipsUrl, personUrl, type Activity, type Clip, type PersonAsset } from './cast.ts';
import { typingPose, TYPING_BONES } from './typing.ts';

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
export function Person({ person, activity, phase, still }: PersonProps) {
  const model = useGLTF(personUrl(person));
  const clips = useGLTF(clipsUrl(person.body));

  const { root, bones } = useMemo(() => {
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
    return { root, bones };
  }, [model.scene]);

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

  useFrame(({ clock }, delta) => {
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
    if (typing && !still) {
      const t = clock.elapsedTime + phase;
      for (const name of TYPING_BONES) {
        const bone = bones.get(name);
        const turn = typingPose(name, t);
        if (bone && turn) bone.rotateX(turn);
      }
    }
  });

  return <primitive object={root} />;
}
