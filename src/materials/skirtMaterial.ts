import * as THREE from 'three';
import { SkirtPreset } from './presets';
import { getWeaveTextures } from './weaveTextures';

/**
 * Generates a skirt albedo texture that tiles the fabric weave horizontally
 * and adds crisp twin hem stripes near the bottom (v ≈ 0.08–0.14) when configured.
 */
function createSkirtMap(preset: SkirtPreset): THREE.CanvasTexture {
  const base = getWeaveTextures(preset.pattern, preset.color, preset.accentColor, 1, 1);
  const src = base.map.image as HTMLCanvasElement;

  const w = 512;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Tile weave 4x4 across skirt texture
  const tiles = 4;
  const tw = w / tiles;
  const th = h / tiles;
  for (let y = 0; y < tiles; y++) {
    for (let x = 0; x < tiles; x++) {
      ctx.drawImage(src, x * tw, y * th, tw, th);
    }
  }

  // Darker waistband at top (v near 0 in canvas top -> uv.y = 1)
  ctx.fillStyle = 'rgba(10, 12, 16, 0.32)';
  ctx.fillRect(0, 0, w, 46);

  // Subtle top stitch line below waistband
  ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.fillRect(0, 46, w, 2);

  // Twin cream/accent hem stripes near bottom
  if (preset.stripeColor) {
    ctx.fillStyle = preset.stripeColor;
    ctx.globalAlpha = 0.9;
    ctx.fillRect(0, h - 54, w, 10);
    ctx.fillRect(0, h - 32, w, 10);
    ctx.globalAlpha = 1;
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(3, 1);
  tex.anisotropy = 8;
  return tex;
}

export function createSkirtMaterial(preset: SkirtPreset): THREE.MeshPhysicalMaterial {
  const texSet = getWeaveTextures(preset.pattern, preset.color, preset.accentColor, 12, 4);
  const map = createSkirtMap(preset);

  const mat = new THREE.MeshPhysicalMaterial({
    map,
    normalMap: texSet.normalMap,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughness: preset.roughness,
    metalness: 0.02,
    sheen: preset.sheen,
    sheenRoughness: 0.55,
    sheenColor: new THREE.Color(preset.accentColor),
    side: THREE.DoubleSide,
  });

  return mat;
}

export function updateSkirtMaterial(
  mat: THREE.MeshPhysicalMaterial,
  preset: SkirtPreset,
): void {
  const texSet = getWeaveTextures(preset.pattern, preset.color, preset.accentColor, 12, 4);
  const map = createSkirtMap(preset);

  mat.map?.dispose();
  mat.map = map;
  mat.normalMap = texSet.normalMap;
  mat.roughness = preset.roughness;
  mat.sheen = preset.sheen;
  mat.sheenColor = new THREE.Color(preset.accentColor);
  mat.needsUpdate = true;
}
