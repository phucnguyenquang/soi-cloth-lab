import * as THREE from 'three';
import { BODY_PROFILE, BodySlice, sampleSlicesAtY } from './bodyCollider';

export interface StockingLeg {
  side: 'left' | 'right';
  mesh: THREE.Mesh;
  geometry: THREE.BufferGeometry;
  uSegs: number;
  vSegs: number;
  restPos: Float32Array;
  pos: Float32Array;
  vel: Float32Array;
  strain: Float32Array;
  tear: Float32Array;
  slices: BodySlice[];
}

export class StockingSystem {
  public readonly legs: [StockingLeg, StockingLeg];
  public elasticity = 0.65;
  public currentTension = 0;

  private tearHistory: { side: 'left' | 'right'; prevTear: Float32Array }[] = [];
  private readonly moving = new Set<StockingLeg>();
  private tearCooldown = 0;

  constructor(material: THREE.Material) {
    const left = this.buildLeg('left', BODY_PROFILE.leftLeg, material);
    const right = this.buildLeg('right', BODY_PROFILE.rightLeg, material);
    this.legs = [left, right];
  }

  private buildLeg(
    side: 'left' | 'right',
    slices: BodySlice[],
    material: THREE.Material,
  ): StockingLeg {
    const uSegs = 64;
    const vSegs = 108;
    const yBottom = 0.175;
    const yTop = 0.759;
    const offset = 0.00115; // Clearance over the sampled GLB surface

    const vertCount = (uSegs + 1) * (vSegs + 1);
    const restPos = new Float32Array(vertCount * 3);
    const pos = new Float32Array(vertCount * 3);
    const vel = new Float32Array(vertCount * 3);
    const uvs = new Float32Array(vertCount * 2);
    const strain = new Float32Array(vertCount);
    const tear = new Float32Array(vertCount);

    let vi = 0;
    for (let iv = 0; iv <= vSegs; iv++) {
      const vFrac = iv / vSegs;
      const y = yBottom + vFrac * (yTop - yBottom);
      for (let iu = 0; iu <= uSegs; iu++) {
        const uFrac = iu / uSegs;
        const ang = uFrac * Math.PI * 2;
        const { cx, cz, r } = sampleSlicesAtY(slices, y, ang);
        const rad = r + offset;
        const x = cx + Math.cos(ang) * rad;
        const z = cz + Math.sin(ang) * rad;

        restPos[vi * 3] = x;
        restPos[vi * 3 + 1] = y;
        restPos[vi * 3 + 2] = z;

        pos[vi * 3] = x;
        pos[vi * 3 + 1] = y;
        pos[vi * 3 + 2] = z;

        uvs[vi * 2] = uFrac;
        uvs[vi * 2 + 1] = vFrac;
        vi++;
      }
    }

    const indices: number[] = [];
    for (let iv = 0; iv < vSegs; iv++) {
      for (let iu = 0; iu < uSegs; iu++) {
        const a = iv * (uSegs + 1) + iu;
        const b = a + 1;
        const c = a + (uSegs + 1);
        const d = c + 1;
        indices.push(a, c, b);
        indices.push(b, c, d);
      }
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geometry.setAttribute('aStrain', new THREE.BufferAttribute(strain, 1));
    geometry.setAttribute('aTear', new THREE.BufferAttribute(tear, 1));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    this.closeSeamNormals(geometry, uSegs, vSegs);

    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = `stocking_${side}`;
    mesh.renderOrder = 2;

    return {
      side,
      mesh,
      geometry,
      uSegs,
      vSegs,
      restPos,
      pos,
      vel,
      strain,
      tear,
      slices,
    };
  }

  private closeSeamNormals(geo: THREE.BufferGeometry, uSegs: number, vSegs: number): void {
    const norm = geo.getAttribute('normal') as THREE.BufferAttribute;
    for (let iv = 0; iv <= vSegs; iv++) {
      const i0 = iv * (uSegs + 1);
      const i1 = i0 + uSegs;
      const nx = norm.getX(i0) + norm.getX(i1);
      const ny = norm.getY(i0) + norm.getY(i1);
      const nz = norm.getZ(i0) + norm.getZ(i1);
      const len = Math.hypot(nx, ny, nz) || 1;
      norm.setXYZ(i0, nx / len, ny / len, nz / len);
      norm.setXYZ(i1, nx / len, ny / len, nz / len);
    }
    norm.needsUpdate = true;
  }

  public get hasTears(): boolean {
    return this.tearHistory.length > 0;
  }

  public undoLastTear(): boolean {
    const last = this.tearHistory.pop();
    if (!last) return false;
    const leg = this.legs.find((l) => l.side === last.side);
    if (!leg) return false;
    leg.tear.set(last.prevTear);
    (leg.geometry.getAttribute('aTear') as THREE.BufferAttribute).needsUpdate = true;
    return true;
  }

  public repairAll(): void {
    this.tearHistory = [];
    for (const leg of this.legs) {
      leg.tear.fill(0);
      leg.strain.fill(0);
      leg.vel.fill(0);
      leg.pos.set(leg.restPos);
      (leg.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
      (leg.geometry.getAttribute('aStrain') as THREE.BufferAttribute).needsUpdate = true;
      (leg.geometry.getAttribute('aTear') as THREE.BufferAttribute).needsUpdate = true;
      leg.geometry.computeVertexNormals();
      this.closeSeamNormals(leg.geometry, leg.uSegs, leg.vSegs);
    }
    this.currentTension = 0;
  }

  /**
   * Steps elastic spring-damper physics on both stockings.
   * If `grab` is active on a stocking leg, pulls a smooth Gaussian patch toward `grab.target`
   * and triggers a localized vertical ladder/tear if stretched beyond threshold.
   */
  public step(
    dt: number,
    grab: {
      leg: StockingLeg;
      anchorLocal: THREE.Vector3;
      targetLocal: THREE.Vector3;
    } | null,
    onTearCreated?: () => void,
  ): number {
    if (this.tearCooldown > 0) this.tearCooldown = Math.max(0, this.tearCooldown - dt);

    const maxPull = 0.085 + this.elasticity * 0.075; // 10cm to 16cm max stretch before tear
    const springK = 220 + (1 - this.elasticity) * 180;
    const damping = 18;
    let peakTension = 0;

    for (const leg of this.legs) {
      const isGrabbed = grab !== null && grab.leg === leg;
      if (isGrabbed) this.moving.add(leg);
      if (!this.moving.has(leg)) continue;
      const count = leg.strain.length;
      let dirty = false;

      let pullDx = 0;
      let pullDy = 0;
      let pullDz = 0;
      let pullMag = 0;
      let ax = 0;
      let ay = 0;
      let az = 0;

      if (isGrabbed) {
        ax = grab.anchorLocal.x;
        ay = grab.anchorLocal.y;
        az = grab.anchorLocal.z;
        pullDx = grab.targetLocal.x - ax;
        pullDy = grab.targetLocal.y - ay;
        pullDz = grab.targetLocal.z - az;
        pullMag = Math.hypot(pullDx, pullDy, pullDz);

        // Clamp physical pull distance softly
        const hardCap = maxPull * 1.18;
        if (pullMag > hardCap) {
          const s = hardCap / pullMag;
          pullDx *= s;
          pullDy *= s;
          pullDz *= s;
        }
      }

      const influenceRadius = 0.085 + this.elasticity * 0.045;
      const inv2R2 = 1 / (2 * influenceRadius * influenceRadius);

      for (let i = 0; i < count; i++) {
        const i3 = i * 3;
        const rx = leg.restPos[i3];
        const ry = leg.restPos[i3 + 1];
        const rz = leg.restPos[i3 + 2];

        let tx = rx;
        let ty = ry;
        let tz = rz;

        if (isGrabbed) {
          const ddx = rx - ax;
          const ddy = ry - ay;
          const ddz = rz - az;
          const dist2 = ddx * ddx + ddy * ddy + ddz * ddz;
          const w = Math.exp(-dist2 * inv2R2);
          if (w > 0.002) {
            tx += pullDx * w;
            ty += pullDy * w;
            tz += pullDz * w;
          }
        }

        // Spring-damper toward target position
        const px = leg.pos[i3];
        const py = leg.pos[i3 + 1];
        const pz = leg.pos[i3 + 2];

        const fx = (tx - px) * springK - leg.vel[i3] * damping;
        const fy = (ty - py) * springK - leg.vel[i3 + 1] * damping;
        const fz = (tz - pz) * springK - leg.vel[i3 + 2] * damping;

        leg.vel[i3] += fx * dt;
        leg.vel[i3 + 1] += fy * dt;
        leg.vel[i3 + 2] += fz * dt;

        let nx = px + leg.vel[i3] * dt;
        let ny = py + leg.vel[i3 + 1] * dt;
        let nz = pz + leg.vel[i3 + 2] * dt;

        // Prevent stocking from penetrating inside the skin leg
        const c = sampleSlicesAtY(leg.slices, ny, 0);
        const ldx = nx - c.cx;
        const ldz = nz - c.cz;
        const ang = Math.atan2(ldz, ldx);
        const exact = sampleSlicesAtY(leg.slices, ny, ang);
        const dist = Math.hypot(ldx, ldz);
        const minR = exact.r + 0.00095;
        if (dist < minR && dist > 1e-5) {
          const s = minR / dist;
          nx = c.cx + ldx * s;
          nz = c.cz + ldz * s;
        }

        if (
          Math.abs(nx - px) > 1e-5 ||
          Math.abs(ny - py) > 1e-5 ||
          Math.abs(nz - pz) > 1e-5
        ) {
          dirty = true;
        }

        leg.pos[i3] = nx;
        leg.pos[i3 + 1] = ny;
        leg.pos[i3 + 2] = nz;

        const disp = Math.hypot(nx - rx, ny - ry, nz - rz);
        const localStrain = Math.min(1, disp / maxPull);
        leg.strain[i] = localStrain;
        if (localStrain > peakTension) peakTension = localStrain;
      }

      // Trigger realistic ladder tear when pulled past threshold
      if (isGrabbed && pullMag > maxPull * 0.94 && this.tearCooldown <= 0) {
        this.createTearAt(leg, ax, ay, az);
        this.tearCooldown = 0.65;
        onTearCreated?.();
      }

      if (!dirty && !isGrabbed && peakTension < 0.001) {
        leg.pos.set(leg.restPos);
        leg.vel.fill(0);
        leg.strain.fill(0);
        this.moving.delete(leg);
        dirty = true;
      }
      if (dirty) {
        (leg.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
        (leg.geometry.getAttribute('aStrain') as THREE.BufferAttribute).needsUpdate = true;
        leg.geometry.computeVertexNormals();
        this.closeSeamNormals(leg.geometry, leg.uSegs, leg.vSegs);
      }
    }

    this.currentTension = peakTension;
    return peakTension;
  }

  private createTearAt(leg: StockingLeg, ax: number, ay: number, az: number): void {
    const prevTear = new Float32Array(leg.tear);
    this.tearHistory.push({ side: leg.side, prevTear });

    // Create an organic elongated vertical-ish slit/ladder around the anchor point
    const count = leg.tear.length;
    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      const dx = leg.restPos[i3] - ax;
      const dy = (leg.restPos[i3 + 1] - ay) * 0.45; // vertically elongated run
      const dz = leg.restPos[i3 + 2] - az;
      const d = Math.hypot(dx, dy, dz);
      if (d < 0.036) {
        const val = Math.max(0, 1 - d / 0.036);
        leg.tear[i] = Math.max(leg.tear[i], Math.min(1, val * 1.35));
      }
    }
    (leg.geometry.getAttribute('aTear') as THREE.BufferAttribute).needsUpdate = true;
  }
}
