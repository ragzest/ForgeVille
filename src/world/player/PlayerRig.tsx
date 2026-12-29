import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { PerspectiveCamera, Vector3, type Quaternion } from 'three';
import { interactionStore } from '../../store/interaction.ts';
import { navigationStore } from '../../store/navigation.ts';
import { nearestTarget, type InteractionTarget } from '../interaction.ts';
import { useFloorScene } from '../floorScene.ts';
import { LIFT_ARRIVAL, PLAYER_SPAWN, playerColliders, zoneById } from '../layout.ts';
import { NO_INPUT, isKeyCaptureTarget, trackMovementKeys, type KeyTracker } from './input.ts';
import { EASE, defaultOrbit, dragOrbit, easeFactor, eyeShot, glideLift, overviewShot, thirdPersonShot, zoomOrbit, type Orbit, type Shot } from './camera.ts';
import { Visitor } from './Visitor.tsx';
import { visitorBody } from './visitorBody.ts';
import { frameBesidePanel, type InspectShot } from './inspect.ts';
import { EYE_HEIGHT, look, stepPlayer, yawToward, type Box2, type PlayerPose } from './movement.ts';

/**
 * Where the player was and which travel request was last applied. Kept outside
 * the component so switching to the 2D view and back keeps the player in place.
 */
const persisted: { pose: PlayerPose; travelSeq: number; arrivalSeq: number; orbit: Orbit | null } = {
  pose: debugPose() ?? { ...PLAYER_SPAWN },
  travelSeq: 0,
  arrivalSeq: 0,
  orbit: null,
};

/** Scratch objects for the frame loop, so easing allocates nothing per frame. */
// A camera, since only cameras (and lights) look down -z when told to lookAt.
const aim = new PerspectiveCamera();
const wanted = new Vector3();

/** Dev only: `?pose=x,z,yawDegrees[,pitchDegrees]` starts the player there, for screenshots. */
function debugPose(): PlayerPose | null {
  if (!import.meta.env.DEV || typeof window === 'undefined') return null;
  const raw = new URLSearchParams(window.location.search).get('pose');
  const parts = raw?.split(',').map(Number) ?? [];
  const [x, z, yaw, pitch = -6] = parts;
  if (x === undefined || z === undefined || yaw === undefined || parts.some((n) => !Number.isFinite(n))) return null;
  return { x, z, yaw: (yaw * Math.PI) / 180, pitch: (pitch * Math.PI) / 180 };
}

/** Width of an object panel plus its margin, in CSS pixels (26rem + 1rem in shell.css). */
const PANEL_PX = 432;
/** Below this width panels cover the office, so close-ups are not shifted aside. */
const PANEL_SIDE_MIN_WIDTH = 900;

/** Looking slightly down after travelling, so the zone fills the view. */
const ARRIVAL_PITCH = -0.15;

/**
 * First-person player and the camera that follows it. All control state lives
 * in refs and is read inside the frame loop, so moving never re-renders React
 * panels. The canvas locks the pointer on a click that misses every object;
 * Escape (handled by the browser) releases it. The nearest interactive target
 * is published only when it changes.
 *
 * The camera is never set directly: each frame the rig works out the shot it
 * wants (eye level, or the overview orbit) and eases towards it, so zone jumps
 * and view changes glide. Reduced motion snaps instead.
 */
export function PlayerRig({ targets, colliders: given }: { targets: readonly InteractionTarget[]; colliders?: readonly Box2[] }) {
  const canvas = useThree((s) => s.gl.domElement);
  const office = useMemo(() => playerColliders(), []);
  const colliders = given ?? office;
  const pose = useRef<PlayerPose>(persisted.pose);
  const keys = useRef<KeyTracker | null>(null);
  const reported = useRef('');
  const { reducedMotion } = useFloorScene();
  /** Seconds left of slow, cinematic easing after a jump or view change. */
  const glide = useRef(0);
  const lastView = useRef('');
  const dragging = useRef<{ x: number; y: number } | null>(null);
  const placed = useRef(false);
  /** The close-up being shown while an object's panel is open, and which panel it was for. */
  const inspect = useRef<{ openId: string | null; shot: InspectShot | null }>({ openId: null, shot: null });

  useEffect(() => {
    const tracker = trackMovementKeys(window);
    keys.current = tracker;
    return () => {
      tracker.dispose();
      keys.current = null;
    };
  }, []);

  useEffect(() => {
    const locked = () => document.pointerLockElement === canvas;
    const onMouseMove = (e: MouseEvent) => {
      if (locked()) pose.current = look(pose.current, e.movementX, e.movementY);
    };
    // Typing into a field releases the mouse, so the cursor is never trapped.
    const onFocusIn = () => {
      if (locked() && isKeyCaptureTarget(document.activeElement)) document.exitPointerLock();
    };
    document.addEventListener('mousemove', onMouseMove);
    document.addEventListener('focusin', onFocusIn);
    // Leaving walk mode (overview, 2D) releases the mouse.
    const unsubscribe = navigationStore.subscribe((nav) => {
      if (nav.view !== 'walk' && locked()) document.exitPointerLock();
    });
    // So does opening a terminal: it reads like a text panel, not the office.
    const unsubscribeTerminal = interactionStore.subscribe((s) => {
      if (s.terminal && locked()) document.exitPointerLock();
    });
    return () => {
      document.removeEventListener('mousemove', onMouseMove);
      document.removeEventListener('focusin', onFocusIn);
      unsubscribe();
      unsubscribeTerminal();
      if (locked()) document.exitPointerLock();
    };
  }, [canvas]);

  // In the overview, dragging orbits the floor and the wheel zooms.
  useEffect(() => {
    const inOverview = () => navigationStore.getState().view === 'overview';
    const onDown = (e: PointerEvent) => {
      if (e.button === 0 && inOverview()) dragging.current = { x: e.clientX, y: e.clientY };
    };
    const onMove = (e: PointerEvent) => {
      const from = dragging.current;
      if (!from || !persisted.orbit) return;
      persisted.orbit = dragOrbit(persisted.orbit, e.clientX - from.x, e.clientY - from.y);
      dragging.current = { x: e.clientX, y: e.clientY };
    };
    const onUp = () => {
      dragging.current = null;
    };
    const onWheel = (e: WheelEvent) => {
      if (!inOverview() || !persisted.orbit) return;
      e.preventDefault();
      persisted.orbit = zoomOrbit(persisted.orbit, e.deltaY);
    };
    canvas.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    canvas.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      canvas.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('wheel', onWheel);
    };
  }, [canvas]);

  // The frame loop works on the state R3F hands it, outside React render.
  useFrame((state, dt) => {
    const nav = navigationStore.getState();
    const input = keys.current?.read() ?? NO_INPUT; // read every frame so taps never pile up
    let next = pose.current;

    // A zone jump puts the player on the zone's anchor, facing into the zone.
    if (nav.travel && nav.travel.seq !== persisted.travelSeq) {
      persisted.travelSeq = nav.travel.seq;
      glide.current = EASE.glideSeconds;
      const zone = zoneById(nav.travel.zone);
      next = { x: zone.anchor.x, z: zone.anchor.z, yaw: yawToward(zone.anchor, zone.center), pitch: ARRIVAL_PITCH };
    }

    // A lift ride ends with the visitor stepping out in front of the lifts, facing the office.
    if (nav.arrivalSeq !== persisted.arrivalSeq) {
      persisted.arrivalSeq = nav.arrivalSeq;
      next = { ...LIFT_ARRIVAL };
    }

    const overview = nav.view === 'overview';

    // Opening an object's panel glides the camera to a close-up of it. In walk
    // mode the visitor also steps up to it, so walking resumes from there; from
    // the overview the camera returns to the overview when the panel closes.
    const openId = interactionStore.getState().open?.id ?? null;
    if (openId !== inspect.current.openId) {
      const was = inspect.current.shot;
      const shot = targets.find((t) => t.id === openId)?.inspect ?? null;
      inspect.current = { openId, shot };
      if (shot || was) glide.current = EASE.glideSeconds;
      if (shot && !overview) {
        next = { x: shot.stand.x, z: shot.stand.z, yaw: yawToward(shot.stand, shot.target), pitch: ARRIVAL_PITCH };
      }
    }
    // Walking ends the close-up; the panel stays open.
    if (inspect.current.shot && !overview && (input.forward !== 0 || input.strafe !== 0)) {
      inspect.current = { ...inspect.current, shot: null };
      glide.current = EASE.glideSeconds;
    }
    const closeUp = inspect.current.shot;

    // Movement keys are paused in the overview and while a terminal is open; the player stays put.
    if (!overview && !interactionStore.getState().terminal) next = stepPlayer(next, input, dt, colliders);
    pose.current = next;
    persisted.pose = next;

    const { camera, gl, size } = state;
    const thirdPerson = nav.thirdPerson && !overview;
    const mode = `${nav.view}|${thirdPerson ? 'third' : 'first'}`;
    if (mode !== lastView.current) {
      lastView.current = mode;
      glide.current = EASE.glideSeconds;
    }
    const fov = camera instanceof PerspectiveCamera ? camera.fov : 72;
    const aspect = size.width / Math.max(size.height, 1);
    let shot: Shot;
    if (closeUp) {
      const fraction = closeUp.besidePanel && size.width >= PANEL_SIDE_MIN_WIDTH ? PANEL_PX / size.width : 0;
      shot = frameBesidePanel(closeUp, fraction, fov, aspect);
    } else if (overview) {
      persisted.orbit ??= defaultOrbit(aspect);
      shot = overviewShot(persisted.orbit, fov, aspect);
    } else if (thirdPerson) {
      shot = thirdPersonShot(next);
    } else {
      shot = eyeShot(next, EYE_HEIGHT);
    }
    moveCamera(camera, shot, {
      dt,
      snap: reducedMotion || !placed.current,
      timeConstant: glide.current > 0 ? EASE.glide : overview ? EASE.orbit : EASE.walk,
      // Rise over desks while gliding to a far-away zone at eye level.
      lift: !overview && !closeUp && !thirdPerson && glide.current > 0,
    });
    placed.current = true;
    glide.current = Math.max(0, glide.current - dt);

    // The visitor's own body: seen from the shoulder camera and from above, never from inside it.
    const moved = Math.hypot(next.x - visitorBody.x, next.z - visitorBody.z) > 0.0005;
    visitorBody.moving = moved && !overview;
    visitorBody.x = next.x;
    visitorBody.z = next.z;
    visitorBody.yaw = next.yaw;
    visitorBody.visible = overview || thirdPerson;

    // The store ignores repeats, so this only notifies when the focus changes.
    interactionStore.getState().setFocused(overview ? null : nearestTarget(next, targets));

    // Position for end-to-end tests, written straight to the DOM (no React).
    const position = `${next.x.toFixed(2)},${next.z.toFixed(2)}`;
    if (position !== reported.current) {
      reported.current = position;
      gl.domElement.dataset.player = position;
    }
  });

  return <Visitor still={reducedMotion} />;
}

/**
 * Eases the camera towards a shot: position and orientation each close a
 * fraction of the gap per frame, so motion starts quickly and settles softly.
 */
function moveCamera(
  camera: { position: Vector3; quaternion: Quaternion },
  shot: Shot,
  { dt, snap, timeConstant, lift }: { dt: number; snap: boolean; timeConstant: number; lift: boolean },
): void {
  wanted.set(shot.position.x, shot.position.y, shot.position.z);
  aim.position.copy(wanted);
  aim.lookAt(shot.target.x, shot.target.y, shot.target.z);
  if (snap) {
    camera.position.copy(wanted);
    camera.quaternion.copy(aim.quaternion);
    return;
  }
  if (lift) {
    const remaining = Math.hypot(camera.position.x - wanted.x, camera.position.z - wanted.z);
    wanted.y += glideLift(remaining);
  }
  const k = easeFactor(dt, timeConstant);
  camera.position.lerp(wanted, k);
  camera.quaternion.slerp(aim.quaternion, k);
}
