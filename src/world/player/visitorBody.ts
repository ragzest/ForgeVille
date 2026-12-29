/**
 * Where the visitor's body is, written by the player rig each frame and read
 * by `Visitor`, so neither re-renders React. `visible` is false in first person.
 */
export const visitorBody = { x: 0, z: 0, yaw: 0, moving: false, visible: false };
