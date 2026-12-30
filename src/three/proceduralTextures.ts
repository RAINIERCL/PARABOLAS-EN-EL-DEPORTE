import * as THREE from 'three';

function finalizeColorTexture(
  canvas: HTMLCanvasElement,
  maxAnisotropy: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(16, maxAnisotropy || 1);
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

function finalizeDataTexture(
  canvas: HTMLCanvasElement,
  maxAnisotropy: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  // Linear NoColorSpace for bump/roughness/metalness maps
  tex.anisotropy = Math.min(16, maxAnisotropy || 1);
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

/**
 * Deterministic multi-scale organic grain bump texture for turf, sand, tartan rubber, and concrete.
 */
export function createGrainBumpTexture(
  maxAnisotropy: number,
  repeatX = 8,
  repeatY = 8,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(256, 256);
  let seed = 1337;
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      const idx = (y * 256 + x) * 4;
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const fine = (seed & 0x5f) - 48;
      const coarse =
        Math.sin(x * 0.14 + y * 0.09) * 16 + Math.cos(x * 0.08 - y * 0.17) * 14;
      const v = Math.max(0, Math.min(255, Math.round(128 + fine + coarse)));
      img.data[idx] = v;
      img.data[idx + 1] = v;
      img.data[idx + 2] = v;
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return finalizeDataTexture(canvas, maxAnisotropy, repeatX, repeatY);
}

/**
 * Realistic staggered maple hardwood plank bump texture for basketball court.
 */
export function createWoodGrainBumpTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#9c9c9c';
  ctx.fillRect(0, 0, 1024, 512);

  const plankH = 16;
  for (let row = 0; row < 512 / plankH; row++) {
    const y = row * plankH;
    // Subtle wood grain waves inside plank
    ctx.strokeStyle = 'rgba(130, 130, 130, 0.45)';
    ctx.lineWidth = 1.2;
    for (let g = 0; g < 3; g++) {
      ctx.beginPath();
      const base = y + 3 + g * 4;
      ctx.moveTo(0, base);
      for (let x = 0; x <= 1024; x += 64) {
        ctx.lineTo(x, base + Math.sin(x * 0.02 + row * 1.3 + g) * 1.8);
      }
      ctx.stroke();
    }

    // Horizontal plank seam
    ctx.strokeStyle = '#303030';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(1024, y);
    ctx.stroke();

    // Staggered vertical plank joints
    const offset = ((row * 73) % 160);
    for (let x = offset; x < 1024; x += 160) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y + plankH);
      ctx.stroke();
    }
  }
  return finalizeDataTexture(canvas, maxAnisotropy, 1, 1);
}

/**
 * Satin varnish roughness map for hardwood court (painted lines slightly glossier, plank joints rougher).
 */
export function createWoodRoughnessTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#484848'; // satin low-roughness base
  ctx.fillRect(0, 0, 512, 256);

  for (let row = 0; row < 32; row++) {
    const y = row * 8;
    const tone = 62 + ((row * 29) % 24);
    ctx.fillStyle = `rgb(${tone}, ${tone}, ${tone})`;
    ctx.fillRect(0, y, 512, 7);
    ctx.fillStyle = '#a8a8a8';
    ctx.fillRect(0, y + 7, 512, 1);
  }
  return finalizeDataTexture(canvas, maxAnisotropy, 2, 2);
}

/**
 * Procedural diamond-plate / perforated steel texture for FMX ramp deck.
 */
export function createDiamondPlateBumpTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#686868';
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = '#ebebeb';
  for (let y = 8; y < 256; y += 16) {
    for (let x = 8; x < 256; x += 16) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(((x + y) % 32 === 0 ? 1 : -1) * (Math.PI / 4));
      ctx.fillRect(-4.5, -1.6, 9, 3.2);
      ctx.restore();
    }
  }
  return finalizeDataTexture(canvas, maxAnisotropy, 4, 2);
}

/**
 * Seamless periodic water ripple bump map for aquatic diving pool.
 */
export function createWaterRippleBumpTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(512, 512);
  const twoPi = Math.PI * 2;
  for (let y = 0; y < 512; y++) {
    for (let x = 0; x < 512; x++) {
      const u = (x / 512) * twoPi;
      const v = (y / 512) * twoPi;
      const idx = (y * 512 + x) * 4;
      const w =
        Math.sin(u * 5 + v * 3) * 0.34 +
        Math.cos(u * 4 - v * 6) * 0.32 +
        Math.sin(u * 11 + v * 9) * 0.2 +
        Math.cos(u * 15 - v * 13) * 0.14;
      const val = Math.max(0, Math.min(255, Math.round(128 + w * 64)));
      img.data[idx] = val;
      img.data[idx + 1] = val;
      img.data[idx + 2] = val;
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return finalizeDataTexture(canvas, maxAnisotropy, 4, 3);
}

/**
 * Ceramic mosaic pool tile texture for underwater pool basin floor & walls.
 */
export function createPoolTileTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#0284c7';
  ctx.fillRect(0, 0, 512, 512);

  const step = 32;
  for (let y = 0; y < 512; y += step) {
    for (let x = 0; x < 512; x += step) {
      const hash = ((x * 37 + y * 91) % 24) - 12;
      const r = Math.max(4, Math.min(48, 12 + hash));
      const g = Math.max(115, Math.min(185, 148 + hash));
      const b = Math.max(195, Math.min(245, 224 + hash));
      ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
      ctx.fillRect(x + 1.5, y + 1.5, step - 3, step - 3);
    }
  }

  // Dark blue lane stripe across center
  ctx.fillStyle = '#0c4a6e';
  ctx.fillRect(0, 232, 512, 48);

  return finalizeColorTexture(canvas, maxAnisotropy, 6, 4);
}

/**
 * Carbon fiber weave bump texture for javelin & arrow shafts.
 */
export function createCarbonFiberBumpTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#606060';
  ctx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 8) {
    for (let x = 0; x < 128; x += 8) {
      ctx.fillStyle = (x + y) % 16 === 0 ? '#d4d4d4' : '#8a8a8a';
      ctx.fillRect(x, y, 6, 4);
    }
  }
  return finalizeDataTexture(canvas, maxAnisotropy, 6, 2);
}

/**
 * Staggered hexagonal golf ball dimple bump map.
 */
export function createGolfDimpleBumpTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#efefef';
  ctx.fillRect(0, 0, 512, 256);

  const dx = 18;
  const dy = 14;
  for (let row = 0; row * dy <= 256 + dy; row++) {
    const offset = (row % 2) * (dx * 0.5);
    for (let col = -1; col * dx <= 512 + dx; col++) {
      const cx = col * dx + offset;
      const cy = row * dy;
      const grad = ctx.createRadialGradient(cx, cy, 1, cx, cy, 6.4);
      grad.addColorStop(0, '#383838');
      grad.addColorStop(0.7, '#909090');
      grad.addColorStop(1, '#efefef');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, 6.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  return finalizeDataTexture(canvas, maxAnisotropy);
}

/**
 * Crisp painted 3D metric floor tape ruler texture (e.g. 0m .. maxX m).
 */
export function createMetricRulerTexture(
  maxAnisotropy: number,
  xMin: number,
  xMax: number,
  step: number,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = 'rgba(15, 23, 42, 0.86)';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 4;
  ctx.strokeRect(0, 4, canvas.width, canvas.height - 8);

  const span = Math.max(1, xMax - xMin);
  const minor = step >= 4 ? 1 : 0.5;
  ctx.font = 'bold 34px "IBM Plex Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  for (let x = Math.ceil(xMin / minor) * minor; x <= xMax; x += minor) {
    const px = ((x - xMin) / span) * canvas.width;
    const isMajor = Math.abs(x % step) < 0.01 || Math.abs(x) < 0.01;
    ctx.strokeStyle = isMajor ? '#f8fafc' : 'rgba(148, 163, 184, 0.55)';
    ctx.lineWidth = isMajor ? 4 : 2;
    ctx.beginPath();
    ctx.moveTo(px, 6);
    ctx.lineTo(px, isMajor ? 42 : 24);
    ctx.stroke();

    if (isMajor) {
      ctx.fillStyle = Math.abs(x) < 0.01 ? '#fde047' : '#f8fafc';
      ctx.fillText(`${Number(x.toFixed(1))} m`, px, 84);
    }
  }

  return finalizeColorTexture(canvas, maxAnisotropy);
}

/**
 * Rich organic mowed turf texture with dual-tone bands and realistic grass blade fibers.
 */
export function createTurfTexture(
  maxAnisotropy: number,
  colorA = '#27703b',
  colorB = '#328749',
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;
  const stripes = 8;
  const w = canvas.width / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? colorA : colorB;
    ctx.fillRect(i * w, 0, w, canvas.height);
  }

  // Multi-tone organic grass blade micro-texture
  let seed = 4242;
  for (let i = 0; i < 18000; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const x = seed % 1024;
    const y = (seed >>> 10) % 1024;
    const bright = (seed & 1) === 0;
    ctx.fillStyle = bright ? 'rgba(167, 243, 208, 0.06)' : 'rgba(15, 45, 22, 0.08)';
    ctx.fillRect(x, y, 2, 4 + (seed % 4));
  }
  return finalizeColorTexture(canvas, maxAnisotropy, 6, 4);
}

/**
 * Turf directional mowing roughness map (alternating blade sheen across stripes).
 */
export function createTurfRoughnessTexture(
  maxAnisotropy: number,
  stripes = 12,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const sw = canvas.width / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#d8d8d8' : '#b8b8b8';
    ctx.fillRect(i * sw, 0, sw, canvas.height);
  }
  let seed = 919;
  for (let i = 0; i < 4000; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const x = seed % 512;
    const y = (seed >>> 9) % 256;
    ctx.fillStyle = (seed & 1) === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(x, y, 2, 2);
  }
  return finalizeDataTexture(canvas, maxAnisotropy);
}

/**
 * Detailed 1024x512 match soccer ball panel texture with pentagons, stitching seams, and subtle highlights.
 */
export function createSoccerBallTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const bg = ctx.createLinearGradient(0, 0, 0, 512);
  bg.addColorStop(0, '#f8fafc');
  bg.addColorStop(0.5, '#ffffff');
  bg.addColorStop(1, '#e2e8f0');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1024, 512);

  // Subtle geometric panel seam grid
  ctx.strokeStyle = 'rgba(100, 116, 139, 0.55)';
  ctx.lineWidth = 3;
  for (let x = 0; x <= 1024; x += 128) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 512);
    ctx.stroke();
  }
  for (let y = 128; y < 512; y += 128) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(1024, y);
    ctx.stroke();
  }

  const centers = [
    [128, 128], [384, 128], [640, 128], [896, 128],
    [256, 256], [512, 256], [768, 256],
    [128, 384], [384, 384], [640, 384], [896, 384],
  ];
  for (const [cx, cy] of centers) {
    // Diagonal seam spokes from each pentagon vertex
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 3.5;
    for (let k = 0; k < 5; k++) {
      const ang = (k * 2 * Math.PI) / 5 - Math.PI / 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(ang) * 44, cy + Math.sin(ang) * 44);
      ctx.lineTo(cx + Math.cos(ang) * 96, cy + Math.sin(ang) * 96);
      ctx.stroke();
    }

    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    for (let k = 0; k < 5; k++) {
      const ang = (k * 2 * Math.PI) / 5 - Math.PI / 2;
      const px = cx + Math.cos(ang) * 46;
      const py = cy + Math.sin(ang) * 46;
      if (k === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#334155';
    ctx.stroke();
  }

  return finalizeColorTexture(canvas, maxAnisotropy);
}

/**
 * Recessed seam & leather texture bump map for the soccer ball.
 */
export function createSoccerBallBumpTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#dcdcdc';
  ctx.fillRect(0, 0, 1024, 512);

  const centers = [
    [128, 128], [384, 128], [640, 128], [896, 128],
    [256, 256], [512, 256], [768, 256],
    [128, 384], [384, 384], [640, 384], [896, 384],
  ];
  ctx.strokeStyle = '#252525';
  ctx.lineWidth = 6;
  for (const [cx, cy] of centers) {
    ctx.beginPath();
    for (let k = 0; k < 5; k++) {
      const ang = (k * 2 * Math.PI) / 5 - Math.PI / 2;
      const px = cx + Math.cos(ang) * 46;
      const py = cy + Math.sin(ang) * 46;
      if (k === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.stroke();
    for (let k = 0; k < 5; k++) {
      const ang = (k * 2 * Math.PI) / 5 - Math.PI / 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(ang) * 44, cy + Math.sin(ang) * 44);
      ctx.lineTo(cx + Math.cos(ang) * 96, cy + Math.sin(ang) * 96);
      ctx.stroke();
    }
  }
  return finalizeDataTexture(canvas, maxAnisotropy);
}

/**
 * High-detail 1024x512 pebbled basketball texture with official black channel seams.
 */
export function createBasketballTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, '#c2410c');
  grad.addColorStop(0.5, '#ea580c');
  grad.addColorStop(1, '#c2410c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 512);

  // Subtle leather pebble grain
  let seed = 777;
  for (let i = 0; i < 9000; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const x = seed % 1024;
    const y = (seed >>> 10) % 512;
    ctx.fillStyle = (seed & 1) === 0 ? 'rgba(255, 190, 140, 0.1)' : 'rgba(67, 20, 7, 0.14)';
    ctx.fillRect(x, y, 2, 2);
  }

  ctx.strokeStyle = '#18181b';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(0, 256);
  ctx.lineTo(1024, 256);
  ctx.stroke();

  for (const x of [256, 768]) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 512);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(256, 256, 192, -Math.PI / 2, Math.PI / 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(768, 256, 192, Math.PI / 2, (3 * Math.PI) / 2);
  ctx.stroke();

  return finalizeColorTexture(canvas, maxAnisotropy);
}

/**
 * Pebbled leather & sunken seam channels bump map for basketball.
 */
export function createBasketballBumpTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#c8c8c8';
  ctx.fillRect(0, 0, 512, 256);

  let seed = 808;
  for (let i = 0; i < 6000; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const x = seed % 512;
    const y = (seed >>> 9) % 256;
    ctx.fillStyle = '#efefef';
    ctx.fillRect(x, y, 2, 2);
  }

  ctx.strokeStyle = '#202020';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(0, 128);
  ctx.lineTo(512, 128);
  ctx.stroke();
  for (const x of [128, 384]) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 256);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(128, 128, 96, -Math.PI / 2, Math.PI / 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(384, 128, 96, Math.PI / 2, (3 * Math.PI) / 2);
  ctx.stroke();

  return finalizeDataTexture(canvas, maxAnisotropy);
}

/**
 * Pebbled cowhide leather texture with stitched longitudinal seams and end stripes for American football.
 */
export function createFootballTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 1024, 0);
  grad.addColorStop(0, '#5c210e');
  grad.addColorStop(0.5, '#853217');
  grad.addColorStop(1, '#5c210e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 512);

  // Pebbled cowhide texture
  let seed = 1024;
  for (let i = 0; i < 10000; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const x = seed % 1024;
    const y = (seed >>> 10) % 512;
    ctx.fillStyle = (seed & 1) === 0 ? 'rgba(217, 119, 87, 0.14)' : 'rgba(40, 14, 6, 0.2)';
    ctx.fillRect(x, y, 2, 2);
  }

  // 4 longitudinal stitched panel seams
  ctx.strokeStyle = '#3b1509';
  ctx.lineWidth = 4;
  for (const y of [0, 128, 256, 384]) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(1024, y);
    ctx.stroke();
  }

  // Crisp white end stripes
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(210, 0, 32, 512);
  ctx.fillRect(782, 0, 32, 512);

  return finalizeColorTexture(canvas, maxAnisotropy);
}

export function createArcheryTargetTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const rings = [
    { r: 256, color: '#f8fafc' },
    { r: 204, color: '#1e293b' },
    { r: 152, color: '#0284c7' },
    { r: 100, color: '#dc2626' },
    { r: 50, color: '#facc15' },
  ];
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(0, 0, 512, 512);
  for (const ring of rings) {
    ctx.beginPath();
    ctx.arc(256, 256, ring.r, 0, Math.PI * 2);
    ctx.fillStyle = ring.color;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(15,23,42,0.28)';
    ctx.stroke();
  }
  return finalizeColorTexture(canvas, maxAnisotropy);
}

export function createPoolWaterTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 512, 512);
  grad.addColorStop(0, '#38bdf8');
  grad.addColorStop(0.5, '#0ea5e9');
  grad.addColorStop(1, '#0284c7');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle caustic shimmer pattern
  ctx.strokeStyle = 'rgba(224, 242, 254, 0.28)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 16; i++) {
    ctx.beginPath();
    const y = i * 32 + 16;
    ctx.moveTo(0, y);
    for (let x = 0; x <= 512; x += 32) {
      ctx.lineTo(x, y + Math.sin(x * 0.04 + i) * 6);
    }
    ctx.stroke();
  }
  return finalizeColorTexture(canvas, maxAnisotropy, 3, 2);
}

export function createTrackTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#b44935';
  ctx.fillRect(0, 0, 1024, 512);

  // Rubberized track granule noise
  let seed = 313;
  for (let i = 0; i < 12000; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const x = seed % 1024;
    const y = (seed >>> 10) % 512;
    ctx.fillStyle = (seed & 1) === 0 ? 'rgba(255, 220, 200, 0.06)' : 'rgba(60, 15, 10, 0.1)';
    ctx.fillRect(x, y, 2, 2);
  }

  ctx.strokeStyle = 'rgba(255,255,255,0.82)';
  ctx.lineWidth = 6;
  for (const y of [48, 184, 328, 464]) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(1024, y);
    ctx.stroke();
  }
  return finalizeColorTexture(canvas, maxAnisotropy, 4, 1);
}

export function createCourtTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#d9a066';
  ctx.fillRect(0, 0, 1024, 512);

  ctx.fillStyle = 'rgba(160, 95, 40, 0.14)';
  for (let y = 0; y < 512; y += 16) {
    ctx.fillRect(0, y, 1024, 2);
  }
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 5;
  ctx.strokeRect(24, 24, 976, 464);
  return finalizeColorTexture(canvas, maxAnisotropy, 2, 1);
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 60);
  grad.addColorStop(0, 'rgba(15, 23, 42, 0.52)');
  grad.addColorStop(0.55, 'rgba(15, 23, 42, 0.20)');
  grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Creates a crisp sprite label for Cartesian axis numbers or geometric markers.
 */
export function createTextSprite(
  text: string,
  options: {
    bgColor?: string;
    borderColor?: string;
    textColor?: string;
    fontSize?: number;
    paddingX?: number;
    paddingY?: number;
    scale?: number;
  } = {},
): THREE.Sprite {
  const {
    bgColor = 'rgba(15, 23, 42, 0.92)',
    borderColor = 'rgba(56, 189, 248, 0.9)',
    textColor = '#f8fafc',
    fontSize = 24,
    paddingX = 16,
    paddingY = 9,
    scale = 1,
  } = options;

  const ss = 2.5; // Supersampled resolution for razor-sharp labels
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d')!;
  const font = `700 ${fontSize}px "IBM Plex Mono", monospace`;
  ctx.font = font;
  const metrics = ctx.measureText(text);
  const logicW = Math.max(44, Math.ceil(metrics.width + paddingX * 2));
  const logicH = Math.max(28, Math.ceil(fontSize + paddingY * 2));

  canvas.width = Math.round(logicW * ss);
  canvas.height = Math.round(logicH * ss);

  ctx.scale(ss, ss);
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const r = 9;
  ctx.fillStyle = bgColor;
  ctx.beginPath();
  ctx.roundRect(2, 2, logicW - 4, logicH - 4, r);
  ctx.fill();

  if (borderColor !== 'none') {
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 2.6;
    ctx.stroke();
  }

  ctx.fillStyle = textColor;
  ctx.fillText(text, logicW / 2, logicH / 2 + 0.5);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;

  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.renderOrder = 30;
  const aspect = logicW / logicH;
  sprite.scale.set(0.48 * scale * aspect, 0.48 * scale, 1);
  return sprite;
}
