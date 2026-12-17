import * as THREE from 'three';

export type WeavePattern = 'knit' | 'mesh' | 'lace' | 'twill' | 'tartan' | 'linen' | 'satin';

export interface WeaveTextureSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  alphaMap?: THREE.CanvasTexture;
}

const textureCache = new Map<string, WeaveTextureSet>();

function createNormalFromHeight(heightCanvas: HTMLCanvasElement, strength = 2.2): THREE.CanvasTexture {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const srcCtx = heightCanvas.getContext('2d')!;
  const src = srcCtx.getImageData(0, 0, w, h).data;

  const outCanvas = document.createElement('canvas');
  outCanvas.width = w;
  outCanvas.height = h;
  const outCtx = outCanvas.getContext('2d')!;
  const outImg = outCtx.createImageData(w, h);
  const dst = outImg.data;

  const sample = (x: number, y: number) => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return src[(wy * w + wx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dz = 1.0;
      const invLen = 1 / Math.hypot(dx, dy, dz);

      const idx = (y * w + x) * 4;
      dst[idx] = Math.round(((-dx * invLen) * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round(((-dy * invLen) * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round(((dz * invLen) * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }
  outCtx.putImageData(outImg, 0, 0);

  const tex = new THREE.CanvasTexture(outCanvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

export function getWeaveTextures(
  pattern: WeavePattern,
  baseHex: string,
  accentHex = '#ebe7dc',
  repeatX = 12,
  repeatY = 12,
): WeaveTextureSet {
  const key = `${pattern}_${baseHex}_${accentHex}_${repeatX}_${repeatY}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const size = 256;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d')!;

  const heightCanvas = document.createElement('canvas');
  heightCanvas.width = size;
  heightCanvas.height = size;
  const hctx = heightCanvas.getContext('2d')!;

  let alphaCanvas: HTMLCanvasElement | null = null;

  const baseColor = new THREE.Color(baseHex);
  const accentColor = new THREE.Color(accentHex);

  const rgbStr = (c: THREE.Color, mul = 1, alpha = 1) => {
    const r = Math.min(255, Math.max(0, Math.round(c.r * 255 * mul)));
    const g = Math.min(255, Math.max(0, Math.round(c.g * 255 * mul)));
    const b = Math.min(255, Math.max(0, Math.round(c.b * 255 * mul)));
    return `rgba(${r},${g},${b},${alpha})`;
  };

  if (pattern === 'knit') {
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, size, size);
    hctx.fillStyle = '#707070';
    hctx.fillRect(0, 0, size, size);

    const cols = 16;
    const rows = 20;
    const cw = size / cols;
    const rh = size / rows;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = c * cw;
        const y = r * rh;
        const shade = 0.94 + ((r * 7 + c * 13) % 5) * 0.025;

        // Subtle V-shaped interlock knit loop
        ctx.strokeStyle = rgbStr(baseColor, shade * 1.15, 0.55);
        ctx.lineWidth = cw * 0.24;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x + cw * 0.2, y + rh * 0.15);
        ctx.lineTo(x + cw * 0.5, y + rh * 0.85);
        ctx.lineTo(x + cw * 0.8, y + rh * 0.15);
        ctx.stroke();

        hctx.strokeStyle = '#d8d8d8';
        hctx.lineWidth = cw * 0.26;
        hctx.lineCap = 'round';
        hctx.beginPath();
        hctx.moveTo(x + cw * 0.2, y + rh * 0.15);
        hctx.lineTo(x + cw * 0.5, y + rh * 0.85);
        hctx.lineTo(x + cw * 0.8, y + rh * 0.15);
        hctx.stroke();
      }
    }
  } else if (pattern === 'mesh') {
    alphaCanvas = document.createElement('canvas');
    alphaCanvas.width = size;
    alphaCanvas.height = size;
    const actx = alphaCanvas.getContext('2d')!;

    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, size, size);
    hctx.fillStyle = '#202020';
    hctx.fillRect(0, 0, size, size);
    actx.fillStyle = '#181818'; // faint sheer base inside holes
    actx.fillRect(0, 0, size, size);

    const step = 32;
    const drawGrid = (target: CanvasRenderingContext2D, stroke: string, width: number) => {
      target.strokeStyle = stroke;
      target.lineWidth = width;
      for (let i = -size; i <= size * 2; i += step) {
        target.beginPath();
        target.moveTo(i, 0);
        target.lineTo(i + size, size);
        target.stroke();

        target.beginPath();
        target.moveTo(i + size, 0);
        target.lineTo(i, size);
        target.stroke();
      }
    };

    drawGrid(ctx, rgbStr(baseColor, 1.05, 1), 3.6);
    drawGrid(hctx, '#ededed', 4.2);
    drawGrid(actx, '#ffffff', 4.0);

    // Tiny knots at intersections
    for (let y = 0; y <= size; y += step / 2) {
      for (let x = 0; x <= size; x += step / 2) {
        if ((Math.round(x / (step / 2)) + Math.round(y / (step / 2))) % 2 === 0) {
          hctx.fillStyle = '#ffffff';
          hctx.beginPath();
          hctx.arc(x, y, 3.0, 0, Math.PI * 2);
          hctx.fill();
          actx.fillStyle = '#ffffff';
          actx.beginPath();
          actx.arc(x, y, 2.8, 0, Math.PI * 2);
          actx.fill();
        }
      }
    }
  } else if (pattern === 'lace') {
    alphaCanvas = document.createElement('canvas');
    alphaCanvas.width = size;
    alphaCanvas.height = size;
    const actx = alphaCanvas.getContext('2d')!;

    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, size, size);
    hctx.fillStyle = '#303030';
    hctx.fillRect(0, 0, size, size);
    actx.fillStyle = '#2c2c2c';
    actx.fillRect(0, 0, size, size);

    // Fine background tulle
    const tulleStep = 16;
    const drawTulle = (t: CanvasRenderingContext2D, stroke: string, w: number) => {
      t.strokeStyle = stroke;
      t.lineWidth = w;
      for (let i = -size; i <= size * 2; i += tulleStep) {
        t.beginPath();
        t.moveTo(i, 0);
        t.lineTo(i + size, size);
        t.stroke();
        t.beginPath();
        t.moveTo(i + size, 0);
        t.lineTo(i, size);
        t.stroke();
      }
    };
    drawTulle(hctx, '#707070', 1.2);
    drawTulle(actx, '#787878', 1.3);

    // Floral jacquard medallions (tiled 2x2)
    const centers = [
      [size * 0.25, size * 0.25],
      [size * 0.75, size * 0.75],
      [size * 0.75, size * 0.25],
      [size * 0.25, size * 0.75],
    ];
    for (let ci = 0; ci < centers.length; ci++) {
      const [cx, cy] = centers[ci];
      const large = ci < 2;
      const petals = large ? 8 : 6;
      const rad = large ? 38 : 22;

      for (const [target, fill, stroke] of [
        [ctx, rgbStr(baseColor, 1.06, 1), rgbStr(baseColor, 0.9, 1)],
        [hctx, '#e8e8e8', '#ffffff'],
        [actx, '#f2f2f2', '#ffffff'],
      ] as const) {
        target.fillStyle = fill;
        target.strokeStyle = stroke;
        target.lineWidth = 2.2;
        for (let p = 0; p < petals; p++) {
          const a = (p / petals) * Math.PI * 2;
          const px = cx + Math.cos(a) * rad * 0.56;
          const py = cy + Math.sin(a) * rad * 0.56;
          target.beginPath();
          target.ellipse(px, py, rad * 0.36, rad * 0.19, a, 0, Math.PI * 2);
          target.fill();
          target.stroke();
        }
        target.beginPath();
        target.arc(cx, cy, rad * 0.22, 0, Math.PI * 2);
        target.fill();
      }
    }
  } else if (pattern === 'twill') {
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, size, size);
    hctx.fillStyle = '#7c7c7c';
    hctx.fillRect(0, 0, size, size);

    // Diagonal twill ribs + subtle heather wool speckle
    for (let i = -size; i < size * 2; i += 6) {
      ctx.strokeStyle = rgbStr(baseColor, 1.18, 0.36);
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + size, size);
      ctx.stroke();

      hctx.strokeStyle = '#bcbcbc';
      hctx.lineWidth = 2.2;
      hctx.beginPath();
      hctx.moveTo(i, 0);
      hctx.lineTo(i + size, size);
      hctx.stroke();
    }
    // Subtle organic fiber grain
    for (let i = 0; i < 900; i++) {
      const x = (i * 73) % size;
      const y = (i * 137) % size;
      const bright = i % 2 === 0 ? 1.28 : 0.78;
      ctx.fillStyle = rgbStr(baseColor, bright, 0.18);
      ctx.fillRect(x, y, 2, 1);
    }
  } else if (pattern === 'tartan') {
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, size, size);
    hctx.fillStyle = '#808080';
    hctx.fillRect(0, 0, size, size);

    const drawBand = (pos: number, w: number, col: string) => {
      ctx.fillStyle = col;
      ctx.fillRect(pos, 0, w, size);
      ctx.fillRect(0, pos, size, w);
    };
    drawBand(28, 36, 'rgba(18, 34, 29, 0.42)');
    drawBand(156, 36, 'rgba(18, 34, 29, 0.42)');
    drawBand(94, 8, rgbStr(accentColor, 0.95, 0.55));
    drawBand(110, 4, rgbStr(accentColor, 0.85, 0.4));
    drawBand(224, 6, 'rgba(176, 114, 72, 0.45)');

    for (let i = -size; i < size * 2; i += 5) {
      hctx.strokeStyle = '#b4b4b4';
      hctx.lineWidth = 1.6;
      hctx.beginPath();
      hctx.moveTo(i, 0);
      hctx.lineTo(i + size, size);
      hctx.stroke();
    }
  } else if (pattern === 'linen') {
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, size, size);
    hctx.fillStyle = '#787878';
    hctx.fillRect(0, 0, size, size);

    for (let y = 0; y < size; y += 4) {
      const v = 0.92 + ((y * 19) % 7) * 0.02;
      ctx.fillStyle = rgbStr(baseColor, v, 0.45);
      ctx.fillRect(0, y, size, 2);
      hctx.fillStyle = y % 8 === 0 ? '#c8c8c8' : '#9c9c9c';
      hctx.fillRect(0, y, size, 2);
    }
    for (let x = 0; x < size; x += 4) {
      const v = 0.94 + ((x * 23) % 7) * 0.02;
      ctx.fillStyle = rgbStr(baseColor, v, 0.42);
      ctx.fillRect(x, 0, 2, size);
      hctx.fillStyle = x % 8 === 0 ? '#bdbdbd' : '#8e8e8e';
      hctx.fillRect(x, 0, 2, size);
    }
  } else {
    // Satin
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, size, size);
    hctx.fillStyle = '#808080';
    hctx.fillRect(0, 0, size, size);
    for (let y = 0; y < size; y += 2) {
      hctx.fillStyle = y % 4 === 0 ? '#8c8c8c' : '#787878';
      hctx.fillRect(0, y, size, 1);
    }
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repeatX, repeatY);
  map.anisotropy = 8;

  const normalMap = createNormalFromHeight(heightCanvas, pattern === 'satin' ? 0.8 : 2.2);
  normalMap.repeat.set(repeatX, repeatY);

  let alphaMap: THREE.CanvasTexture | undefined;
  if (alphaCanvas) {
    alphaMap = new THREE.CanvasTexture(alphaCanvas);
    alphaMap.wrapS = THREE.RepeatWrapping;
    alphaMap.wrapT = THREE.RepeatWrapping;
    alphaMap.repeat.set(repeatX, repeatY);
    alphaMap.anisotropy = 8;
  }

  const set: WeaveTextureSet = { map, normalMap, alphaMap };
  textureCache.set(key, set);
  return set;
}

/**
 * Renders a crisp fabric preview swatch into a small UI canvas.
 */
export function paintSwatchPreview(
  canvas: HTMLCanvasElement,
  pattern: WeavePattern,
  baseHex: string,
  accentHex = '#ebe7dc',
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;

  const tex = getWeaveTextures(pattern, baseHex, accentHex, 1, 1);
  const srcCanvas = tex.map.image as HTMLCanvasElement;

  ctx.clearRect(0, 0, w, h);

  // If mesh or lace, paint subtle warm skin backdrop underneath so open weave shows clearly
  if (pattern === 'mesh' || pattern === 'lace') {
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#d8b69c');
    bg.addColorStop(1, '#ba9479');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    if (tex.alphaMap) {
      const tmp = document.createElement('canvas');
      tmp.width = w;
      tmp.height = h;
      const tctx = tmp.getContext('2d')!;
      tctx.drawImage(srcCanvas, 0, 0, w, h);
      const colData = tctx.getImageData(0, 0, w, h);
      tctx.clearRect(0, 0, w, h);
      tctx.drawImage(tex.alphaMap.image as HTMLCanvasElement, 0, 0, w, h);
      const alpData = tctx.getImageData(0, 0, w, h);
      for (let i = 0; i < colData.data.length; i += 4) {
        colData.data[i + 3] = alpData.data[i];
      }
      tctx.putImageData(colData, 0, 0);
      ctx.drawImage(tmp, 0, 0);
    }
  } else {
    ctx.drawImage(srcCanvas, 0, 0, w, h);
  }

  // Subtle fabric fold sheen overlay
  const sheen = ctx.createLinearGradient(0, 0, w, h);
  sheen.addColorStop(0, 'rgba(255,255,255,0.16)');
  sheen.addColorStop(0.45, 'rgba(255,255,255,0.0)');
  sheen.addColorStop(0.75, 'rgba(0,0,0,0.18)');
  sheen.addColorStop(1, 'rgba(255,255,255,0.08)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, w, h);
}
