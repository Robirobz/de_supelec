// What a body does on the ground: slides, falls and dives, from the first moment to the one where it stands again. Each gesture is
// a few poses at given times, and what is between them follows. The height is never written down: the body rests on its lowest
// point, whatever the pose, so nothing sinks into the floor and nothing hangs above it.
import * as THREE from '/vendor/three.module.js';
import { ACT } from './match.js';

const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
const q = new THREE.Quaternion(), hip = new THREE.Vector3(), at = new THREE.Vector3(), point = new THREE.Vector3();
const smooth = (k) => { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k); };

// Radians, in the space of the body: x turns forward what hangs and backward what stands, y to the left, z to the right side up.
// `lie` turns the whole body around the hips. A limb: [x, z]. Everything that is not there is as in somebody who stands.
const UP = {};
const CROUCH = { lie: [-0.4, 0, 0], L_Thigh: [1.75, 0], L_Calf: [-1.45, 0], R_Thigh: [0.35, 0], R_Calf: [-1.75, 0], R_Foot: [-0.5, 0], L_UpperArm: [0.9, 0], L_Forearm: [0.6, 0], R_UpperArm: [0.6, 0] };
const SLIDE = {
  lie: [1.0, 0.55, 0], R_Thigh: [0.5, 0], R_Calf: [0, 0], R_Foot: [0.2, 0], L_Thigh: [0.7, -0.8], L_Calf: [-0.5, 1.9], Spine1: [-0.35, 0], Head: [-0.35, 0],
  L_UpperArm: [-1.45, -0.5], L_Forearm: [0.35, 0], R_UpperArm: [0.6, 0.7], R_Forearm: [0.6, 0],
};
const TRIP = { lie: [-0.8, 0.2, 0], L_Thigh: [0.9, 0], L_Calf: [-1.2, 0], R_Thigh: [0.1, 0], R_Calf: [-0.9, 0], L_UpperArm: [1.5, 0], R_UpperArm: [1.4, 0], L_Forearm: [0.5, 0], R_Forearm: [0.4, 0] };
const FLAT = { lie: [-1.52, 0.12, 0], L_Thigh: [0.1, -0.35], L_Calf: [-0.3, 0], L_Foot: [-0.9, 0], R_Thigh: [0.05, 0.1], R_Calf: [-0.15, 0], R_Foot: [-1, 0], L_UpperArm: [-0.1, -1.5], L_Forearm: [0, -1.2], R_UpperArm: [-0.05, 1.7], R_Forearm: [0, 1], Head: [0.5, 0] };
const FOURS = { lie: [-1.15, 0, 0], L_Thigh: [1.35, 0], L_Calf: [-1.75, 0], L_Foot: [-0.6, 0], R_Thigh: [0.95, 0], R_Calf: [-1.4, 0], R_Foot: [-0.6, 0], L_UpperArm: [1.35, -0.1], R_UpperArm: [1.35, 0.1], Head: [0.4, 0] };
// to the right: the other side is its mirror
const PUSH = { lie: [-0.1, 0, -0.35], R_Thigh: [0.7, 0], R_Calf: [-0.5, 0], L_Thigh: [0.1, -0.25], L_Calf: [-0.3, -0.25] };
const FLY = { lie: [0, -0.15, -1.3], R_Thigh: [0.45, 0.1], R_Calf: [-0.7, 0.1], L_Thigh: [0.1, -0.3], L_Calf: [-0.5, -0.3], L_UpperArm: [0.3, -2.3], R_UpperArm: [0.3, 2.5] };
const SIDE = { lie: [0, -0.2, -1.5], R_Thigh: [0.7, -0.25], R_Calf: [-0.5, 0], L_Thigh: [0.3, 0.05], L_Calf: [-0.8, 0], L_UpperArm: [0.6, -2.3], R_UpperArm: [0.6, 2.8] };
const KNEES = { lie: [-0.25, -0.2, -0.6], R_Thigh: [0.35, 0.65], R_Calf: [-1.75, 0], R_Foot: [-0.6, 0], L_Thigh: [1.5, 0.35], L_Calf: [-1.4, 0.2], L_UpperArm: [0.8, 0], R_UpperArm: [0.5, 0.5] };
const GESTURES = {
  [ACT.SLIDE]: [[0, UP], [0.16, SLIDE], [0.66, SLIDE], [0.86, CROUCH], [1.05, UP]],
  [ACT.FALL]: [[0, UP], [0.16, TRIP], [0.34, FLAT], [0.56, FLAT], [0.72, FOURS], [0.86, CROUCH], [1, UP]],
  [ACT.DIVE]: [[0, UP], [0.1, PUSH], [0.28, FLY], [0.55, SIDE], [0.72, SIDE], [0.9, KNEES], [1.02, CROUCH], [1.2, UP]],
};

// The points of the skin that may touch the floor: the furthest ones around each bone. The same for everybody who has that body.
// Those of the arms apart: they do not carry somebody whose hands are on the ball.
const skins = new WeakMap();
function outline({ geometry, skeleton }) {
  if (skins.has(geometry)) return skins.get(geometry);
  const { position, skinIndex, skinWeight } = geometry.attributes, best = new Map(), arms = new Set(), rest = new Set();
  for (let i = 0; i < position.count; i++) {
    let most = 0;
    for (let k = 1; k < 4; k++) if (skinWeight.getComponent(i, k) > skinWeight.getComponent(i, most)) most = k;
    const bone = skinIndex.getComponent(i, most), x = position.getX(i), y = position.getY(i), z = position.getZ(i);
    [x, y, z, x + y, x - y, x + z, x - z, y + z, y - z].forEach((far, axis) => {
      for (const s of [1, -1]) { const key = bone * 100 + axis * 2 + (s > 0), was = best.get(key); if (!was || far * s > was[0]) best.set(key, [far * s, i, bone]); }
    });
  }
  for (const [, i, bone] of best.values()) (/Arm|arm|Hand|Finger/.test(skeleton.bones[bone].name) ? arms : rest).add(i);
  skins.set(geometry, [[...rest], [...arms]]);
  return skins.get(geometry);
}

const LIMBS = [...new Set(Object.values(GESTURES).flat().flatMap(([, pose]) => Object.keys(pose)))].filter((k) => k !== 'lie');
const twin = (name) => name.replace(/^[LR]_/, (s) => (s === 'L_' ? 'R_' : 'L_'));
const NONE = [0, 0, 0];
const meshes = (root) => { const all = []; root.traverse((o) => { if (o.isSkinnedMesh) all.push(o); }); return all; };

export const onGround = (act) => act in GESTURES;

export class Gesture {
  constructor() { this.now = Object.fromEntries(['lie', ...LIMBS].map((k) => [k, [0, 0, 0]])); this.on = 0; }

  // Bends the bones and turns the body. s: the player, dt: since the last picture. Returns false when they stand as usual.
  draw(body, s, dt) {
    const keys = GESTURES[s.act], left = s.act === ACT.DIVE && s.right < 0, ease = 1 - Math.exp(-dt * 28);
    this.on = keys ? 1 : this.on * (1 - ease);
    if (this.on < 0.01) { for (const v of Object.values(this.now)) v.fill(0); return false; }
    let a = UP, b = UP, k = 0;
    if (keys) {
      const next = keys.findIndex(([t]) => t > s.t), i = next < 1 ? keys.length - 1 : next, [was, will] = [keys[i - 1], keys[i]];
      [a, b, k] = [was[1], will[1], smooth((s.t - was[0]) / (will[0] - was[0]))];
    }
    for (const [name, v] of Object.entries(this.now)) {
      const from = a[left ? twin(name) : name] ?? NONE, to = b[left ? twin(name) : name] ?? NONE;
      for (let i = 0; i < 3; i++) v[i] += (((from[i] ?? 0) + ((to[i] ?? 0) - (from[i] ?? 0)) * k) * (left && i ? -1 : 1) - v[i]) * ease;
      if (name !== 'lie') { if (v[0]) body.bend(name, X, v[0]); if (v[1]) body.bend(name, Z, v[1]); }
    }
    const { model, tilt } = body, [lean, twist, roll] = this.now.lie;
    tilt.quaternion.setFromAxisAngle(Z, roll).multiply(q.setFromAxisAngle(X, lean)).multiply(q.setFromAxisAngle(Y, twist));
    // around the hips, which stay above the place of the player
    model.placeOf(model.bones.Pelvis, hip);
    const high = hip.y;
    at.copy(hip).applyQuaternion(tilt.quaternion);
    tilt.position.set(0, 0, 0);
    const [rest, arms] = this.lowest(body), low = rest + Math.min(0, arms - rest) * (1 - body.arms);
    let up = -low;
    if (s.act === ACT.DIVE) { // through the air, higher when the ball is
      const top = high * 0.42 + Math.max(0, s.extra - 0.3) * 48 * 0.5, fly = high + (top - high) * smooth(s.t / 0.28);
      up += (Math.max(up, fly - at.y) - up) * (1 - smooth((s.t - 0.25) / 0.33));
    }
    // a foot of somebody who runs may be off the floor: at both ends it is as they were
    tilt.position.set(hip.x - at.x, Math.max(-low, up * (keys ? Math.min(1, s.t / 0.12) : this.on)), hip.z - at.z);
    return true;
  }

  // How high above the floor the lowest point is: of the body, then of the arms.
  lowest(body) {
    body.root.updateMatrixWorld(true);
    const ground = body.root.matrixWorld.elements[13], lows = [1e9, 1e9];
    for (const mesh of this.skin ??= meshes(body.model.inner)) outline(mesh).forEach((some, k) => { for (const i of some) lows[k] = Math.min(lows[k], mesh.getVertexPosition(i, point).applyMatrix4(mesh.matrixWorld).y - ground); });
    return lows;
  }

  // Once the arms are where the ball is: half way between two poses, one of them may still be too low.
  liftArms(body) { body.tilt.position.y += Math.max(0, -this.lowest(body)[1]); }
}

const HANDS = [['R', 1], ['L', -1]].map(([side, x]) => [side, new THREE.Vector3(x, 0, 0), { fingers: new THREE.Vector3(), thumb: new THREE.Vector3(), elbow: new THREE.Vector3() }]);
const to = new THREE.Vector3(), from = new THREE.Vector3(), aside = new THREE.Vector3(), still = new THREE.Quaternion();

// Both hands on a ball, from its two sides. ball: where it is, in the space of the model; r: how big it is; k: 0 to 1, how much
// the arms follow it. lying: 0 to 1, on their side the elbows go to the front, not into the floor.
// axis: from the left hand to the right one, kept from one picture to the next. turn: how far it may turn since the last one.
export function holdBall(model, ball, r, k, lying, axis, turn) {
  const arms = ['UpperArm', 'Forearm', 'Hand'].flatMap((n) => [model.bones['L_' + n], model.bones['R_' + n]]), was = arms.map((b) => b.quaternion.clone());
  const l = model.placeOf(model.bones.L_UpperArm, new THREE.Vector3()), across = model.placeOf(model.bones.R_UpperArm, new THREE.Vector3()).sub(l);
  to.copy(ball).sub(from.copy(l).addScaledVector(across, 0.5)).normalize();
  // As the shoulders are; but when the ball crosses their line, the hands go round it instead of changing sides at once.
  across.addScaledVector(to, -across.dot(to)).normalize();
  if (axis.lengthSq() > 0) {
    axis.addScaledVector(to, -axis.dot(to)).normalize();
    const angle = Math.atan2(aside.crossVectors(axis, across).dot(to), axis.dot(across));
    across.copy(axis.applyAxisAngle(to, Math.max(-turn, Math.min(turn, angle))));
  }
  axis.copy(across);
  model.gun.position.set(0, 0, 0);
  for (const [side, x, pose] of HANDS) {
    aside.copy(across).multiplyScalar(x.x);
    pose.fingers.copy(to).addScaledVector(aside, -0.15);
    pose.thumb.crossVectors(across, to).negate();
    pose.elbow.set((side === 'R' ? 0.75 : -0.35) * (1 - lying), -1 + 0.6 * lying, 0.15 - 1.15 * lying);
    model.hand(side, pose, point.copy(ball).addScaledVector(aside, r + 1).addScaledVector(to, 1.5), still);
  }
  arms.forEach((b, i) => b.quaternion.copy(was[i].slerp(b.quaternion, k)));
}
