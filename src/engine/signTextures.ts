import * as THREE from 'three';
import type { TrafficSignBoard } from '../types';

const signTextureCache = new Map<string, THREE.CanvasTexture>();
const gantryTextureCache = new Map<string, THREE.CanvasTexture>();
const roadTextureCache = new Map<string, THREE.CanvasTexture>();
const fanSignTextureCache = new Map<string, THREE.CanvasTexture>();

const SIGN_FONT_STACK = '"Arial Narrow", "Impact", "Helvetica Neue", Arial, sans-serif';
const SIGN_BOLD_STACK = '"Impact", "Arial Black", "Helvetica Neue", Arial, sans-serif';

function mixHexWithWhite(hex: string, whiteRatio: number): string {
  const c = new THREE.Color(hex);
  const w = new THREE.Color(0xffffff);
  c.lerp(w, Math.min(1, Math.max(0, whiteRatio)));
  return `#${c.getHexString()}`;
}

function hexToRgba(hex: string, alpha: number): string {
  const c = new THREE.Color(hex);
  return `rgba(${Math.round(c.r * 255)}, ${Math.round(c.g * 255)}, ${Math.round(c.b * 255)}, ${alpha})`;
}

function roundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawFittedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  cy: number,
  maxWidth: number,
  baseFontSize: number,
  fontWeight: string,
  fontFamily: string,
  fillStyle: string,
  strokeStyle?: string,
  strokeWidth = 0
): void {
  if (!text) return;
  let size = baseFontSize;
  ctx.font = `${fontWeight} ${size}px ${fontFamily}`;
  const measured = ctx.measureText(text).width;
  if (measured > maxWidth && measured > 0) {
    size = Math.max(12, Math.floor((baseFontSize * maxWidth) / measured));
    ctx.font = `${fontWeight} ${size}px ${fontFamily}`;
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (strokeStyle && strokeWidth > 0) {
    ctx.lineWidth = strokeWidth;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = strokeStyle;
    ctx.strokeText(text, cx, cy);
  }
  ctx.fillStyle = fillStyle;
  ctx.fillText(text, cx, cy);
}

function drawRetroReflectiveSheen(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  intensity = 0.15
): void {
  ctx.save();
  // Crisp upper-left to lower-right glossy enamel specular band
  const gloss = ctx.createLinearGradient(0, 0, w * 0.85, h * 0.95);
  gloss.addColorStop(0.0, `rgba(255,255,255,${intensity * 1.05})`);
  gloss.addColorStop(0.18, `rgba(255,255,255,${intensity * 0.45})`);
  gloss.addColorStop(0.32, 'rgba(255,255,255,0.0)');
  gloss.addColorStop(0.47, `rgba(255,255,255,${intensity * 0.85})`);
  gloss.addColorStop(0.55, `rgba(255,255,255,${intensity * 0.18})`);
  gloss.addColorStop(0.68, 'rgba(255,255,255,0.0)');
  gloss.addColorStop(1.0, `rgba(0,0,0,${intensity * 0.65})`);
  ctx.fillStyle = gloss;
  ctx.fillRect(0, 0, w, h);

  // Clean subtle highway diamond-grade micro-prism sheeting grid
  ctx.strokeStyle = `rgba(255,255,255,${intensity * 0.24})`;
  ctx.lineWidth = 1;
  const step = 24;
  ctx.beginPath();
  for (let x = -h; x < w + h; x += step) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x + h, h);
    ctx.moveTo(x + h, 0);
    ctx.lineTo(x, h);
  }
  ctx.stroke();

  // Subtle retro-reflective glass-bead sparkle flecks
  ctx.fillStyle = `rgba(255,255,255,${intensity * 0.72})`;
  for (let i = 0; i < 36; i++) {
    const sx = ((i * 97 + 31) % (w - 24)) + 12;
    const sy = ((i * 53 + 17) % (h - 24)) + 12;
    const r = i % 3 === 0 ? 1.5 : 0.9;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawMetallicEdgeBevel(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  tracePath: () => void,
  lineWidth = 7
): void {
  ctx.save();
  const bevelGrad = ctx.createLinearGradient(0, 0, w, h);
  bevelGrad.addColorStop(0.0, 'rgba(240, 248, 255, 0.72)');
  bevelGrad.addColorStop(0.42, 'rgba(175, 192, 215, 0.34)');
  bevelGrad.addColorStop(0.65, 'rgba(40, 48, 66, 0.42)');
  bevelGrad.addColorStop(1.0, 'rgba(15, 20, 32, 0.68)');
  tracePath();
  ctx.strokeStyle = bevelGrad;
  ctx.lineWidth = lineWidth;
  ctx.stroke();
  ctx.restore();
}

function drawSteelRivet(ctx: CanvasRenderingContext2D, x: number, y: number, r = 6.5): void {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x + 1.5, y + 2, r, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.fill();

  const grad = ctx.createRadialGradient(x - r * 0.35, y - r * 0.35, 1, x, y, r);
  grad.addColorStop(0, '#f4f8ff');
  grad.addColorStop(0.55, '#99a4b8');
  grad.addColorStop(1, '#3b4252');
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.strokeStyle = 'rgba(20,24,35,0.65)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Bolt slot
  ctx.strokeStyle = 'rgba(30,36,48,0.55)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(x - r * 0.55, y - r * 0.2);
  ctx.lineTo(x + r * 0.55, y + r * 0.2);
  ctx.stroke();
  ctx.restore();
}

function drawMutcdArrow(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  length: number,
  thickness: number,
  angleRad: number,
  color: string
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angleRad);
  ctx.fillStyle = color;

  const halfL = length * 0.5;
  const headL = Math.min(length * 0.44, thickness * 2.1);
  const headW = thickness * 1.45;
  const shaftHalf = thickness * 0.46;

  ctx.beginPath();
  ctx.moveTo(-halfL, -shaftHalf);
  ctx.lineTo(halfL - headL, -shaftHalf);
  ctx.lineTo(halfL - headL - thickness * 0.28, -headW);
  ctx.lineTo(halfL, 0);
  ctx.lineTo(halfL - headL - thickness * 0.28, headW);
  ctx.lineTo(halfL - headL, shaftHalf);
  ctx.lineTo(-halfL, shaftHalf);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  points: number,
  fill: string,
  stroke?: string
): void {
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = (i * Math.PI) / points - Math.PI / 2;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  ctx.restore();
}

function drawMiniInterstateShield(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  label: string
): void {
  ctx.save();
  ctx.translate(cx, cy);
  const w = size;
  const h = size * 1.04;

  // Outer white shield shape
  const shieldPath = () => {
    ctx.beginPath();
    ctx.moveTo(-w * 0.46, -h * 0.42);
    ctx.quadraticCurveTo(0, -h * 0.56, w * 0.46, -h * 0.42);
    ctx.bezierCurveTo(w * 0.54, -h * 0.05, w * 0.42, h * 0.38, 0, h * 0.52);
    ctx.bezierCurveTo(-w * 0.42, h * 0.38, -w * 0.54, -h * 0.05, -w * 0.46, -h * 0.42);
    ctx.closePath();
  };

  shieldPath();
  ctx.fillStyle = '#ffffff';
  ctx.fill();

  ctx.save();
  ctx.scale(0.91, 0.91);
  shieldPath();
  ctx.clip();

  // Blue body
  ctx.fillStyle = '#0047ab';
  ctx.fillRect(-w, -h, w * 2, h * 2);

  // Red top crown
  ctx.fillStyle = '#cf142b';
  ctx.fillRect(-w, -h * 0.6, w * 2, h * 0.42);

  // White divider bar
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(-w, -h * 0.2, w * 2, h * 0.06);
  ctx.restore();

  // Outer crisp stroke
  shieldPath();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(2, size * 0.04);
  ctx.stroke();

  drawFittedText(ctx, 'INTERSTATE', 0, -h * 0.28, w * 0.72, size * 0.14, '900', SIGN_FONT_STACK, '#ffffff');
  drawFittedText(ctx, label, 0, h * 0.12, w * 0.72, size * 0.44, '900', SIGN_BOLD_STACK, '#ffffff');
  ctx.restore();
}

function drawMiniRouteShield(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  topText: string,
  numText: string
): void {
  ctx.save();
  ctx.translate(cx, cy);
  const w = size;
  const h = size * 1.04;

  const drawPath = () => {
    ctx.beginPath();
    ctx.moveTo(-w * 0.36, -h * 0.48);
    ctx.lineTo(w * 0.36, -h * 0.48);
    ctx.quadraticCurveTo(w * 0.38, -h * 0.34, w * 0.48, -h * 0.28);
    ctx.bezierCurveTo(w * 0.48, h * 0.18, w * 0.32, h * 0.4, 0, h * 0.5);
    ctx.bezierCurveTo(-w * 0.32, h * 0.4, -w * 0.48, h * 0.18, -w * 0.48, -h * 0.28);
    ctx.quadraticCurveTo(-w * 0.38, -h * 0.34, -w * 0.36, -h * 0.48);
    ctx.closePath();
  };

  drawPath();
  ctx.fillStyle = '#f8f8f5';
  ctx.fill();
  ctx.lineWidth = Math.max(2.5, size * 0.06);
  ctx.strokeStyle = '#111111';
  ctx.stroke();

  ctx.fillStyle = '#111111';
  ctx.fillRect(-w * 0.42, -h * 0.18, w * 0.84, Math.max(2, size * 0.04));

  drawFittedText(ctx, topText, 0, -h * 0.31, w * 0.65, size * 0.17, '900', SIGN_FONT_STACK, '#111111');
  drawFittedText(ctx, numText, 0, h * 0.15, w * 0.72, size * 0.46, '900', SIGN_BOLD_STACK, '#111111');
  ctx.restore();
}

function drawHighwayRectOrBanner(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  board: TrafficSignBoard
): void {
  const isHolo =
    board.country === 'BORDER' ||
    board.id.toLowerCase().includes('holo') ||
    board.id.toLowerCase().includes('border');

  ctx.clearRect(0, 0, w, h);

  // Outer sign fill
  roundedRectPath(ctx, 4, 4, w - 8, h - 8, 22);
  ctx.save();
  ctx.clip();

  if (isHolo) {
    const holoGrad = ctx.createLinearGradient(0, 0, w, h);
    holoGrad.addColorStop(0.0, '#00e5ff');
    holoGrad.addColorStop(0.24, '#00997a');
    holoGrad.addColorStop(0.5, '#5a2dff');
    holoGrad.addColorStop(0.76, '#ff1fa9');
    holoGrad.addColorStop(1.0, '#00f5d4');
    ctx.fillStyle = holoGrad;
    ctx.fillRect(0, 0, w, h);

    // Subtle highway green translucent wash for legibility
    ctx.fillStyle = 'rgba(4, 24, 38, 0.38)';
    ctx.fillRect(0, 0, w, h);
  } else {
    const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
    bgGrad.addColorStop(0, board.bgColor || '#007a4d');
    bgGrad.addColorStop(1, '#004d2e');
    ctx.fillStyle = board.bgColor && board.bgColor !== '#007a4d' ? board.bgColor : bgGrad;
    ctx.fillRect(0, 0, w, h);

    // Subtle top highlight band
    const topBand = ctx.createLinearGradient(0, 0, 0, h * 0.55);
    topBand.addColorStop(0, 'rgba(255,255,255,0.16)');
    topBand.addColorStop(1, 'rgba(255,255,255,0.0)');
    ctx.fillStyle = topBand;
    ctx.fillRect(0, 0, w, h * 0.55);
  }

  drawRetroReflectiveSheen(ctx, w, h, isHolo ? 0.22 : 0.16);

  // Clean stamped aluminum rounded metallic rim bevel shading
  drawMetallicEdgeBevel(ctx, w, h, () => roundedRectPath(ctx, 5, 5, w - 10, h - 10, 21), 6);

  // Tasteful crisp neon rim inner accent (avoids bloom blowout)
  roundedRectPath(ctx, 10, 10, w - 20, h - 20, 17);
  ctx.strokeStyle = board.neonGlow || '#00ffcc';
  ctx.lineWidth = 3.5;
  ctx.shadowColor = board.neonGlow || '#00ffcc';
  ctx.shadowBlur = 7;
  ctx.stroke();
  ctx.shadowBlur = 0;

  // Classic crisp Highway Gothic rounded inner border with subtle dark drop-shadow for contrast
  const hasExitTab = board.symbol === 'exit_tab';
  const topInset = hasExitTab ? 38 : 17;
  roundedRectPath(ctx, 17, topInset, w - 34, h - topInset - 17, 13);
  ctx.shadowColor = 'rgba(0,0,0,0.35)';
  ctx.shadowBlur = 4;
  ctx.shadowOffsetY = 1.5;
  ctx.strokeStyle = board.borderColor || '#f2f6fa';
  ctx.lineWidth = 6.5;
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  // Optional upper-right EXIT tab
  if (hasExitTab) {
    const tabW = 148;
    const tabH = 44;
    const tabX = w - tabW - 22;
    const tabY = 6;
    roundedRectPath(ctx, tabX, tabY, tabW, tabH, 10);
    ctx.fillStyle = board.bgColor || '#007a4d';
    ctx.fill();
    ctx.strokeStyle = board.borderColor || '#ffffff';
    ctx.lineWidth = 5;
    ctx.stroke();
    drawFittedText(
      ctx,
      board.headerText && board.headerText.length <= 10 ? board.headerText : 'EXIT 99',
      tabX + tabW * 0.5,
      tabY + tabH * 0.52,
      tabW - 18,
      26,
      '900',
      SIGN_FONT_STACK,
      board.textColor || '#ffffff'
    );
  }

  // Left highway shield badge if interstate or route66
  let textCenterX = w * 0.5;
  let maxTextWidth = w - 84;
  if (board.symbol === 'interstate') {
    drawMiniInterstateShield(ctx, 76, topInset + (h - topInset - 16) * 0.5, 86, '95');
    textCenterX = w * 0.57;
    maxTextWidth = w - 185;
  } else if (board.symbol === 'route66') {
    drawMiniRouteShield(ctx, 76, topInset + (h - topInset - 16) * 0.5, 84, 'US', '66');
    textCenterX = w * 0.57;
    maxTextWidth = w - 185;
  }

  // Right/left directional arrows
  const arrowY = h - 48;
  if (board.symbol === 'arrow_right' || board.symbol === 'exit_tab') {
    drawMutcdArrow(ctx, w - 88, arrowY, 84, 22, -Math.PI * 0.14, board.textColor || '#ffffff');
  } else if (board.symbol === 'arrow_left') {
    drawMutcdArrow(ctx, 88, arrowY, 84, 22, Math.PI + Math.PI * 0.14, board.textColor || '#ffffff');
  } else if (board.symbol === 'arrow_up') {
    drawMutcdArrow(ctx, w - 68, topInset + (h - topInset - 16) * 0.5, 84, 22, -Math.PI * 0.5, board.textColor || '#ffffff');
    textCenterX = w * 0.44;
    maxTextWidth = w - 170;
  }

  // Holographic stars or star symbol
  if (isHolo || board.symbol === 'star') {
    const starColor = isHolo ? '#fff48f' : board.accentColor || '#ffe600';
    drawStar(ctx, 56, topInset + 36, 16, 7, 5, starColor, '#ffffff');
    drawStar(ctx, w - 56, topInset + 36, 16, 7, 5, starColor, '#ffffff');
    drawStar(ctx, 56, h - 42, 11, 5, 5, '#00f5ff');
    drawStar(ctx, w - 56, h - 42, 11, 5, 5, '#ff4fd8');
  }

  const contentTop = topInset + 12;
  const contentH = h - contentTop - 22;

  // Header text (skip duplicate if shown inside exit tab)
  const showHeader = board.headerText && !(hasExitTab && board.headerText.length <= 10);
  if (showHeader) {
    drawFittedText(
      ctx,
      board.headerText.toUpperCase(),
      textCenterX,
      contentTop + contentH * 0.18,
      maxTextWidth,
      26,
      '800',
      SIGN_FONT_STACK,
      isHolo ? '#b5ffff' : board.accentColor || '#d7ffe8'
    );
  }

  // Main giant Highway Gothic lettering
  const mainY = showHeader ? contentTop + contentH * 0.52 : contentTop + contentH * 0.44;
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 6;
  ctx.shadowOffsetY = 3;
  drawFittedText(
    ctx,
    board.mainText.toUpperCase(),
    textCenterX,
    mainY,
    maxTextWidth,
    68,
    '900',
    SIGN_FONT_STACK,
    board.textColor || '#ffffff'
  );
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  // Subtext
  if (board.subText) {
    const subX =
      board.symbol === 'arrow_right' || board.symbol === 'exit_tab'
        ? textCenterX - 38
        : board.symbol === 'arrow_left'
          ? textCenterX + 38
          : textCenterX;
    drawFittedText(
      ctx,
      board.subText.toUpperCase(),
      subX,
      contentTop + contentH * 0.85,
      maxTextWidth - 70,
      25,
      '800',
      SIGN_FONT_STACK,
      isHolo ? '#ffe680' : board.textColor || '#ffffff'
    );
  }

  // Corner steel rivets
  drawSteelRivet(ctx, 32, topInset + 16, 5.5);
  drawSteelRivet(ctx, w - 32, topInset + 16, 5.5);
  drawSteelRivet(ctx, 32, h - 32, 5.5);
  drawSteelRivet(ctx, w - 32, h - 32, 5.5);

  ctx.restore();
}

function drawOctagonSign(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  board: TrafficSignBoard
): void {
  const cx = w * 0.5;
  const cy = h * 0.5;
  const r = Math.min(w, h) * 0.47;

  const traceOctagon = (radius: number) => {
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4 + Math.PI / 8;
      const x = cx + Math.cos(a) * radius;
      const y = cy + Math.sin(a) * radius;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  };

  ctx.clearRect(0, 0, w, h);
  ctx.save();
  traceOctagon(r);
  ctx.clip();

  // Bold crimson red with radial richness
  const grad = ctx.createRadialGradient(cx, cy - 40, 20, cx, cy, r);
  grad.addColorStop(0, board.bgColor || '#e0162b');
  grad.addColorStop(1, '#8c0819');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  drawRetroReflectiveSheen(ctx, w, h, 0.17);

  // Clean stamped aluminum metallic edge bevel
  drawMetallicEdgeBevel(ctx, w, h, () => traceOctagon(r - 3), 7);

  // Refined neon rim (crisp without blowing out bloom)
  ctx.shadowColor = board.neonGlow || '#ff2a55';
  ctx.shadowBlur = 8;
  ctx.strokeStyle = board.neonGlow || '#ff2a55';
  ctx.lineWidth = 4.5;
  traceOctagon(r - 10);
  ctx.stroke();
  ctx.shadowBlur = 0;

  // Thick crisp white inner octagon border with subtle contrast shadow
  ctx.shadowColor = 'rgba(0,0,0,0.34)';
  ctx.shadowBlur = 4;
  ctx.shadowOffsetY = 2;
  ctx.strokeStyle = board.borderColor || '#f4f7fb';
  ctx.lineWidth = 17;
  traceOctagon(r - 25);
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  // Header & Subtext
  if (board.headerText) {
    drawFittedText(ctx, board.headerText.toUpperCase(), cx, cy - 118, 250, 34, '900', SIGN_FONT_STACK, '#ffd4db');
  }

  // Huge iconic STOP / ALTO letters
  ctx.shadowColor = 'rgba(0,0,0,0.48)';
  ctx.shadowBlur = 6;
  ctx.shadowOffsetY = 4;
  drawFittedText(
    ctx,
    (board.mainText || 'STOP').toUpperCase(),
    cx,
    cy + 2,
    360,
    134,
    '900',
    SIGN_FONT_STACK,
    board.textColor || '#ffffff'
  );
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  if (board.subText) {
    // Classic small plaque look below
    roundedRectPath(ctx, cx - 108, cy + 88, 216, 42, 8);
    ctx.fillStyle = 'rgba(0,0,0,0.34)';
    ctx.fill();
    ctx.strokeStyle = '#f4f7fb';
    ctx.lineWidth = 3;
    ctx.stroke();
    drawFittedText(ctx, board.subText.toUpperCase(), cx, cy + 110, 194, 24, '900', SIGN_FONT_STACK, '#ffffff');
  }

  drawSteelRivet(ctx, cx, cy - r * 0.78, 7.5);
  drawSteelRivet(ctx, cx, cy + r * 0.78, 7.5);
  ctx.restore();
}

function drawTriangleSign(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  board: TrafficSignBoard
): void {
  const cx = w * 0.5;
  const topY = 34;
  const botY = h - 32;
  const halfW = w * 0.46;

  const traceTri = (inset: number) => {
    const ty = topY + inset * 0.85;
    const by = botY - inset * 1.45;
    const hw = halfW - inset * 1.25;
    ctx.beginPath();
    ctx.moveTo(cx - hw, ty);
    ctx.lineTo(cx + hw, ty);
    ctx.lineTo(cx, by);
    ctx.closePath();
  };

  ctx.clearRect(0, 0, w, h);
  ctx.save();
  ctx.lineJoin = 'round';

  // Bold red outer triangle
  traceTri(0);
  ctx.fillStyle = board.bgColor || '#d61c2c';
  ctx.fill();
  ctx.lineWidth = 26;
  ctx.strokeStyle = board.bgColor || '#d61c2c';
  ctx.stroke();

  // Metallic stamped rim bevel
  drawMetallicEdgeBevel(ctx, w, h, () => traceTri(-5), 6);

  // Refined neon rim
  traceTri(4);
  ctx.lineWidth = 4.5;
  ctx.strokeStyle = board.neonGlow || '#ff3b5c';
  ctx.shadowColor = board.neonGlow || '#ff3b5c';
  ctx.shadowBlur = 8;
  ctx.stroke();
  ctx.shadowBlur = 0;

  // Inner crisp off-white enamel triangle
  traceTri(52);
  ctx.fillStyle = board.borderColor || '#f5f7fa';
  ctx.fill();
  ctx.lineWidth = 14;
  ctx.strokeStyle = board.borderColor || '#f5f7fa';
  ctx.stroke();

  drawRetroReflectiveSheen(ctx, w, h, 0.14);

  // Red YIELD text
  if (board.headerText) {
    drawFittedText(
      ctx,
      board.headerText.toUpperCase(),
      cx,
      topY + 95,
      240,
      26,
      '900',
      SIGN_FONT_STACK,
      board.accentColor || '#d61c2c'
    );
  }

  drawFittedText(
    ctx,
    (board.mainText || 'YIELD').toUpperCase(),
    cx,
    topY + 162,
    255,
    82,
    '900',
    SIGN_FONT_STACK,
    board.textColor === '#ffffff' ? '#d61c2c' : board.textColor || '#d61c2c'
  );

  if (board.subText) {
    drawFittedText(
      ctx,
      board.subText.toUpperCase(),
      cx,
      topY + 232,
      160,
      28,
      '900',
      SIGN_FONT_STACK,
      '#1a1d26'
    );
  }

  drawSteelRivet(ctx, cx, topY + 28, 7);
  drawSteelRivet(ctx, cx, botY - 82, 7);
  ctx.restore();
}

function drawShieldSign(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  board: TrafficSignBoard
): void {
  const cx = w * 0.5;
  const cy = h * 0.5;
  ctx.clearRect(0, 0, w, h);

  const isInterstate =
    board.symbol === 'interstate' ||
    board.headerText.toUpperCase().includes('INTERSTATE') ||
    board.bgColor.toLowerCase().includes('003') ||
    board.bgColor.toLowerCase().includes('004') ||
    board.bgColor.toLowerCase().includes('005');

  ctx.save();
  if (isInterstate) {
    const traceInterstate = (s: number) => {
      const rw = 212 * s;
      const rh = 224 * s;
      ctx.beginPath();
      ctx.moveTo(cx - rw * 0.92, cy - rh * 0.84);
      ctx.quadraticCurveTo(cx, cy - rh * 1.12, cx + rw * 0.92, cy - rh * 0.84);
      ctx.bezierCurveTo(cx + rw * 1.08, cy - rh * 0.1, cx + rw * 0.85, cy + rh * 0.74, cx, cy + rh * 1.02);
      ctx.bezierCurveTo(cx - rw * 0.85, cy + rh * 0.74, cx - rw * 1.08, cy - rh * 0.1, cx - rw * 0.92, cy - rh * 0.84);
      ctx.closePath();
    };

    // White outer border with stamped metallic edge bevel
    traceInterstate(1.0);
    ctx.fillStyle = '#f2f6fb';
    ctx.fill();
    drawMetallicEdgeBevel(ctx, w, h, () => traceInterstate(0.995), 7);
    ctx.shadowColor = board.neonGlow || '#00ccff';
    ctx.shadowBlur = 8;
    ctx.strokeStyle = board.neonGlow || '#00ccff';
    ctx.lineWidth = 4.5;
    traceInterstate(0.985);
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Clipped blue/red inner shield
    ctx.save();
    traceInterstate(0.91);
    ctx.clip();

    const blueGrad = ctx.createLinearGradient(0, cy - 80, 0, h);
    blueGrad.addColorStop(0, '#0056bd');
    blueGrad.addColorStop(1, '#00286b');
    ctx.fillStyle = blueGrad;
    ctx.fillRect(0, 0, w, h);

    // Red top crown
    ctx.fillStyle = '#d61c2c';
    ctx.fillRect(0, 0, w, cy - 88);

    // White dividing bar
    ctx.fillStyle = '#f2f6fb';
    ctx.fillRect(0, cy - 92, w, 14);

    drawRetroReflectiveSheen(ctx, w, h, 0.17);
    ctx.restore();

    drawFittedText(
      ctx,
      (board.headerText || 'INTERSTATE').toUpperCase(),
      cx,
      cy - 134,
      290,
      44,
      '900',
      SIGN_FONT_STACK,
      '#ffffff'
    );
    ctx.shadowColor = 'rgba(0,0,0,0.45)';
    ctx.shadowBlur = 5;
    ctx.shadowOffsetY = 3;
    drawFittedText(
      ctx,
      (board.mainText || '95').toUpperCase(),
      cx,
      cy + 36,
      320,
      196,
      '900',
      SIGN_BOLD_STACK,
      '#ffffff'
    );
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    if (board.subText) {
      drawFittedText(ctx, board.subText.toUpperCase(), cx, cy + 150, 195, 28, '900', SIGN_FONT_STACK, '#99e6ff');
    }
  } else {
    // Classic US Route 66 / Federal black-and-white shield
    const traceRoute = (s: number) => {
      const rw = 212 * s;
      const rh = 224 * s;
      ctx.beginPath();
      ctx.moveTo(cx - rw * 0.72, cy - rh * 0.96);
      ctx.lineTo(cx + rw * 0.72, cy - rh * 0.96);
      ctx.quadraticCurveTo(cx + rw * 0.76, cy - rh * 0.66, cx + rw * 0.96, cy - rh * 0.52);
      ctx.bezierCurveTo(cx + rw * 0.96, cy + rh * 0.36, cx + rw * 0.62, cy + rh * 0.82, cx, cy + rh * 1.0);
      ctx.bezierCurveTo(cx - rw * 0.62, cy + rh * 0.82, cx - rw * 0.96, cy + rh * 0.36, cx - rw * 0.96, cy - rh * 0.52);
      ctx.quadraticCurveTo(cx - rw * 0.76, cy - rh * 0.66, cx - rw * 0.72, cy - rh * 0.96);
      ctx.closePath();
    };

    traceRoute(1.0);
    ctx.fillStyle = '#111318';
    ctx.fill();
    drawMetallicEdgeBevel(ctx, w, h, () => traceRoute(0.995), 7);
    ctx.shadowColor = board.neonGlow || '#ffaa00';
    ctx.shadowBlur = 8;
    ctx.strokeStyle = board.neonGlow || '#ffaa00';
    ctx.lineWidth = 4.5;
    traceRoute(0.985);
    ctx.stroke();
    ctx.shadowBlur = 0;

    ctx.save();
    traceRoute(0.91);
    ctx.clip();

    const creamGrad = ctx.createLinearGradient(0, 0, w, h);
    creamGrad.addColorStop(0, '#f4f6fa');
    creamGrad.addColorStop(1, '#dce0ea');
    ctx.fillStyle = creamGrad;
    ctx.fillRect(0, 0, w, h);

    // Classic horizontal divider bar
    ctx.fillStyle = '#111318';
    ctx.fillRect(cx - 190, cy - 82, 380, 14);

    drawRetroReflectiveSheen(ctx, w, h, 0.14);
    ctx.restore();

    traceRoute(0.91);
    ctx.strokeStyle = '#111318';
    ctx.lineWidth = 10;
    ctx.stroke();

    drawFittedText(
      ctx,
      (board.headerText || 'U.S. ROUTE').toUpperCase(),
      cx,
      cy - 132,
      250,
      46,
      '900',
      SIGN_FONT_STACK,
      '#111318'
    );
    drawFittedText(
      ctx,
      (board.mainText || '66').toUpperCase(),
      cx,
      cy + 42,
      320,
      198,
      '900',
      SIGN_BOLD_STACK,
      '#111318'
    );
    if (board.subText) {
      drawFittedText(ctx, board.subText.toUpperCase(), cx, cy + 154, 180, 28, '900', SIGN_FONT_STACK, '#cc2233');
    }
  }

  drawSteelRivet(ctx, cx, cy - 188, 7);
  drawSteelRivet(ctx, cx, cy + 188, 7);
  ctx.restore();
}

function drawDiamondWarningIcon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  symbol: TrafficSignBoard['symbol']
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = '#111111';
  ctx.strokeStyle = '#111111';

  if (symbol === 'curve') {
    // Classic MUTCD winding S-curve highway arrow
    ctx.lineWidth = 28;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-18, 92);
    ctx.lineTo(-18, 44);
    ctx.bezierCurveTo(-18, 12, 34, 10, 34, -18);
    ctx.bezierCurveTo(34, -46, -16, -42, -16, -72);
    ctx.stroke();

    // Sharp triangular arrowhead pointing up-right/up
    ctx.beginPath();
    ctx.moveTo(-16, -112);
    ctx.lineTo(-56, -54);
    ctx.lineTo(24, -54);
    ctx.closePath();
    ctx.fill();
  } else if (symbol === 'pegman') {
    // Iconic Pegman surfing/crossing silhouette!
    // Crosswalk dashes underneath
    ctx.fillRect(-74, 72, 32, 12);
    ctx.fillRect(-16, 72, 32, 12);
    ctx.fillRect(42, 72, 32, 12);

    // Head
    ctx.beginPath();
    ctx.arc(0, -64, 26, 0, Math.PI * 2);
    ctx.fill();

    // Flame tuft silhouette on top of Pegman's head!
    ctx.beginPath();
    ctx.moveTo(-16, -82);
    ctx.quadraticCurveTo(-8, -114, 4, -92);
    ctx.quadraticCurveTo(14, -120, 22, -82);
    ctx.closePath();
    ctx.fill();

    // Body + arms in cool surf stance
    ctx.lineWidth = 22;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    // Torso
    ctx.beginPath();
    ctx.moveTo(0, -34);
    ctx.lineTo(0, 18);
    ctx.stroke();
    // Outstretched surf arms
    ctx.lineWidth = 17;
    ctx.beginPath();
    ctx.moveTo(-58, -14);
    ctx.lineTo(-16, -24);
    ctx.lineTo(18, -24);
    ctx.lineTo(58, -42);
    ctx.stroke();
    // Surf stance legs
    ctx.lineWidth = 19;
    ctx.beginPath();
    ctx.moveTo(-4, 16);
    ctx.lineTo(-34, 58);
    ctx.moveTo(4, 16);
    ctx.lineTo(36, 58);
    ctx.stroke();
  } else if (symbol === 'topes') {
    // Authentic Mexican TOPES double speed-bump warning icon
    ctx.fillRect(-105, 36, 210, 14);
    // Left hump
    ctx.beginPath();
    ctx.arc(-44, 38, 42, Math.PI, 0, false);
    ctx.closePath();
    ctx.fill();
    // Right hump
    ctx.beginPath();
    ctx.arc(44, 38, 42, Math.PI, 0, false);
    ctx.closePath();
    ctx.fill();
    // Energy bounce arc above
    ctx.lineWidth = 8;
    ctx.setLineDash([12, 10]);
    ctx.beginPath();
    ctx.arc(0, -18, 54, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
    ctx.setLineDash([]);
  } else if (symbol === 'arrow_right') {
    drawMutcdArrow(ctx, 0, 0, 175, 42, 0, '#111111');
  } else if (symbol === 'arrow_left') {
    drawMutcdArrow(ctx, 0, 0, 175, 42, Math.PI, '#111111');
  } else if (symbol === 'arrow_up') {
    drawMutcdArrow(ctx, 0, 0, 175, 42, -Math.PI / 2, '#111111');
  } else if (symbol === 'star') {
    drawStar(ctx, 0, 0, 68, 30, 5, '#111111');
  }
  ctx.restore();
}

function drawDiamondSign(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  board: TrafficSignBoard
): void {
  const cx = w * 0.5;
  const cy = h * 0.5;
  const r = Math.min(w, h) * 0.46;

  const traceDiamond = (radius: number) => {
    ctx.beginPath();
    ctx.moveTo(cx, cy - radius);
    ctx.lineTo(cx + radius, cy);
    ctx.lineTo(cx, cy + radius);
    ctx.lineTo(cx - radius, cy);
    ctx.closePath();
  };

  ctx.clearRect(0, 0, w, h);
  ctx.save();
  ctx.lineJoin = 'round';
  traceDiamond(r);
  ctx.clip();

  // High-vis fluorescent yellow / amber gradient
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, board.bgColor || '#ffe100');
  grad.addColorStop(1, '#ffaa00');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  drawRetroReflectiveSheen(ctx, w, h, 0.16);

  // Stamped aluminum metallic edge bevel
  drawMetallicEdgeBevel(ctx, w, h, () => traceDiamond(r - 2), 6);

  // Refined outer neon rim
  traceDiamond(r - 7);
  ctx.strokeStyle = board.neonGlow || '#ffea00';
  ctx.shadowColor = board.neonGlow || '#ffea00';
  ctx.shadowBlur = 7;
  ctx.lineWidth = 4.5;
  ctx.stroke();
  ctx.shadowBlur = 0;

  // Thick crisp black inner diamond border
  traceDiamond(r - 23);
  ctx.strokeStyle = board.borderColor || '#111111';
  ctx.lineWidth = 14;
  ctx.stroke();

  const hasIcon =
    board.symbol === 'curve' ||
    board.symbol === 'pegman' ||
    board.symbol === 'topes' ||
    board.symbol === 'arrow_right' ||
    board.symbol === 'arrow_left' ||
    board.symbol === 'arrow_up' ||
    board.symbol === 'star';

  if (hasIcon) {
    drawDiamondWarningIcon(ctx, cx, cy - 12, board.symbol);
    if (board.mainText) {
      drawFittedText(
        ctx,
        board.mainText.toUpperCase(),
        cx,
        cy + 114,
        200,
        40,
        '900',
        SIGN_FONT_STACK,
        board.textColor || '#111111'
      );
    }
    if (board.headerText) {
      drawFittedText(
        ctx,
        board.headerText.toUpperCase(),
        cx,
        cy - 142,
        145,
        24,
        '900',
        SIGN_FONT_STACK,
        board.textColor || '#111111'
      );
    }
  } else {
    if (board.headerText) {
      drawFittedText(ctx, board.headerText.toUpperCase(), cx, cy - 86, 210, 32, '900', SIGN_FONT_STACK, '#111111');
    }
    drawFittedText(
      ctx,
      board.mainText.toUpperCase(),
      cx,
      cy,
      300,
      74,
      '900',
      SIGN_FONT_STACK,
      board.textColor || '#111111'
    );
    if (board.subText) {
      drawFittedText(ctx, board.subText.toUpperCase(), cx, cy + 86, 200, 30, '900', SIGN_FONT_STACK, '#111111');
    }
  }

  drawSteelRivet(ctx, cx, cy - r * 0.78, 6.5);
  drawSteelRivet(ctx, cx, cy + r * 0.78, 6.5);
  ctx.restore();
}

function drawVerticalRectSign(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  board: TrafficSignBoard
): void {
  ctx.clearRect(0, 0, w, h);
  ctx.save();

  roundedRectPath(ctx, 10, 10, w - 20, h - 20, 28);
  ctx.clip();

  const bg = board.bgColor || '#eff2f7';
  ctx.fillStyle = bg === '#ffffff' || bg === '#f7f8fa' ? '#edf1f7' : bg;
  ctx.fillRect(0, 0, w, h);

  drawRetroReflectiveSheen(ctx, w, h, 0.15);

  // Stamped metallic edge bevel
  drawMetallicEdgeBevel(ctx, w, h, () => roundedRectPath(ctx, 11, 11, w - 22, h - 22, 27), 6);

  // Refined neon rim
  roundedRectPath(ctx, 15, 15, w - 30, h - 30, 23);
  ctx.strokeStyle = board.neonGlow || '#00f0ff';
  ctx.shadowColor = board.neonGlow || '#00f0ff';
  ctx.shadowBlur = 7;
  ctx.lineWidth = 4.5;
  ctx.stroke();
  ctx.shadowBlur = 0;

  // Authentic thick regulatory inner border
  roundedRectPath(ctx, 29, 29, w - 58, h - 58, 17);
  ctx.strokeStyle = board.borderColor || '#111111';
  ctx.lineWidth = 14;
  ctx.stroke();

  const cx = w * 0.5;
  const textColor = board.textColor || '#111111';

  if (board.symbol === 'no_uturn') {
    // Classic NO U-TURN prohibition sign
    const iconY = h * 0.44;
    // Black U-turn arrow
    ctx.strokeStyle = '#111111';
    ctx.fillStyle = '#111111';
    ctx.lineWidth = 30;
    ctx.lineCap = 'butt';
    ctx.beginPath();
    ctx.moveTo(cx + 42, iconY + 78);
    ctx.lineTo(cx + 42, iconY - 12);
    ctx.arc(cx, iconY - 12, 42, 0, Math.PI, true);
    ctx.lineTo(cx - 42, iconY + 26);
    ctx.stroke();

    // Downward arrowhead
    ctx.beginPath();
    ctx.moveTo(cx - 42, iconY + 74);
    ctx.lineTo(cx - 82, iconY + 18);
    ctx.lineTo(cx - 2, iconY + 18);
    ctx.closePath();
    ctx.fill();

    // Red prohibition circle + 45-degree slash
    ctx.strokeStyle = '#d61c2c';
    ctx.lineWidth = 26;
    ctx.beginPath();
    ctx.arc(cx, iconY, 128, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - 90, iconY - 90);
    ctx.lineTo(cx + 90, iconY + 90);
    ctx.stroke();

    drawFittedText(ctx, (board.mainText || 'NO U-TURN').toUpperCase(), cx, h - 84, w - 96, 52, '900', SIGN_FONT_STACK, textColor);
  } else if (board.symbol === 'arrow_right' || board.symbol === 'arrow_left' || board.symbol === 'arrow_up') {
    // ONE WAY style bold dark band + crisp arrow
    if (board.headerText) {
      drawFittedText(ctx, board.headerText.toUpperCase(), cx, 102, w - 96, 56, '900', SIGN_FONT_STACK, textColor);
    }
    roundedRectPath(ctx, 48, 168, w - 96, 152, 16);
    ctx.fillStyle = board.accentColor || '#111111';
    ctx.fill();

    const angle =
      board.symbol === 'arrow_right' ? 0 : board.symbol === 'arrow_left' ? Math.PI : -Math.PI * 0.5;
    drawMutcdArrow(ctx, cx, 244, 280, 44, angle, '#ffffff');

    drawFittedText(ctx, board.mainText.toUpperCase(), cx, 386, w - 96, 68, '900', SIGN_FONT_STACK, textColor);
    if (board.subText) {
      drawFittedText(ctx, board.subText.toUpperCase(), cx, 444, w - 96, 30, '800', SIGN_FONT_STACK, textColor);
    }
  } else {
    // SPEED LIMIT 99 or WRONG WAY regulatory layout
    const headerLines = (board.headerText || '').split(' ');
    if (headerLines.length >= 2 && board.headerText.length > 8) {
      const mid = Math.ceil(headerLines.length / 2);
      drawFittedText(ctx, headerLines.slice(0, mid).join(' ').toUpperCase(), cx, 96, w - 96, 62, '900', SIGN_FONT_STACK, textColor);
      drawFittedText(ctx, headerLines.slice(mid).join(' ').toUpperCase(), cx, 156, w - 96, 62, '900', SIGN_FONT_STACK, textColor);
    } else if (board.headerText) {
      drawFittedText(ctx, board.headerText.toUpperCase(), cx, 118, w - 96, 64, '900', SIGN_FONT_STACK, textColor);
    }

    drawFittedText(
      ctx,
      board.mainText.toUpperCase(),
      cx,
      board.headerText ? 298 : 254,
      w - 92,
      board.mainText.length <= 3 ? 210 : 112,
      '900',
      SIGN_BOLD_STACK,
      textColor
    );

    if (board.subText) {
      drawFittedText(
        ctx,
        board.subText.toUpperCase(),
        cx,
        436,
        w - 96,
        34,
        '900',
        SIGN_FONT_STACK,
        board.accentColor || textColor
      );
    }
  }

  drawSteelRivet(ctx, cx, 50, 7);
  drawSteelRivet(ctx, cx, h - 50, 7);
  ctx.restore();
}

function drawCircleSign(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  board: TrafficSignBoard
): void {
  const cx = w * 0.5;
  const cy = h * 0.5;
  const r = Math.min(w, h) * 0.465;

  ctx.clearRect(0, 0, w, h);
  ctx.save();

  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();

  const grad = ctx.createRadialGradient(cx, cy - 40, 20, cx, cy, r);
  grad.addColorStop(0, board.bgColor || '#ffe100');
  grad.addColorStop(1, '#f0a800');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  drawRetroReflectiveSheen(ctx, w, h, 0.16);

  // Stamped metallic edge bevel
  drawMetallicEdgeBevel(
    ctx,
    w,
    h,
    () => {
      ctx.beginPath();
      ctx.arc(cx, cy, r - 2, 0, Math.PI * 2);
    },
    6
  );

  // Refined neon rim
  ctx.beginPath();
  ctx.arc(cx, cy, r - 7, 0, Math.PI * 2);
  ctx.strokeStyle = board.neonGlow || '#ffea00';
  ctx.shadowColor = board.neonGlow || '#ffea00';
  ctx.shadowBlur = 7;
  ctx.lineWidth = 4.5;
  ctx.stroke();
  ctx.shadowBlur = 0;

  // Classic crisp black circular border
  ctx.beginPath();
  ctx.arc(cx, cy, r - 21, 0, Math.PI * 2);
  ctx.strokeStyle = board.borderColor || '#111111';
  ctx.lineWidth = 16;
  ctx.stroke();

  if (board.symbol === 'railroad' || board.mainText.toUpperCase().includes('R')) {
    // Classic Railroad Crossing X + R | R
    ctx.strokeStyle = '#111111';
    ctx.lineWidth = 34;
    const d = r * 0.72;
    ctx.beginPath();
    ctx.moveTo(cx - d, cy - d);
    ctx.lineTo(cx + d, cy + d);
    ctx.moveTo(cx + d, cy - d);
    ctx.lineTo(cx - d, cy + d);
    ctx.stroke();

    drawFittedText(ctx, 'R', cx - 118, cy + 4, 110, 128, '900', SIGN_BOLD_STACK, '#111111');
    drawFittedText(ctx, 'R', cx + 118, cy + 4, 110, 128, '900', SIGN_BOLD_STACK, '#111111');

    if (board.headerText) {
      drawFittedText(ctx, board.headerText.toUpperCase(), cx, cy - 134, 175, 28, '900', SIGN_FONT_STACK, '#111111');
    }
    if (board.subText) {
      drawFittedText(ctx, board.subText.toUpperCase(), cx, cy + 138, 175, 28, '900', SIGN_FONT_STACK, '#111111');
    }
  } else {
    if (board.headerText) {
      drawFittedText(ctx, board.headerText.toUpperCase(), cx, cy - 102, 260, 36, '900', SIGN_FONT_STACK, board.textColor || '#111111');
    }
    drawFittedText(ctx, board.mainText.toUpperCase(), cx, cy + 2, 340, 110, '900', SIGN_BOLD_STACK, board.textColor || '#111111');
    if (board.subText) {
      drawFittedText(ctx, board.subText.toUpperCase(), cx, cy + 106, 260, 34, '900', SIGN_FONT_STACK, board.textColor || '#111111');
    }
  }

  drawSteelRivet(ctx, cx, cy - r * 0.82, 7);
  drawSteelRivet(ctx, cx, cy + r * 0.82, 7);
  ctx.restore();
}

export function createTrafficSignTexture(board: TrafficSignBoard): THREE.CanvasTexture {
  const cached = signTextureCache.get(board.id);
  if (cached) return cached;

  const isWide = board.shape === 'highway_rect' || board.shape === 'wide_banner';
  const width = 512;
  const height = isWide ? 256 : 512;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  switch (board.shape) {
    case 'highway_rect':
    case 'wide_banner':
      drawHighwayRectOrBanner(ctx, width, height, board);
      break;
    case 'octagon':
      drawOctagonSign(ctx, width, height, board);
      break;
    case 'triangle':
      drawTriangleSign(ctx, width, height, board);
      break;
    case 'shield':
      drawShieldSign(ctx, width, height, board);
      break;
    case 'diamond':
      drawDiamondSign(ctx, width, height, board);
      break;
    case 'vertical_rect':
      drawVerticalRectSign(ctx, width, height, board);
      break;
    case 'circle':
      drawCircleSign(ctx, width, height, board);
      break;
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  texture.needsUpdate = true;

  signTextureCache.set(board.id, texture);
  return texture;
}

export function createHighwayGantryTexture(
  title: string,
  subtitle: string,
  highway: string,
  accentHex: string
): THREE.CanvasTexture {
  const key = `${title}|${subtitle}|${highway}|${accentHex}`;
  const cached = gantryTextureCache.get(key);
  if (cached) return cached;

  const w = 1024;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Interstate reflective green base
  roundedRectPath(ctx, 4, 4, w - 8, h - 8, 22);
  ctx.save();
  ctx.clip();

  const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
  bgGrad.addColorStop(0, '#007b4f');
  bgGrad.addColorStop(0.5, '#00623e');
  bgGrad.addColorStop(1, '#004229');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, w, h);

  drawRetroReflectiveSheen(ctx, w, h, 0.15);
  drawMetallicEdgeBevel(ctx, w, h, () => roundedRectPath(ctx, 5, 5, w - 10, h - 10, 21), 6);

  // Refined neon top & bottom accent strips (crisp without bloom blowout)
  ctx.fillStyle = accentHex || '#00f5ff';
  ctx.shadowColor = accentHex || '#00f5ff';
  ctx.shadowBlur = 8;
  ctx.fillRect(26, 9, w - 52, 5);
  ctx.fillRect(26, h - 14, w - 52, 5);
  ctx.shadowBlur = 0;

  // Classic thick white interstate border
  roundedRectPath(ctx, 18, 20, w - 36, h - 40, 14);
  ctx.strokeStyle = '#f2f6fb';
  ctx.lineWidth = 7.5;
  ctx.stroke();

  // Highway shield on left
  const cleanNum = highway.replace(/^[A-Za-z-]+/, '') || highway;
  if (highway.toUpperCase().startsWith('I-')) {
    drawMiniInterstateShield(ctx, 118, h * 0.5, 132, cleanNum);
  } else {
    const prefix = highway.split('-')[0] || 'HWY';
    drawMiniRouteShield(ctx, 118, h * 0.5, 128, prefix.toUpperCase(), cleanNum);
  }

  // Main overhead city / state / snatch zone text
  ctx.shadowColor = 'rgba(0,0,0,0.48)';
  ctx.shadowBlur = 6;
  ctx.shadowOffsetY = 4;
  drawFittedText(
    ctx,
    title.toUpperCase(),
    w * 0.52,
    h * 0.4,
    580,
    72,
    '900',
    SIGN_FONT_STACK,
    '#ffffff'
  );
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  // Glowing subtitle pill
  roundedRectPath(ctx, w * 0.52 - 250, h * 0.62, 500, 48, 10);
  ctx.fillStyle = 'rgba(0, 18, 14, 0.56)';
  ctx.fill();
  ctx.strokeStyle = accentHex || '#00f5ff';
  ctx.lineWidth = 3;
  ctx.stroke();

  drawFittedText(
    ctx,
    subtitle.toUpperCase(),
    w * 0.52,
    h * 0.62 + 25,
    470,
    29,
    '900',
    SIGN_FONT_STACK,
    accentHex || '#66fff0'
  );

  // Right lane exit downward arrows
  drawMutcdArrow(ctx, w - 122, h * 0.56, 86, 22, Math.PI * 0.5, '#f2f6fb');
  drawMutcdArrow(ctx, w - 68, h * 0.56, 86, 22, Math.PI * 0.5, '#f2f6fb');
  drawFittedText(ctx, 'EXIT', w - 95, 58, 110, 28, '900', SIGN_FONT_STACK, '#ffe600');

  // Steel mounting rivets
  drawSteelRivet(ctx, 38, 38, 6);
  drawSteelRivet(ctx, w - 38, 38, 6);
  drawSteelRivet(ctx, 38, h - 38, 6);
  drawSteelRivet(ctx, w - 38, h - 38, 6);

  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  texture.needsUpdate = true;

  gantryTextureCache.set(key, texture);
  return texture;
}

export function createRoadTexture(
  neonPrimary: string,
  neonSecondary: string,
  inSnatchZone: boolean
): THREE.CanvasTexture {
  const key = `${neonPrimary}|${neonSecondary}|${inSnatchZone ? '1' : '0'}`;
  const cached = roadTextureCache.get(key);
  if (cached) return cached;

  const w = 512;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Rich, deep midnight wet-asphalt base (#0b1022) with subtle road-crown depth
  const asphaltGrad = ctx.createLinearGradient(0, 0, w, 0);
  asphaltGrad.addColorStop(0.0, '#070a17');
  asphaltGrad.addColorStop(0.14, '#0b1022');
  asphaltGrad.addColorStop(0.5, '#0f162c');
  asphaltGrad.addColorStop(0.86, '#0b1022');
  asphaltGrad.addColorStop(1.0, '#070a17');
  ctx.fillStyle = asphaltGrad;
  ctx.fillRect(0, 0, w, h);

  // Subtle wet tire-track sheen bands & specular reflection streaks
  const trackPositions = [w * 0.19, w * 0.27, w * 0.46, w * 0.54, w * 0.73, w * 0.81];
  for (let i = 0; i < trackPositions.length; i++) {
    const tx = trackPositions[i];
    const tw = 22;
    const trackGrad = ctx.createLinearGradient(tx - tw, 0, tx + tw, 0);
    trackGrad.addColorStop(0, 'rgba(0,0,0,0)');
    trackGrad.addColorStop(0.5, 'rgba(30, 52, 95, 0.14)');
    trackGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = trackGrad;
    ctx.fillRect(tx - tw, 0, tw * 2, h);
  }

  for (let i = 0; i < 20; i++) {
    const sx = ((i * 71 + 37) % (w - 88)) + 44;
    const sw = 3 + (i % 4) * 3;
    const tint =
      i % 5 === 0
        ? hexToRgba(neonPrimary, 0.045)
        : i % 5 === 3
          ? hexToRgba(neonSecondary, 0.045)
          : `rgba(145, 185, 240, ${0.028 + (i % 3) * 0.012})`;
    const streakGrad = ctx.createLinearGradient(sx, 0, sx + sw, 0);
    streakGrad.addColorStop(0, 'rgba(0,0,0,0)');
    streakGrad.addColorStop(0.5, tint);
    streakGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = streakGrad;
    ctx.fillRect(sx, 0, sw, h);
  }

  // Fine wet-asphalt aggregate grain (deterministic for clean tiling)
  for (let i = 0; i < 720; i++) {
    const gx = (i * 197 + 13) % w;
    const gy = (i * 311 + 41) % h;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(180,210,255,0.032)' : 'rgba(0,0,0,0.2)';
    ctx.fillRect(gx, gy, 2, 2);
  }

  // Subtle asphalt expansion tar seam
  ctx.fillStyle = 'rgba(4, 6, 14, 0.35)';
  ctx.fillRect(36, 0, w - 72, 2);
  ctx.fillRect(36, h * 0.5, w - 72, 2);

  // Snatch Zone cyber-grid, heist hazard shoulder chevrons & crosswalk stripes
  if (inSnatchZone) {
    ctx.strokeStyle = 'rgba(255, 200, 40, 0.11)';
    ctx.lineWidth = 1.5;
    for (let y = 0; y < h; y += 64) {
      ctx.beginPath();
      ctx.moveTo(42, y);
      ctx.lineTo(w - 42, y);
      ctx.stroke();
    }

    // Refined amber-gold heist crosswalk ticks
    ctx.save();
    ctx.shadowColor = neonSecondary;
    ctx.shadowBlur = 6;
    ctx.fillStyle = 'rgba(255, 198, 26, 0.26)';
    for (let x = 78; x < w - 78; x += 48) {
      roundedRectPath(ctx, x, 224, 24, 64, 4);
      ctx.fill();
    }
    ctx.restore();

    // Crisp amber caution shoulder chevrons
    ctx.save();
    ctx.fillStyle = 'rgba(255, 195, 20, 0.72)';
    for (let y = -64; y < h + 64; y += 64) {
      ctx.beginPath();
      ctx.moveTo(28, y);
      ctx.lineTo(50, y + 20);
      ctx.lineTo(50, y + 40);
      ctx.lineTo(28, y + 20);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(w - 28, y);
      ctx.lineTo(w - 50, y + 20);
      ctx.lineTo(w - 50, y + 40);
      ctx.lineTo(w - 28, y + 20);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // Crisp 3-lane highway lane dashes aligned millimeter-exact with gameplay lanes (-4.2, 0, +4.2 on 15.6w road!)
  const lane1X = Math.round(w * 0.365);
  const lane2X = Math.round(w * 0.635);

  ctx.save();
  const dashAccent = inSnatchZone ? '#ffbe0b' : neonPrimary;
  const dashCore = inSnatchZone ? '#ffe38a' : mixHexWithWhite(dashAccent, 0.52);
  ctx.shadowColor = dashAccent;
  ctx.shadowBlur = 6;
  for (let y = 26; y < h; y += 128) {
    // Subtle colored outer halo
    ctx.fillStyle = hexToRgba(dashAccent, 0.68);
    roundedRectPath(ctx, lane1X - 4.5, y, 9, 64, 3.5);
    ctx.fill();
    roundedRectPath(ctx, lane2X - 4.5, y, 9, 64, 3.5);
    ctx.fill();

    // Crisp painted inner dash core (soft tinted, not blinding white)
    ctx.shadowBlur = 0;
    ctx.fillStyle = dashCore;
    roundedRectPath(ctx, lane1X - 2.2, y + 3, 4.4, 58, 2);
    ctx.fill();
    roundedRectPath(ctx, lane2X - 2.2, y + 3, 4.4, 58, 2);
    ctx.fill();
    ctx.shadowBlur = 6;
  }
  ctx.restore();

  // Subtle wet-asphalt reflection spill along left & right curbs
  const leftSpill = ctx.createLinearGradient(0, 0, 74, 0);
  leftSpill.addColorStop(0, hexToRgba(neonPrimary, 0.38));
  leftSpill.addColorStop(0.35, hexToRgba(neonPrimary, 0.14));
  leftSpill.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = leftSpill;
  ctx.fillRect(0, 0, 74, h);

  const rightSpill = ctx.createLinearGradient(w, 0, w - 74, 0);
  rightSpill.addColorStop(0, hexToRgba(neonSecondary, 0.38));
  rightSpill.addColorStop(0.35, hexToRgba(neonSecondary, 0.14));
  rightSpill.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = rightSpill;
  ctx.fillRect(w - 74, 0, 74, h);

  // Sleek alternating glowing curb stripes (dark curb bed + vibrant alternating rumble blocks)
  ctx.fillStyle = '#090d1b';
  ctx.fillRect(0, 0, 26, h);
  ctx.fillRect(w - 26, 0, 26, h);

  for (let y = 0; y < h; y += 64) {
    const isBright = (y / 64) % 2 === 0;
    ctx.fillStyle = isBright ? hexToRgba(neonPrimary, 0.72) : 'rgba(24, 34, 62, 0.9)';
    ctx.fillRect(2, y + 2, 10, 60);

    ctx.fillStyle = isBright ? hexToRgba(neonSecondary, 0.72) : 'rgba(24, 34, 62, 0.9)';
    ctx.fillRect(w - 12, y + 2, 10, 60);
  }

  // Tasteful vibrant neon curb rail tubes (saturated color + narrow soft pastel filament, no bloom blowout!)
  ctx.save();
  ctx.shadowColor = neonPrimary;
  ctx.shadowBlur = 8;
  ctx.fillStyle = neonPrimary;
  ctx.fillRect(15, 0, 8, h);
  ctx.shadowBlur = 0;
  ctx.fillStyle = mixHexWithWhite(neonPrimary, 0.36);
  ctx.fillRect(17.5, 0, 3, h);

  ctx.shadowColor = neonSecondary;
  ctx.shadowBlur = 8;
  ctx.fillStyle = neonSecondary;
  ctx.fillRect(w - 23, 0, 8, h);
  ctx.shadowBlur = 0;
  ctx.fillStyle = mixHexWithWhite(neonSecondary, 0.36);
  ctx.fillRect(w - 20.5, 0, 3, h);
  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 8;
  texture.needsUpdate = true;

  roadTextureCache.set(key, texture);
  return texture;
}

export function createFanSignTexture(text: string, accentHex: string): THREE.CanvasTexture {
  const key = `${text}|${accentHex}`;
  const cached = fanSignTextureCache.get(key);
  if (cached) return cached;

  const w = 512;
  const h = 320;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const accent = accentHex || '#ff1fa9';
  const softBg = '#eef2fa';

  ctx.clearRect(0, 0, w, h);

  // Rounded super-fan foamboard poster card (off-white so it stays crisp under bloom!)
  roundedRectPath(ctx, 8, 8, w - 16, h - 16, 22);
  ctx.save();
  ctx.clip();

  const cardGrad = ctx.createLinearGradient(0, 0, 0, h);
  cardGrad.addColorStop(0, '#f4f7fc');
  cardGrad.addColorStop(1, '#dce3f2');
  ctx.fillStyle = cardGrad;
  ctx.fillRect(0, 0, w, h);

  // Playful diagonal comic halftone / speed stripes across poster background
  ctx.fillStyle = hexToRgba(accent, 0.08);
  for (let x = -h; x < w + h; x += 44) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 18, 0);
    ctx.lineTo(x + 18 - h * 0.55, h);
    ctx.lineTo(x - h * 0.55, h);
    ctx.closePath();
    ctx.fill();
  }

  // Bold hand-drawn vibrant poster border + inner dashed marker border
  roundedRectPath(ctx, 14, 14, w - 28, h - 28, 18);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 14;
  ctx.stroke();

  roundedRectPath(ctx, 28, 28, w - 56, h - 56, 12);
  ctx.strokeStyle = '#14182b';
  ctx.lineWidth = 4;
  ctx.setLineDash([14, 9]);
  ctx.stroke();
  ctx.setLineDash([]);

  // Cute neon corner sparkles & fan hearts!
  drawStar(ctx, 56, 56, 18, 8, 5, accent, '#14182b');
  drawStar(ctx, w - 56, 56, 18, 8, 5, '#ffb703', '#14182b');
  drawStar(ctx, 56, h - 56, 14, 6, 5, '#00d4ff', '#14182b');
  drawStar(ctx, w - 56, h - 56, 14, 6, 5, accent, '#14182b');

  // Split text cleanly into 1 or 2 punchy poster lines for maximum readability!
  const upper = text.trim().toUpperCase();
  const words = upper.split(/\s+/);
  let lines: string[] = [upper];
  if (words.length >= 2 && upper.length > 9) {
    const mid = Math.ceil(words.length / 2);
    lines = [words.slice(0, mid).join(' '), words.slice(mid).join(' ')];
  }

  ctx.save();
  ctx.translate(w * 0.5, h * 0.5);
  ctx.rotate(-0.045); // Slight energetic handmade tilt!

  if (lines.length === 1) {
    drawFittedText(
      ctx,
      lines[0],
      0,
      4,
      w - 110,
      96,
      '900',
      SIGN_BOLD_STACK,
      accent,
      '#14182b',
      11
    );
  } else {
    drawFittedText(
      ctx,
      lines[0],
      0,
      -46,
      w - 115,
      82,
      '900',
      SIGN_BOLD_STACK,
      '#14182b',
      softBg,
      6
    );
    drawFittedText(
      ctx,
      lines[1],
      0,
      48,
      w - 115,
      88,
      '900',
      SIGN_BOLD_STACK,
      accent,
      '#14182b',
      11
    );
  }
  ctx.restore();

  // Subtle poster sheen
  const sheen = ctx.createLinearGradient(0, 0, w, h);
  sheen.addColorStop(0, 'rgba(255,255,255,0.22)');
  sheen.addColorStop(0.5, 'rgba(255,255,255,0)');
  sheen.addColorStop(1, 'rgba(0,0,0,0.08)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, w, h);

  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;

  fanSignTextureCache.set(key, texture);
  return texture;
}
