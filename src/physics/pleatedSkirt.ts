import { SelfContact } from './selfContact';
import * as THREE from 'three';
import { BODY_PROFILE, collidePointWithBody, sampleSlicesAtY } from './bodyCollider';

interface Constraint {
  a: number;
  b: number;
  rest: number;
  compliance: number;
  lambda: number;
}

export class PleatedSkirtCloth {
  public readonly mesh: THREE.Mesh;
  public readonly geometry: THREE.BufferGeometry;
  public weightGsm = 180;
  public pleatStiffness = 0.7;
  public currentTension = 0;

  private readonly uSegs = 96; // 16 pleats * 6 segments
  private readonly vSegs = 16;
  private readonly vertCount: number;
  private readonly pos: Float32Array;
  private readonly prevPos: Float32Array;
  private readonly restPos: Float32Array;
  private readonly pinned: Uint8Array;
  private readonly contacts: SelfContact;
  private readonly constraints: Constraint[] = [];
  private readonly tmpVec = new THREE.Vector3();

  constructor(material: THREE.Material) {
    this.vertCount = (this.uSegs + 1) * (this.vSegs + 1);
    this.contacts = new SelfContact(this.vertCount, this.uSegs);
    this.pos = new Float32Array(this.vertCount * 3);
    this.prevPos = new Float32Array(this.vertCount * 3);
    this.restPos = new Float32Array(this.vertCount * 3);
    this.pinned = new Uint8Array(this.vertCount);

    const uvs = new Float32Array(this.vertCount * 2);

    const yTop = 0.99; // natural high waist
    const yBottom = 0.736; // mini skirt mid-thigh hem
    const numPleats = 16;

    // Pre-sample waist and hip contours so the skirt flares smoothly without any mid-skirt kink
    const yHipPeak = 0.855;

    for (let iv = 0; iv <= this.vSegs; iv++) {
      const vFrac = iv / this.vSegs; // 0 = waistband, 1 = hem
      const rowY = yTop + vFrac * (yBottom - yTop);

      // Smooth A-line flare from waistband down to hem
      const flare = Math.pow(vFrac, 1.42) * 0.061;
      // Pleats emerge smoothly below the fitted waistband
      const pleatMask = THREE.MathUtils.smoothstep(vFrac, 0.14, 0.52);
      const pleatAmp = 0.021 * pleatMask * (0.55 + 0.65 * vFrac);

      for (let iu = 0; iu <= this.uSegs; iu++) {
        const idx = iv * (this.uSegs + 1) + iu;
        const uFrac = iu / this.uSegs;
        const ang = uFrac * Math.PI * 2;

        // Cut a gently undulating hem so the trim follows each fold.
        const phase = ang * numPleats + 0.55 * Math.sin(3 * ang) + vFrac * 0.6;
        const y = rowY + vFrac ** 3 * (0.005 * Math.sin(phase) + 0.007 * Math.sin(ang * 5));

        const sWaist = sampleSlicesAtY(BODY_PROFILE.torso, yTop, ang);
        const sHip = sampleSlicesAtY(BODY_PROFILE.torso, yHipPeak, ang);

        let cx: number;
        let cz: number;
        let baseR: number;

        if (y >= yHipPeak) {
          // Smoothly follow waist-to-hip contour
          const sCur = sampleSlicesAtY(BODY_PROFILE.torso, y, ang);
          const tHip = THREE.MathUtils.smoothstep(yTop - y, 0, yTop - yHipPeak);
          cx = sCur.cx;
          cz = sCur.cz;
          baseR = Math.max(sCur.r, THREE.MathUtils.lerp(sWaist.r, sHip.r, tHip));
        } else {
          // Below hip peak, continue cleanly from hip envelope without dipping inward at crotch
          cx = sHip.cx;
          cz = sHip.cz;
          baseR = sHip.r;
        }

        // Crisp knife-pleat wave
        const pleatWave = Math.sin(phase);
        const ease = THREE.MathUtils.smoothstep(vFrac, 0.065, 0.58);
        const r = iv <= 1
          ? sampleSlicesAtY(BODY_PROFILE.torso, y, ang).r + 0.0018
          : baseR + 0.0025 + 0.0105 * ease + flare + pleatWave * pleatAmp;

        const x = cx + Math.cos(ang) * r;
        const z = cz + Math.sin(ang) * r;

        this.pos[idx * 3] = x;
        this.pos[idx * 3 + 1] = y;
        this.pos[idx * 3 + 2] = z;

        this.prevPos[idx * 3] = x;
        this.prevPos[idx * 3 + 1] = y;
        this.prevPos[idx * 3 + 2] = z;

        this.restPos[idx * 3] = x;
        this.restPos[idx * 3 + 1] = y;
        this.restPos[idx * 3 + 2] = z;

        // Pin waistband top 2 rows
        this.pinned[idx] = iv <= 1 ? 1 : 0;

        uvs[idx * 2] = uFrac;
        uvs[idx * 2 + 1] = 1 - vFrac; // v=1 at top (waistband), v=0 at bottom (hem stripes)
      }
    }

    // Build triangle indices
    const indices: number[] = [];
    for (let iv = 0; iv < this.vSegs; iv++) {
      for (let iu = 0; iu < this.uSegs; iu++) {
        const a = iv * (this.uSegs + 1) + iu;
        const b = a + 1;
        const c = a + (this.uSegs + 1);
        const d = c + 1;
        indices.push(a, b, c);
        indices.push(b, d, c);
      }
    }

    // Build structural, shear & bending constraints
    const addC = (a: number, b: number, stiffness: number) => {
      const dx = this.restPos[a * 3] - this.restPos[b * 3];
      const dy = this.restPos[a * 3 + 1] - this.restPos[b * 3 + 1];
      const dz = this.restPos[a * 3 + 2] - this.restPos[b * 3 + 2];
      // Convert the original 90 Hz stiffness tuning to unit-mass XPBD compliance.
      const compliance = (1 - stiffness) / (stiffness * 90 * 90);
      this.constraints.push({ a, b, rest: Math.hypot(dx, dy, dz), compliance, lambda: 0 });
    };

    for (let iv = 0; iv <= this.vSegs; iv++) {
      for (let iu = 0; iu < this.uSegs; iu++) {
        const a = iv * (this.uSegs + 1) + iu;
        const b = iv * (this.uSegs + 1) + ((iu + 1) % this.uSegs);
        // Horizontal structural
        addC(a, b, 0.92);
        // Horizontal bending (preserves pleats!)
        const b2 = iv * (this.uSegs + 1) + ((iu + 2) % this.uSegs);
        addC(a, b2, 0.68);

        if (iv < this.vSegs) {
          const c = (iv + 1) * (this.uSegs + 1) + iu;
          const d = (iv + 1) * (this.uSegs + 1) + ((iu + 1) % this.uSegs);
          // Vertical structural
          addC(a, c, 0.98);
          // Shear
          addC(a, d, 0.55);
          addC(b, c, 0.55);
        }
        if (iv + 2 <= this.vSegs) {
          const c2 = (iv + 2) * (this.uSegs + 1) + iu;
          addC(a, c2, 0.4);
        }
      }
    }

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    this.geometry.setIndex(indices);
    this.geometry.computeVertexNormals();
    this.closeSeamNormals();

    this.mesh = new THREE.Mesh(this.geometry, material);
    this.mesh.name = 'pleated_skirt';
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = false;
    this.mesh.renderOrder = 3;
  }

  public reset(): void {
    this.pos.set(this.restPos);
    this.prevPos.set(this.restPos);
    this.currentTension = 0;
    this.flush();
  }

  public step(
    dt: number,
    time: number,
    windStrength: number,
    grab: { anchorIdx: number; targetLocal: THREE.Vector3 } | null,
  ): number {
    const dt2 = dt * dt;
    const damping = 0.979;
    // Heavier fabric falls slightly firmer and resists wind more
    const gravity = -5.6 * (0.75 + (this.weightGsm / 220) * 0.45);
    const windScale = windStrength * (1.25 - (this.weightGsm / 380) * 0.55);

    // 1. Verlet integration + subtle breeze + soft pleat memory force
    const pleatMemory = 42 + this.pleatStiffness * 105;
    for (let iv = 0; iv <= this.vSegs; iv++) {
      for (let iu = 0; iu < this.uSegs; iu++) {
        const idx = iv * (this.uSegs + 1) + iu;
        if (this.pinned[idx]) continue;

        const i3 = idx * 3;
        const px = this.pos[i3];
        const py = this.pos[i3 + 1];
        const pz = this.pos[i3 + 2];

        const vx = (px - this.prevPos[i3]) * damping;
        const vy = (py - this.prevPos[i3 + 1]) * damping;
        const vz = (pz - this.prevPos[i3 + 2]) * damping;

        this.prevPos[i3] = px;
        this.prevPos[i3 + 1] = py;
        this.prevPos[i3 + 2] = pz;

        // Gentle studio breeze wave
        const vFrac = iv / this.vSegs;
        const wave1 = Math.sin(time * 1.9 + px * 7.0 + py * 4.0);
        const wave2 = Math.cos(time * 1.25 - pz * 6.0);
        const wx = (0.45 + 0.55 * wave1) * 3.3 * windScale * vFrac;
        const wz = wave2 * 1.25 * windScale * vFrac;

        // Project gusts onto each moving panel using its two local tangents.
        const right = i3 + (iu === this.uSegs - 1 ? 1 - this.uSegs : 1) * 3;
        const above = i3 - (this.uSegs + 1) * 3;
        const ux = this.pos[right]-px, uy = this.pos[right+1]-py, uz = this.pos[right+2]-pz;
        const vxPanel = this.pos[above]-px, vyPanel = this.pos[above+1]-py, vzPanel = this.pos[above+2]-pz;
        const nx = uy*vzPanel-uz*vyPanel, ny = uz*vxPanel-ux*vzPanel, nz = ux*vyPanel-uy*vxPanel;
        const pressure = 0.55 * (wx*nx + wz*nz) / Math.max(1e-12, nx*nx + ny*ny);

        // Gentle spring toward sculpted pleated rest shape so pleats stay crisp
        const rx = this.restPos[i3];
        const ry = this.restPos[i3 + 1];
        const rz = this.restPos[i3 + 2];
        const memX = (rx - px) * pleatMemory;
        const memY = (ry - py) * (pleatMemory * 0.35);
        const memZ = (rz - pz) * pleatMemory;

        this.pos[i3] = px + vx + (0.65 * wx + nx * pressure + memX) * dt2;
        this.pos[i3 + 1] = py + vy + (gravity + ny * pressure + memY + wx * (0.46 + px * 2) * vFrac) * dt2;
        this.pos[i3 + 2] = pz + vz + (0.65 * wz + nz * pressure + memZ) * dt2;
      }
    }

    // 2. Apply interactive grab pull to a smooth neighborhood around anchorIdx
    let peakTension = 0;
    if (grab) {
      const a3 = grab.anchorIdx * 3;
      const ax = this.restPos[a3];
      const ay = this.restPos[a3 + 1];
      const az = this.restPos[a3 + 2];

      const pullDx = grab.targetLocal.x - ax;
      const pullDy = grab.targetLocal.y - ay;
      const pullDz = grab.targetLocal.z - az;
      const pullDist = Math.hypot(pullDx, pullDy, pullDz);
      const reach = 1 / Math.sqrt(1 + (pullDist / 0.29) ** 2);
      peakTension = Math.min(1, pullDist / 0.22);

      const radius = 0.038;
      const inv2R2 = 1 / (2 * radius * radius);

      for (let iv = 2; iv <= this.vSegs; iv++) {
        for (let iu = 0; iu < this.uSegs; iu++) {
          const idx = iv * (this.uSegs + 1) + iu;
          const i3 = idx * 3;
          const d2 =
            (this.restPos[i3] - ax) ** 2 +
            (this.restPos[i3 + 1] - ay) ** 2 +
            (this.restPos[i3 + 2] - az) ** 2;
          const w = Math.exp(-d2 * inv2R2);
          if (w > 0.05) {
            const tx = this.restPos[i3] + pullDx * reach;
            const ty = this.restPos[i3 + 1] + pullDy * reach;
            const tz = this.restPos[i3 + 2] + pullDz * reach;
            const blend = Math.min(0.85, w * 0.72);
            this.pos[i3] += (tx - this.pos[i3]) * blend;
            this.pos[i3 + 1] += (ty - this.pos[i3 + 1]) * blend;
            this.pos[i3 + 2] += (tz - this.pos[i3 + 2]) * blend;
          }
        }
      }
    }

    // 3. PBD distance constraint iterations
    const iterations = 5;
    const invDt2 = 1 / dt2;
    for (let iter = 0; iter < iterations; iter++) {
      for (let i = 0; i < this.constraints.length; i++) {
        const c = this.constraints[i];
        const a3 = c.a * 3;
        const b3 = c.b * 3;

        const dx = this.pos[b3] - this.pos[a3];
        const dy = this.pos[b3 + 1] - this.pos[a3 + 1];
        const dz = this.pos[b3 + 2] - this.pos[a3 + 2];
        const dist = Math.sqrt(dx*dx + dy*dy + dz*dz);
        if (dist < 1e-6) continue;

        const wa = 1 - this.pinned[c.a];
        const wb = 1 - this.pinned[c.b];
        if (!wa && !wb) continue;
        if (iter === 0) c.lambda = 0;
        const alpha = c.compliance * invDt2;
        const delta = (c.rest - dist - alpha * c.lambda) / (wa + wb + alpha);
        c.lambda += delta;
        const scale = delta / dist;
        this.pos[a3] -= dx * scale * wa;
        this.pos[a3+1] -= dy * scale * wa;
        this.pos[a3+2] -= dz * scale * wa;
        this.pos[b3] += dx * scale * wb;
        this.pos[b3+1] += dy * scale * wb;
        this.pos[b3+2] += dz * scale * wb;
      }

      if (iter === iterations - 1) this.contacts.solve(this.pos, this.pinned);
      if (iter % 2 !== 0) continue;
      // 4. Anatomical body collision (keeps skirt cleanly outside hips & thighs)
      for (let iv = 2; iv <= this.vSegs; iv++) {
        for (let iu = 0; iu < this.uSegs; iu++) {
          const idx = iv * (this.uSegs + 1) + iu;
          const i3 = idx * 3;
          this.tmpVec.set(this.pos[i3], this.pos[i3 + 1], this.pos[i3 + 2]);
          if (collidePointWithBody(this.tmpVec, iv < 5 ? 0.0025 : 0.009)) {
            this.pos[i3] = this.tmpVec.x;
            this.pos[i3 + 1] = this.tmpVec.y;
            this.pos[i3 + 2] = this.tmpVec.z;
          }
        }
      }
    }

    // 5. Mirror seam column (iu = uSegs copies iu = 0)
    for (let iv = 0; iv <= this.vSegs; iv++) {
      const i0 = iv * (this.uSegs + 1);
      const iEnd = i0 + this.uSegs;
      this.pos[iEnd * 3] = this.pos[i0 * 3];
      this.pos[iEnd * 3 + 1] = this.pos[i0 * 3 + 1];
      this.pos[iEnd * 3 + 2] = this.pos[i0 * 3 + 2];
    }

    this.currentTension = peakTension;
    return peakTension;
  }

  public flush(): void {
    (this.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    this.geometry.computeVertexNormals();
    this.closeSeamNormals();
  }

  public findClosestVertex(localPoint: THREE.Vector3): number {
    let best = 0;
    let bestD2 = Infinity;
    for (let iv = 2; iv <= this.vSegs; iv++) {
      for (let iu = 0; iu < this.uSegs; iu++) {
        const idx = iv * (this.uSegs + 1) + iu;
        const i3 = idx * 3;
        const d2 =
          (this.pos[i3] - localPoint.x) ** 2 +
          (this.pos[i3 + 1] - localPoint.y) ** 2 +
          (this.pos[i3 + 2] - localPoint.z) ** 2;
        if (d2 < bestD2) {
          bestD2 = d2;
          best = idx;
        }
      }
    }
    return best;
  }

  private closeSeamNormals(): void {
    const norm = this.geometry.getAttribute('normal') as THREE.BufferAttribute;
    for (let iv = 0; iv <= this.vSegs; iv++) {
      const i0 = iv * (this.uSegs + 1);
      const i1 = i0 + this.uSegs;
      const nx = norm.getX(i0) + norm.getX(i1);
      const ny = norm.getY(i0) + norm.getY(i1);
      const nz = norm.getZ(i0) + norm.getZ(i1);
      const len = Math.hypot(nx, ny, nz) || 1;
      norm.setXYZ(i0, nx / len, ny / len, nz / len);
      norm.setXYZ(i1, nx / len, ny / len, nz / len);
    }
    norm.needsUpdate = true;
  }
}
