// Bake radial garment contacts from the bundled, untransformed CC0 mesh.
import {readFileSync,writeFileSync} from 'node:fs';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {Ray,Vector3} from 'three';
const file='src/data/bodyProfile.json';
const profile=JSON.parse(readFileSync(file));
const {scene}=await new GLTFLoader().parseAsync(new Uint8Array(readFileSync('public/models/mannequin.glb')).buffer,'');
const {attributes,index}=scene.children[0].geometry;
const vertices=Array.from({length:attributes.position.count},(_,i)=>new Vector3().fromBufferAttribute(attributes.position,i));
const triangles=[];
for(let i=0;i<index.count;i+=3){
  const [a,b,c]=Array.from(index.array.subarray(i,i+3),j=>vertices[j]);
  triangles.push({a,b,c,low:Math.min(a.y,b.y,c.y),high:Math.max(a.y,b.y,c.y)});
}
const ray=new Ray(),hit=new Vector3();
for(const key of ['leftLeg','rightLeg','torso']){
  const torso=key==='torso';
  const old=profile[key];
  const rows=torso?old.map(s=>s.y):Array.from({length:109},(_,i)=>.175+.584*i/108);
  let missed=0;
  profile[key]=rows.map(y=>{

    const j=Math.max(1,old.findIndex(s=>s.y>=y));
    const a=old[j-1],b=old[j];
    const mix=k=>y===b.y?b[k]:a[k]+(b[k]-a[k])*(y-a.y)/(b.y-a.y);
    const cx=mix('cx'),cz=mix('cz');
    ray.origin.set(cx,y,cz);
    const band=triangles.filter(t=>t.low<=y && y<=t.high);
    const count=torso?96:64;
    const radii=Array.from({length:count},(_,i)=>{
      const angle=2*Math.PI*i/count;
      ray.direction.set(Math.cos(angle),0,Math.sin(angle));
      let r=torso?0:Infinity;
      for(const t of band){
        if(ray.intersectTriangle(t.a,t.b,t.c,false,hit)) r=torso?Math.max(r,hit.distanceTo(ray.origin)):Math.min(r,hit.distanceTo(ray.origin));
      }
      if(!r||!Number.isFinite(r)||(!torso && r>.114)){
        missed++;
        r=1/Math.hypot(ray.direction.x/mix('rx'),ray.direction.z/mix('rz'));
      }
      // Bridge concavities under the skirt, keeping the waist and legs anatomically fitted.
      if(torso && y<.91) r=Math.max(r,1/Math.hypot(ray.direction.x/mix("rx"),ray.direction.z/mix("rz")));
      return +r.toFixed(6);
    });
    return {y,cx,cz,rx:mix('rx'),rz:mix('rz'),radii};
  });
  console.log(key,missed,'fallbacks',profile[key].map(s=>Math.min(...s.radii)).sort((a,b)=>a-b).slice(0,4));
}
writeFileSync(file,JSON.stringify(profile));
