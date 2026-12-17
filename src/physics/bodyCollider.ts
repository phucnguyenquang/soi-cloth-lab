import { stanceAt } from './stance';
import * as THREE from 'three';
import rawProfile from '../data/bodyProfile.json';

export interface BodySlice {
  y: number;
  cx: number;
  cz: number;
  rx: number;
  rz: number;
  radii: number[];
}

export interface BodyProfile {
  source: string;
  yMin: number;
  yMax: number;
  waistY: number;
  hipY: number;
  crotchY: number;
  kneeY: number;
  torso: BodySlice[];
  leftLeg: BodySlice[];
  rightLeg: BodySlice[];
}

function poseSlice(slice: BodySlice): BodySlice {
  const side = Math.sign(slice.cx);
  const { dx, dz, turn } = stanceAt(slice.y, side);
  const x = slice.cx - side * .125, z = slice.cz + .043;
  return {
    ...slice,
    cx: side * .125 + dx + x * Math.cos(turn) - z * Math.sin(turn),
    cz: -.043 + dz + x * Math.sin(turn) + z * Math.cos(turn),
    radii: slice.radii.map((_, i) => sampleSliceRadial(slice, i * 2 * Math.PI / slice.radii.length - turn)),
  };
}

export const BODY_PROFILE: BodyProfile = {
  ...rawProfile,
  leftLeg: rawProfile.leftLeg.map(poseSlice),
  rightLeg: rawProfile.rightLeg.map(poseSlice),
};

function sampleSliceRadial(slice: BodySlice, angle: number): number {
  const n = slice.radii.length;
  let a = angle % (Math.PI * 2);
  if (a < 0) a += Math.PI * 2;
  const f = (a / (Math.PI * 2)) * n;
  const i0 = Math.floor(f) % n;
  const i1 = (i0 + 1) % n;
  const t = f - Math.floor(f);
  return slice.radii[i0] * (1 - t) + slice.radii[i1] * t;
}

export function sampleSlicesAtY(
  slices: BodySlice[],
  y: number,
  angle: number,
): { cx: number; cz: number; r: number } {
  if (y <= slices[0].y) {
    const s = slices[0];
    return { cx: s.cx, cz: s.cz, r: sampleSliceRadial(s, angle) };
  }
  const last = slices[slices.length - 1];
  if (y >= last.y) {
    return { cx: last.cx, cz: last.cz, r: sampleSliceRadial(last, angle) };
  }

  let lo = 0;
  let hi = slices.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (slices[mid].y <= y) lo = mid;
    else hi = mid;
  }

  const s0 = slices[lo];
  const s1 = slices[hi];
  const t = (y - s0.y) / Math.max(1e-6, s1.y - s0.y);
  const cx = s0.cx + (s1.cx - s0.cx) * t;
  const cz = s0.cz + (s1.cz - s0.cz) * t;
  const r0 = sampleSliceRadial(s0, angle);
  const r1 = sampleSliceRadial(s1, angle);
  return { cx, cz, r: r0 + (r1 - r0) * t };
}

/**
 * Pushes a 3D point outside the anatomical body profile (torso + both thighs/legs)
 * with a given clearance margin in meters.
 */
export function collidePointWithBody(pos: THREE.Vector3, margin = 0.008): boolean {
  let collided = false;

  if (pos.y >= BODY_PROFILE.crotchY - 0.01) {
    const { cx, cz, r } = sampleSlicesAtY(BODY_PROFILE.torso, pos.y, Math.atan2(pos.z, pos.x));
    const dx = pos.x - cx;
    const dz = pos.z - cz;
    const ang = Math.atan2(dz, dx);
    const exact = sampleSlicesAtY(BODY_PROFILE.torso, pos.y, ang);
    const dist = Math.hypot(dx, dz);
    const minDist = exact.r + margin;
    if (dist < minDist && dist > 1e-5) {
      const s = minDist / dist;
      pos.x = cx + dx * s;
      pos.z = cz + dz * s;
      collided = true;
    }
  } else {
    // Check both legs (a skirt vertex may swing near either thigh)
    for (const slices of [BODY_PROFILE.leftLeg, BODY_PROFILE.rightLeg]) {
      if (pos.y < slices[0].y - 0.02 || pos.y > slices[slices.length - 1].y + 0.02) continue;
      // Approximate center first
      const c = sampleSlicesAtY(slices, pos.y, 0);
      const dx = pos.x - c.cx;
      const dz = pos.z - c.cz;
      const ang = Math.atan2(dz, dx);
      const exact = sampleSlicesAtY(slices, pos.y, ang);
      const dist = Math.hypot(dx, dz);
      const minDist = exact.r + margin;
      if (dist < minDist && dist > 1e-5) {
        const s = minDist / dist;
        pos.x = c.cx + dx * s;
        pos.z = c.cz + dz * s;
        collided = true;
      }
    }
  }

  return collided;
}
