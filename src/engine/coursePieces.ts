import * as THREE from 'three';

// ============================================================================
// Neon Pegman: Route Blaze — Course Architecture, Huge Boost Ramps & Sidetracks
// ============================================================================
// Coordinate reference:
// - Main highway spans x = -7.8 to +7.8 (guardrails at x = ±8.6), road at y = 0.
// - Player travels along -Z; signs facing approaching players face +Z.
// - All neon colors are kept deeply saturated with balanced emissive intensities
//   so ACESFilmic + UnrealBloom (threshold 0.90) produces sleek glow with zero
//   white-hot blowout.
// ============================================================================

const FONT_CONDENSED = '"Arial Narrow", "Impact", "Helvetica Neue", Arial, sans-serif';
const FONT_IMPACT = '"Impact", "Arial Black", "Helvetica Neue", Arial, sans-serif';

// ============================================================================
// Color & Canvas2D Helpers
// ============================================================================

function safeColor(hex: string | undefined, fallback: string): THREE.Color {
  try {
    return new THREE.Color(hex && hex.trim() ? hex : fallback);
  } catch {
    return new THREE.Color(fallback);
  }
}

/**
 * Keeps neon colors punchy and saturated without clipping into washed-out white
 * under UnrealBloom + ACESFilmic tone mapping.
 */
function saturatedNeonColor(hex: string | undefined, fallback: string, maxLightness = 0.56): THREE.Color {
  const c = safeColor(hex, fallback);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  c.setHSL(hsl.h, Math.max(hsl.s, 0.82), Math.min(hsl.l, maxLightness));
  return c;
}

function toHexString(c: THREE.Color): string {
  return `#${c.getHexString()}`;
}

function hexToRgba(hex: string, alpha: number): string {
  const c = safeColor(hex, '#00e5ff');
  return `rgba(${Math.round(c.r * 255)}, ${Math.round(c.g * 255)}, ${Math.round(c.b * 255)}, ${alpha})`;
}

function mixWithSoftTint(hex: string, ratio: number): string {
  const c = safeColor(hex, '#00e5ff');
  c.lerp(new THREE.Color(0xfff4d8), Math.max(0, Math.min(1, ratio)));
  return `#${c.getHexString()}`;
}

function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rad = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function drawFittedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  cy: number,
  maxWidth: number,
  baseSize: number,
  weight: string,
  family: string,
  fill: string,
  stroke?: string,
  strokeWidth = 0
): void {
  if (!text) return;
  let size = baseSize;
  ctx.font = `${weight} ${size}px ${family}`;
  const measured = ctx.measureText(text).width;
  if (measured > maxWidth && measured > 0) {
    size = Math.max(14, Math.floor((baseSize * maxWidth) / measured));
    ctx.font = `${weight} ${size}px ${family}`;
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (stroke && strokeWidth > 0) {
    ctx.lineJoin = 'round';
    ctx.lineWidth = strokeWidth;
    ctx.strokeStyle = stroke;
    ctx.strokeText(text, cx, cy);
  }
  ctx.fillStyle = fill;
  ctx.fillText(text, cx, cy);
}

function drawDirectionalArrow(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  length: number,
  thickness: number,
  dir: 'left' | 'right',
  fillColor: string,
  glowColor: string
): void {
  ctx.save();
  ctx.translate(cx, cy);
  if (dir === 'left') ctx.scale(-1, 1);

  const halfL = length * 0.5;
  const headL = length * 0.44;
  const shaftH = thickness * 0.44;
  const headH = thickness * 1.18;

  ctx.beginPath();
  ctx.moveTo(-halfL, -shaftH);
  ctx.lineTo(halfL - headL, -shaftH);
  ctx.lineTo(halfL - headL - thickness * 0.18, -headH);
  ctx.lineTo(halfL, 0);
  ctx.lineTo(halfL - headL - thickness * 0.18, headH);
  ctx.lineTo(halfL - headL, shaftH);
  ctx.lineTo(-halfL, shaftH);
  ctx.closePath();

  ctx.shadowColor = glowColor;
  ctx.shadowBlur = 10;
  ctx.fillStyle = fillColor;
  ctx.fill();

  ctx.shadowBlur = 0;
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = '#090e1f';
  ctx.stroke();
  ctx.restore();
}

function drawRivet(ctx: CanvasRenderingContext2D, x: number, y: number, r = 6): void {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = '#5b6782';
  ctx.fill();
  ctx.strokeStyle = '#141a2b';
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.restore();
}

// ============================================================================
// Shared Cached Geometries & Materials (Zero Redundant Allocations)
// ============================================================================

const sharedGeo = {
  unitBox: new THREE.BoxGeometry(1, 1, 1),
  unitCyl8: new THREE.CylinderGeometry(1, 1, 1, 8),
  unitCyl12: new THREE.CylinderGeometry(1, 1, 1, 12),
  beaconOrb: new THREE.SphereGeometry(0.28, 12, 10),
  smallOrb: new THREE.SphereGeometry(0.16, 10, 8),
  skyRingMain: new THREE.TorusGeometry(3.25, 0.15, 10, 36),
  skyRingOuter: new THREE.TorusGeometry(3.56, 0.055, 8, 36),
  skyRingCoreDisc: new THREE.RingGeometry(2.82, 3.16, 36),
  skyRingFin: new THREE.BoxGeometry(0.24, 0.62, 0.18),
  bollardPost: new THREE.CylinderGeometry(0.11, 0.15, 1.38, 8),
  bollardRing: new THREE.TorusGeometry(0.16, 0.036, 6, 14),
  bollardCap: new THREE.ConeGeometry(0.16, 0.28, 8),
  prizeDiamond: new THREE.OctahedronGeometry(0.68, 0),
  prizeRingA: new THREE.TorusGeometry(1.24, 0.054, 10, 36),
  prizeRingB: new THREE.TorusGeometry(0.96, 0.044, 10, 32),
  prizeCrownRing: new THREE.TorusGeometry(0.42, 0.04, 8, 24),
  prizeCrownSpike: new THREE.ConeGeometry(0.085, 0.28, 5),
  prizeGemNode: new THREE.OctahedronGeometry(0.13, 0),
  prizeFloorRing: new THREE.TorusGeometry(1.18, 0.045, 8, 32),
  prizeBeaconCone: (() => {
    const g = new THREE.CylinderGeometry(0.85, 1.18, 3.4, 20, 1, true);
    g.translate(0, 1.7, 0);
    return g;
  })(),
  flameOuter: (() => {
    const g = new THREE.ConeGeometry(0.88, 3.45, 9, 5);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const t = (y + 1.725) / 3.45; // 0 at base, 1 at tip
      const bulge = Math.sin(t * Math.PI) * 0.28;
      const twist = t * 0.55;
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const scale = 1 + bulge;
      const rx = (x * Math.cos(twist) - z * Math.sin(twist)) * scale;
      const rz = (x * Math.sin(twist) + z * Math.cos(twist)) * scale;
      pos.setXYZ(i, rx, y, rz);
    }
    g.translate(0, 1.725, 0);
    g.computeVertexNormals();
    return g;
  })(),
  flameMid: (() => {
    const g = new THREE.ConeGeometry(0.6, 2.55, 8, 4);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const t = (y + 1.275) / 2.55;
      const bulge = Math.sin(t * Math.PI) * 0.22;
      const twist = -t * 0.48;
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const scale = 1 + bulge;
      pos.setXYZ(
        i,
        (x * Math.cos(twist) - z * Math.sin(twist)) * scale,
        y,
        (x * Math.sin(twist) + z * Math.cos(twist)) * scale
      );
    }
    g.translate(0, 1.275, 0);
    g.computeVertexNormals();
    return g;
  })(),
  flameCore: (() => {
    const g = new THREE.ConeGeometry(0.36, 1.65, 7, 3);
    g.translate(0, 0.825, 0);
    g.computeVertexNormals();
    return g;
  })(),
  flameLick: (() => {
    const g = new THREE.ConeGeometry(0.28, 1.48, 6, 3);
    g.translate(0, 0.74, 0);
    g.computeVertexNormals();
    return g;
  })(),
};

const sharedDarkChromeMat = new THREE.MeshStandardMaterial({
  color: 0x12182b,
  metalness: 0.86,
  roughness: 0.24,
});

const sharedDarkSteelMat = new THREE.MeshStandardMaterial({
  color: 0x1d253b,
  metalness: 0.82,
  roughness: 0.32,
});

const sharedGunmetalMat = new THREE.MeshStandardMaterial({
  color: 0x2b344d,
  metalness: 0.78,
  roughness: 0.36,
});

const sharedObsidianMat = new THREE.MeshStandardMaterial({
  color: 0x0b0f1d,
  metalness: 0.68,
  roughness: 0.4,
});

const sharedGoldTrimMat = new THREE.MeshStandardMaterial({
  color: 0xf5b700,
  emissive: 0xc97b00,
  emissiveIntensity: 0.45,
  metalness: 0.88,
  roughness: 0.2,
});

function makeNeonEmissiveMat(hex: string | undefined, fallback: string, intensity = 0.68): THREE.MeshStandardMaterial {
  const col = saturatedNeonColor(hex, fallback, 0.54);
  return new THREE.MeshStandardMaterial({
    color: col,
    emissive: col,
    emissiveIntensity: intensity,
    metalness: 0.25,
    roughness: 0.28,
  });
}

// ============================================================================
// Cached Procedural Canvas2D Textures
// ============================================================================

const boostRampTexCache = new Map<string, THREE.CanvasTexture>();
const tunnelRoofTexCache = new Map<string, THREE.CanvasTexture>();
const sidetrackDeckTexCache = new Map<string, THREE.CanvasTexture>();
const sidetrackSignTexCache = new Map<string, THREE.CanvasTexture>();
const zoneBannerTexCache = new Map<string, THREE.CanvasTexture>();

function getHugeBoostChevronTexture(primaryHex: string, secondaryHex: string): THREE.CanvasTexture {
  const key = `${primaryHex}|${secondaryHex}`;
  const cached = boostRampTexCache.get(key);
  if (cached) return cached;

  const w = 512;
  const h = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const cCyan = toHexString(saturatedNeonColor(primaryHex, '#00d9f5', 0.54));
  const cMagenta = toHexString(saturatedNeonColor(secondaryHex, '#ff1f8e', 0.54));
  const cGold = '#ffb703';

  // Sleek dark chrome base with subtle center brushed highlight
  const bg = ctx.createLinearGradient(0, 0, w, 0);
  bg.addColorStop(0.0, '#070b18');
  bg.addColorStop(0.18, '#101830');
  bg.addColorStop(0.5, '#172242');
  bg.addColorStop(0.82, '#101830');
  bg.addColorStop(1.0, '#070b18');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Fine carbon/chrome longitudinal speed grooves
  ctx.fillStyle = 'rgba(120, 180, 255, 0.045)';
  for (let x = 36; x < w - 36; x += 24) {
    ctx.fillRect(x, 0, 3, h);
  }

  // Horizontal brushed metallic rib seams
  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
  for (let y = 0; y < h; y += 64) {
    ctx.fillRect(28, y, w - 56, 3);
  }

  // Glowing side edge power rails (gold + cyan/magenta segmented ticks)
  ctx.fillStyle = '#080c1a';
  ctx.fillRect(0, 0, 34, h);
  ctx.fillRect(w - 34, 0, 34, h);

  for (let y = 0; y < h; y += 48) {
    const col = (y / 48) % 2 === 0 ? cGold : cCyan;
    ctx.fillStyle = col;
    ctx.fillRect(8, y + 4, 16, 36);
    ctx.fillRect(w - 24, y + 4, 16, 36);
  }

  // Bold stacked luminous chevrons pointing UP (toward -Z launch lip!)
  const palette = [cGold, cMagenta, cCyan];
  for (let i = 0; i < 8; i++) {
    const y = 74 + i * 116;
    const col = palette[i % palette.length];

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Outer saturated neon halo stroke
    ctx.shadowColor = col;
    ctx.shadowBlur = 12;
    ctx.strokeStyle = col;
    ctx.lineWidth = 34;
    ctx.beginPath();
    ctx.moveTo(74, y + 72);
    ctx.lineTo(w * 0.5, y);
    ctx.lineTo(w - 74, y + 72);
    ctx.stroke();

    // Inner bright pastel-tinted filament (crisp, never white blowout)
    ctx.shadowBlur = 0;
    ctx.strokeStyle = mixWithSoftTint(col, 0.34);
    ctx.lineWidth = 10;
    ctx.stroke();

    // Secondary thin trailing speed-chevron echo
    ctx.strokeStyle = hexToRgba(col, 0.42);
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(116, y + 92);
    ctx.lineTo(w * 0.5, y + 34);
    ctx.lineTo(w - 116, y + 92);
    ctx.stroke();
    ctx.restore();
  }

  // Launch-lip warning threshold stripe at the very top (v -> 1 -> launch lip)
  const lipGrad = ctx.createLinearGradient(0, 0, w, 0);
  lipGrad.addColorStop(0, cMagenta);
  lipGrad.addColorStop(0.5, cGold);
  lipGrad.addColorStop(1, cCyan);
  ctx.fillStyle = lipGrad;
  ctx.fillRect(28, 0, w - 56, 26);

  // Subtle "MAX BOOST" deck stencil near lower entry
  ctx.save();
  ctx.globalAlpha = 0.72;
  drawFittedText(ctx, 'MEGA BOOST', w * 0.5, h - 42, w - 120, 44, '900', FONT_IMPACT, cGold, '#080b18', 6);
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  boostRampTexCache.set(key, tex);
  return tex;
}

function getTunnelRoofChevronTexture(primaryHex: string, secondaryHex: string): THREE.CanvasTexture {
  const key = `${primaryHex}|${secondaryHex}`;
  const cached = tunnelRoofTexCache.get(key);
  if (cached) return cached;

  const w = 256;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const c1 = toHexString(saturatedNeonColor(primaryHex, '#00d9f5', 0.54));
  const c2 = toHexString(saturatedNeonColor(secondaryHex, '#ff1f8e', 0.54));
  const cGold = '#ffb703';

  ctx.fillStyle = '#070b18';
  ctx.fillRect(0, 0, w, h);

  // Subtle structural ceiling ribs
  ctx.fillStyle = '#121a30';
  ctx.fillRect(0, 0, 22, h);
  ctx.fillRect(w - 22, 0, 22, h);

  // Overhead warp-speed chevrons pointing forward along -Z
  const colors = [c1, c2, cGold];
  for (let i = 0; i < 4; i++) {
    const y = 32 + i * 128;
    const col = colors[i % colors.length];
    ctx.save();
    ctx.shadowColor = col;
    ctx.shadowBlur = 10;
    ctx.strokeStyle = col;
    ctx.lineWidth = 18;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(46, y + 58);
    ctx.lineTo(w * 0.5, y + 6);
    ctx.lineTo(w - 46, y + 58);
    ctx.stroke();

    ctx.shadowBlur = 0;
    ctx.strokeStyle = mixWithSoftTint(col, 0.3);
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  tunnelRoofTexCache.set(key, tex);
  return tex;
}

function getSidetrackDeckTexture(neonColor: string, isExitTurbo = false): THREE.CanvasTexture {
  const key = `${neonColor}|${isExitTurbo ? 'exit' : 'main'}`;
  const cached = sidetrackDeckTexCache.get(key);
  if (cached) return cached;

  const w = 512;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const accent = isExitTurbo
    ? '#10e878'
    : toHexString(saturatedNeonColor(neonColor, '#00d9f5', 0.54));
  const gold = '#ffb703';

  // Sleek deep-navy reflective bonus track asphalt
  const deckGrad = ctx.createLinearGradient(0, 0, w, 0);
  deckGrad.addColorStop(0.0, '#050a1a');
  deckGrad.addColorStop(0.14, '#0a1430');
  deckGrad.addColorStop(0.5, '#102048');
  deckGrad.addColorStop(0.86, '#0a1430');
  deckGrad.addColorStop(1.0, '#050a1a');
  ctx.fillStyle = deckGrad;
  ctx.fillRect(0, 0, w, h);

  // Subtle VIP tech-grid reflection sheen
  ctx.strokeStyle = hexToRgba(accent, 0.08);
  ctx.lineWidth = 2;
  for (let y = 0; y < h; y += 64) {
    ctx.beginPath();
    ctx.moveTo(36, y);
    ctx.lineTo(w - 36, y);
    ctx.stroke();
  }

  // Deterministic wet specular micro-flecks
  for (let i = 0; i < 380; i++) {
    const gx = (i * 173 + 29) % w;
    const gy = (i * 293 + 17) % h;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(130, 195, 255, 0.04)' : 'rgba(0, 0, 0, 0.22)';
    ctx.fillRect(gx, gy, 2, 2);
  }

  // Gold metallic inner trim borders
  ctx.fillStyle = hexToRgba(gold, 0.82);
  ctx.fillRect(30, 0, 10, h);
  ctx.fillRect(w - 40, 0, 10, h);

  // Outer vibrant neon edge curb strips
  ctx.save();
  ctx.shadowColor = accent;
  ctx.shadowBlur = 8;
  ctx.fillStyle = accent;
  ctx.fillRect(8, 0, 14, h);
  ctx.fillRect(w - 22, 0, 14, h);
  ctx.restore();

  // Golden forward guide-arrows running down the center of the bonus sidetrack
  for (let i = 0; i < 3; i++) {
    const y = 46 + i * 170;
    const arrowCol = isExitTurbo && i % 2 === 1 ? '#10e878' : gold;
    ctx.save();
    ctx.shadowColor = arrowCol;
    ctx.shadowBlur = 9;
    ctx.strokeStyle = arrowCol;
    ctx.lineWidth = 22;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(w * 0.5 - 64, y + 58);
    ctx.lineTo(w * 0.5, y);
    ctx.lineTo(w * 0.5 + 64, y + 58);
    ctx.stroke();

    ctx.shadowBlur = 0;
    ctx.strokeStyle = mixWithSoftTint(arrowCol, 0.32);
    ctx.lineWidth = 6;
    ctx.stroke();

    // Small trailing accent dash under each arrow
    ctx.fillStyle = hexToRgba(accent, 0.65);
    roundedRect(ctx, w * 0.5 - 10, y + 66, 20, 34, 6);
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  sidetrackDeckTexCache.set(key, tex);
  return tex;
}

function getSidetrackSignTexture(
  headline: string,
  subline: string,
  accentHex: string,
  arrowDir: 'left' | 'right',
  theme: 'bonus' | 'rejoin'
): THREE.CanvasTexture {
  const key = `${headline}|${subline}|${accentHex}|${arrowDir}|${theme}`;
  const cached = sidetrackSignTexCache.get(key);
  if (cached) return cached;

  const w = 1024;
  const h = 320;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const accent =
    theme === 'rejoin'
      ? '#10e878'
      : toHexString(saturatedNeonColor(accentHex, '#00d9f5', 0.54));
  const gold = '#ffb703';

  ctx.clearRect(0, 0, w, h);
  roundedRect(ctx, 6, 6, w - 12, h - 12, 26);
  ctx.save();
  ctx.clip();

  // Deep saturated highway-panel gradient
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  if (theme === 'rejoin') {
    bg.addColorStop(0, '#072a1d');
    bg.addColorStop(1, '#041410');
  } else {
    bg.addColorStop(0, '#0a1638');
    bg.addColorStop(1, '#050a1c');
  }
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle diagonal racing speed stripes
  ctx.fillStyle = hexToRgba(accent, 0.08);
  for (let x = -h; x < w + h; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 24, 0);
    ctx.lineTo(x + 24 - h * 0.45, h);
    ctx.lineTo(x - h * 0.45, h);
    ctx.closePath();
    ctx.fill();
  }

  // Gloss enamel top sheen
  const sheen = ctx.createLinearGradient(0, 0, 0, h * 0.55);
  sheen.addColorStop(0, 'rgba(255,255,255,0.14)');
  sheen.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, w, h * 0.55);

  // Outer glowing neon frame + crisp gold inner border
  roundedRect(ctx, 14, 14, w - 28, h - 28, 20);
  ctx.shadowColor = accent;
  ctx.shadowBlur = 10;
  ctx.strokeStyle = accent;
  ctx.lineWidth = 7;
  ctx.stroke();
  ctx.shadowBlur = 0;

  roundedRect(ctx, 26, 26, w - 52, h - 52, 14);
  ctx.strokeStyle = gold;
  ctx.lineWidth = 4;
  ctx.stroke();

  // Large unmistakable directional arrow positioned on the target side
  const arrowOnLeft = arrowDir === 'left';
  const arrowX = arrowOnLeft ? 148 : w - 148;
  const textX = arrowOnLeft ? w * 0.59 : w * 0.41;
  const maxTextW = w - 340;

  drawDirectionalArrow(ctx, arrowX, h * 0.5, 170, 54, arrowDir, gold, gold);

  // Bold headline text
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.65)';
  ctx.shadowBlur = 8;
  ctx.shadowOffsetY = 4;
  drawFittedText(
    ctx,
    headline.toUpperCase(),
    textX,
    subline ? h * 0.37 : h * 0.5,
    maxTextW,
    84,
    '900',
    FONT_IMPACT,
    theme === 'rejoin' ? '#8cffc2' : '#ffe066',
    '#070c1a',
    7
  );
  ctx.restore();

  // Crisp glowing subtitle pill
  if (subline) {
    const pillW = Math.min(maxTextW, 560);
    const pillH = 62;
    roundedRect(ctx, textX - pillW * 0.5, h * 0.63, pillW, pillH, 12);
    ctx.fillStyle = 'rgba(6, 12, 28, 0.78)';
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 3.5;
    ctx.stroke();

    drawFittedText(
      ctx,
      subline.toUpperCase(),
      textX,
      h * 0.63 + pillH * 0.52,
      pillW - 28,
      36,
      '900',
      FONT_CONDENSED,
      mixWithSoftTint(accent, 0.35)
    );
  }

  // Corner mounting rivets
  drawRivet(ctx, 44, 44, 6);
  drawRivet(ctx, w - 44, 44, 6);
  drawRivet(ctx, 44, h - 44, 6);
  drawRivet(ctx, w - 44, h - 44, 6);

  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  sidetrackSignTexCache.set(key, tex);
  return tex;
}

function getZoneBannerTexture(
  zoneNumber: number,
  zoneName: string,
  subtitle: string,
  accentHex: string
): THREE.CanvasTexture {
  const key = `${zoneNumber}|${zoneName}|${subtitle}|${accentHex}`;
  const cached = zoneBannerTexCache.get(key);
  if (cached) return cached;

  const w = 1024;
  const h = 288;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const accent = toHexString(saturatedNeonColor(accentHex, '#00d9f5', 0.54));
  const gold = '#ffb703';

  ctx.clearRect(0, 0, w, h);
  roundedRect(ctx, 6, 6, w - 12, h - 12, 24);
  ctx.save();
  ctx.clip();

  // Deep cyber stadium navy-slate enamel background
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#0c1530');
  bg.addColorStop(0.5, '#080e22');
  bg.addColorStop(1, '#050814');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle horizontal scanlines + diagonal side racing chevrons
  ctx.fillStyle = 'rgba(255,255,255,0.025)';
  for (let y = 0; y < h; y += 8) {
    ctx.fillRect(0, y, w, 2);
  }

  // Left & right angled flank chevron bars
  for (let i = 0; i < 3; i++) {
    const ox = 28 + i * 26;
    ctx.fillStyle = i === 1 ? gold : hexToRgba(accent, 0.7);
    ctx.beginPath();
    ctx.moveTo(ox, 28);
    ctx.lineTo(ox + 16, 28);
    ctx.lineTo(ox - 6, h - 28);
    ctx.lineTo(ox - 22, h - 28);
    ctx.closePath();
    ctx.fill();

    const rx = w - 28 - i * 26;
    ctx.beginPath();
    ctx.moveTo(rx, 28);
    ctx.lineTo(rx - 16, 28);
    ctx.lineTo(rx + 6, h - 28);
    ctx.lineTo(rx + 22, h - 28);
    ctx.closePath();
    ctx.fill();
  }

  // Outer glowing neon rim & inner subtle metallic line
  roundedRect(ctx, 12, 12, w - 24, h - 24, 18);
  ctx.shadowColor = accent;
  ctx.shadowBlur = 10;
  ctx.strokeStyle = accent;
  ctx.lineWidth = 6.5;
  ctx.stroke();
  ctx.shadowBlur = 0;

  roundedRect(ctx, 22, 22, w - 44, h - 44, 13);
  ctx.strokeStyle = 'rgba(210, 225, 250, 0.35)';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // Top "ZONE N" badge pill + main zone headline
  const headerLine = `ZONE ${zoneNumber}  •  ${zoneName.toUpperCase()}`;

  // Glowing zone accent top bar
  const barW = 240;
  roundedRect(ctx, w * 0.5 - barW * 0.5, 30, barW, 38, 19);
  ctx.fillStyle = hexToRgba(accent, 0.24);
  ctx.fill();
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  drawFittedText(ctx, `SECTOR 0${zoneNumber}`, w * 0.5, 50, barW - 24, 24, '900', FONT_CONDENSED, gold);

  // Main giant headline
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = 8;
  ctx.shadowOffsetY = 4;
  drawFittedText(
    ctx,
    headerLine,
    w * 0.5,
    134,
    w - 190,
    72,
    '900',
    FONT_IMPACT,
    '#eef4ff',
    '#060a18',
    7
  );
  ctx.restore();

  // Subtitle neon pill bar
  const subW = Math.min(w - 220, 680);
  roundedRect(ctx, w * 0.5 - subW * 0.5, 194, subW, 54, 12);
  ctx.fillStyle = 'rgba(4, 10, 24, 0.82)';
  ctx.fill();
  ctx.strokeStyle = accent;
  ctx.lineWidth = 3;
  ctx.stroke();

  drawFittedText(
    ctx,
    subtitle.toUpperCase(),
    w * 0.5,
    222,
    subW - 36,
    31,
    '900',
    FONT_CONDENSED,
    mixWithSoftTint(accent, 0.38)
  );

  // Top enamel gloss reflection
  const gloss = ctx.createLinearGradient(0, 0, w * 0.6, h * 0.55);
  gloss.addColorStop(0, 'rgba(255,255,255,0.12)');
  gloss.addColorStop(0.5, 'rgba(255,255,255,0.03)');
  gloss.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gloss;
  ctx.fillRect(0, 0, w, h * 0.55);

  drawRivet(ctx, 40, 40, 5.5);
  drawRivet(ctx, w - 40, 40, 5.5);
  drawRivet(ctx, 40, h - 40, 5.5);
  drawRivet(ctx, w - 40, h - 40, 5.5);

  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  zoneBannerTexCache.set(key, tex);
  return tex;
}

// ============================================================================
// Helper: Build Curved Ribbon Geometry (for Sidetrack Entry & Rejoin Ramps)
// ============================================================================

function buildCurvedConnectorDeck(
  zStart: number,
  zEnd: number,
  xStart: number,
  xEnd: number,
  width: number,
  yStart: number,
  yEnd: number,
  segments = 16
): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const halfW = width * 0.5;
  const totalLen = Math.hypot(xEnd - xStart, zEnd - zStart);
  const vRepeat = Math.max(1, totalLen / 12);

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const ease = 0.5 - 0.5 * Math.cos(t * Math.PI);
    const cx = xStart + (xEnd - xStart) * ease;
    const cz = zStart + (zEnd - zStart) * t;
    const cy = yStart + (yEnd - yStart) * t;

    // Slight smooth flare at connection ends so the junction is seamless
    const leftX = cx - halfW;
    const rightX = cx + halfW;

    positions.push(leftX, cy, cz);
    normals.push(0, 1, 0);
    uvs.push(0, t * vRepeat);

    positions.push(rightX, cy, cz);
    normals.push(0, 1, 0);
    uvs.push(1, t * vRepeat);

    if (i < segments) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      // Winding facing +Y when z decreases from zStart to zEnd
      indices.push(a, b, d);
      indices.push(a, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

function buildCurvedRailTube(
  zStart: number,
  zEnd: number,
  xStart: number,
  xEnd: number,
  xOffset: number,
  yStart: number,
  yEnd: number,
  radius: number,
  segments = 16
): THREE.TubeGeometry {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const ease = 0.5 - 0.5 * Math.cos(t * Math.PI);
    const cx = xStart + (xEnd - xStart) * ease + xOffset;
    const cz = zStart + (zEnd - zStart) * t;
    const cy = yStart + (yEnd - yStart) * t;
    pts.push(new THREE.Vector3(cx, cy, cz));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  return new THREE.TubeGeometry(curve, segments, radius, 6, false);
}

// ============================================================================
// 1. HUGE RAMP BOOST JUMP + 3 FLOATING SKY BOOST RINGS
// ============================================================================

let cachedHugeRampWedgeGeo: THREE.BufferGeometry | null = null;
let cachedHugeRampFinGeo: THREE.BufferGeometry | null = null;

function getHugeRampWedgeGeo(width: number, length: number, height: number): THREE.BufferGeometry {
  if (cachedHugeRampWedgeGeo) return cachedHugeRampWedgeGeo;
  const shape = new THREE.Shape();
  shape.moveTo(-length * 0.5, 0);      // high launch lip base (-Z after rotateY)
  shape.lineTo(length * 0.5, 0);       // low entry edge (+Z after rotateY)
  shape.lineTo(-length * 0.5, height); // high launch lip top (-Z after rotateY)
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width,
    bevelEnabled: false,
  });
  geo.translate(0, 0, -width * 0.5);
  geo.rotateY(-Math.PI / 2);
  cachedHugeRampWedgeGeo = geo;
  return geo;
}

function getHugeRampFinGeo(): THREE.BufferGeometry {
  if (cachedHugeRampFinGeo) return cachedHugeRampFinGeo;
  // Swept-back cyber wing fin at the launch lip
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.lineTo(2.4, 0);
  s.lineTo(1.2, 3.8);
  s.lineTo(-0.9, 7.2);
  s.lineTo(-1.55, 6.85);
  s.lineTo(-0.35, 3.5);
  s.closePath();

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.28,
    bevelEnabled: true,
    bevelSize: 0.04,
    bevelThickness: 0.04,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -0.14);
  geo.rotateY(-Math.PI / 2);
  cachedHugeRampFinGeo = geo;
  return geo;
}

export function createHugeBoostRampMesh(
  neonPrimary: string,
  neonSecondary: string
): THREE.Group {
  const group = new THREE.Group();

  const width = 5.6;
  const length = 16.0;
  const height = 3.8;
  const slopeLen = Math.hypot(length, height);
  const slopeAngle = Math.atan2(height, length);

  const primaryMat = makeNeonEmissiveMat(neonPrimary, '#00d9f5', 0.72);
  const secondaryMat = makeNeonEmissiveMat(neonSecondary, '#ff1f8e', 0.72);
  const goldNeonMat = makeNeonEmissiveMat('#ffb703', '#ffb703', 0.72);

  // 1) Colossal dark chrome wedge chassis
  const wedgeMesh = new THREE.Mesh(
    getHugeRampWedgeGeo(width, length, height),
    sharedDarkChromeMat
  );
  wedgeMesh.castShadow = true;
  wedgeMesh.receiveShadow = true;
  group.add(wedgeMesh);

  // 2) Luminous chevron boost surface deck
  const deckGeo = new THREE.PlaneGeometry(width * 0.96, slopeLen);
  const deckMat = new THREE.MeshStandardMaterial({
    map: getHugeBoostChevronTexture(neonPrimary, neonSecondary),
    emissive: new THREE.Color(0xffffff),
    emissiveMap: getHugeBoostChevronTexture(neonPrimary, neonSecondary),
    emissiveIntensity: 0.55,
    metalness: 0.45,
    roughness: 0.26,
  });
  const deck = new THREE.Mesh(deckGeo, deckMat);
  deck.position.set(0, height * 0.5 + 0.03, 0);
  deck.rotation.x = -Math.PI / 2 + slopeAngle;
  group.add(deck);

  // 3) Glowing launch lip bar & low entry guide threshold
  const lipBar = new THREE.Mesh(sharedGeo.unitBox, goldNeonMat);
  lipBar.scale.set(width + 0.28, 0.22, 0.28);
  lipBar.position.set(0, height + 0.04, -length * 0.5);
  group.add(lipBar);

  const entryBar = new THREE.Mesh(sharedGeo.unitBox, primaryMat);
  entryBar.scale.set(width + 0.2, 0.09, 0.26);
  entryBar.position.set(0, 0.05, length * 0.5 + 0.08);
  group.add(entryBar);

  // 4) Side plasma turbine conduits, armored side ribs & towering launch-lip fins
  const conduitGeo = new THREE.CylinderGeometry(0.16, 0.16, slopeLen * 0.92, 10);
  const clampGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.34, 8);
  const nozzleGeo = new THREE.CylinderGeometry(0.32, 0.46, 0.85, 10);
  const jetGlowGeo = new THREE.ConeGeometry(0.34, 1.45, 10, 1, true);
  jetGlowGeo.rotateX(-Math.PI / 2);

  const jetGlowMat = new THREE.MeshBasicMaterial({
    color: saturatedNeonColor(neonSecondary, '#ff1f8e', 0.56),
    transparent: true,
    opacity: 0.36,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  for (const s of [-1, 1]) {
    // Upper glowing plasma conduit running up the ramp flank
    const upperPipe = new THREE.Mesh(conduitGeo, primaryMat);
    upperPipe.position.set(s * (width * 0.5 + 0.24), height * 0.5 + 0.18, 0);
    upperPipe.rotation.x = Math.PI / 2 + slopeAngle;
    group.add(upperPipe);

    // Lower secondary plasma conduit parallel beneath (clears road cleanly)
    const lowerPipe = new THREE.Mesh(conduitGeo, secondaryMat);
    lowerPipe.scale.set(0.74, 0.72, 0.74);
    lowerPipe.position.set(s * (width * 0.5 + 0.28), height * 0.48 - 0.32, -1.65);
    lowerPipe.rotation.x = Math.PI / 2 + slopeAngle;
    group.add(lowerPipe);

    // Metallic turbine clamp collars along the conduit
    for (let k = -2; k <= 2; k++) {
      const frac = k * 0.19;
      const cz = frac * length;
      const cy = (0.5 - frac) * height;
      const clamp = new THREE.Mesh(clampGeo, sharedGunmetalMat);
      clamp.position.set(s * (width * 0.5 + 0.24), cy + 0.18, cz);
      clamp.rotation.x = Math.PI / 2 + slopeAngle;
      group.add(clamp);
    }

    // Towering swept-back launch-lip cyber fin
    const fin = new THREE.Mesh(getHugeRampFinGeo(), sharedDarkSteelMat);
    fin.position.set(s * (width * 0.5 + 0.22), 0, -length * 0.5 + 0.4);
    group.add(fin);

    // Neon leading-edge blade running up the towering swept fin
    const finStrip = new THREE.Mesh(sharedGeo.unitBox, s < 0 ? primaryMat : secondaryMat);
    finStrip.scale.set(0.14, 7.1, 0.18);
    finStrip.position.set(s * (width * 0.5 + 0.22), 3.65, -length * 0.5 - 0.15);
    finStrip.rotation.x = -0.26;
    group.add(finStrip);

    // Glowing beacon orb crown atop each towering launch fin
    const beacon = new THREE.Mesh(sharedGeo.beaconOrb, goldNeonMat);
    beacon.position.set(s * (width * 0.5 + 0.22), 7.25, -length * 0.5 - 1.05);
    group.add(beacon);

    const beaconHalo = new THREE.Mesh(sharedGeo.bollardRing, s < 0 ? primaryMat : secondaryMat);
    beaconHalo.scale.setScalar(2.6);
    beaconHalo.position.copy(beacon.position);
    beaconHalo.rotation.x = Math.PI / 2;
    group.add(beaconHalo);

    // Entry marker bollards at +Z
    const entryPost = new THREE.Mesh(sharedGeo.bollardPost, sharedDarkSteelMat);
    entryPost.position.set(s * (width * 0.5 + 0.42), 0.69, length * 0.5 + 0.25);
    group.add(entryPost);

    const entryOrb = new THREE.Mesh(sharedGeo.smallOrb, goldNeonMat);
    entryOrb.position.set(s * (width * 0.5 + 0.42), 1.48, length * 0.5 + 0.25);
    group.add(entryOrb);

    // Rear plasma thruster exhausts tucked beneath the launch lip (-Z rear wall)
    const nozzle = new THREE.Mesh(nozzleGeo, sharedGunmetalMat);
    nozzle.rotation.x = Math.PI / 2;
    nozzle.position.set(s * 1.55, height * 0.52, -length * 0.5 - 0.35);
    group.add(nozzle);

    const jet = new THREE.Mesh(jetGlowGeo, jetGlowMat);
    jet.position.set(s * 1.55, height * 0.52, -length * 0.5 - 1.35);
    group.add(jet);
  }

  // High overhead neon launch-frame arch linking the twin towering fins (clear above jump!)
  const archSpan = new THREE.Mesh(
    new THREE.TorusGeometry(width * 0.56, 0.12, 8, 24, Math.PI),
    goldNeonMat
  );
  archSpan.position.set(0, 6.7, -length * 0.5 - 0.95);
  group.add(archSpan);

  // 5) 3 Floating Luminous Sky Boost Rings along the high aerial flight arc!
  const skyRingSpecs: Array<{ z: number; y: number; color: string; tiltX: number }> = [
    { z: -16, y: 6.5, color: neonPrimary || '#00d9f5', tiltX: -0.22 },
    { z: -32, y: 11.0, color: '#ffb703', tiltX: 0.0 },
    { z: -48, y: 9.5, color: neonSecondary || '#ff1f8e', tiltX: 0.2 },
  ];

  const skyRings: THREE.Mesh[] = [];
  for (let i = 0; i < skyRingSpecs.length; i++) {
    const spec = skyRingSpecs[i];
    const ringMat = makeNeonEmissiveMat(spec.color, '#00d9f5', 0.78);
    const ring = new THREE.Mesh(sharedGeo.skyRingMain, ringMat);
    ring.position.set(0, spec.y, spec.z);
    ring.rotation.x = spec.tiltX;

    // Outer sleek dark-gold tech frame ring
    const outerRim = new THREE.Mesh(sharedGeo.skyRingOuter, sharedGoldTrimMat);
    ring.add(outerRim);

    // Subtle translucent holographic energy band inside the ring
    const holoBand = new THREE.Mesh(
      sharedGeo.skyRingCoreDisc,
      new THREE.MeshBasicMaterial({
        color: saturatedNeonColor(spec.color, '#00d9f5', 0.54),
        transparent: true,
        opacity: 0.2,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    ring.add(holoBand);

    // 6 radial boost fins mounted around the ring so spinning motion pops dramatically!
    for (let k = 0; k < 6; k++) {
      const ang = (k / 6) * Math.PI * 2;
      const finMesh = new THREE.Mesh(
        sharedGeo.skyRingFin,
        k % 2 === 0 ? goldNeonMat : sharedDarkSteelMat
      );
      finMesh.position.set(Math.cos(ang) * 3.55, Math.sin(ang) * 3.55, 0);
      finMesh.rotation.z = ang + Math.PI / 2;
      ring.add(finMesh);
    }

    group.add(ring);
    skyRings.push(ring);
  }

  group.userData.skyRings = skyRings;
  return group;
}

// ============================================================================
// 2. CYBER LIGHT-TUNNEL & NEON OVERPASS ARCHWAY ZONE
// ============================================================================

let cachedTunnelSteelArchGeo: THREE.BufferGeometry | null = null;
let cachedTunnelInnerNeonGeo: THREE.BufferGeometry | null = null;

function getTunnelArchGeometries(): {
  steelGeo: THREE.BufferGeometry;
  neonGeo: THREE.BufferGeometry;
} {
  if (cachedTunnelSteelArchGeo && cachedTunnelInnerNeonGeo) {
    return {
      steelGeo: cachedTunnelSteelArchGeo,
      neonGeo: cachedTunnelInnerNeonGeo,
    };
  }

  // Open-Roof Cyber Light-Tunnel Rib: Twin cantilevered side-wings on left & right (x = ±9.4 -> ±5.8)
  // leaving a MASSIVE 11.6m wide OPEN SKY CORRIDOR overhead so characters lifting off ramps soar freely!
  const leftWingPts: Array<[number, number]> = [
    [-9.4, 0],
    [-9.4, 6.2],
    [-6.6, 10.1],
    [-5.75, 10.6],
    [-5.45, 9.75],
    [-6.15, 9.15],
    [-8.55, 5.55],
    [-8.55, 0],
  ];
  const rightWingPts: Array<[number, number]> = leftWingPts
    .map(([x, y]): [number, number] => [-x, y])
    .reverse();

  const buildWingGeo = (pts: Array<[number, number]>): THREE.ExtrudeGeometry => {
    const s = new THREE.Shape();
    s.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) s.lineTo(pts[i][0], pts[i][1]);
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, {
      depth: 1.25,
      bevelEnabled: true,
      bevelSize: 0.06,
      bevelThickness: 0.06,
      bevelSegments: 1,
    });
    g.translate(0, 0, -0.625);
    return g;
  };

  // Merge left & right cantilevered side-ribs cleanly into one geometry (ZERO overhead roof!)
  const mergePair = (a: THREE.BufferGeometry, b: THREE.BufferGeometry): THREE.BufferGeometry => {
    const na = a.index ? a.toNonIndexed() : a;
    const nb = b.index ? b.toNonIndexed() : b;
    const posA = na.getAttribute('position');
    const posB = nb.getAttribute('position');
    const normA = na.getAttribute('normal');
    const normB = nb.getAttribute('normal');
    const outPos = new Float32Array((posA.count + posB.count) * 3);
    outPos.set(posA.array as Float32Array, 0);
    outPos.set(posB.array as Float32Array, posA.count * 3);
    const outNorm = new Float32Array((normA.count + normB.count) * 3);
    outNorm.set(normA.array as Float32Array, 0);
    outNorm.set(normB.array as Float32Array, normA.count * 3);
    const merged = new THREE.BufferGeometry();
    merged.setAttribute('position', new THREE.BufferAttribute(outPos, 3));
    merged.setAttribute('normal', new THREE.BufferAttribute(outNorm, 3));
    return merged;
  };

  const steelGeo = mergePair(buildWingGeo(leftWingPts), buildWingGeo(rightWingPts));

  // Inner luminous open-roof neon rib tubes along left & right wings (open sky in center!)
  const leftNeonPath = new THREE.CurvePath<THREE.Vector3>();
  const leftStrip = [
    new THREE.Vector3(-8.42, 0.35, 0),
    new THREE.Vector3(-8.42, 5.48, 0),
    new THREE.Vector3(-6.05, 9.05, 0),
    new THREE.Vector3(-5.55, 9.85, 0),
  ];
  for (let i = 0; i < leftStrip.length - 1; i++) {
    leftNeonPath.add(new THREE.LineCurve3(leftStrip[i], leftStrip[i + 1]));
  }
  const rightNeonPath = new THREE.CurvePath<THREE.Vector3>();
  const rightStrip = leftStrip.map((v) => new THREE.Vector3(-v.x, v.y, v.z));
  for (let i = 0; i < rightStrip.length - 1; i++) {
    rightNeonPath.add(new THREE.LineCurve3(rightStrip[i], rightStrip[i + 1]));
  }
  const neonGeo = mergePair(
    new THREE.TubeGeometry(leftNeonPath, 20, 0.16, 7, false),
    new THREE.TubeGeometry(rightNeonPath, 20, 0.16, 7, false)
  );

  cachedTunnelSteelArchGeo = steelGeo;
  cachedTunnelInnerNeonGeo = neonGeo;
  return { steelGeo, neonGeo };
}

export function createLightTunnelSectionMesh(
  length: number,
  neonPrimary: string,
  neonSecondary: string
): THREE.Group {
  const group = new THREE.Group();
  const safeLen = Math.max(24, length);
  const halfL = safeLen * 0.5;

  const { steelGeo, neonGeo } = getTunnelArchGeometries();

  // Spaced open-roof cyber tunnel ribs every ~22 units along -Z (from +halfL to -halfL)
  const ribCount = Math.max(2, Math.round(safeLen / 22) + 1);
  const stepZ = safeLen / (ribCount - 1);
  const ringPalette = [
    neonPrimary || '#00d9f5',
    neonSecondary || '#ff1f8e',
    '#ffb703',
  ];

  const rings: THREE.Mesh[] = [];

  for (let i = 0; i < ribCount; i++) {
    const z = halfL - i * stepZ;
    const colHex = ringPalette[i % ringPalette.length];

    // Open-roof twin cantilevered steel side ribs
    const rib = new THREE.Mesh(steelGeo, sharedDarkSteelMat);
    rib.position.set(0, 0, z);
    group.add(rib);

    // Alternating glowing inner neon wing strips (unique material per rib for wave pulsing!)
    const ringMat = makeNeonEmissiveMat(colHex, '#00d9f5', 0.74);
    const neonRing = new THREE.Mesh(neonGeo, ringMat);
    neonRing.position.set(0, 0, z);
    group.add(neonRing);
    rings.push(neonRing);

    // Armored base plinths anchoring each rib outside the guardrails
    for (const s of [-1, 1]) {
      const foot = new THREE.Mesh(sharedGeo.unitBox, sharedGunmetalMat);
      foot.scale.set(1.45, 0.85, 1.85);
      foot.position.set(s * 9.0, 0.425, z);
      group.add(foot);
    }
  }

  // Side-only longitudinal steel canopy girders (center sky corridor stays 100% OPEN for big-air liftoffs!)
  const girderCoords: Array<[number, number]> = [
    [-8.95, 5.75],
    [8.95, 5.75],
    [-6.15, 9.65],
    [6.15, 9.65],
  ];
  for (const [gx, gy] of girderCoords) {
    const girder = new THREE.Mesh(sharedGeo.unitBox, sharedDarkChromeMat);
    girder.scale.set(0.36, 0.36, safeLen);
    girder.position.set(gx, gy, 0);
    group.add(girder);
  }

  // Glowing neon rim strips framing the wide open-sky roof slot along both upper edges!
  const skyEdgeTex = getTunnelRoofChevronTexture(neonPrimary, neonSecondary).clone();
  skyEdgeTex.needsUpdate = true;
  skyEdgeTex.wrapS = THREE.RepeatWrapping;
  skyEdgeTex.wrapT = THREE.RepeatWrapping;
  skyEdgeTex.repeat.set(1, Math.max(2, Math.round(safeLen / 18)));
  const skyEdgeMat = new THREE.MeshStandardMaterial({
    map: skyEdgeTex,
    emissive: new THREE.Color(0xffffff),
    emissiveMap: skyEdgeTex,
    emissiveIntensity: 0.58,
    roughness: 0.35,
    metalness: 0.4,
    side: THREE.DoubleSide,
  });
  for (const s of [-1, 1]) {
    const sideCanopy = new THREE.Mesh(new THREE.PlaneGeometry(1.4, safeLen), skyEdgeMat);
    sideCanopy.rotation.set(Math.PI / 2, 0, Math.PI);
    sideCanopy.rotation.y = s * 0.32;
    sideCanopy.position.set(s * 6.5, 9.45, 0);
    group.add(sideCanopy);
  }

  // Pulsing horizontal side light-bars between ribs along both tunnel walls
  for (let i = 0; i < ribCount - 1; i++) {
    const midZ = halfL - (i + 0.5) * stepZ;
    const barLen = Math.max(4, stepZ - 2.6);
    const barHex = ringPalette[(i + 1) % ringPalette.length];

    for (const s of [-1, 1]) {
      // Lower side speed bar
      const lowBarMat = makeNeonEmissiveMat(barHex, '#00d9f5', 0.68);
      const lowBar = new THREE.Mesh(sharedGeo.unitBox, lowBarMat);
      lowBar.scale.set(0.16, 0.22, barLen);
      lowBar.position.set(s * 8.48, 2.35, midZ);
      group.add(lowBar);
      rings.push(lowBar);

      // Upper side accent bar
      const hiBarMat = makeNeonEmissiveMat(
        ringPalette[(i + 2) % ringPalette.length],
        '#ff1f8e',
        0.64
      );
      const hiBar = new THREE.Mesh(sharedGeo.unitBox, hiBarMat);
      hiBar.scale.set(0.14, 0.18, barLen * 0.86);
      hiBar.position.set(s * 8.48, 4.45, midZ);
      group.add(hiBar);
      rings.push(hiBar);
    }
  }

  group.userData.rings = rings;
  return group;
}

// ============================================================================
// 3. ZONE 4 FINAL OVERDRIVE SPRINT — STADIUM NEON FLAME-JET PILLARS
// ============================================================================

export function createFinalSprintFlamePillarMesh(
  neonPrimary: string,
  neonSecondary: string
): THREE.Group {
  const group = new THREE.Group();

  const primaryMat = makeNeonEmissiveMat(neonPrimary, '#00d9f5', 0.72);
  const secondaryMat = makeNeonEmissiveMat(neonSecondary, '#ff1f8e', 0.74);

  const outerFlameColor = saturatedNeonColor(neonSecondary, '#ff2a55', 0.52);
  const midFlameColor = saturatedNeonColor('#ff7b00', '#ff7b00', 0.54);
  const coreFlameColor = saturatedNeonColor('#ffd166', '#ffd166', 0.62);

  const outerFlameMat = new THREE.MeshBasicMaterial({
    color: outerFlameColor,
    transparent: true,
    opacity: 0.56,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const midFlameMat = new THREE.MeshBasicMaterial({
    color: midFlameColor,
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const coreFlameMat = new THREE.MeshBasicMaterial({
    color: coreFlameColor,
    transparent: true,
    opacity: 0.82,
    depthWrite: false,
  });

  const flames: THREE.Mesh[] = [];
  const pillarX = 9.2;

  for (const s of [-1, 1]) {
    const tower = new THREE.Group();
    tower.position.set(s * pillarX, 0, 0);

    // Armored stepped stadium base plinth
    const baseFoot = new THREE.Mesh(sharedGeo.unitCyl8, sharedDarkChromeMat);
    baseFoot.scale.set(1.15, 0.9, 1.15);
    baseFoot.position.y = 0.45;
    tower.add(baseFoot);

    const baseCollar = new THREE.Mesh(sharedGeo.prizeFloorRing, primaryMat);
    baseCollar.rotation.x = Math.PI / 2;
    baseCollar.scale.setScalar(0.95);
    baseCollar.position.y = 0.92;
    tower.add(baseCollar);

    // Tapered industrial steel pillar shaft
    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.56, 0.88, 5.7, 8),
      sharedDarkSteelMat
    );
    shaft.position.y = 3.75;
    tower.add(shaft);

    // Vertical glowing plasma energy conduits running up the shaft
    for (let k = 0; k < 4; k++) {
      const ang = (k / 4) * Math.PI * 2 + Math.PI / 4;
      const strip = new THREE.Mesh(
        sharedGeo.unitBox,
        k % 2 === 0 ? primaryMat : secondaryMat
      );
      strip.scale.set(0.13, 5.35, 0.16);
      strip.position.set(Math.cos(ang) * 0.72, 3.72, Math.sin(ang) * 0.72);
      strip.rotation.y = -ang;
      tower.add(strip);
    }

    // Flared stadium torch brazier crown
    const brazierCup = new THREE.Mesh(
      new THREE.CylinderGeometry(1.22, 0.62, 1.05, 8),
      sharedGunmetalMat
    );
    brazierCup.position.y = 7.05;
    tower.add(brazierCup);

    const brazierRim = new THREE.Mesh(
      new THREE.TorusGeometry(1.18, 0.09, 8, 20),
      sharedGoldTrimMat
    );
    brazierRim.rotation.x = Math.PI / 2;
    brazierRim.position.y = 7.56;
    tower.add(brazierRim);

    // Glowing ember bed inside brazier
    const emberDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(1.02, 0.9, 0.18, 12),
      secondaryMat
    );
    emberDisc.position.y = 7.52;
    tower.add(emberDisc);

    // 4 swept metallic stadium fins flaring off the brazier
    for (let k = 0; k < 4; k++) {
      const ang = (k / 4) * Math.PI * 2;
      const fin = new THREE.Mesh(sharedGeo.unitBox, sharedDarkChromeMat);
      fin.scale.set(0.18, 1.45, 0.55);
      fin.position.set(Math.cos(ang) * 1.08, 6.95, Math.sin(ang) * 1.08);
      fin.rotation.y = -ang + Math.PI / 2;
      fin.rotation.x = -0.32;
      tower.add(fin);
    }

    // Sculpted layered translucent neon fire torch (base-pivoted at y = 7.52!)
    const outerPlume = new THREE.Mesh(sharedGeo.flameOuter, outerFlameMat);
    outerPlume.position.y = 7.5;
    tower.add(outerPlume);
    flames.push(outerPlume);

    const midPlume = new THREE.Mesh(sharedGeo.flameMid, midFlameMat);
    midPlume.position.y = 7.54;
    tower.add(midPlume);
    flames.push(midPlume);

    const corePlume = new THREE.Mesh(sharedGeo.flameCore, coreFlameMat);
    corePlume.position.y = 7.56;
    tower.add(corePlume);
    flames.push(corePlume);

    // Twin licking side flame tongues for dynamic sculpted silhouette
    for (const sideIdx of [-1, 1]) {
      const lick = new THREE.Mesh(
        sharedGeo.flameLick,
        sideIdx < 0 ? outerFlameMat : midFlameMat
      );
      lick.position.set(sideIdx * 0.42, 7.54, sideIdx * 0.24);
      lick.rotation.z = -sideIdx * 0.24;
      lick.rotation.x = sideIdx * 0.16;
      tower.add(lick);
      flames.push(lick);
    }

    group.add(tower);
  }

  group.userData.flames = flames;
  return group;
}

// ============================================================================
// 4. DUCK-OFF BONUS SIDETRACK (ENTRY + ARCHWAY + DECK + TURBO RECONNECT EXIT)
// ============================================================================

export function createSidetrackMesh(
  side: -1 | 1,
  length: number,
  neonColor: string,
  labelText: string
): THREE.Group {
  const group = new THREE.Group();

  const totalLen = Math.max(76, length);
  const halfL = totalLen * 0.5;
  const rampLen = Math.min(26, totalLen * 0.25);
  const straightLen = Math.max(12, totalLen - rampLen * 2);

  const trackX = side * 12.8;
  const entryEdgeX = side * 7.6;
  const exitEdgeX = side * 6.8;
  const deckWidth = 6.4;
  const deckHalfW = deckWidth * 0.5;
  const deckY = 0.06;

  const neonMat = makeNeonEmissiveMat(neonColor, '#00d9f5', 0.7);
  const goldNeonMat = makeNeonEmissiveMat('#ffb703', '#ffb703', 0.72);
  const emeraldNeonMat = makeNeonEmissiveMat('#10e878', '#10e878', 0.74);

  // --------------------------------------------------------------------------
  // A) ENTRY OFF-RAMP (+halfL -> +halfL - rampLen)
  // --------------------------------------------------------------------------
  const zEntryStart = halfL;
  const zEntryEnd = halfL - rampLen;

  const entryDeckTex = getSidetrackDeckTexture(neonColor, false);
  const entryDeckMat = new THREE.MeshStandardMaterial({
    map: entryDeckTex,
    emissive: new THREE.Color(0xffffff),
    emissiveMap: entryDeckTex,
    emissiveIntensity: 0.36,
    metalness: 0.42,
    roughness: 0.32,
  });

  const entryDeckGeo = buildCurvedConnectorDeck(
    zEntryStart,
    zEntryEnd,
    entryEdgeX,
    trackX,
    deckWidth,
    0.03,
    deckY,
    16
  );
  const entryDeck = new THREE.Mesh(entryDeckGeo, entryDeckMat);
  entryDeck.receiveShadow = true;
  group.add(entryDeck);

  // Solid underside foundation strip for entry connector
  const entryUnderGeo = buildCurvedConnectorDeck(
    zEntryStart,
    zEntryEnd,
    entryEdgeX,
    trackX,
    deckWidth + 0.4,
    -0.08,
    -0.08,
    12
  );
  const entryUnder = new THREE.Mesh(entryUnderGeo, sharedObsidianMat);
  group.add(entryUnder);

  // Curved glowing neon curb rails along entry off-ramp
  for (const edgeSide of [-1, 1]) {
    const railGeo = buildCurvedRailTube(
      zEntryStart,
      zEntryEnd,
      entryEdgeX,
      trackX,
      edgeSide * (deckHalfW + 0.08),
      0.16,
      0.18,
      0.09,
      16
    );
    const rail = new THREE.Mesh(
      railGeo,
      edgeSide === side ? neonMat : goldNeonMat
    );
    group.add(rail);
  }

  // Glowing golden/cyan entry chevron bollards flanking the off-ramp!
  const bollardSteps = 6;
  for (let i = 0; i <= bollardSteps; i++) {
    const t = i / bollardSteps;
    const ease = 0.5 - 0.5 * Math.cos(t * Math.PI);
    const cx = entryEdgeX + (trackX - entryEdgeX) * ease;
    const cz = zEntryStart + (zEntryEnd - zEntryStart) * t;
    const accentMat = i % 2 === 0 ? goldNeonMat : neonMat;

    for (const edgeSide of [-1, 1]) {
      // Skip the very first inner bollard right on the highway edge so players never clip it
      if (i === 0 && edgeSide === -side) continue;
      const bx = cx + edgeSide * (deckHalfW + 0.35);

      const post = new THREE.Mesh(sharedGeo.bollardPost, sharedDarkSteelMat);
      post.position.set(bx, 0.69, cz);
      group.add(post);

      const ring = new THREE.Mesh(sharedGeo.bollardRing, accentMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(bx, 1.05, cz);
      group.add(ring);

      const cap = new THREE.Mesh(sharedGeo.bollardCap, accentMat);
      cap.position.set(bx, 1.5, cz);
      group.add(cap);
    }
  }

  // --------------------------------------------------------------------------
  // B) TOWERING NEON ENTRY SIGN ARCHWAY (z = +halfL - 4, x = side * 10.5)
  // --------------------------------------------------------------------------
  const entryArchZ = halfL - 4;
  const entryArchX = side * 10.5;
  const entryArchGroup = new THREE.Group();
  entryArchGroup.position.set(entryArchX, 0, entryArchZ);

  const archClearY = 6.9;
  const innerPylonLocalX = -side * 2.15; // x ~ side * 8.35 (clear outside main road ±7.8)
  const outerPylonLocalX = side * 4.55;  // x ~ side * 15.05 (clear outside off-ramp)
  const archMidLocalX = (innerPylonLocalX + outerPylonLocalX) * 0.5;
  const archSpanW = Math.abs(outerPylonLocalX - innerPylonLocalX);

  for (const px of [innerPylonLocalX, outerPylonLocalX]) {
    const col = new THREE.Mesh(sharedGeo.unitCyl8, sharedDarkSteelMat);
    col.scale.set(0.24, archClearY + 1.9, 0.24);
    col.position.set(px, (archClearY + 1.9) * 0.5, 0);
    entryArchGroup.add(col);

    const glowBlade = new THREE.Mesh(sharedGeo.unitBox, goldNeonMat);
    glowBlade.scale.set(0.12, archClearY + 1.3, 0.14);
    glowBlade.position.set(px, (archClearY + 1.3) * 0.5, 0.26);
    entryArchGroup.add(glowBlade);

    const plinth = new THREE.Mesh(sharedGeo.unitBox, sharedGunmetalMat);
    plinth.scale.set(0.95, 0.75, 1.15);
    plinth.position.set(px, 0.375, 0);
    entryArchGroup.add(plinth);

    const topBeacon = new THREE.Mesh(sharedGeo.beaconOrb, neonMat);
    topBeacon.position.set(px, archClearY + 2.05, 0);
    entryArchGroup.add(topBeacon);
  }

  // Overhead support truss bar
  const entryCrossBar = new THREE.Mesh(sharedGeo.unitBox, sharedDarkChromeMat);
  entryCrossBar.scale.set(archSpanW + 1.4, 0.36, 0.52);
  entryCrossBar.position.set(archMidLocalX, archClearY + 1.25, 0);
  entryArchGroup.add(entryCrossBar);

  // Crisp glowing "⚡ BONUS ROUTE!" Canvas2D overhead sign facing approaching player (+Z)
  const cleanLabel = (labelText || '').trim();
  const hasBonusWord = cleanLabel.toLowerCase().includes('bonus route');
  const entryHeadline = '⚡ BONUS ROUTE!';
  const entrySubline =
    cleanLabel && !hasBonusWord ? cleanLabel : 'JACKPOT PRIZE & TURBO REJOIN';
  const entrySignTex = getSidetrackSignTexture(
    entryHeadline,
    entrySubline,
    neonColor,
    side < 0 ? 'left' : 'right',
    'bonus'
  );

  const entrySignBoard = new THREE.Mesh(
    new THREE.BoxGeometry(8.4, 2.65, 0.3),
    [
      sharedDarkSteelMat,
      sharedDarkSteelMat,
      goldNeonMat,
      neonMat,
      new THREE.MeshBasicMaterial({ map: entrySignTex }), // +Z facing player!
      sharedDarkSteelMat,
    ]
  );
  // Centered right at x = side * 10.5 (local x = 0) so players on the highway spot it instantly!
  entrySignBoard.position.set(0, archClearY + 0.55, 0.35);
  entryArchGroup.add(entrySignBoard);

  group.add(entryArchGroup);

  // --------------------------------------------------------------------------
  // C) MAIN BONUS SIDETRACK DECK (+halfL - rampLen -> -halfL + rampLen)
  // --------------------------------------------------------------------------
  const mainDeckTex = getSidetrackDeckTexture(neonColor, false).clone();
  mainDeckTex.needsUpdate = true;
  mainDeckTex.wrapS = THREE.RepeatWrapping;
  mainDeckTex.wrapT = THREE.RepeatWrapping;
  mainDeckTex.repeat.set(1, Math.max(2, straightLen / 13));

  const mainDeck = new THREE.Mesh(
    new THREE.PlaneGeometry(deckWidth, straightLen),
    new THREE.MeshStandardMaterial({
      map: mainDeckTex,
      emissive: new THREE.Color(0xffffff),
      emissiveMap: mainDeckTex,
      emissiveIntensity: 0.38,
      metalness: 0.45,
      roughness: 0.28,
    })
  );
  mainDeck.rotation.x = -Math.PI / 2;
  mainDeck.position.set(trackX, deckY, 0);
  mainDeck.receiveShadow = true;
  group.add(mainDeck);

  // Solid architectural elevated slab beneath main sidetrack deck
  const mainDeckSlab = new THREE.Mesh(sharedGeo.unitBox, sharedDarkChromeMat);
  mainDeckSlab.scale.set(deckWidth + 0.5, 0.24, straightLen);
  mainDeckSlab.position.set(trackX, -0.07, 0);
  group.add(mainDeckSlab);

  // Glowing neon curb rails along both edges of the main bonus deck
  for (const edgeSide of [-1, 1]) {
    const curbBase = new THREE.Mesh(sharedGeo.unitBox, sharedDarkSteelMat);
    curbBase.scale.set(0.28, 0.24, straightLen);
    curbBase.position.set(trackX + edgeSide * (deckHalfW + 0.14), 0.14, 0);
    group.add(curbBase);

    const curbGlow = new THREE.Mesh(
      sharedGeo.unitBox,
      edgeSide === side ? neonMat : goldNeonMat
    );
    curbGlow.scale.set(0.14, 0.14, straightLen);
    curbGlow.position.set(trackX + edgeSide * (deckHalfW + 0.12), 0.3, 0);
    group.add(curbGlow);
  }

  // Sleek VIP cyber light-posts lining the outer edge of the bonus track
  const postCount = Math.max(2, Math.floor(straightLen / 22));
  const postSpacing = straightLen / postCount;
  for (let i = 0; i <= postCount; i++) {
    const pz = straightLen * 0.5 - i * postSpacing;
    const outerX = trackX + side * (deckHalfW + 0.55);

    const mast = new THREE.Mesh(sharedGeo.unitCyl8, sharedDarkSteelMat);
    mast.scale.set(0.13, 5.4, 0.13);
    mast.position.set(outerX, 2.7, pz);
    group.add(mast);

    // Cantilever light arm angling inward over the bonus track
    const arm = new THREE.Mesh(sharedGeo.unitBox, sharedDarkChromeMat);
    arm.scale.set(2.3, 0.16, 0.18);
    arm.position.set(outerX - side * 1.05, 5.25, pz);
    group.add(arm);

    const lamp = new THREE.Mesh(
      sharedGeo.unitBox,
      i % 2 === 0 ? goldNeonMat : neonMat
    );
    lamp.scale.set(1.65, 0.1, 0.24);
    lamp.position.set(outerX - side * 1.2, 5.14, pz);
    group.add(lamp);
  }

  // --------------------------------------------------------------------------
  // D) QUICK-RECONNECT CURVED TURBO EXIT RAMP (-halfL + rampLen -> -halfL)
  // --------------------------------------------------------------------------
  const zExitStart = -halfL + rampLen;
  const zExitEnd = -halfL;

  const exitDeckTex = getSidetrackDeckTexture('#10e878', true);
  const exitDeckMat = new THREE.MeshStandardMaterial({
    map: exitDeckTex,
    emissive: new THREE.Color(0xffffff),
    emissiveMap: exitDeckTex,
    emissiveIntensity: 0.44,
    metalness: 0.42,
    roughness: 0.28,
  });

  const exitDeckGeo = buildCurvedConnectorDeck(
    zExitStart,
    zExitEnd,
    trackX,
    exitEdgeX,
    deckWidth,
    deckY,
    0.04,
    16
  );
  const exitDeck = new THREE.Mesh(exitDeckGeo, exitDeckMat);
  exitDeck.receiveShadow = true;
  group.add(exitDeck);

  const exitUnderGeo = buildCurvedConnectorDeck(
    zExitStart,
    zExitEnd,
    trackX,
    exitEdgeX,
    deckWidth + 0.4,
    -0.08,
    -0.08,
    12
  );
  const exitUnder = new THREE.Mesh(exitUnderGeo, sharedObsidianMat);
  group.add(exitUnder);

  // Emerald & gold glowing curved exit rails
  for (const edgeSide of [-1, 1]) {
    const railGeo = buildCurvedRailTube(
      zExitStart,
      zExitEnd,
      trackX,
      exitEdgeX,
      edgeSide * (deckHalfW + 0.08),
      0.18,
      0.16,
      0.095,
      16
    );
    const rail = new THREE.Mesh(
      railGeo,
      edgeSide === side ? emeraldNeonMat : goldNeonMat
    );
    group.add(rail);
  }

  // Bright emerald/gold Turbo Reconnect Launch Lip right at the rejoin curve
  const lipW = 5.4;
  const lipL = 5.6;
  const lipH = 0.78;
  const lipShape = new THREE.Shape();
  lipShape.moveTo(-lipL * 0.5, 0);
  lipShape.lineTo(lipL * 0.5, 0);
  lipShape.lineTo(-lipL * 0.5, lipH);
  lipShape.closePath();
  const lipWedgeGeo = new THREE.ExtrudeGeometry(lipShape, {
    depth: lipW,
    bevelEnabled: false,
  });
  lipWedgeGeo.translate(0, 0, -lipW * 0.5);
  lipWedgeGeo.rotateY(-Math.PI / 2);

  const turboLipGroup = new THREE.Group();
  const lipZ = zExitEnd + 3.4;
  const lipT = (zExitStart - lipZ) / Math.max(1, zExitStart - zExitEnd);
  const lipEase = 0.5 - 0.5 * Math.cos(lipT * Math.PI);
  const lipX = trackX + (exitEdgeX - trackX) * lipEase;
  turboLipGroup.position.set(lipX, 0.04, lipZ);
  // Angle subtly toward the main highway center so the jump slingshots back cleanly!
  turboLipGroup.rotation.y = side * 0.24;

  const lipBody = new THREE.Mesh(lipWedgeGeo, sharedDarkChromeMat);
  turboLipGroup.add(lipBody);

  const lipSlopeLen = Math.hypot(lipL, lipH);
  const lipSlopeAng = Math.atan2(lipH, lipL);
  const lipDeck = new THREE.Mesh(
    new THREE.PlaneGeometry(lipW * 0.94, lipSlopeLen),
    new THREE.MeshStandardMaterial({
      map: getHugeBoostChevronTexture('#10e878', '#ffb703'),
      emissive: new THREE.Color(0xffffff),
      emissiveMap: getHugeBoostChevronTexture('#10e878', '#ffb703'),
      emissiveIntensity: 0.62,
      roughness: 0.26,
      metalness: 0.4,
    })
  );
  lipDeck.position.set(0, lipH * 0.5 + 0.03, 0);
  lipDeck.rotation.x = -Math.PI / 2 + lipSlopeAng;
  turboLipGroup.add(lipDeck);

  // Glowing emerald launch-edge bar & twin turbo lip beacons
  const lipEdgeBar = new THREE.Mesh(sharedGeo.unitBox, emeraldNeonMat);
  lipEdgeBar.scale.set(lipW + 0.24, 0.14, 0.2);
  lipEdgeBar.position.set(0, lipH + 0.03, -lipL * 0.5);
  turboLipGroup.add(lipEdgeBar);

  for (const s of [-1, 1]) {
    const lipPost = new THREE.Mesh(sharedGeo.unitCyl8, emeraldNeonMat);
    lipPost.scale.set(0.08, lipH + 0.75, 0.08);
    lipPost.position.set(s * (lipW * 0.5 + 0.14), (lipH + 0.75) * 0.5, -lipL * 0.5);
    turboLipGroup.add(lipPost);

    const lipOrb = new THREE.Mesh(sharedGeo.smallOrb, goldNeonMat);
    lipOrb.position.set(s * (lipW * 0.5 + 0.14), lipH + 0.84, -lipL * 0.5);
    turboLipGroup.add(lipOrb);
  }
  group.add(turboLipGroup);

  // Overhead "⚡ REJOIN TRACK!" neon archway above the curved turbo exit
  const exitArchZ = zExitStart - rampLen * 0.45;
  const exitArchX = (trackX + exitEdgeX) * 0.5 + side * 0.8;
  const exitArchGroup = new THREE.Group();
  exitArchGroup.position.set(exitArchX, 0, exitArchZ);

  const exitClearY = 6.6;
  for (const s of [-1, 1]) {
    const px = s * 3.85;
    const col = new THREE.Mesh(sharedGeo.unitCyl8, sharedDarkSteelMat);
    col.scale.set(0.22, exitClearY + 1.6, 0.22);
    col.position.set(px, (exitClearY + 1.6) * 0.5, 0);
    exitArchGroup.add(col);

    const strip = new THREE.Mesh(sharedGeo.unitBox, emeraldNeonMat);
    strip.scale.set(0.11, exitClearY + 1.0, 0.13);
    strip.position.set(px, (exitClearY + 1.0) * 0.5, 0.22);
    exitArchGroup.add(strip);

    const orb = new THREE.Mesh(sharedGeo.beaconOrb, goldNeonMat);
    orb.position.set(px, exitClearY + 1.75, 0);
    exitArchGroup.add(orb);
  }

  const exitBeam = new THREE.Mesh(sharedGeo.unitBox, sharedDarkChromeMat);
  exitBeam.scale.set(8.4, 0.34, 0.48);
  exitBeam.position.set(0, exitClearY + 1.05, 0);
  exitArchGroup.add(exitBeam);

  const rejoinSignTex = getSidetrackSignTexture(
    '⚡ REJOIN TRACK!',
    'TURBO MERGE BOOST AHEAD',
    '#10e878',
    side < 0 ? 'right' : 'left', // point back toward main highway!
    'rejoin'
  );
  const exitSignBoard = new THREE.Mesh(
    new THREE.BoxGeometry(7.8, 2.45, 0.28),
    [
      sharedDarkSteelMat,
      sharedDarkSteelMat,
      goldNeonMat,
      emeraldNeonMat,
      new THREE.MeshBasicMaterial({ map: rejoinSignTex }),
      sharedDarkSteelMat,
    ]
  );
  exitSignBoard.position.set(0, exitClearY + 0.45, 0.32);
  exitArchGroup.add(exitSignBoard);

  group.add(exitArchGroup);

  return group;
}

// ============================================================================
// 5. SPECIAL SIDETRACK JACKPOT PRIZE VAULT
// ============================================================================

export function createSpecialPrizeMesh(): THREE.Group {
  const group = new THREE.Group();
  const hoverY = 1.68;

  const goldCoreMat = new THREE.MeshStandardMaterial({
    color: 0xffc414,
    emissive: 0xd98000,
    emissiveIntensity: 0.62,
    metalness: 0.92,
    roughness: 0.14,
  });
  const cyanHoloMat = makeNeonEmissiveMat('#00d9f5', '#00d9f5', 0.78);
  const goldHoloMat = makeNeonEmissiveMat('#ffb703', '#ffb703', 0.74);
  const magentaGemMat = makeNeonEmissiveMat('#ff1f8e', '#ff1f8e', 0.76);

  // Core floating golden faceted diamond-trophy chest vault
  const core = new THREE.Group();
  core.position.y = hoverY;

  const diamond = new THREE.Mesh(sharedGeo.prizeDiamond, goldCoreMat);
  diamond.scale.set(0.96, 1.32, 0.96);
  core.add(diamond);

  // Armored dark-obsidian & gold treasure-vault equatorial clasp frame
  const claspRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.68, 0.085, 8, 20),
    sharedDarkChromeMat
  );
  claspRing.rotation.x = Math.PI / 2;
  core.add(claspRing);

  const claspGoldRim = new THREE.Mesh(
    new THREE.TorusGeometry(0.71, 0.032, 6, 20),
    goldHoloMat
  );
  claspGoldRim.rotation.x = Math.PI / 2;
  core.add(claspGoldRim);

  // 4 glowing cyan vault lock gems around the equator
  for (let i = 0; i < 4; i++) {
    const ang = (i / 4) * Math.PI * 2;
    const gem = new THREE.Mesh(sharedGeo.prizeGemNode, cyanHoloMat);
    gem.position.set(Math.cos(ang) * 0.74, 0, Math.sin(ang) * 0.74);
    core.add(gem);
  }

  // Floating golden Star Crown Halo perched above the diamond trophy apex!
  const crown = new THREE.Group();
  crown.position.y = 1.06;

  const crownBase = new THREE.Mesh(sharedGeo.prizeCrownRing, goldHoloMat);
  crownBase.rotation.x = Math.PI / 2;
  crown.add(crownBase);

  for (let i = 0; i < 5; i++) {
    const ang = (i / 5) * Math.PI * 2;
    const spike = new THREE.Mesh(sharedGeo.prizeCrownSpike, goldCoreMat);
    spike.position.set(Math.cos(ang) * 0.4, 0.14, Math.sin(ang) * 0.4);
    spike.rotation.z = -Math.cos(ang) * 0.2;
    spike.rotation.x = Math.sin(ang) * 0.2;
    crown.add(spike);

    const tipGem = new THREE.Mesh(sharedGeo.prizeGemNode, i % 2 === 0 ? cyanHoloMat : magentaGemMat);
    tipGem.scale.setScalar(0.55);
    tipGem.position.set(Math.cos(ang) * 0.43, 0.28, Math.sin(ang) * 0.43);
    crown.add(tipGem);
  }
  core.add(crown);

  group.add(core);

  // Outer counter-rotating glowing cyan holographic gyro ring
  const ringA = new THREE.Mesh(sharedGeo.prizeRingA, cyanHoloMat);
  ringA.position.y = hoverY;
  ringA.rotation.set(0.68, 0.15, 0.34);

  for (let i = 0; i < 4; i++) {
    const ang = (i / 4) * Math.PI * 2;
    const node = new THREE.Mesh(sharedGeo.prizeGemNode, goldHoloMat);
    node.position.set(Math.cos(ang) * 1.24, Math.sin(ang) * 1.24, 0);
    ringA.add(node);
  }
  group.add(ringA);

  // Inner counter-rotating glowing gold holographic gyro ring
  const ringB = new THREE.Mesh(sharedGeo.prizeRingB, goldHoloMat);
  ringB.position.y = hoverY;
  ringB.rotation.set(-0.72, 0.88, -0.26);

  for (let i = 0; i < 4; i++) {
    const ang = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const pip = new THREE.Mesh(sharedGeo.prizeGemNode, magentaGemMat);
    pip.scale.setScalar(0.78);
    pip.position.set(Math.cos(ang) * 0.96, Math.sin(ang) * 0.96, 0);
    ringB.add(pip);
  }
  group.add(ringB);

  // Ground holo-target ring & soft translucent vertical prize beacon aura
  const floorRing = new THREE.Mesh(sharedGeo.prizeFloorRing, cyanHoloMat);
  floorRing.rotation.x = Math.PI / 2;
  floorRing.position.y = 0.08;
  group.add(floorRing);

  const floorInnerRing = new THREE.Mesh(sharedGeo.prizeFloorRing, goldHoloMat);
  floorInnerRing.rotation.x = Math.PI / 2;
  floorInnerRing.scale.setScalar(0.66);
  floorInnerRing.position.y = 0.09;
  group.add(floorInnerRing);

  const beaconColumn = new THREE.Mesh(
    sharedGeo.prizeBeaconCone,
    new THREE.MeshBasicMaterial({
      color: 0x00d9f5,
      transparent: true,
      opacity: 0.12,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  beaconColumn.position.y = 0.06;
  group.add(beaconColumn);

  group.userData.core = core;
  group.userData.ringA = ringA;
  group.userData.ringB = ringB;
  return group;
}

// ============================================================================
// 6. OVERHEAD HIGHWAY ZONE BANNER GANTRY ARCHWAY
// ============================================================================

export function createZoneBannerGantryMesh(
  zoneNumber: number,
  zoneName: string,
  subtitle: string,
  accentHex: string
): THREE.Group {
  const group = new THREE.Group();

  const spanX = 9.15; // Clear outside guardrails (±8.6)
  const clearY = 18.5; // Sky-high clearance so even max Mega Ramp + Glide liftoffs never clip the overhead sign!

  const accentMat = makeNeonEmissiveMat(accentHex, '#00d9f5', 0.72);
  const goldMat = makeNeonEmissiveMat('#ffb703', '#ffb703', 0.72);

  // Twin futuristic angled truss towers flanking the highway
  for (const s of [-1, 1]) {
    // Front & rear vertical steel columns
    for (const cz of [-0.48, 0.48]) {
      const col = new THREE.Mesh(sharedGeo.unitCyl8, sharedDarkSteelMat);
      col.scale.set(0.24, clearY + 2.2, 0.24);
      col.position.set(s * spanX, (clearY + 2.2) * 0.5, cz);
      group.add(col);
    }

    // Diagonal steel truss cross-braces between front & rear columns
    for (let y = 1.6; y < clearY + 1.2; y += 2.2) {
      const brace = new THREE.Mesh(sharedGeo.unitBox, sharedGunmetalMat);
      brace.scale.set(0.14, 1.45, 0.14);
      brace.position.set(s * spanX, y, 0);
      brace.rotation.x = ((Math.round(y) % 2 === 0) ? 1 : -1) * 0.72;
      group.add(brace);
    }

    // Vertical glowing neon blade facing oncoming traffic (+Z)
    const neonBlade = new THREE.Mesh(sharedGeo.unitBox, accentMat);
    neonBlade.scale.set(0.16, clearY + 1.5, 0.16);
    neonBlade.position.set(s * (spanX - 0.34), (clearY + 1.5) * 0.5, 0.55);
    group.add(neonBlade);

    // Armored foundation pedestal
    const pedestal = new THREE.Mesh(sharedGeo.unitBox, sharedDarkChromeMat);
    pedestal.scale.set(1.55, 0.95, 2.0);
    pedestal.position.set(s * spanX, 0.475, 0);
    group.add(pedestal);

    // Swept neon shoulder wing fin & glowing top beacon
    const shoulderWing = new THREE.Mesh(sharedGeo.unitBox, sharedDarkChromeMat);
    shoulderWing.scale.set(1.75, 0.42, 0.9);
    shoulderWing.position.set(s * (spanX + 0.65), clearY + 1.85, 0);
    shoulderWing.rotation.z = s * 0.35;
    group.add(shoulderWing);

    const wingTip = new THREE.Mesh(sharedGeo.beaconOrb, goldMat);
    wingTip.position.set(s * (spanX + 1.38), clearY + 2.18, 0);
    group.add(wingTip);
  }

  // Horizontal overhead double-chord steel space-frame truss
  const topChord = new THREE.Mesh(sharedGeo.unitBox, sharedDarkChromeMat);
  topChord.scale.set(spanX * 2 + 1.0, 0.38, 1.05);
  topChord.position.set(0, clearY + 2.0, 0);
  group.add(topChord);

  const botChord = new THREE.Mesh(sharedGeo.unitBox, sharedDarkChromeMat);
  botChord.scale.set(spanX * 2 + 1.0, 0.34, 1.05);
  botChord.position.set(0, clearY - 0.15, 0);
  group.add(botChord);

  // Top glowing accent light rail across the full crown
  const crownStrip = new THREE.Mesh(sharedGeo.unitBox, accentMat);
  crownStrip.scale.set(spanX * 2 - 0.4, 0.14, 0.18);
  crownStrip.position.set(0, clearY + 2.26, 0.48);
  group.add(crownStrip);

  // Massive crisp Canvas2D Zone Announcement Banner facing +Z (oncoming player)
  const bannerTex = getZoneBannerTexture(zoneNumber, zoneName, subtitle, accentHex);
  const bannerMesh = new THREE.Mesh(
    new THREE.BoxGeometry(14.4, 3.65, 0.36),
    [
      sharedDarkSteelMat,
      sharedDarkSteelMat,
      goldMat,
      accentMat,
      new THREE.MeshBasicMaterial({ map: bannerTex }), // +Z front facing oncoming player!
      sharedDarkSteelMat,
    ]
  );
  bannerMesh.position.set(0, clearY + 0.9, 0.56);
  group.add(bannerMesh);

  // Under-sign glowing floodlight accent bar
  const underLight = new THREE.Mesh(sharedGeo.unitBox, goldMat);
  underLight.scale.set(11.6, 0.12, 0.16);
  underLight.position.set(0, clearY - 1.06, 0.92);
  group.add(underLight);

  return group;
}

// ============================================================================
// 7. WALL-RUN SKYSCRAPER BUILDING FACADE (Run Up & Across Vertical Neon Walls!)
// ============================================================================

const wallRunTextureCache = new Map<string, THREE.CanvasTexture>();

function getWallRunFacadeTexture(neonPrimary: string, neonSecondary: string): THREE.CanvasTexture {
  const key = `${neonPrimary}|${neonSecondary}`;
  const cached = wallRunTextureCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Sleek dark obsidian cyber-skyscraper glass facade
  ctx.fillStyle = '#090e20';
  ctx.fillRect(0, 0, 512, 512);

  // Glowing neon skyscraper window grid
  for (let row = 0; row < 10; row++) {
    for (let col = 0; col < 8; col++) {
      const wx = 18 + col * 60;
      const wy = 18 + row * 48;
      const lit = ((row * 7 + col * 13) % 5) !== 0;
      ctx.fillStyle = lit
        ? (row + col) % 3 === 0
          ? neonPrimary
          : (row + col) % 3 === 1
            ? neonSecondary
            : '#ffd426'
        : 'rgba(18, 28, 56, 0.9)';
      ctx.globalAlpha = lit ? 0.42 : 0.85;
      ctx.fillRect(wx, wy, 42, 26);
    }
  }
  ctx.globalAlpha = 1;

  // Bold glowing horizontal Wall-Run Track Strip running right across the building wall!
  ctx.fillStyle = 'rgba(8, 16, 36, 0.86)';
  ctx.fillRect(0, 210, 512, 118);

  ctx.strokeStyle = neonPrimary;
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(0, 214);
  ctx.lineTo(512, 214);
  ctx.moveTo(0, 324);
  ctx.lineTo(512, 324);
  ctx.stroke();

  // Glowing directional wall-run chevron arrows along the glass wall
  ctx.fillStyle = '#ffd426';
  for (let x = 28; x < 512; x += 96) {
    ctx.beginPath();
    ctx.moveTo(x, 238);
    ctx.lineTo(x + 42, 269);
    ctx.lineTo(x, 300);
    ctx.lineTo(x + 18, 300);
    ctx.lineTo(x + 60, 269);
    ctx.lineTo(x + 18, 238);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(4, 1);
  tex.needsUpdate = true;
  wallRunTextureCache.set(key, tex);
  return tex;
}

function createWallRunSignTexture(side: -1 | 1, accentHex: string): THREE.CanvasTexture {
  const key = `wallsign|${side}|${accentHex}`;
  const cached = wallRunTextureCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 160;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#091024';
  ctx.fillRect(0, 0, 512, 160);
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, 496, 144);

  ctx.fillStyle = '#ffd426';
  ctx.font = '900 44px "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const arrow = side < 0 ? '↖ WALL-RUN BUILDING!' : 'WALL-RUN BUILDING! ↗';
  ctx.fillText(arrow, 256, 62);

  ctx.fillStyle = '#ffffff';
  ctx.font = '700 26px "Chakra Petch", sans-serif';
  ctx.fillText('CLIMB THE SKYSCRAPER FOR ROOFTOP BOOST!', 256, 114);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  wallRunTextureCache.set(key, tex);
  return tex;
}

/**
 * Towering neon cyber-skyscraper wall-run facade right beside the outer lane (`x = side * 7.4`),
 * complete with a curved quarter-pipe climb ramp at entry (+length/2), vertical neon glass
 * wall-run track, glowing "WALL-RUN BUILDING!" sign, and rooftop launch ramp at exit (-length/2)!
 */
export type WallRunStyle =
  | 'cyber_glass'
  | 'graffiti_brick'
  | 'canyon_rock'
  | 'neon_billboard'
  | 'crystal_ice';

const styleFacadeTexCache = new Map<string, THREE.CanvasTexture>();

function getStyledWallFacadeTexture(
  style: WallRunStyle,
  neonPrimary: string,
  neonSecondary: string
): THREE.CanvasTexture {
  if (style === 'cyber_glass') return getWallRunFacadeTexture(neonPrimary, neonSecondary);
  const key = `${style}_${neonPrimary}_${neonSecondary}`;
  const cached = styleFacadeTexCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    if (style === 'graffiti_brick') {
      ctx.fillStyle = '#3b1d18';
      ctx.fillRect(0, 0, 512, 256);
      // Brick courses
      ctx.strokeStyle = '#1f0d0a';
      ctx.lineWidth = 2;
      for (let y = 0; y < 256; y += 16) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(512, y);
        ctx.stroke();
        const off = (y / 16) % 2 === 0 ? 0 : 18;
        for (let x = off; x < 512; x += 36) {
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x, y + 16);
          ctx.stroke();
        }
      }
      // Vibrant street-art graffiti mural
      const g = ctx.createLinearGradient(40, 60, 470, 200);
      g.addColorStop(0, '#ff2a85');
      g.addColorStop(0.5, '#ffd426');
      g.addColorStop(1, '#00f5ff');
      ctx.fillStyle = g;
      ctx.font = '900 72px Impact, Arial Black, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.strokeStyle = '#09090b';
      ctx.lineWidth = 10;
      ctx.strokeText('STACKMAN', 256, 132);
      ctx.fillText('STACKMAN', 256, 132);
      ctx.fillStyle = '#39ff14';
      ctx.font = '900 28px Arial Black, sans-serif';
      ctx.fillText('★ WALL RUN ★', 256, 198);
    } else if (style === 'canyon_rock') {
      const g = ctx.createLinearGradient(0, 0, 0, 256);
      g.addColorStop(0, '#c2410c');
      g.addColorStop(0.45, '#9a3412');
      g.addColorStop(0.8, '#7c2d12');
      g.addColorStop(1, '#431407');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 512, 256);
      // Horizontal canyon sandstone strata
      for (let i = 0; i < 14; i++) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 200, 120, 0.22)' : 'rgba(40, 12, 4, 0.28)';
        ctx.fillRect(0, i * 18, 512, 7 + (i % 3) * 3);
      }
      ctx.fillStyle = '#ffb703';
      ctx.fillRect(0, 122, 512, 8);
    } else if (style === 'neon_billboard') {
      ctx.fillStyle = '#09051a';
      ctx.fillRect(0, 0, 512, 256);
      ctx.strokeStyle = neonPrimary || '#00f5ff';
      ctx.lineWidth = 6;
      ctx.strokeRect(10, 10, 492, 236);
      // Glowing arcade LED blocks
      for (let i = 0; i < 8; i++) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 31, 143, 0.35)' : 'rgba(0, 245, 255, 0.35)';
        ctx.fillRect(24 + i * 58, 28, 46, 200);
      }
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 54px Impact, Arial Black, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('TURBO RUN', 256, 128);
    } else {
      // crystal_ice
      const g = ctx.createLinearGradient(0, 0, 512, 256);
      g.addColorStop(0, '#0c4a6e');
      g.addColorStop(0.5, '#0891b2');
      g.addColorStop(1, '#312e81');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 512, 256);
      ctx.strokeStyle = 'rgba(186, 230, 253, 0.55)';
      ctx.lineWidth = 3;
      for (let i = 0; i < 12; i++) {
        ctx.beginPath();
        ctx.moveTo(i * 48, 0);
        ctx.lineTo(i * 48 + 32, 128);
        ctx.lineTo(i * 48 - 14, 256);
        ctx.stroke();
      }
      ctx.fillStyle = '#7cffc4';
      ctx.fillRect(0, 118, 512, 6);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(3, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  styleFacadeTexCache.set(key, tex);
  return tex;
}

export function createWallRunBuildingMesh(
  side: -1 | 1,
  length: number,
  neonPrimary: string,
  neonSecondary: string,
  style: WallRunStyle = 'cyber_glass'
): THREE.Group {
  const group = new THREE.Group();
  const halfLen = length * 0.5;
  const wallX = side * 7.6;
  const wallHeight = style === 'canyon_rock' ? 12.8 : style === 'graffiti_brick' ? 11.8 : 14.5;
  const buildingDepth = 9.0;

  const styleColors: Record<WallRunStyle, { body: number; trim: string; emissiveInt: number }> = {
    cyber_glass: { body: 0x0b1228, trim: neonPrimary, emissiveInt: 0.36 },
    graffiti_brick: { body: 0x2b1512, trim: '#ff2a85', emissiveInt: 0.42 },
    canyon_rock: { body: 0x5c2410, trim: '#ff9a3c', emissiveInt: 0.32 },
    neon_billboard: { body: 0x100826, trim: neonSecondary, emissiveInt: 0.55 },
    crystal_ice: { body: 0x0a2540, trim: '#7cffc4', emissiveInt: 0.48 },
  };
  const sc = styleColors[style];

  const pCol = new THREE.Color(sc.trim);
  const sCol = new THREE.Color(neonSecondary);

  const facadeTex = getStyledWallFacadeTexture(style, neonPrimary, neonSecondary);
  const facadeMat = new THREE.MeshStandardMaterial({
    map: facadeTex,
    roughness: style === 'canyon_rock' || style === 'graffiti_brick' ? 0.65 : 0.28,
    metalness: style === 'crystal_ice' ? 0.6 : 0.35,
    emissive: pCol,
    emissiveMap: facadeTex,
    emissiveIntensity: sc.emissiveInt,
  });

  const bodyMat = new THREE.MeshStandardMaterial({
    color: sc.body,
    roughness: style === 'canyon_rock' ? 0.85 : 0.45,
    metalness: style === 'canyon_rock' ? 0.15 : 0.55,
  });

  const neonTrimMat = new THREE.MeshStandardMaterial({
    color: pCol,
    emissive: pCol,
    emissiveIntensity: 0.72,
    roughness: 0.2,
  });

  const goldTrimMat = new THREE.MeshStandardMaterial({
    color: 0xffd426,
    emissive: 0xffb703,
    emissiveIntensity: 0.72,
    roughness: 0.2,
  });

  // 1. Main Towering Wall Volume
  const mainBody = new THREE.Mesh(
    new THREE.BoxGeometry(buildingDepth, wallHeight, length - 12),
    bodyMat
  );
  mainBody.position.set(wallX + side * (buildingDepth * 0.5), wallHeight * 0.5, 0);
  group.add(mainBody);

  // Inner highway-facing Wall-Run Facade
  const facadePlane = new THREE.Mesh(
    new THREE.PlaneGeometry(length - 12, wallHeight),
    facadeMat
  );
  facadePlane.position.set(wallX - side * 0.06, wallHeight * 0.5, 0);
  facadePlane.rotation.y = side > 0 ? -Math.PI * 0.5 : Math.PI * 0.5;
  group.add(facadePlane);

  // Glowing roof edge neon cornice
  const roofTrim = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, length - 10), neonTrimMat);
  roofTrim.position.set(wallX, wallHeight + 0.1, 0);
  group.add(roofTrim);

  // Illuminated horizontal running rail guide along the building wall at y = 5.2
  const wallRail = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.24, length - 14), goldTrimMat);
  wallRail.position.set(wallX - side * 0.22, 5.2, 0);
  group.add(wallRail);

  // 2. Curved Quarter-Pipe Entry Climb Ramp (sweeps outer edge UP onto the wall!)
  const rampSegs = 6;
  const entryLen = 18;
  for (let i = 0; i < rampSegs; i++) {
    const t0 = i / rampSegs;
    const t1 = (i + 1) / rampSegs;
    const tm = (t0 + t1) * 0.5;
    const segLen = entryLen / rampSegs + 0.3;
    const segZ = halfLen - tm * entryLen;
    const segY = Math.pow(tm, 1.35) * 5.0;
    const segX = side * (4.6 + tm * 2.8);
    // Positive Z rotation for +X (right) wall lifts outer edge UP & points surface normal inward toward road!
    const bankAngle = side * tm * 1.18;

    const seg = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 0.22, segLen),
      i % 2 === 0 ? neonTrimMat : goldTrimMat
    );
    seg.position.set(segX, segY, segZ);
    seg.rotation.z = bankAngle;
    group.add(seg);
  }

  // 3. Overhead Glowing "WALL-RUN!" Entry Billboard Sign
  const signTex = createWallRunSignTexture(side, sc.trim);
  const signMat = new THREE.MeshBasicMaterial({ map: signTex });
  const signMesh = new THREE.Mesh(new THREE.PlaneGeometry(5.8, 1.85), signMat);
  signMesh.position.set(side * 5.6, 5.6, halfLen + 2);
  group.add(signMesh);

  // 4. Rooftop Exit Launch Ramp curving back toward the highway at z = -halfLen!
  const exitRamp = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.28, 12), goldTrimMat);
  exitRamp.position.set(side * 6.4, 5.8, -halfLen + 4);
  exitRamp.rotation.z = side * 0.65;
  exitRamp.rotation.x = 0.22;
  group.add(exitRamp);

  // Rooftop crown accent
  const crownTower = new THREE.Mesh(
    new THREE.BoxGeometry(4.2, 4.5, 16),
    new THREE.MeshStandardMaterial({
      color: sc.body,
      emissive: sCol,
      emissiveIntensity: 0.28,
      roughness: 0.35,
    })
  );
  crownTower.position.set(wallX + side * 4.0, wallHeight + 2.25, 0);
  group.add(crownTower);

  return group;
}

/**
 * Smooth rolling 3-lane highway hill crest (cosine bell curve: h(u) = peak * 0.5 * (1 - cos(2*PI*u))).
 * Local Z spans [-length/2, +length/2]; matches GameEngine.getHillHeightAt() exactly.
 */
export function createHighwayHillMesh(
  length: number,
  peakHeight: number,
  neonPrimary: string,
  neonSecondary: string
): THREE.Group {
  const group = new THREE.Group();
  const roadW = 14.2;
  const segs = 22;
  const halfL = length * 0.5;

  const hillY = (u: number): number => peakHeight * 0.5 * (1 - Math.cos(2 * Math.PI * u));

  // Build contoured asphalt deck geometry
  const positions: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    const z = halfL - u * length;
    const y = hillY(u) + 0.04;
    positions.push(-roadW * 0.5, y, z, roadW * 0.5, y, z);
    if (i < segs) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, c, b, b, c, d);
    }
  }
  const deckGeo = new THREE.BufferGeometry();
  deckGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  deckGeo.setIndex(indices);
  deckGeo.computeVertexNormals();

  const deckMat = new THREE.MeshStandardMaterial({
    color: 0x111827,
    metalness: 0.25,
    roughness: 0.72,
    side: THREE.DoubleSide,
  });
  group.add(new THREE.Mesh(deckGeo, deckMat));

  // Sloped earth/rock embankment skirt on left & right sides so the hill feels solid
  const skirtMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.2,
    roughness: 0.85,
    side: THREE.DoubleSide,
  });
  for (const side of [-1, 1] as const) {
    const sPos: number[] = [];
    const sIdx: number[] = [];
    for (let i = 0; i <= segs; i++) {
      const u = i / segs;
      const z = halfL - u * length;
      const y = hillY(u) + 0.02;
      sPos.push(side * (roadW * 0.5), y, z, side * (roadW * 0.5 + 3.2), 0, z);
      if (i < segs) {
        const a = i * 2;
        sIdx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
    }
    const sGeo = new THREE.BufferGeometry();
    sGeo.setAttribute('position', new THREE.Float32BufferAttribute(sPos, 3));
    sGeo.setIndex(sIdx);
    sGeo.computeVertexNormals();
    group.add(new THREE.Mesh(sGeo, skirtMat));
  }

  // Neon lane dividers & glowing side curb rails following the hill contour
  const railMatA = new THREE.MeshBasicMaterial({ color: new THREE.Color(neonPrimary || '#00f5ff') });
  const railMatB = new THREE.MeshBasicMaterial({ color: new THREE.Color(neonSecondary || '#ff1f8f') });
  const stepL = length / segs;

  for (let i = 0; i < segs; i++) {
    const u0 = i / segs;
    const u1 = (i + 1) / segs;
    const y0 = hillY(u0);
    const y1 = hillY(u1);
    const zMid = halfL - ((u0 + u1) * 0.5) * length;
    const yMid = (y0 + y1) * 0.5;
    const segLen = Math.hypot(stepL, y1 - y0);
    const pitch = Math.atan2(y1 - y0, stepL);

    // Side glowing guardrails
    for (const s of [-1, 1]) {
      const rail = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, 0.42, segLen + 0.05),
        s < 0 ? railMatA : railMatB
      );
      rail.position.set(s * (roadW * 0.5 - 0.15), yMid + 0.25, zMid);
      rail.rotation.x = pitch;
      group.add(rail);
    }

    // Dashed glowing lane markings at x = ±2.1
    if (i % 2 === 0) {
      for (const lx of [-2.1, 2.1]) {
        const dash = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.05, segLen * 0.65), railMatA);
        dash.position.set(lx, yMid + 0.08, zMid);
        dash.rotation.x = pitch;
        group.add(dash);
      }
    }
  }

  return group;
}

/**
 * Scenic Highway Overpass / Canyon Arch Tunnel with glowing LED ribs & open top skylight
 * so high-flying jumps / Jet Board liftoffs never clip a roof!
 */
export function createScenicTunnelMesh(
  length: number,
  wallColorHex: string,
  accentHex: string
): THREE.Group {
  const group = new THREE.Group();
  const safeLen = Math.max(40, length);
  const halfL = safeLen * 0.5;

  const wallMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(wallColorHex),
    metalness: 0.35,
    roughness: 0.65,
  });
  const ribMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.72,
    roughness: 0.32,
  });
  const glowMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(accentHex) });

  // Solid side tunnel walls curving inward at top while leaving a wide 7.6m open sky slot!
  for (const s of [-1, 1]) {
    const lowerWall = new THREE.Mesh(new THREE.BoxGeometry(1.1, 7.2, safeLen), wallMat);
    lowerWall.position.set(s * 9.2, 3.6, 0);
    group.add(lowerWall);

    const upperSlope = new THREE.Mesh(new THREE.BoxGeometry(1.0, 5.2, safeLen), wallMat);
    upperSlope.position.set(s * 7.6, 9.2, 0);
    upperSlope.rotation.z = s * 0.58;
    group.add(upperSlope);

    // Continuous glowing LED light strip along the tunnel interior wall
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.32, safeLen), glowMat);
    strip.position.set(s * 8.55, 4.6, 0);
    group.add(strip);
  }

  // Structural arch ribs every ~18m along the tunnel
  const ribCount = Math.max(3, Math.round(safeLen / 18) + 1);
  const stepZ = safeLen / (ribCount - 1);
  for (let i = 0; i < ribCount; i++) {
    const z = halfL - i * stepZ;
    for (const s of [-1, 1]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(1.35, 7.6, 1.15), ribMat);
      col.position.set(s * 9.05, 3.8, z);
      group.add(col);

      const arch = new THREE.Mesh(new THREE.BoxGeometry(1.2, 5.4, 1.15), ribMat);
      arch.position.set(s * 7.5, 9.3, z);
      arch.rotation.z = s * 0.58;
      group.add(arch);

      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.25, 2.2, 0.45), glowMat);
      lamp.position.set(s * 8.3, 6.2, z);
      group.add(lamp);
    }
  }

  return group;
}
