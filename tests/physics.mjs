import assert from 'node:assert/strict';
import {createServer} from 'vite';
import {Vector3, MeshBasicMaterial} from 'three';

const server = await createServer({server:{middlewareMode:true, hmr:false},appType:'custom'});
try {
  const {PleatedSkirtCloth} = await server.ssrLoadModule('/src/physics/pleatedSkirt.ts');
  const {StockingSystem} = await server.ssrLoadModule('/src/physics/stockingMesh.ts');
  const {SelfContact} = await server.ssrLoadModule('/src/physics/selfContact.ts');
  const contacts = new SelfContact(6,5);
  const pinned = Uint8Array.of(1,0,0,0,0,0);
  // Last column duplicates column zero. Column four is its wrapped neighbor.
  const points = Float32Array.of(0,0,0, .1,0,0, .003,0,0, .2,0,0, -.002,0,0, 0,0,0);
  assert.equal(contacts.solve(points,pinned),1);
  assert.equal(points[0],0);
  assert(Math.abs(points[6]-.009)<1e-7);
  assert(Math.abs(points[12]+.002)<1e-7);
  const material = new MeshBasicMaterial();
  const skirt = new PleatedSkirtCloth(material);
  const stockings = new StockingSystem(material);
  const positions = skirt.geometry.attributes.position;
  const {BODY_PROFILE, sampleSlicesAtY} = await server.ssrLoadModule('/src/physics/bodyCollider.ts');
  function checkFit(buffer, count, slices, limit) {
    for (let i=0;i<count;i++) {
      const {x,y,z} = new Vector3().fromBufferAttribute(buffer,i);
      const {cx,cz} = sampleSlicesAtY(slices,y,0);
      const {r} = sampleSlicesAtY(slices,y,Math.atan2(z-cz,x-cx));
      const gap = Math.hypot(x-cx,z-cz)-r;
      assert(gap > 0 && gap < limit, 'unexpected garment clearance: '+gap);
    }
  }
  checkFit(positions,194,BODY_PROFILE.torso,.002);
  for(const leg of stockings.legs) {
    const buffer = leg.geometry.attributes.position;
    checkFit(buffer,buffer.count,leg.slices,.0013);
  }
  // Check the actual posed skin against the garment, independently of the fit grid.
  const {poseLegs} = await server.ssrLoadModule('/src/physics/stance.ts');
  const {GLTFLoader} = await import('three/examples/jsm/loaders/GLTFLoader.js');
  const {readFileSync} = await import('node:fs');
  const glb = new Uint8Array(readFileSync('public/models/mannequin.glb'));
  const {scene} = await new GLTFLoader().parseAsync(glb.buffer,'');
  const skin = scene.children[0].geometry;
  const rest = skin.attributes.position.clone();
  poseLegs(skin);
  const v = new Vector3();
  for(let i=0;i<skin.attributes.position.count;i++){
    v.fromBufferAttribute(skin.attributes.position,i);
    if(v.y<.18 || v.y>.72) continue;
    const slices = rest.getX(i)>0 ? BODY_PROFILE.leftLeg : BODY_PROFILE.rightLeg;
    const {cx,cz}=sampleSlicesAtY(slices,v.y,0);
    const angle=Math.atan2(v.z-cz,v.x-cx);
    const {r}=sampleSlicesAtY(slices,v.y,angle);
    assert(Math.hypot(v.x-cx,v.z-cz)<r+.00115,'skin protrudes through stocking at '+v.y);
  }
  const initial = positions.array.slice();
  const anchorIdx = skirt.findClosestVertex(new Vector3(.1,.75,.2));
  const start = new Vector3().fromBufferAttribute(positions,anchorIdx);
  const grab = {anchorIdx,targetLocal:start.clone().add(new Vector3(.12,.075,.04))};
  const point = new Vector3();
  const times = [];
  for(let i=0;i<450;i++) {
    const t = performance.now();
    stockings.step(1/90,null);
    skirt.step(1/90,i/90,i<180?1:0,i>=90 && i<180?grab:null);
    skirt.flush();
    if(i>=45) times.push(performance.now()-t);
    point.fromBufferAttribute(positions,anchorIdx);
    if(i===179) assert(point.distanceTo(start)>.05,'pull');
    assert(positions.array.every(Number.isFinite));
    assert.deepEqual(positions.array.subarray(0,582),initial.subarray(0,582));
  }
  assert(point.distanceTo(start)<.045,'release');
  skirt.reset();
  assert.deepEqual(positions.array,initial);
  const leg = stockings.legs[0];
  const anchorLocal = new Vector3().fromBufferAttribute(leg.geometry.attributes.position,1250);
  const targetLocal = anchorLocal.clone().add(new Vector3(.2,0,0));
  for(let i=0;i<30;i++) stockings.step(1/90,{leg,anchorLocal,targetLocal});
  assert(stockings.hasTears);
  assert(stockings.undoLastTear());
  assert(!stockings.hasTears);
  for(let i=0;i<270;i++) stockings.step(1/90,null);
  assert.deepEqual(leg.pos,leg.restPos);
  times.sort((a,b)=>a-b);
  console.log('90 Hz physics + geometry, milliseconds, median / p95',...[.5,.95].map(q=>times[Math.floor(times.length*q)].toFixed(2)));
} finally {await server.close()}
