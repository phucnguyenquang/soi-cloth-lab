// Discrete particle contacts. The duplicate UV seam is excluded by the caller's row width.
export class SelfContact {
  private readonly buckets = new Int32Array(8192);
  private readonly next: Int32Array;

  constructor(count: number, private readonly width: number) {
    this.next = new Int32Array(count);
  }

  private hash(x: number, y: number, z: number): number {
    return (x * 73856093 ^ y * 19349663 ^ z * 83492791) & (this.buckets.length - 1);
  }

  solve(p: Float32Array, pinned: Uint8Array): number {
    const gap = 0.009;
    const stride = this.width + 1;
    this.buckets.fill(-1);
    let contacts = 0;
    for (let i = 0; i < pinned.length; i++) {
      const col = i % stride;
      if (col === this.width) continue;
      const a = i * 3;
      const x = Math.floor(p[a] / gap);
      const y = Math.floor(p[a+1] / gap);
      const z = Math.floor(p[a+2] / gap);
      for (let u=x-1; u<=x+1; u++)
        for (let v=y-1; v<=y+1; v++)
          for (let w=z-1; w<=z+1; w++) {
            for (let j=this.buckets[this.hash(u,v,w)]; j>=0; j=this.next[j]) {
              const b = j * 3;
              const dx=p[a]-p[b], dy=p[a+1]-p[b+1], dz=p[a+2]-p[b+2];
              const d2 = dx*dx + dy*dy + dz*dz;
              if (d2 >= gap*gap || (pinned[i] && pinned[j])) continue;
              const dc = Math.abs(col - j % stride);
              if (Math.floor(i/stride)-Math.floor(j/stride)<=1 && Math.min(dc,this.width-dc)<=1) continue;
              const d = Math.sqrt(d2);
              const move = (gap-d) / (2-pinned[i]-pinned[j]);
              for (let k=0;k<3;k++) {
                const normal = d ? (p[a+k]-p[b+k])/d : Number(k===0);
                if (!pinned[i]) p[a+k] += normal*move;
                if (!pinned[j]) p[b+k] -= normal*move;
              }
              contacts++;
            }
          }
      const bucket = this.hash(x,y,z);
      this.next[i] = this.buckets[bucket];
      this.buckets[bucket] = i;
    }
    return contacts;
  }
}
