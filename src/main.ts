import { poseLegs } from './physics/stance';
import { outfit, portrait } from './reveal';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import './style.css';
import {
  SKIRT_PRESETS,
  STOCKING_PRESETS,
  SkirtPreset,
  StockingPreset,
} from './materials/presets';
import { createSkinMaterial } from './materials/skinMaterial';
import { createSkirtMaterial, updateSkirtMaterial } from './materials/skirtMaterial';
import { applyStockingPreset, createStockingMaterial } from './materials/stockingShader';
import { paintSwatchPreview } from './materials/weaveTextures';
import { PleatedSkirtCloth } from './physics/pleatedSkirt';
import { StockingLeg, StockingSystem } from './physics/stockingMesh';

// DOM helper
const $ = <T extends HTMLElement>(sel: string) => document.querySelector<T>(sel)!;

const stage = $<HTMLDivElement>('#app');
const canvas = $<HTMLCanvasElement>('#scene');
const grabHint = $<HTMLDivElement>('#grabHint');
const toastEl = $<HTMLDivElement>('#toast');

// Renderer setup
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  alpha: true,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;

// Scene & Camera (telephoto studio framing from midriff to mid-calf)
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(
  33,
  window.innerWidth / window.innerHeight,
  0.08,
  20,
);


const BASE_CAM_DIST = 1.99;
let unlocked = false, reveal = 0;
const quiz = $<HTMLDialogElement>('#quiz');
const unlock = $<HTMLButtonElement>('#unlock');

let camAngle = 0.08;
let goalAngle = 0.08;
let camPitch = 0.04;
let goalPitch = 0.04;
let zoomFactor = 1.0;
let goalZoom = 1.0;

function updateCameraTransform(): void {
  const dist = THREE.MathUtils.lerp(camera.aspect < .65 ? 2.14 : BASE_CAM_DIST, Math.max(3.24, 1.54 / camera.aspect), THREE.MathUtils.smoothstep(reveal,0,1)) / zoomFactor;
  // Slightly focus toward thigh/hem when zooming in to inspect weave
  const zoom = (zoomFactor - 1) / 1.8;
  const targetY = THREE.MathUtils.lerp(THREE.MathUtils.lerp(camera.aspect < .65 ? .482 : .509, .60, zoom),
    THREE.MathUtils.lerp(.83, 1.4, zoom), reveal);
  const cosP = Math.cos(camPitch);
  camera.position.set(
    Math.sin(camAngle) * cosP * dist,
    targetY + Math.sin(camPitch) * dist,
    Math.cos(camAngle) * cosP * dist,
  );
  camera.lookAt(0, targetY, 0);
}
updateCameraTransform();

// Studio Lighting (Cool-neutral key + warm fill + rim + toggleable side raking light)
const hemiLight = new THREE.HemisphereLight(0xdce8ee, 0x2a3b42, 0.92);
scene.add(hemiLight);

const keyLight = new THREE.DirectionalLight(0xf6f9fc, 1.85);
keyLight.position.set(0.72, 1.05, 2.5);
scene.add(keyLight);

// Only a fraction of the studio illumination is occluded by the cloth.
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.VSMShadowMap;
const softbox = new THREE.DirectionalLight(0xfff3e8, 0.68);
softbox.position.set(0.2, 3, 1.6);
softbox.target.position.set(0, 0.7, 0);
softbox.castShadow = true;
Object.assign(softbox.shadow.camera, {
  left: -0.65, right: 0.65, top: 0.65, bottom: -0.65, near: 1, far: 5,
});
softbox.shadow.camera.updateProjectionMatrix();
softbox.shadow.mapSize.set(256, 256);
softbox.shadow.radius = 10;
softbox.shadow.blurSamples = 12;
scene.add(softbox, softbox.target);

const fillLight = new THREE.DirectionalLight(0xffe3d4, 0.83);
fillLight.position.set(-1.6, 0.9, 1.2);
scene.add(fillLight);

const rimLight = new THREE.DirectionalLight(0xc2dce6, 0.95);
rimLight.position.set(-1.3, 1.4, -1.8);
scene.add(rimLight);

const sideLight = new THREE.DirectionalLight(0xfff5e4, 0.0);
sideLight.position.set(2.4, 0.6, 0.45);
scene.add(sideLight);

// Subject root group (subtle breathing & pull sway)
const subjectGroup = new THREE.Group();
scene.add(subjectGroup);

// Active presets
let activeStocking: StockingPreset = STOCKING_PRESETS[0];
let activeSkirt: SkirtPreset = SKIRT_PRESETS[0];

// Build Skin Mannequin (Blender Studio CC0 GLB)
const skinMat = createSkinMaterial();
const torsoSkin = createSkinMaterial();
const shirtLine = new THREE.Plane(new THREE.Vector3(0,-1,0),2);
renderer.localClippingEnabled = true;
torsoSkin.clippingPlanes = [shirtLine];
const loader = new GLTFLoader();
loader.load(
  `${import.meta.env.BASE_URL}models/mannequin.glb`,
  (gltf) => {
    const root = gltf.scene;
    root.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const m = child as THREE.Mesh;
        poseLegs(m.geometry);
        m.material = torsoSkin;
        m.receiveShadow = true;
        m.renderOrder = 1;
      }
    });
    subjectGroup.add(root);
  },
  undefined,
  (err) => {
    console.error('Không thể tải mô hình ma nơ canh:', err);
    showToast('Không thể tải mô hình 3D ma nơ canh.');
  },
);

// Build Stockings & Pleated Skirt
const { material: stockingMat, uniforms: stockingUniforms } = createStockingMaterial(activeStocking);
const stockings = new StockingSystem(stockingMat);
subjectGroup.add(stockings.legs[0].mesh, stockings.legs[1].mesh);

const skirtMat = createSkirtMaterial(activeSkirt);
const skirt = new PleatedSkirtCloth(skirtMat);
subjectGroup.add(skirt.mesh);

unlock.hidden = !import.meta.env.HAS_PORTRAIT;
const wardrobe = outfit(subjectGroup,skinMat,stockingMat);
let upperBody: THREE.Group | undefined;
let hasPortrait = false;
function switchView(full:boolean) {
  unlocked = full;
  goalZoom = 1;
  goalPitch = .04;
  goalAngle = .08;
  syncZoomUI();
  dismissHint();
  unlock.textContent = full ? 'Về chế độ vải' : 'Unlock all body';
}
unlock.onclick = () => {
  if (unlocked) return switchView(false);
  quiz.querySelector('p')!.textContent = 'Chọn đáp án để mở khóa.';
  quiz.showModal();
};
quiz.querySelectorAll<HTMLButtonElement>('.answers button').forEach(button => {
  button.onclick = async () => {
    const status = quiz.querySelector('p')!;
    if (button.textContent !== '2') {
      status.textContent = 'Suýt đúng rồi! Thử lại nhé.';
      return;
    }
    button.disabled = true;
    status.textContent = 'Đang chuẩn bị…';
    try {
      upperBody = await wardrobe;
      if (!hasPortrait) {
        await portrait(upperBody);
        hasPortrait = true;
      }
      if (quiz.open) {
        quiz.close();
        switchView(true);
        if (window.AudioContext) {
          const ctx = new AudioContext();
          const gain = ctx.createGain();
          gain.connect(ctx.destination);
          gain.gain.setValueAtTime(.035,ctx.currentTime);
          gain.gain.exponentialRampToValueAtTime(.0001,ctx.currentTime+.65);
          const tone = ctx.createOscillator();
          tone.frequency.setValueAtTime(523,ctx.currentTime);
          tone.frequency.setValueAtTime(784,ctx.currentTime+.14);
          tone.connect(gain);
          tone.onended = () => { void ctx.close(); };
          tone.start();
          tone.stop(ctx.currentTime+.68);
        }
      }
    } catch (e) {
      console.error(e);
      status.textContent = 'Chưa tải được mô hình. Vui lòng thử lại.';
    } finally { button.disabled = false; }
  };
});

// Toast helper
let toastTimer = 0;
function showToast(msg: string): void {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toastEl.classList.remove('show'), 2400);
}

// =========================================================================
// Pointer Interaction: Grab Fabric (Stocking or Skirt) OR Orbit Camera
// =========================================================================
const raycaster = new THREE.Raycaster();
const pointerNDC = new THREE.Vector2();
const dragPlane = new THREE.Plane();
const dragHit = new THREE.Vector3();

type ActiveGrab =
  | {
      kind: 'stocking';
      leg: StockingLeg;
      anchorLocal: THREE.Vector3;
      targetLocal: THREE.Vector3;
    }
  | {
      kind: 'skirt';
      anchorIdx: number;
      targetLocal: THREE.Vector3;
    };

let activeGrab: ActiveGrab | null = null;
let isOrbiting = false;
let lastPointerX = 0;
let lastPointerY = 0;
let hintDismissed = false;
let bodySway = 0;
let bodySwayVel = 0;

function dismissHint(): void {
  if (hintDismissed) return;
  hintDismissed = true;
  grabHint.classList.add('gone');
}

function setPointerNDC(clientX: number, clientY: number): void {
  const rect = canvas.getBoundingClientRect();
  pointerNDC.x = ((clientX - rect.left) / rect.width) * 2 - 1;
  pointerNDC.y = -((clientY - rect.top) / rect.height) * 2 + 1;
}

canvas.addEventListener('pointerdown', (e) => {
  if (e.button !== 0 && e.pointerType === 'mouse') return;
  canvas.setPointerCapture(e.pointerId);
  lastPointerX = e.clientX;
  lastPointerY = e.clientY;
  setPointerNDC(e.clientX, e.clientY);

  raycaster.setFromCamera(pointerNDC, camera);
  const hits = raycaster.intersectObjects(
    [skirt.mesh, stockings.legs[0].mesh, stockings.legs[1].mesh],
    false,
  );

  if (hits.length > 0) {
    dismissHint();
    const hit = hits[0];
    const localPoint = subjectGroup.worldToLocal(hit.point.clone());
    const camDir = new THREE.Vector3();
    camera.getWorldDirection(camDir);
    dragPlane.setFromNormalAndCoplanarPoint(camDir.negate(), hit.point);

    if (hit.object === skirt.mesh) {
      const anchorIdx = skirt.findClosestVertex(localPoint);
      activeGrab = {
        kind: 'skirt',
        anchorIdx,
        targetLocal: localPoint.clone(),
      };
    } else {
      const leg = hit.object === stockings.legs[0].mesh ? stockings.legs[0] : stockings.legs[1];
      activeGrab = {
        kind: 'stocking',
        leg,
        anchorLocal: localPoint.clone(),
        targetLocal: localPoint.clone(),
      };
    }
    canvas.classList.add('dragging');
  } else {
    isOrbiting = true;
    canvas.classList.add('dragging');
  }
});

canvas.addEventListener('pointermove', (e) => {
  if (activeGrab) {
    setPointerNDC(e.clientX, e.clientY);
    raycaster.setFromCamera(pointerNDC, camera);
    if (raycaster.ray.intersectPlane(dragPlane, dragHit)) {
      const localTarget = subjectGroup.worldToLocal(dragHit.clone());
      activeGrab.targetLocal.copy(localTarget);
      // Subtle body recoil toward horizontal pull
      const dx =
        activeGrab.kind === 'stocking'
          ? localTarget.x - activeGrab.anchorLocal.x
          : localTarget.x;
      bodySwayVel += THREE.MathUtils.clamp(dx * 0.45, -0.06, 0.06);
    }
  } else if (isOrbiting) {
    const dx = e.clientX - lastPointerX;
    const dy = e.clientY - lastPointerY;
    lastPointerX = e.clientX;
    lastPointerY = e.clientY;
    goalAngle -= dx * 0.0075;
    goalPitch = THREE.MathUtils.clamp(goalPitch + dy * 0.005, -0.35, 0.42);
  }
});

function releasePointer(e: PointerEvent): void {
  if (canvas.hasPointerCapture(e.pointerId)) {
    canvas.releasePointerCapture(e.pointerId);
  }
  activeGrab = null;
  isOrbiting = false;
  canvas.classList.remove('dragging');
}

canvas.addEventListener('pointerup', releasePointer);
canvas.addEventListener('pointercancel', releasePointer);

canvas.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    goalZoom = THREE.MathUtils.clamp(goalZoom - e.deltaY * 0.0012, 1.0, 2.8);
    syncZoomUI();
  },
  { passive: false },
);

// =========================================================================
// UI Controls & Vietnamese Material Panel
// =========================================================================
const activeSwatchMini = $<HTMLCanvasElement>('#activeSwatchMini');
const activeMaterialLabel = $<HTMLElement>('#activeMaterialLabel');
const materialDialog = $<HTMLDialogElement>('#materialDialog');
const guideDialog = $<HTMLDialogElement>('#guideDialog');
const materialsBtn = $<HTMLButtonElement>('#materialsBtn');
const inspectBtn = $<HTMLButtonElement>('#inspectBtn');
const inspectPanel = $<HTMLElement>('#inspectPanel');
const exploreToggle = $<HTMLButtonElement>('#exploreToggle');
const exploreActions = $<HTMLDivElement>('#exploreActions');
const undoTearBtn = $<HTMLButtonElement>('#undoTearBtn');
const repairBtn = $<HTMLButtonElement>('#repairBtn');

const tabStockings = $<HTMLButtonElement>('#tabStockings');
const tabSkirt = $<HTMLButtonElement>('#tabSkirt');
const paneStockings = $<HTMLElement>('#paneStockings');
const paneSkirt = $<HTMLElement>('#paneSkirt');

const stockingSwatchesEl = $<HTMLDivElement>('#stockingSwatches');
const skirtSwatchesEl = $<HTMLDivElement>('#skirtSwatches');

const denierSlider = $<HTMLInputElement>('#denierSlider');
const denierOut = $<HTMLOutputElement>('#denierOut');
const elasticitySlider = $<HTMLInputElement>('#elasticitySlider');
const elasticityOut = $<HTMLOutputElement>('#elasticityOut');

const skirtWeightSlider = $<HTMLInputElement>('#skirtWeightSlider');
const skirtWeightOut = $<HTMLOutputElement>('#skirtWeightOut');
const pleatStiffSlider = $<HTMLInputElement>('#pleatStiffSlider');
const pleatStiffOut = $<HTMLOutputElement>('#pleatStiffOut');

const zoomSlider = $<HTMLInputElement>('#zoomSlider');
const zoomValue = $<HTMLOutputElement>('#zoomValue');
const sideLightToggle = $<HTMLInputElement>('#sideLightToggle');
const stillAirToggle = $<HTMLInputElement>('#stillAirToggle');

const tensionPercent = $<HTMLOutputElement>('#tensionPercent');
const tensionMeter = $<HTMLDivElement>('#tensionMeter');
const tensionCondition = $<HTMLParagraphElement>('#tensionCondition');

// Create 12 tension meter bars
const meterBars: HTMLElement[] = [];
for (let i = 0; i < 12; i++) {
  const bar = document.createElement('i');
  tensionMeter.appendChild(bar);
  meterBars.push(bar);
}

function updateActivePill(): void {
  const denier = Math.round(stockingUniforms.uDenier.value);
  activeMaterialLabel.textContent = `${activeStocking.name} · ${denier} D`;
  paintSwatchPreview(activeSwatchMini, activeStocking.pattern, activeStocking.color);
}

function syncTearButtons(): void {
  const torn = stockings.hasTears;
  undoTearBtn.hidden = !torn;
  repairBtn.hidden = !torn;
}

function renderSwatchButtons(): void {
  stockingSwatchesEl.innerHTML = '';
  for (const preset of STOCKING_PRESETS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'swatch';
    btn.setAttribute('aria-pressed', String(preset.id === activeStocking.id));

    const c = document.createElement('canvas');
    c.width = 160;
    c.height = 64;
    paintSwatchPreview(c, preset.pattern, preset.color);

    const check = document.createElement('span');
    check.className = 'swatch-check';
    check.innerHTML = '<svg viewBox="0 0 24 24"><path d="M5 13l4 4L19 7" /></svg>';

    const label = document.createElement('span');
    label.textContent = preset.name;

    btn.append(c, check, label);
    btn.addEventListener('click', () => {
      activeStocking = preset;
      applyStockingPreset(stockingUniforms, preset);
      stockingUniforms.uDenier.value = preset.defaultDenier;
      stockings.elasticity = preset.defaultElasticity / 100;

      denierSlider.value = String(preset.defaultDenier);
      denierOut.textContent = `${preset.defaultDenier} D`;
      elasticitySlider.value = String(preset.defaultElasticity);
      elasticityOut.textContent = `${preset.defaultElasticity}%`;

      updateActivePill();
      renderSwatchButtons();
    });
    stockingSwatchesEl.appendChild(btn);
  }

  skirtSwatchesEl.innerHTML = '';
  for (const preset of SKIRT_PRESETS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'swatch';
    btn.setAttribute('aria-pressed', String(preset.id === activeSkirt.id));

    const c = document.createElement('canvas');
    c.width = 160;
    c.height = 64;
    paintSwatchPreview(c, preset.pattern, preset.color, preset.accentColor);

    const check = document.createElement('span');
    check.className = 'swatch-check';
    check.innerHTML = '<svg viewBox="0 0 24 24"><path d="M5 13l4 4L19 7" /></svg>';

    const label = document.createElement('span');
    label.textContent = preset.name;

    btn.append(c, check, label);
    btn.addEventListener('click', () => {
      activeSkirt = preset;
      updateSkirtMaterial(skirtMat, preset);
      skirt.weightGsm = preset.defaultWeight;
      skirt.pleatStiffness = preset.defaultStiffness / 100;

      skirtWeightSlider.value = String(preset.defaultWeight);
      skirtWeightOut.textContent = `${preset.defaultWeight} gsm`;
      pleatStiffSlider.value = String(preset.defaultStiffness);
      pleatStiffOut.textContent = `${preset.defaultStiffness}%`;

      renderSwatchButtons();
    });
    skirtSwatchesEl.appendChild(btn);
  }
}

renderSwatchButtons();
updateActivePill();

// Tab switching
function setActiveTab(tab: 'stockings' | 'skirt'): void {
  const isStockings = tab === 'stockings';
  tabStockings.setAttribute('aria-selected', String(isStockings));
  tabSkirt.setAttribute('aria-selected', String(!isStockings));
  paneStockings.hidden = !isStockings;
  paneSkirt.hidden = isStockings;
}
tabStockings.addEventListener('click', () => setActiveTab('stockings'));
tabSkirt.addEventListener('click', () => setActiveTab('skirt'));

// Sliders
denierSlider.addEventListener('input', () => {
  const val = Number(denierSlider.value);
  stockingUniforms.uDenier.value = val;
  denierOut.textContent = `${val} D`;
  updateActivePill();
});

elasticitySlider.addEventListener('input', () => {
  const val = Number(elasticitySlider.value);
  stockings.elasticity = val / 100;
  elasticityOut.textContent = `${val}%`;
});

skirtWeightSlider.addEventListener('input', () => {
  const val = Number(skirtWeightSlider.value);
  skirt.weightGsm = val;
  skirtWeightOut.textContent = `${val} gsm`;
});

pleatStiffSlider.addEventListener('input', () => {
  const val = Number(pleatStiffSlider.value);
  skirt.pleatStiffness = val / 100;
  pleatStiffOut.textContent = `${val}%`;
});

// Dialogs & Panels
materialsBtn.addEventListener('click', () => {
  if (materialDialog.open) {
    materialDialog.close();
  } else {
    setInspectOpen(false);
    materialDialog.showModal();
    materialsBtn.setAttribute('aria-expanded', 'true');
  }
});
materialDialog.addEventListener('close', () => {
  materialsBtn.setAttribute('aria-expanded', 'false');
});
materialDialog.addEventListener('click', (e) => {
  if (e.target === materialDialog) materialDialog.close();
});
$('#closeMaterialBtn').addEventListener('click', () => materialDialog.close());

$('#guideBtn').addEventListener('click', () => {
  setExploreOpen(false);
  guideDialog.showModal();
});
$('#closeGuideBtn').addEventListener('click', () => guideDialog.close());
guideDialog.addEventListener('click', (e) => {
  if (e.target === guideDialog) guideDialog.close();
});

function setInspectOpen(open: boolean): void {
  inspectPanel.hidden = !open;
  inspectBtn.setAttribute('aria-expanded', String(open));
}
inspectBtn.addEventListener('click', () => {
  setInspectOpen(inspectPanel.hidden);
});

function syncZoomUI(): void {
  zoomSlider.value = goalZoom.toFixed(2);
  zoomValue.textContent = `${goalZoom.toFixed(1)}×`;
}
zoomSlider.addEventListener('input', () => {
  goalZoom = Number(zoomSlider.value);
  zoomValue.textContent = `${goalZoom.toFixed(1)}×`;
});
$('#resetZoomBtn').addEventListener('click', () => {
  goalZoom = 1.0;
  syncZoomUI();
});

sideLightToggle.addEventListener('change', () => {
  const on = sideLightToggle.checked;
  stockingUniforms.uSideLight.value = on ? 1 : 0;
  sideLight.intensity = on ? 2.1 : 0;
  skirtMat.normalScale.set(on ? 0.95 : 0.45, on ? 0.95 : 0.45);
});

// Explore Menu
function setExploreOpen(open: boolean): void {
  exploreActions.hidden = !open;
  exploreToggle.setAttribute('aria-expanded', String(open));
}
exploreToggle.addEventListener('click', () => setExploreOpen(exploreActions.hidden));

$('#resetViewBtn').addEventListener('click', () => {
  goalAngle = 0.08;
  goalPitch = 0.04;
  goalZoom = 1.0;
  syncZoomUI();
  setExploreOpen(false);
  showToast('Đã đặt lại góc nhìn mặc định');
});

// Immersive Mode
function setImmersive(enabled: boolean): void {
  if (enabled) {
    if (materialDialog.open) materialDialog.close();
    setInspectOpen(false);
    setExploreOpen(false);
  }
  stage.classList.toggle('immersive', enabled);
}
$('#immersiveBtn').addEventListener('click', () => setImmersive(true));
$('#exitImmersiveBtn').addEventListener('click', () => setImmersive(false));

// Fullscreen
$('#fullscreenBtn').addEventListener('click', async () => {
  try {
    if (document.fullscreenElement) {
      await document.exitFullscreen();
    } else {
      await stage.requestFullscreen();
    }
  } catch {
    showToast('Trình duyệt không hỗ trợ chế độ toàn màn hình.');
  }
});

// Undo Tear & Repair All
undoTearBtn.addEventListener('click', () => {
  if (stockings.undoLastTear()) {
    syncTearButtons();
    showToast('Đã hoàn tác vết rách gần nhất');
  }
});

repairBtn.addEventListener('click', () => {
  stockings.repairAll();
  skirt.reset();
  syncTearButtons();
  showToast('Đã khâu lại toàn bộ bề mặt vải');
});

// Keyboard shortcuts
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (stage.classList.contains('immersive')) setImmersive(false);
    else if (!inspectPanel.hidden) setInspectOpen(false);
    else if (!exploreActions.hidden) setExploreOpen(false);
  } else if (e.key.toLowerCase() === 'r' && !materialDialog.open && !guideDialog.open) {
    goalAngle = 0.08;
    goalPitch = 0.04;
    goalZoom = 1.0;
    syncZoomUI();
  }
});

// Resize
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// =========================================================================
// Main Fixed-Timestep Simulation & Render Loop
// =========================================================================
const FIXED_DT = 1 / 90;
let accumulator = 0;
let lastTime = performance.now();
let elapsed = 0;

const hintWorldPos = new THREE.Vector3(0.095, 0.56, 0.075);
const hintProjected = new THREE.Vector3();

function updateTensionDisplay(t: number): void {
  const pct = Math.round(THREE.MathUtils.clamp(t, 0, 1) * 100);
  tensionPercent.textContent = `${pct}%`;

  const litCount = Math.round((pct / 100) * meterBars.length);
  for (let i = 0; i < meterBars.length; i++) {
    const bar = meterBars[i];
    bar.className = '';
    if (i < litCount) {
      if (i >= 9) bar.className = 'hot';
      else if (i >= 6) bar.className = 'warn';
      else bar.className = 'on';
    }
  }

  if (stockings.hasTears && pct < 15) {
    tensionCondition.textContent = 'Có vết rách — bấm "Khâu lại vải" để phục hồi';
  } else if (pct >= 85) {
    tensionCondition.textContent = 'Sức căng tới hạn — sắp rách sợi!';
  } else if (pct >= 45) {
    tensionCondition.textContent = 'Đang kéo giãn rõ rệt';
  } else if (pct > 5) {
    tensionCondition.textContent = 'Độ căng nhẹ, đàn hồi ổn định';
  } else {
    tensionCondition.textContent = 'Vải nguyên vẹn';
  }
}

function animate(now: number): void {
  requestAnimationFrame(animate);
  if (document.hidden) {
    lastTime = now;
    return;
  }

  const dt = Math.min((now - lastTime) / 1000, 0.05);
  lastTime = now;
  elapsed += dt;

  const speed = matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : dt / 2.4;
  reveal = THREE.MathUtils.clamp(reveal + (unlocked ? speed : -speed), 0, 1);
  if (upperBody) upperBody.visible = reveal > 0;
  shirtLine.constant = reveal > 0 ? .988 : 2;
  // Smooth camera damping
  const camSmooth = 1 - Math.exp(-dt * (isOrbiting ? 22 : 11));
  camAngle += (goalAngle - camAngle) * camSmooth;
  camPitch += (goalPitch - camPitch) * camSmooth;
  zoomFactor += (goalZoom - zoomFactor) * (1 - Math.exp(-dt * 12));
  updateCameraTransform();

  // Fixed-timestep physics
  accumulator += dt;
  const windStrength = stillAirToggle.checked ? 0 : 1;
  let peakTension = 0;

  while (accumulator >= FIXED_DT) {
    const tStock = stockings.step(
      FIXED_DT,
      activeGrab?.kind === 'stocking' ? activeGrab : null,
      () => {
        syncTearButtons();
        showToast('Sợi vải vượt ngưỡng chịu lực — đã tạo vết rách!');
      },
    );
    const tSkirt = skirt.step(
      FIXED_DT,
      elapsed - accumulator,
      windStrength,
      activeGrab?.kind === 'skirt' ? activeGrab : null,
    );
    peakTension = Math.max(tStock, tSkirt);

    // Subtle body sway spring
    bodySwayVel += (-bodySway * 26 - bodySwayVel * 7.5) * FIXED_DT;
    bodySway = THREE.MathUtils.clamp(bodySway + bodySwayVel * FIXED_DT, -0.04, 0.04);

    accumulator -= FIXED_DT;
  }

  skirt.flush();

  // Apply gentle living micro-sway
  subjectGroup.rotation.z = bodySway + Math.sin(elapsed * 0.8) * 0.0025;
  subjectGroup.updateMatrixWorld(true);

  // Update shader sheen breathing phase
  stockingUniforms.uLightPhase.value = (elapsed * 0.7) % (Math.PI * 2);

  // Position floating grab hint on the right thigh until dismissed
  if (!hintDismissed) {
    hintWorldPos.set(window.innerWidth < 560 ? -.065 : .084, .56, window.innerWidth < 560 ? .065 : .13);
    hintProjected.copy(hintWorldPos).applyMatrix4(subjectGroup.matrixWorld).project(camera);
    const hx = (hintProjected.x * 0.5 + 0.5) * window.innerWidth;
    const hy = (-hintProjected.y * 0.5 + 0.5) * window.innerHeight;
    grabHint.style.left = `${hx}px`;
    grabHint.style.top = `${hy}px`;
  }

  updateTensionDisplay(Math.max(peakTension, stockings.currentTension, skirt.currentTension));

  renderer.render(scene, camera);
}

requestAnimationFrame(animate);
