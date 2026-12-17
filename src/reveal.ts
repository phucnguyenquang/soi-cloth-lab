import { poseLegs } from './physics/stance';
import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';

const linen = new T.MeshStandardMaterial({color:0xfffaf1,roughness:.86,side:T.DoubleSide});
const seam = new T.MeshStandardMaterial({color:0xe3ded2,roughness:.65,side:T.DoubleSide});
const hair = new T.MeshStandardMaterial({color:0x191619,roughness:.75});
type Row = [number,number,number,number,number?]; // height, radii, depth, lateral center

function loft(parent:T.Group,mat:T.Material,rows:Row[],fold=0){
  const points:number[]=[], faces:number[]=[];
  rows.forEach(([y,w,d,z,x=0],j)=>{
    for(let i=0;i<64;i++){
      const a=i*Math.PI/32;
      const r=1+fold*(Math.sin(12*a+8*y)+.5*Math.sin(19*a-14*y));
      points.push(x+w*r*Math.cos(a),y,z+d*r*Math.sin(a));
      const b=64*j+i,c=64*j+(i+1)%64;
      if(j)faces.push(b-64,b,c-64,c-64,b,c);
    }
  });
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(points,3));
  g.setIndex(faces);g.computeVertexNormals();
  parent.add(new T.Mesh(g,mat));
}
function oval(parent:T.Group,m:T.Material,x:number,y:number,z:number,w:number,h:number,d:number){
  const o=new T.Mesh(new T.SphereGeometry(1,40,28),m);
  o.position.set(x,y,z);o.scale.set(w,h,d);parent.add(o);return o;
}

export async function outfit(root:T.Group,skin:T.Material,nylon:T.Material){
  const upper=new T.Group();
  upper.visible=false;root.add(upper);
  const {scene}=await new GLTFLoader().loadAsync(import.meta.env.BASE_URL+'limbs.glb');
  const feet=scene.getObjectByName('feet') as T.Mesh;
  const arms=scene.getObjectByName('arms') as T.Mesh;
  feet.material=arms.material=skin;
  // Swing both forearms inward around the sleeve openings.
  const armPos=arms.geometry.attributes.position, armNormal=arms.geometry.attributes.normal;
  const pivot=new T.Vector3(), point=new T.Vector3(), axis=new T.Vector3(0,0,1);
  for(let i=0;i<armPos.count;i++){
    const side=Math.sign(armPos.getX(i));
    pivot.set(.218*side,1.13,.015);
    point.fromBufferAttribute(armPos,i).sub(pivot).applyAxisAngle(axis,-.20*side).add(pivot);
    armPos.setXYZ(i,point.x,point.y,point.z);
    point.fromBufferAttribute(armNormal,i).applyAxisAngle(axis,-.20*side);
    armNormal.setXYZ(i,point.x,point.y,point.z);
  }
  arms.geometry.computeBoundingSphere();
  root.add(feet);upper.add(arms);
  const g=feet.geometry.clone(), p=g.attributes.position,n=g.attributes.normal;
  const uv=[];
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    uv.push(Math.atan2(z+.043,x-Math.sign(x)*.125)/(2*Math.PI), (y-.175-z*.35)/.584);
    p.setXYZ(i,x+.00115*n.getX(i),y+.00115*n.getY(i),z+.00115*n.getZ(i));
  }
  poseLegs(feet.geometry);
  poseLegs(g);
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  for(const name of ['aTear','aStrain'])g.setAttribute(name,new T.BufferAttribute(new Float32Array(p.count),1));
  root.add(new T.Mesh(g,nylon));
  for (const [x,z] of [[-.046,.005],[.092,.085]]) {
  const shadow=new T.Mesh(new T.PlaneGeometry(.36,.42),new T.ShaderMaterial({
    transparent:true,depthWrite:false,vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:'varying vec2 v;void main(){vec2 q=v-.5;gl_FragColor=vec4(.04,.08,.09,.52*exp(-dot(q*q,vec2(36.,16.))));}'
  }));
  shadow.rotation.x=-Math.PI/2;shadow.position.set(x,-.004,z);root.add(shadow);
  }
  loft(upper,linen,[[.98,.128,.082,.046],[.992,.134,.09,.046],[1.012,.146,.102,.04],[1.04,.143,.101,.04],[1.115,.156,.113,.04],[1.19,.174,.133,.04],[1.23,.176,.137,.039],[1.29,.18,.119,.031],[1.338,.192,.092,.024],[1.37,.147,.079,.022],[1.39,.063,.062,.027]],.013);
  loft(upper,skin,[[1.35,.063,.06,.029],[1.415,.052,.051,.038],[1.49,.067,.061,.048]]);
  for(const s of [-1,1]){
    loft(upper,linen,[[1.113,.057,.064,.015,s*.219],[1.14,.057,.064,.012,s*.211],[1.17,.07,.077,.012,s*.205],[1.265,.064,.086,.013,s*.183],[1.33,.052,.072,.019,s*.165],[1.359,.021,.04,.023],[1.363,.001,.001,.023,s*.145]],.025);
    loft(upper,seam,[[1.11,.059,.066,.015,s*.219],[1.139,.06,.067,.012,s*.211]],.003);
    const collar=new T.BufferGeometry();
    collar.setAttribute('position',new T.Float32BufferAttribute([s*.004,1.36,.126,s*.061,1.407,.037,s*.106,1.36,.085,s*.054,1.285,.157],3));
    collar.setIndex([0,1,2,0,2,3]);collar.computeVertexNormals();
    upper.add(new T.Mesh(collar,seam));
  }
  loft(upper,linen,[[1.364,.076,.072,.032],[1.403,.064,.065,.034]]);
  const placket: [number, number][] = [[.991,.138],[1.014,.145],[1.069,.15],[1.124,.158],[1.18,.173],[1.232,.179],[1.28,.157],[1.326,.133],[1.365,.115]];
  loft(upper,linen,placket.map(([y,z])=>[y,.013,.004,z-.003]));
  for(const [y,z] of placket.slice(1,-1))
    oval(upper,seam,0,y,z,.006,.006,.003);
  // Counterbalance the stance about the waistband.
  upper.rotation.z = -.018;
  upper.position.x = -.018;
  return upper;
}

export async function portrait(upper:T.Group){
  const response=await fetch(import.meta.env.BASE_URL+'private-reveal/portrait.bin');
  if(!response.ok)throw Error('Portrait unavailable');
  const data=await response.arrayBuffer();
  const count=new DataView(data).getUint32(0,true);
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.BufferAttribute(new Float32Array(data,4,count*3),3));
  const colors=new T.Uint8BufferAttribute(new Uint8Array(data,4+count*12,count*3),3,true);
  const c=new T.Color(), edge=new T.Color(0xc08a70);
  for(let i=0;i<count;i++){
    c.fromBufferAttribute(colors,i).convertSRGBToLinear();
    const depth=geo.attributes.position.getZ(i);
    c.lerp(edge,1-T.MathUtils.smoothstep(depth,.012,.051));
    colors.setXYZ(i,c.r,c.g,c.b);
  }
  geo.setAttribute('color',colors);
  geo.setIndex(new T.BufferAttribute(new Uint16Array(data.slice(4+count*15)),1));
  geo.computeVertexNormals();
  const head=new T.Group();
  head.position.set(0,1.419,.039);
  head.scale.setScalar(.97);
  const complexion=new T.MeshStandardMaterial({color:0xd99e80,roughness:.68});
  const face=new T.Mesh(geo,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,toneMapped:false}));
  head.add(face);
  // Complete the underside of the jaw back to the neck.
  const jaw=[234,93,132,58,172,136,150,149,176,148,152,377,400,378,379,365,397,288,361,323,454];
  const jawPoints:number[]=[],triangles:number[]=[];
  jaw.forEach((i,j)=>{
    const {x,y,z}=new T.Vector3().fromBufferAttribute(geo.attributes.position,i);
    jawPoints.push(x,y,z,x*.75,.018+y*.62,-.014);
    const b=j*2;
    if(j)triangles.push(b-2,b-1,b,b-1,b+1,b);
  });
  const chin=new T.BufferGeometry();
  chin.setAttribute('position',new T.Float32BufferAttribute(jawPoints,3));
  chin.setIndex(triangles);chin.computeVertexNormals();
  complexion.side=T.DoubleSide;
  head.add(new T.Mesh(chin,new T.MeshBasicMaterial({color:0xb17b63,side:T.DoubleSide,toneMapped:false})));
  oval(head,complexion,0,.115,-.009,.08,.106,.082);
  oval(head,complexion,0,.059,.03,.066,.056,.036);
  for(const s of [-1,1]){
    oval(head,complexion,.079*s,.092,0,.013,.028,.016);
    oval(head,hair,.075*s,.147,-.016,.01,.048,.045);
  }
  oval(head,hair,0,.162,-.018,.086,.078,.094);
  oval(head,hair,0,.129,-.057,.074,.08,.054);
  for(let i=-12;i<=12;i++){
    const t=i/12;
    const tuft=oval(head,hair,t*.07,.208-.026*t*t,.04-.032*t*t,.014,.028,.04);
    tuft.rotation.x=-.62;tuft.rotation.z=-.34-t*.3;
  }
  // Back-swept strands break up the silhouette at the hairline.
  const strands:number[]=[];
  const random=T.MathUtils.seededRandom;
  random(65);
  for(let i=0;i<2200;i++){
    const t=random()*2-1, x=.074*t, lift=random()*.014;
    const start=new T.Vector3(x,.18-.019*t*t+random()*.006,.079-.043*t*t);
    const curve=new T.QuadraticBezierCurve3(start,
      new T.Vector3(x+.012,.258+lift-.035*t*t,.092-.031*t*t),
      new T.Vector3(x-.005,.222-.045*t*t,-.026));
    const pts=curve.getPoints(9);
    for(let k=1;k<pts.length;k++)strands.push(...pts[k-1].toArray(),...pts[k].toArray());
  }
  const fibers=new T.BufferGeometry();
  fibers.setAttribute('position',new T.Float32BufferAttribute(strands,3));
  head.add(new T.LineSegments(fibers,new T.LineBasicMaterial({color:0x251f1e,transparent:true,opacity:.62})));
  upper.add(head);
}
