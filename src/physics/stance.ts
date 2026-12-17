import { BufferGeometry, MathUtils, Vector3 } from 'three';

// Coordinates in metres. Keep the pelvis fixed in garment space and shift the
// supporting foot under it. Twist fades above the ankles, below the knees.
export function stanceAt(y: number, side: number) {
  const free = side > 0;
  const thigh = 1 - MathUtils.smoothstep(y, .46, .744);
  const shin = 1 - MathUtils.smoothstep(y, .125, .46);
  const turn = side * (free ? .266 : .223) * (1 - MathUtils.smoothstep(y, .16, .36));
  return {
    dx: (free ? -.025 : .050) * thigh + (free ? -.003 : .032) * shin,
    dz: (free ? .079 : -.008) * thigh + (free ? -.018 : -.012) * shin,
    turn,
  };
}

export function poseLegs(geometry: BufferGeometry) {
  const p = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  const n = new Vector3();
  for (let i=0; i<p.count; i++) {
    const x=p.getX(i), y=p.getY(i), z=p.getZ(i);
    if (y >= .744) continue;
    const side=Math.sign(x);
    const {dx,dz,turn}=stanceAt(y, side);
    const pivot=side*.125;
    const c=Math.cos(turn), s=Math.sin(turn);
    const rx=(x-pivot)*c-(z+.043)*s;
    const rz=(x-pivot)*s+(z+.043)*c;
    p.setXYZ(i, pivot+dx+rx, y, -.043+dz+rz);
    // Inverse transpose of the height-dependent twist and translation.
    const a=stanceAt(y-.0001,side), b=stanceAt(y+.0001,side);
    const nx=normal.getX(i)*c-normal.getZ(i)*s;
    const nz=normal.getX(i)*s+normal.getZ(i)*c;
    const slopeX=(b.dx-a.dx-rz*(b.turn-a.turn))/.0002;
    const slopeZ=(b.dz-a.dz+rx*(b.turn-a.turn))/.0002;
    n.set(nx,normal.getY(i)-nx*slopeX-nz*slopeZ,nz).normalize();
    normal.setXYZ(i,n.x,n.y,n.z);
  }
  p.needsUpdate=normal.needsUpdate=true;
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
}
