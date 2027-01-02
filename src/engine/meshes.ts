import * as THREE from 'three';
import type {
  CharacterBodyType,
  BodyColorItem,
  HairStyleItem,
  JacketItem,
  LandmarkStyle,
  ShadeItem,
  SignShape,
  TrafficSignBoard,
  TrickAnimType,
} from '../types';
import {
  createFanSignTexture,
  createHighwayGantryTexture,
  createTrafficSignTexture,
} from './signTextures';

export interface ResolvedGearAppearance {
  bodyType?: CharacterBodyType;
  body: BodyColorItem;
  hair: HairStyleItem;
  shades: ShadeItem;
  jacket: JacketItem;
  board: TrafficSignBoard;
}

export interface PegmanAnimState {
  dt: number;
  time: number;
  speedRatio: number;
  leanX: number;
  airborne: boolean;
  animType:
    | TrickAnimType
    | 'run'
    | 'surf'
    | 'crouch'
    | 'roll'
    | 'slide_front'
    | 'slide_back'
    | 'board_deploy'
    | 'win_dance'
    | 'bail';
  animProgress: number;
  flameBoost: number;
  isWinning?: boolean;
  boardVisible?: boolean;
  wallTilt?: number;
}

export interface PegmanRig {
  group: THREE.Group;
  bodyRoot: THREE.Group;
  boardGroup: THREE.Group;
  flameLight: THREE.PointLight;
  update: (state: PegmanAnimState) => void;
  dispose: () => void;
}

export interface RabidFanRig {
  group: THREE.Group;
  update: (dt: number, time: number, state: 'vaulting' | 'chasing' | 'celebrating' | 'knocked') => void;
}

// ============================================================================
// Internal Shared Procedural Textures (Ramp Chevrons, Finish Banner, Hazard)
// ============================================================================

const rampTexCache = new Map<string, THREE.CanvasTexture>();
const finishBannerCache = new Map<string, THREE.CanvasTexture>();
let hazardStripeTex: THREE.CanvasTexture | null = null;

function getRampChevronTexture(primaryHex: string, secondaryHex: string): THREE.CanvasTexture {
  const key = `${primaryHex}|${secondaryHex}`;
  const cached = rampTexCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0b1022';
  ctx.fillRect(0, 0, 256, 512);

  // Sleek glowing side rails
  ctx.fillStyle = primaryHex;
  ctx.fillRect(0, 0, 14, 512);
  ctx.fillRect(242, 0, 14, 512);

  // Stacked glowing forward chevrons pointing upward (toward -Z launch lip)
  ctx.shadowColor = primaryHex;
  ctx.shadowBlur = 7;
  for (let y = 48; y < 512; y += 92) {
    const col = y % 184 === 48 ? primaryHex : secondaryHex;
    ctx.strokeStyle = col;
    ctx.lineWidth = 20;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(44, y + 48);
    ctx.lineTo(128, y);
    ctx.lineTo(212, y + 48);
    ctx.stroke();

    // Soft pastel highlight filament instead of harsh pure white
    ctx.shadowBlur = 0;
    const tint = new THREE.Color(col).lerp(new THREE.Color(0xffffff), 0.42);
    ctx.strokeStyle = `#${tint.getHexString()}`;
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.shadowBlur = 7;
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  rampTexCache.set(key, tex);
  return tex;
}

function getHazardStripeTexture(): THREE.CanvasTexture {
  if (hazardStripeTex) return hazardStripeTex;

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#15101d';
  ctx.fillRect(0, 0, 512, 128);

  // Bold diagonal glowing amber & magenta hazard chevrons
  for (let x = -128; x < 640; x += 64) {
    ctx.fillStyle = (Math.floor(x / 64) % 2 === 0) ? '#ffb703' : '#ff006e';
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 34, 0);
    ctx.lineTo(x - 14, 128);
    ctx.lineTo(x - 48, 128);
    ctx.closePath();
    ctx.fill();
  }

  // Top/bottom reflective border
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 512, 8);
  ctx.fillRect(0, 120, 512, 8);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  hazardStripeTex = tex;
  return tex;
}

function getFinishBannerTexture(stopName: string, accentHex: string): THREE.CanvasTexture {
  const key = `${stopName}|${accentHex}`;
  const cached = finishBannerCache.get(key);
  if (cached) return cached;

  const w = 1024;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Dark cyber backdrop
  ctx.fillStyle = '#090b16';
  ctx.fillRect(0, 0, w, h);

  // Top & bottom bold racing checkerboard rows
  const sq = 32;
  for (let x = 0; x < w; x += sq) {
    const even = Math.floor(x / sq) % 2 === 0;
    ctx.fillStyle = even ? '#ffffff' : '#11131e';
    ctx.fillRect(x, 0, sq, sq);
    ctx.fillStyle = even ? '#11131e' : '#ffffff';
    ctx.fillRect(x, sq, sq, sq);

    ctx.fillStyle = even ? '#ffffff' : '#11131e';
    ctx.fillRect(x, h - sq * 2, sq, sq);
    ctx.fillStyle = even ? '#11131e' : '#ffffff';
    ctx.fillRect(x, h - sq, sq, sq);
  }

  // Neon divider glow bars
  ctx.shadowColor = accentHex;
  ctx.shadowBlur = 18;
  ctx.fillStyle = accentHex;
  ctx.fillRect(0, sq * 2, w, 8);
  ctx.fillRect(0, h - sq * 2 - 8, w, 8);

  // FINISH + Stop Name
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 54px "Impact", "Arial Black", sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(`FINISH  ★  ${stopName.toUpperCase()}`, w * 0.5, h * 0.5);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  finishBannerCache.set(key, tex);
  return tex;
}

// ============================================================================
// Traffic Sign 3D Surfboard Builder
// ============================================================================

interface SignShapeSpec {
  shape: THREE.Shape;
  width: number;
  length: number;
  rotateUV90: boolean;
}

function makeRoundedRectShape(w: number, h: number, r: number): THREE.Shape {
  const s = new THREE.Shape();
  const hw = w * 0.5;
  const hh = h * 0.5;
  const rad = Math.min(r, hw * 0.5, hh * 0.5);
  s.moveTo(-hw + rad, -hh);
  s.lineTo(hw - rad, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + rad);
  s.lineTo(hw, hh - rad);
  s.quadraticCurveTo(hw, hh, hw - rad, hh);
  s.lineTo(-hw + rad, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - rad);
  s.lineTo(-hw, -hh + rad);
  s.quadraticCurveTo(-hw, -hh, -hw + rad, -hh);
  return s;
}

function buildSignShapeSpec(shapeType: SignShape): SignShapeSpec {
  switch (shapeType) {
    case 'highway_rect':
      return {
        shape: makeRoundedRectShape(1.24, 2.48, 0.14),
        width: 1.24,
        length: 2.48,
        rotateUV90: true,
      };
    case 'wide_banner':
      return {
        shape: makeRoundedRectShape(1.34, 2.66, 0.15),
        width: 1.34,
        length: 2.66,
        rotateUV90: true,
      };
    case 'vertical_rect':
      return {
        shape: makeRoundedRectShape(1.3, 2.04, 0.14),
        width: 1.3,
        length: 2.04,
        rotateUV90: false,
      };
    case 'octagon': {
      const s = new THREE.Shape();
      const rx = 0.98;
      const ry = 1.06;
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4 + Math.PI / 8;
        const x = Math.cos(a) * rx;
        const y = Math.sin(a) * ry;
        if (i === 0) s.moveTo(x, y);
        else s.lineTo(x, y);
      }
      s.closePath();
      return { shape: s, width: rx * 2, length: ry * 2, rotateUV90: false };
    }
    case 'triangle': {
      // Wide top edge at +y (nose -Z), point at -y (tail +Z) matching YIELD texture orientation
      const s = new THREE.Shape();
      const hw = 0.98;
      const topY = 0.96;
      const botY = -1.04;
      s.moveTo(-hw + 0.12, topY);
      s.lineTo(hw - 0.12, topY);
      s.quadraticCurveTo(hw, topY, hw - 0.08, topY - 0.15);
      s.lineTo(0.1, botY + 0.12);
      s.quadraticCurveTo(0, botY, -0.1, botY + 0.12);
      s.lineTo(-hw + 0.08, topY - 0.15);
      s.quadraticCurveTo(-hw, topY, -hw + 0.12, topY);
      return { shape: s, width: hw * 2, length: topY - botY, rotateUV90: false };
    }
    case 'shield': {
      const s = new THREE.Shape();
      const rw = 0.82;
      const rh = 1.02;
      s.moveTo(-rw * 0.9, rh * 0.84);
      s.quadraticCurveTo(0, rh * 1.08, rw * 0.9, rh * 0.84);
      s.bezierCurveTo(rw * 1.05, rh * 0.1, rw * 0.82, -rh * 0.72, 0, -rh);
      s.bezierCurveTo(-rw * 0.82, -rh * 0.72, -rw * 1.05, rh * 0.1, -rw * 0.9, rh * 0.84);
      return { shape: s, width: rw * 2, length: rh * 2.08, rotateUV90: false };
    }
    case 'diamond': {
      const s = new THREE.Shape();
      const rx = 0.94;
      const ry = 1.08;
      const r = 0.12;
      s.moveTo(-r, ry - r);
      s.quadraticCurveTo(0, ry, r, ry - r);
      s.lineTo(rx - r, r);
      s.quadraticCurveTo(rx, 0, rx - r, -r);
      s.lineTo(r, -ry + r);
      s.quadraticCurveTo(0, -ry, -r, -ry + r);
      s.lineTo(-rx + r, -r);
      s.quadraticCurveTo(-rx, 0, -rx + r, r);
      s.closePath();
      return { shape: s, width: rx * 2, length: ry * 2, rotateUV90: false };
    }
    case 'circle': {
      const s = new THREE.Shape();
      s.absarc(0, 0, 0.98, 0, Math.PI * 2, false);
      return { shape: s, width: 1.96, length: 1.96, rotateUV90: false };
    }
  }
}

function normalizeShapeUVs(geo: THREE.ShapeGeometry, rotate90: boolean): void {
  geo.computeBoundingBox();
  const bb = geo.boundingBox!;
  const minX = bb.min.x;
  const maxX = bb.max.x;
  const minY = bb.min.y;
  const maxY = bb.max.y;
  const spanX = Math.max(0.0001, maxX - minX);
  const spanY = Math.max(0.0001, maxY - minY);

  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const nx = (pos.getX(i) - minX) / spanX;
    const ny = (pos.getY(i) - minY) / spanY;
    if (rotate90) {
      // Wide 2:1 highway sign reads cleanly along the surfboard deck
      uv.setXY(i, 1 - ny, nx);
    } else {
      // Upright facing chase camera (+Y in 2D shape becomes -Z nose)
      uv.setXY(i, nx, ny);
    }
  }
  uv.needsUpdate = true;
}

interface BoardRigParts {
  group: THREE.Group;
  thrusterFlames: THREE.Mesh[];
  glowMaterial: THREE.MeshStandardMaterial;
}

function createSculptedJetConeGeometry(radius: number, length: number): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.002, length),
    new THREE.Vector2(radius * 0.28, length * 0.78),
    new THREE.Vector2(radius * 0.68, length * 0.45),
    new THREE.Vector2(radius * 0.96, length * 0.16),
    new THREE.Vector2(radius * 0.82, 0),
  ];
  const geo = new THREE.LatheGeometry(pts, 12);
  // Rotate so jet points along +Z from z=0 (nozzle mouth) to z=+length (tip)
  geo.rotateX(Math.PI / 2);
  return geo;
}

function buildTrafficSignBoard(board: TrafficSignBoard, includeThrusters = true): BoardRigParts {
  const group = new THREE.Group();
  const spec = buildSignShapeSpec(board.shape);
  const signTex = createTrafficSignTexture(board);
  const neonColor = new THREE.Color(board.neonGlow || '#00f5ff');

  // 1. Extruded brushed metallic steel sign body & backplate
  const extrudeGeo = new THREE.ExtrudeGeometry(spec.shape, {
    depth: 0.055,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.015,
    bevelSegments: 2,
    curveSegments: 16,
  });
  extrudeGeo.rotateX(-Math.PI / 2);

  const steelMat = new THREE.MeshStandardMaterial({
    color: 0xaab4c8,
    metalness: 0.85,
    roughness: 0.26,
    emissive: neonColor,
    emissiveIntensity: 0.06,
  });
  const baseMesh = new THREE.Mesh(extrudeGeo, steelMat);
  baseMesh.castShadow = true;
  baseMesh.receiveShadow = true;
  group.add(baseMesh);

  // 2. Crisp UV-normalized top traffic sign graphics face (glossy enamel sheen, zero blowout)
  const faceGeo = new THREE.ShapeGeometry(spec.shape, 20);
  normalizeShapeUVs(faceGeo, spec.rotateUV90);
  faceGeo.rotateX(-Math.PI / 2);

  const faceMat = new THREE.MeshStandardMaterial({
    map: signTex,
    emissiveMap: signTex,
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 0.14,
    roughness: 0.22,
    metalness: 0.14,
  });
  const faceMesh = new THREE.Mesh(faceGeo, faceMat);
  faceMesh.position.y = 0.072;
  group.add(faceMesh);

  // 3. Underside aluminum mounting channel rail
  const railGeo = new THREE.BoxGeometry(0.18, 0.055, spec.length * 0.72);
  const railMat = new THREE.MeshStandardMaterial({
    color: 0x3b4254,
    metalness: 0.9,
    roughness: 0.3,
  });
  const railMesh = new THREE.Mesh(railGeo, railMat);
  railMesh.position.y = -0.032;
  group.add(railMesh);

  // 4. Metallic mounting bolts on board
  const boltGeo = new THREE.CylinderGeometry(0.032, 0.032, 0.025, 6);
  const boltMat = new THREE.MeshStandardMaterial({
    color: 0xe6edf7,
    metalness: 0.92,
    roughness: 0.18,
  });
  const boltOffsets: Array<[number, number]> = [
    [0, -spec.length * 0.34],
    [0, spec.length * 0.34],
  ];
  for (const [bx, bz] of boltOffsets) {
    const bolt = new THREE.Mesh(boltGeo, boltMat);
    bolt.position.set(bx, 0.082, bz);
    group.add(bolt);
  }

  // 5. Sleek luminous neon perimeter underglow tube + soft translucent outer halo
  const pts2d = spec.shape.getSpacedPoints(48);
  const pts3d = pts2d.map((p) => new THREE.Vector3(p.x * 1.012, -0.015, -p.y * 1.012));
  const neonCurve = new THREE.CatmullRomCurve3(pts3d, true);

  const tubeGeo = new THREE.TubeGeometry(neonCurve, 56, 0.022, 8, true);
  const glowMaterial = new THREE.MeshStandardMaterial({
    color: neonColor,
    emissive: neonColor,
    emissiveIntensity: 1.05,
    roughness: 0.2,
    metalness: 0.1,
  });
  const underglowTube = new THREE.Mesh(tubeGeo, glowMaterial);
  group.add(underglowTube);

  const auraTubeGeo = new THREE.TubeGeometry(neonCurve, 44, 0.044, 6, true);
  const auraMat = new THREE.MeshBasicMaterial({
    color: neonColor,
    transparent: true,
    opacity: 0.18,
    depthWrite: false,
  });
  group.add(new THREE.Mesh(auraTubeGeo, auraMat));

  // 6. Twin refined neon exhaust thrusters at the tail (+Z) — vibrant cyan/orange/gold, NEVER blinding white!
  const thrusterFlames: THREE.Mesh[] = [];
  if (includeThrusters) {
    const nozzleGeo = new THREE.CylinderGeometry(0.08, 0.108, 0.25, 12);
    nozzleGeo.rotateX(Math.PI / 2);
    const nozzleMat = new THREE.MeshStandardMaterial({
      color: 0x202636,
      metalness: 0.9,
      roughness: 0.24,
    });
    const ringGeo = new THREE.TorusGeometry(0.072, 0.012, 6, 14);
    const flameJetGeo = createSculptedJetConeGeometry(0.082, 0.62);

    // Rich inner jet accent: warm orange-gold for warm boards, electric cyan-gold for cool boards (never white!)
    const hsl = { h: 0, s: 0, l: 0 };
    neonColor.getHSL(hsl);
    const innerJetColor =
      hsl.h > 0.38 && hsl.h < 0.72
        ? new THREE.Color('#2ce8ff').lerp(neonColor, 0.45)
        : new THREE.Color('#ffaa1d').lerp(neonColor, 0.35);

    const tailZ = spec.length * 0.44;
    for (const side of [-1, 1]) {
      const thruster = new THREE.Group();
      thruster.position.set(side * 0.28, -0.05, tailZ);
      thruster.rotation.y = side * 0.08;

      const nozzle = new THREE.Mesh(nozzleGeo, nozzleMat);
      thruster.add(nozzle);

      const nozzleRing = new THREE.Mesh(ringGeo, glowMaterial);
      nozzleRing.position.z = 0.12;
      thruster.add(nozzleRing);

      const outerFlameMat = new THREE.MeshBasicMaterial({
        color: neonColor,
        transparent: true,
        opacity: 0.66,
        depthWrite: false,
      });
      const flame = new THREE.Mesh(flameJetGeo, outerFlameMat);
      flame.position.z = 0.11;
      thruster.add(flame);

      const innerCoreMat = new THREE.MeshBasicMaterial({
        color: innerJetColor,
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
      });
      const innerCore = new THREE.Mesh(flameJetGeo, innerCoreMat);
      innerCore.scale.set(0.56, 0.56, 0.66);
      flame.add(innerCore);

      thrusterFlames.push(flame);
      group.add(thruster);
    }
  }

  return { group, thrusterFlames, glowMaterial };
}

// ============================================================================
// 3D Sculpted Jackets, Shades & Flaming Hair Builders
// ============================================================================

function createPegmanTorsoGeometry(
  widthTop: number,
  widthBot: number,
  height: number,
  depth: number,
  bevel = 0.024,
  topCornerRadius = 0.09,
  botCornerRadius = 0.015
): THREE.ExtrudeGeometry {
  // Exact flat-3D Google Maps Pegman slab: straight vertical sides, crisp edges, rounded shoulder corners!
  const wt = Math.max(0.05, widthTop * 0.5 - bevel);
  const wb = Math.max(0.05, widthBot * 0.5 - bevel);
  const hh = Math.max(0.05, height * 0.5 - bevel);
  const rTop = Math.min(topCornerRadius, wt * 0.6, hh * 0.6);
  const rBot = Math.min(botCornerRadius, wb * 0.5, hh * 0.5);

  const shape = new THREE.Shape();
  shape.moveTo(-wb + rBot, -hh);
  shape.lineTo(wb - rBot, -hh);
  if (rBot > 0.002) shape.quadraticCurveTo(wb, -hh, wb, -hh + rBot);
  shape.lineTo(wt, hh - rTop);
  if (rTop > 0.002) shape.quadraticCurveTo(wt, hh, wt - rTop, hh);
  shape.lineTo(-wt + rTop, hh);
  if (rTop > 0.002) shape.quadraticCurveTo(-wt, hh, -wt, hh - rTop);
  shape.lineTo(-wb, -hh + rBot);
  if (rBot > 0.002) shape.quadraticCurveTo(-wb, -hh, -wb + rBot, -hh);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 3,
    curveSegments: 12,
  });
  geo.translate(0, 0, -depth * 0.5);
  geo.computeVertexNormals();
  return geo;
}

function createPegmanArmSlabGeometry(
  width: number,
  length: number,
  depth: number,
  roundTop: boolean,
  roundBottom: boolean,
  bevel = 0.018
): THREE.ExtrudeGeometry {
  // Exact flat-3D Pegman straight rectangular arm slab with semicircular rounded pill hand tip!
  const hw = Math.max(0.03, width * 0.5 - bevel);
  const hh = Math.max(0.03, length * 0.5 - bevel);
  const rTop = roundTop ? hw : 0.012;
  const rBot = roundBottom ? hw : 0.012;

  const shape = new THREE.Shape();
  if (roundBottom) {
    shape.absarc(0, -hh + rBot, hw, Math.PI, Math.PI * 2, false);
  } else {
    shape.moveTo(-hw, -hh);
    shape.lineTo(hw, -hh);
  }
  shape.lineTo(hw, hh - rTop);
  if (roundTop) {
    shape.absarc(0, hh - rTop, hw, 0, Math.PI, false);
  } else {
    shape.lineTo(-hw, hh);
  }
  shape.lineTo(-hw, -hh + rBot);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 3,
    curveSegments: 14,
  });
  geo.translate(0, 0, -depth * 0.5);
  geo.computeVertexNormals();
  return geo;
}


let stackmanCharmTexture: THREE.CanvasTexture | null = null;

function getStackmanCharmTexture(): THREE.CanvasTexture {
  if (stackmanCharmTexture) return stackmanCharmTexture;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const g = ctx.createLinearGradient(0, 0, 512, 160);
    g.addColorStop(0, '#fff7bd');
    g.addColorStop(0.5, '#ffd034');
    g.addColorStop(1, '#d49000');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 160);
    ctx.strokeStyle = '#5c3b00';
    ctx.lineWidth = 10;
    ctx.strokeRect(8, 8, 496, 144);
    ctx.fillStyle = '#0d0800';
    ctx.font = '900 84px Arial Black, Impact, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('STACKMAN', 256, 86);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  stackmanCharmTexture = tex;
  return tex;
}

// Two gold chains on the chest: one with a "STACKMAN" nameplate charm, one with a stack-of-cash charm.
function addGoldChains(torso: THREE.Group, zFront = -0.158): void {
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xffcc33,
    metalness: 0.95,
    roughness: 0.22,
    emissive: 0x6b4a00,
    emissiveIntensity: 0.25,
  });
  const chains = new THREE.Group();
  chains.name = 'goldChains';
  const z = zFront;

  const makeChain = (halfTop: number, bottomY: number): void => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-halfTop, 0.315, z + 0.03),
      new THREE.Vector3(-halfTop * 0.8, 0.2, z),
      new THREE.Vector3(-halfTop * 0.4, (0.2 + bottomY) * 0.5 - 0.01, z),
      new THREE.Vector3(0, bottomY, z),
      new THREE.Vector3(halfTop * 0.4, (0.2 + bottomY) * 0.5 - 0.01, z),
      new THREE.Vector3(halfTop * 0.8, 0.2, z),
      new THREE.Vector3(halfTop, 0.315, z + 0.03),
    ]);
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 28, 0.009, 6, false), goldMat);
    chains.add(tube);
  };
  makeChain(0.135, 0.13);
  makeChain(0.175, -0.01);

  // Charm 1: STACKMAN nameplate
  const plateFace = new THREE.MeshStandardMaterial({
    map: getStackmanCharmTexture(),
    metalness: 0.45,
    roughness: 0.28,
    emissive: 0x553900,
    emissiveIntensity: 0.35,
  });
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.084, 0.016), [
    goldMat,
    goldMat,
    goldMat,
    goldMat,
    goldMat,
    plateFace,
  ]);
  plate.position.set(0, 0.092, z - 0.007);
  chains.add(plate);

  // Charm 2: stack of cash
  const cashMat = new THREE.MeshStandardMaterial({ color: 0x2e9e4f, metalness: 0.1, roughness: 0.5 });
  const cashStack = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const bill = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.02, 0.06), cashMat);
    bill.position.set((i % 2) * 0.004 - 0.002, i * 0.021, 0);
    cashStack.add(bill);
  }
  const band = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.09, 0.066), goldMat);
  band.position.y = 0.032;
  cashStack.add(band);
  cashStack.position.set(0, -0.045, z - 0.012);
  cashStack.rotation.x = -0.9;
  chains.add(cashStack);

  torso.add(chains);
}

function attachJacketToTorso(
  torso: THREE.Group,
  jacket: JacketItem,
  leftUpperArm: THREE.Group,
  rightUpperArm: THREE.Group,
  leftForearm: THREE.Group,
  rightForearm: THREE.Group
): void {
  const isPlainLeather = jacket.style === 'moto';

  const primaryMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(jacket.primaryColor),
    roughness: isPlainLeather ? 0.48 : 0.42,
    metalness: isPlainLeather ? 0.16 : 0.22,
  });
  const secondaryMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(jacket.secondaryColor),
    roughness: isPlainLeather ? 0.52 : 0.38,
    metalness: isPlainLeather ? 0.18 : 0.28,
  });
  const trimMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(jacket.trimGlow),
  });

  if (jacket.style === 'classic') {
    // Classic Google Maps Pegman orange chest V collar triangle (exact match to reference!)
    const vShape = new THREE.Shape();
    vShape.moveTo(-0.20, 0.335);
    vShape.lineTo(0.20, 0.335);
    vShape.lineTo(0, 0.04);
    vShape.closePath();
    const vGeo = new THREE.ShapeGeometry(vShape);
    const vMat = new THREE.MeshStandardMaterial({
      color: 0xee5a00,
      roughness: 0.36,
      metalness: 0.1,
    });
    const vFront = new THREE.Mesh(vGeo, vMat);
    vFront.position.set(0, 0, -0.14);
    vFront.rotation.y = Math.PI;
    torso.add(vFront);
    return;
  }

  // Exact flat-3D straight-sided Pegman jacket torso shell (matches reference rectangle silhouette!)
  const shellGeo = createPegmanTorsoGeometry(0.61, 0.60, 0.67, 0.235, 0.025, 0.085, 0.015);
  const shell = new THREE.Mesh(shellGeo, primaryMat);
  shell.position.y = 0.01;
  shell.castShadow = true;
  torso.add(shell);

  if (isPlainLeather) {
    // ── CRISP ALL-WHITE TAILORED SUIT JACKET — ZERO DESIGNS, ZERO STRIPES, ZERO LOGOS ──
    const buttonMat = new THREE.MeshStandardMaterial({
      color: 0xd1d8e4,
      roughness: 0.25,
      metalness: 0.72,
    });
    const seamMat = new THREE.MeshStandardMaterial({
      color: 0xdce3ee,
      roughness: 0.55,
      metalness: 0.08,
    });

    // Subtle tailored front suit closure line + two crisp pearl-silver suit buttons
    const frontSeam = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.44, 0.012), seamMat);
    frontSeam.position.set(0, -0.07, -0.144);
    torso.add(frontSeam);

    for (const by of [-0.02, -0.14]) {
      const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.014, 10), buttonMat);
      btn.rotation.x = Math.PI / 2;
      btn.position.set(0.032, by, -0.146);
      torso.add(btn);
    }

    // Crisp notched white suit lapels framing a clean white dress shirt V-neck
    for (const s of [-1, 1]) {
      const lapel = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.24, 0.020), primaryMat);
      lapel.position.set(s * 0.095, 0.20, -0.146);
      lapel.rotation.z = s * 0.30;
      torso.add(lapel);
    }

    // Crisp tailored suit hem
    const hem = new THREE.Mesh(
      createPegmanTorsoGeometry(0.62, 0.61, 0.052, 0.240, 0.014, 0.01, 0.01),
      primaryMat
    );
    hem.position.y = -0.305;
    torso.add(hem);

    // Full crisp all-white tailored suit sleeves (flush with exact flat-3D Pegman arm silhouette!)
    const upperSleeveGeo = createPegmanArmSlabGeometry(0.165, 0.31, 0.185, true, false, 0.02);
    const lowerSleeveGeo = createPegmanArmSlabGeometry(0.158, 0.23, 0.178, false, false, 0.018);

    for (const upperArm of [leftUpperArm, rightUpperArm]) {
      const upperSleeve = new THREE.Mesh(upperSleeveGeo, primaryMat);
      upperSleeve.position.y = -0.125;
      upperSleeve.castShadow = true;
      upperArm.add(upperSleeve);
    }
    for (const forearm of [leftForearm, rightForearm]) {
      const lowerSleeve = new THREE.Mesh(lowerSleeveGeo, primaryMat);
      lowerSleeve.position.y = -0.095;
      lowerSleeve.castShadow = true;
      forearm.add(lowerSleeve);

      const cuff = new THREE.Mesh(
        createPegmanArmSlabGeometry(0.162, 0.038, 0.182, false, false, 0.01),
        secondaryMat
      );
      cuff.position.y = -0.205;
      forearm.add(cuff);
    }
    return;
  }

  // Non-default unlockable shop jackets (fitted to the exact flat-3D Pegman silhouette!)
  const frontZip = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.58, 0.018), trimMat);
  frontZip.position.set(0, 0.01, -0.144);
  torso.add(frontZip);

  if (jacket.style !== 'vest' && jacket.style !== 'poncho') {
    const sleeveMat = jacket.style === 'varsity' ? secondaryMat : primaryMat;
    const upperSleeveGeo = createPegmanArmSlabGeometry(0.162, 0.31, 0.182, true, false, 0.018);
    const lowerSleeveGeo = createPegmanArmSlabGeometry(0.156, 0.22, 0.175, false, false, 0.016);

    for (const arm of [leftUpperArm, rightUpperArm]) {
      const sleeve = new THREE.Mesh(upperSleeveGeo, sleeveMat);
      sleeve.position.y = -0.125;
      arm.add(sleeve);
    }
    for (const forearm of [leftForearm, rightForearm]) {
      const lSleeve = new THREE.Mesh(lowerSleeveGeo, sleeveMat);
      lSleeve.position.y = -0.095;
      forearm.add(lSleeve);

      const cuff = new THREE.Mesh(
        createPegmanArmSlabGeometry(0.16, 0.036, 0.18, false, false, 0.01),
        trimMat
      );
      cuff.position.y = -0.20;
      forearm.add(cuff);
    }
  }

  switch (jacket.style) {
    case 'bomber': {
      const waist = new THREE.Mesh(
        createPegmanTorsoGeometry(0.63, 0.62, 0.065, 0.248, 0.018, 0.01, 0.01),
        secondaryMat
      );
      waist.position.y = -0.305;
      torso.add(waist);
      break;
    }
    case 'trench': {
      const coatTail = new THREE.Mesh(
        createPegmanTorsoGeometry(0.62, 0.68, 0.42, 0.24, 0.02, 0.01, 0.01),
        primaryMat
      );
      coatTail.position.set(0, -0.50, 0.01);
      torso.add(coatTail);
      break;
    }
    case 'varsity': {
      const badge = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.10, 0.02), trimMat);
      badge.position.set(-0.15, 0.12, -0.146);
      torso.add(badge);
      break;
    }
    case 'poncho': {
      const drape = new THREE.Mesh(new THREE.ConeGeometry(0.50, 0.56, 8, 1, true), primaryMat);
      drape.scale.set(1.12, 1.0, 0.68);
      drape.position.y = 0.06;
      torso.add(drape);

      const stripeBand = new THREE.Mesh(new THREE.CylinderGeometry(0.41, 0.46, 0.08, 8, 1, true), secondaryMat);
      stripeBand.scale.set(1.12, 1.0, 0.68);
      stripeBand.position.y = -0.1;
      torso.add(stripeBand);
      break;
    }
    case 'vest': {
      for (const s of [-1, 1]) {
        const strap = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.64, 0.28), secondaryMat);
        strap.position.set(s * 0.16, 0.01, 0);
        torso.add(strap);
      }
      break;
    }
    case 'hoodie': {
      const hood = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), secondaryMat);
      hood.scale.set(1.15, 0.65, 0.85);
      hood.position.set(0, 0.30, 0.14);
      torso.add(hood);
      for (const s of [-1, 1]) {
        const stringMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.24, 6), trimMat);
        stringMesh.position.set(s * 0.075, 0.16, -0.148);
        torso.add(stringMesh);
      }
      break;
    }
    case 'racing': {
      for (const s of [-1, 1]) {
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.66, 0.295), secondaryMat);
        stripe.position.set(s * 0.11, 0.01, 0);
        torso.add(stripe);
      }
      break;
    }
    case 'blazer': {
      for (const s of [-1, 1]) {
        const lapel = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.34, 0.022), secondaryMat);
        lapel.position.set(s * 0.13, 0.14, -0.148);
        lapel.rotation.z = s * 0.24;
        torso.add(lapel);
      }
      const pocketSq = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.038, 0.02), trimMat);
      pocketSq.position.set(0.155, 0.10, -0.15);
      torso.add(pocketSq);
      break;
    }
  }
}

function attachShadesToHead(headGroup: THREE.Group, shades: ShadeItem): void {
  if (shades.style === 'none') return;

  const shadesGroup = new THREE.Group();
  // Head faces -Z (iconic circular flat-3D Pegman head radius = 0.325, Z-scale = 0.74 -> front at z ≈ -0.242)
  shadesGroup.position.set(0, 0.035, -0.244);
  shadesGroup.scale.set(1.18, 1.16, 0.92);

  const frameMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(shades.frameColor),
    metalness: 0.75,
    roughness: 0.22,
  });
  const lensMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(shades.lensColor),
    emissive: new THREE.Color(shades.glowColor),
    emissiveIntensity: 0.55,
    metalness: 0.9,
    roughness: 0.08,
  });
  const glowMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(shades.glowColor),
  });

  // Side temple arms hugging Pegman's rounded 3D head
  for (const s of [-1, 1]) {
    const temple = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.026, 0.24), frameMat);
    temple.position.set(s * 0.255, 0.01, 0.125);
    shadesGroup.add(temple);
  }

  switch (shades.style) {
    case 'visor': {
      const visorGeo = new THREE.CylinderGeometry(0.275, 0.275, 0.115, 20, 1, true, Math.PI * 0.68, Math.PI * 0.64);
      const visor = new THREE.Mesh(visorGeo, lensMat);
      visor.scale.set(1.0, 1.0, 0.92);
      visor.position.z = 0.238;
      shadesGroup.add(visor);

      const topBar = new THREE.Mesh(
        new THREE.TorusGeometry(0.278, 0.014, 8, 20, Math.PI * 0.64),
        glowMat
      );
      topBar.rotation.x = -Math.PI / 2;
      topBar.rotation.z = Math.PI * 0.18;
      topBar.scale.set(1.0, 0.92, 1.0);
      topBar.position.set(0, 0.058, 0.238);
      shadesGroup.add(topBar);
      break;
    }
    case 'wrap': {
      const wrapGeo = new THREE.CylinderGeometry(0.27, 0.26, 0.095, 16, 1, true, Math.PI * 0.72, Math.PI * 0.56);
      const wrap = new THREE.Mesh(wrapGeo, lensMat);
      wrap.scale.set(1.0, 1.0, 0.92);
      wrap.position.z = 0.232;
      shadesGroup.add(wrap);

      const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.022, 0.03), frameMat);
      bridge.position.set(0, 0.048, -0.02);
      shadesGroup.add(bridge);
      break;
    }
    case 'heart': {
      const heartShape = new THREE.Shape();
      heartShape.moveTo(0, -0.065);
      heartShape.bezierCurveTo(0.08, -0.01, 0.095, 0.065, 0.042, 0.072);
      heartShape.bezierCurveTo(0.015, 0.075, 0, 0.042, 0, 0.035);
      heartShape.bezierCurveTo(0, 0.042, -0.015, 0.075, -0.042, 0.072);
      heartShape.bezierCurveTo(-0.095, 0.065, -0.08, -0.01, 0, -0.065);
      const heartGeo = new THREE.ExtrudeGeometry(heartShape, { depth: 0.022, bevelEnabled: false });

      for (const s of [-1, 1]) {
        const lens = new THREE.Mesh(heartGeo, lensMat);
        lens.position.set(s * 0.11, 0, -0.02);
        shadesGroup.add(lens);
      }
      const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.02, 0.024), frameMat);
      bridge.position.set(0, 0.02, -0.01);
      shadesGroup.add(bridge);
      break;
    }
    case 'star': {
      const starShape = new THREE.Shape();
      for (let i = 0; i < 10; i++) {
        const r = i % 2 === 0 ? 0.085 : 0.038;
        const a = (i * Math.PI) / 5 + Math.PI / 2;
        const x = Math.cos(a) * r;
        const y = Math.sin(a) * r;
        if (i === 0) starShape.moveTo(x, y);
        else starShape.lineTo(x, y);
      }
      starShape.closePath();
      const starGeo = new THREE.ExtrudeGeometry(starShape, { depth: 0.024, bevelEnabled: false });
      for (const s of [-1, 1]) {
        const lens = new THREE.Mesh(starGeo, lensMat);
        lens.position.set(s * 0.115, 0, -0.025);
        shadesGroup.add(lens);
      }
      const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.022, 0.024), glowMat);
      bridge.position.set(0, 0.01, -0.015);
      shadesGroup.add(bridge);
      break;
    }
    case 'shutter': {
      // Retro neon horizontal slatted shutter shades
      for (const s of [-1, 1]) {
        const rim = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.11, 0.026), frameMat);
        rim.position.set(s * 0.11, 0, -0.015);
        shadesGroup.add(rim);
        for (let k = -1; k <= 1; k++) {
          const slat = new THREE.Mesh(new THREE.BoxGeometry(0.155, 0.016, 0.034), glowMat);
          slat.position.set(s * 0.11, k * 0.03, -0.022);
          shadesGroup.add(slat);
        }
      }
      const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.028, 0.028), frameMat);
      bridge.position.set(0, 0.025, -0.015);
      shadesGroup.add(bridge);
      break;
    }
    case 'goggles': {
      // Chunky round cyber goggles with glowing rings
      for (const s of [-1, 1]) {
        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.082, 0.055, 16), frameMat);
        barrel.rotation.x = Math.PI / 2;
        barrel.position.set(s * 0.105, 0.01, -0.02);
        shadesGroup.add(barrel);

        const lens = new THREE.Mesh(new THREE.CircleGeometry(0.068, 16), lensMat);
        lens.rotation.y = Math.PI;
        lens.position.set(s * 0.105, 0.01, -0.05);
        shadesGroup.add(lens);

        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.01, 8, 18), glowMat);
        ring.position.set(s * 0.105, 0.01, -0.048);
        shadesGroup.add(ring);
      }
      break;
    }
    case 'hud': {
      // Asymmetric sci-fi HUD scanner monocle + glowing reticle bar
      const scanner = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.095, 0.018), lensMat);
      scanner.position.set(0.09, 0.01, -0.03);
      shadesGroup.add(scanner);
      const reticle = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.016, 0.022), glowMat);
      reticle.position.set(0.09, 0.055, -0.032);
      shadesGroup.add(reticle);
      const earPod = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.07, 0.08), frameMat);
      earPod.position.set(0.24, 0.01, 0.09);
      shadesGroup.add(earPod);
      break;
    }
    case 'wayfarer': {
      for (const s of [-1, 1]) {
        const frame = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.11, 0.026), frameMat);
        frame.position.set(s * 0.108, 0, -0.012);
        frame.rotation.z = -s * 0.05;
        shadesGroup.add(frame);

        const lens = new THREE.Mesh(new THREE.BoxGeometry(0.135, 0.078, 0.032), lensMat);
        lens.position.set(s * 0.108, 0, -0.016);
        lens.rotation.z = -s * 0.05;
        shadesGroup.add(lens);
      }
      const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.026, 0.026), frameMat);
      bridge.position.set(0, 0.032, -0.012);
      shadesGroup.add(bridge);
      break;
    }
    case 'aviator':
    default: {
      for (const s of [-1, 1]) {
        const lens = new THREE.Mesh(new THREE.SphereGeometry(0.082, 12, 10), lensMat);
        lens.scale.set(1.05, 0.92, 0.28);
        lens.position.set(s * 0.102, -0.006, -0.015);
        shadesGroup.add(lens);

        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.082, 0.01, 8, 16), frameMat);
        rim.scale.set(1.05, 0.92, 1);
        rim.position.set(s * 0.102, -0.006, -0.018);
        shadesGroup.add(rim);
      }
      const topBar = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.015, 0.015), frameMat);
      topBar.position.set(0, 0.068, -0.015);
      shadesGroup.add(topBar);
      const midBar = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.014, 0.014), frameMat);
      midBar.position.set(0, 0.025, -0.015);
      shadesGroup.add(midBar);
      break;
    }
  }

  headGroup.add(shadesGroup);
}

interface FlameTongueData {
  mesh: THREE.Mesh;
  baseScaleY: number;
  baseScaleXZ: number;
  baseRotX: number;
  baseRotZ: number;
  phase: number;
  layer: 0 | 1 | 2;
}

interface EmberData {
  mesh: THREE.Mesh;
  seed: number;
  orbitR: number;
  speed: number;
  baseY: number;
}

interface HairAnimRig {
  flameLight: THREE.PointLight;
  update: (time: number, speedRatio: number, flameBoost: number, whipFactor: number) => void;
}

function createTeardropFlameGeometry(): THREE.LatheGeometry {
  // Lush sculpted teardrop flame profile (pivot cleanly at y = 0 scalp root!)
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.015, 0.0),
    new THREE.Vector2(0.088, 0.045),
    new THREE.Vector2(0.118, 0.115),
    new THREE.Vector2(0.106, 0.2),
    new THREE.Vector2(0.078, 0.3),
    new THREE.Vector2(0.044, 0.395),
    new THREE.Vector2(0.016, 0.465),
    new THREE.Vector2(0.002, 0.51),
  ];
  return new THREE.LatheGeometry(pts, 10);
}

function createSmoothFlamePlumeGeometry(): THREE.BufferGeometry {
  // Sleek, iconic Version-2 smooth teardrop flame plume (tapers gracefully to a silky rounded tip — ZERO lumps, ZERO blobs!)
  const radialSegs = 28;
  const heightSegs = 24;
  const height = 0.56;

  // Profile curve: snug at scalp -> gentle sleek crown -> graceful continuous taper to soft rounded point
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= heightSegs; i++) {
    const t = i / heightSegs;
    let r: number;
    if (t < 0.18) {
      // Smooth rounded root hugging the scalp
      const u = t / 0.18;
      r = 0.145 + Math.sin(u * Math.PI * 0.5) * 0.088;
    } else {
      // Silky flame teardrop taper to a clean rounded tip
      const u = (t - 0.18) / 0.82;
      r = 0.233 * Math.pow(1 - u, 1.18) * (1 + 0.16 * Math.sin(u * Math.PI));
    }
    if (i === heightSegs) r = 0.002;
    pts.push(new THREE.Vector2(Math.max(0.002, r), t * height));
  }

  const geo = new THREE.LatheGeometry(pts, radialSegs);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    const y = pos.getY(i);
    let z = pos.getZ(i);

    const t = THREE.MathUtils.clamp(y / height, 0, 1);
    const angle = Math.atan2(x, z);

    // Subtle organic flowing wave contour (barely 4.5% undulation so it looks silky smooth, NEVER spiky or blobby!)
    const silkContour = 1.0 + Math.cos(angle * 3.0) * 0.045 * Math.sin(t * Math.PI);
    x *= silkContour * 0.96;
    z *= silkContour * 1.04;

    // Sleek aerodynamic sweep backward (+Z) like wind-blown liquid fire
    const sweepBackZ = Math.pow(t, 1.55) * 0.22;
    pos.setXYZ(i, x, y - 0.03, z + sweepBackZ);
  }
  geo.computeVertexNormals();
  return geo;
}

function createSmoothFlameMaterial(
  coreColor: THREE.Color,
  midColor: THREE.Color,
  tipColor: THREE.Color,
  opacity: number,
  isOuterVeil: boolean
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: !isOuterVeil,
    side: isOuterVeil ? THREE.FrontSide : THREE.DoubleSide,
    uniforms: {
      uCore: { value: coreColor.clone() },
      uMid: { value: midColor.clone() },
      uTip: { value: tipColor.clone() },
      uTime: { value: 0 },
      uSpeed: { value: 0 },
      uBoost: { value: 0 },
      uWhip: { value: 0 },
      uOpacity: { value: opacity },
      uVeil: { value: isOuterVeil ? 1.0 : 0.0 },
    },
    vertexShader: `
      uniform float uTime;
      uniform float uSpeed;
      uniform float uBoost;
      uniform float uWhip;
      uniform float uVeil;
      varying float vH;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      varying vec3 vLocalPos;

      void main() {
        vec3 p = position;
        float h = clamp((p.y + 0.03) / 0.56, 0.0, 1.0);
        vH = h;
        vLocalPos = p;

        // Smooth silky candle/torch flame sway — bends smoothly back with speed
        float flex = pow(h, 1.45);
        float swayX = sin(uTime * 5.2 - h * 4.0 + p.z * 2.5) * 0.042 * flex * (1.0 + uBoost * 0.45 + uWhip * 1.35);
        float swayZ = cos(uTime * 4.1 - h * 3.4 + p.x * 2.4) * 0.03 * flex * (1.0 + uBoost * 0.4);
        float pulse = 1.0 + sin(uTime * 6.0 - h * 3.2) * 0.035 * (0.3 + h * 0.7);

        p.x = p.x * pulse + swayX;
        p.y *= 1.0 + uBoost * 0.24 + uWhip * 0.14;
        p.z = p.z * pulse + swayZ + flex * (0.06 + uSpeed * 0.28 + uBoost * 0.14);

        if (uVeil > 0.5) {
          p += normal * (0.028 + flex * 0.024);
        }

        vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
        vNormalView = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uCore;
      uniform vec3 uMid;
      uniform vec3 uTip;
      uniform float uTime;
      uniform float uBoost;
      uniform float uOpacity;
      uniform float uVeil;
      varying float vH;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      varying vec3 vLocalPos;

      void main() {
        vec3 N = normalize(vNormalView);
        vec3 V = normalize(vViewDir);

        float ndotv = clamp(abs(dot(N, V)), 0.0, 1.0);
        float fresnel = pow(1.0 - ndotv, 1.9);

        // Silky rising plasma shimmer along the smooth teardrop surface
        float flow1 = sin(vH * 8.5 - uTime * 7.2 + vLocalPos.x * 6.0) * 0.5 + 0.5;
        float flow2 = cos(vH * 5.5 - uTime * 5.2 - vLocalPos.z * 5.5) * 0.5 + 0.5;
        float silk = mix(flow1, flow2, 0.5);

        // Luminous 3-stop smooth flame gradient: bright golden-core base -> rich orange mid -> vibrant neon tip
        float g = clamp(vH + (silk - 0.5) * 0.14, 0.0, 1.0);
        vec3 col = mix(uCore, uMid, smoothstep(0.08, 0.48, g));
        col = mix(col, uTip, smoothstep(0.45, 0.92, g));

        if (uVeil > 0.5) {
          float veilAlpha = uOpacity * (0.22 + fresnel * 0.78) * smoothstep(0.02, 0.18, vH) * (1.0 - smoothstep(0.82, 1.0, vH) * 0.6);
          vec3 veilCol = mix(uMid, uTip, 0.4 + fresnel * 0.45) * (0.95 + uBoost * 0.15);
          gl_FragColor = vec4(veilCol, clamp(veilAlpha, 0.0, 0.58));
        } else {
          // Smooth luminous flame glow with bright core & silky fresnel rim
          vec3 bodyCol = col * (0.96 + silk * 0.14 + uBoost * 0.14) + uCore * (pow(ndotv, 2.2) * (1.0 - vH) * 0.35 + fresnel * 0.22);
          float alpha = uOpacity * (0.94 + fresnel * 0.06) * (1.0 - smoothstep(0.90, 1.0, vH) * 0.3);
          gl_FragColor = vec4(bodyCol, clamp(alpha, 0.0, 0.98));
        }
      }
    `,
  });
}

function attachHairToHead(headGroup: THREE.Group, hair: HairStyleItem): HairAnimRig {
  const hairGroup = new THREE.Group();
  hairGroup.position.set(0, 0.215, 0.005);
  headGroup.add(hairGroup);

  const flameTongues: FlameTongueData[] = [];
  const flameShaders: THREE.ShaderMaterial[] = [];
  const embers: EmberData[] = [];
  let ponytailPivot: THREE.Group | null = null;
  let haloMesh: THREE.Mesh | null = null;

  const palette: [string, string, string] = hair.flamePalette ?? [
    '#ffe066',
    '#ff6a00',
    '#ff0055',
  ];
  const solidColor = hair.solidColor ?? palette[1];

  const rawCore = new THREE.Color(palette[0]);
  const midColor = new THREE.Color(palette[1]);
  const tipColor = new THREE.Color(palette[2]);
  const coreHsl = { h: 0, s: 0, l: 0 };
  rawCore.getHSL(coreHsl);
  const coreColor = coreHsl.l > 0.82 ? rawCore.clone().lerp(midColor, 0.32) : rawCore.clone();

  const flameLight = new THREE.PointLight(
    hair.isFlaming ? midColor : new THREE.Color(solidColor),
    hair.isFlaming ? 1.65 : 0.65,
    hair.isFlaming ? 6.8 : 3.8
  );
  flameLight.position.set(0, 0.48, 0.06);
  headGroup.add(flameLight);

  if (hair.isFlaming) {
    // Sleek Version-2 smooth glowing teardrop flame hair (ONE sculpted plume + warm core + silky aura!)
    const plumeGeo = createSmoothFlamePlumeGeometry();

    // Snug glowing crown hairline cap hugging the exact flat-3D circular Pegman head cleanly
    const capMat = new THREE.MeshStandardMaterial({
      color: midColor,
      emissive: coreColor,
      emissiveIntensity: 0.65,
      roughness: 0.22,
      metalness: 0.06,
    });
    const capMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.33, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.42),
      capMat
    );
    capMesh.scale.set(1.0, 0.96, 0.75);
    capMesh.position.set(0, -0.212, -0.005);
    hairGroup.add(capMesh);

    const innerShader = createSmoothFlameMaterial(coreColor, midColor, tipColor, 0.96, false);
    const outerShader = createSmoothFlameMaterial(coreColor, midColor, tipColor, 0.38, true);
    flameShaders.push(innerShader, outerShader);

    // 1. Sleek central smooth teardrop flame plume (proportioned cleanly to Pegman's head!)
    const mainPlume = new THREE.Mesh(plumeGeo, innerShader);
    mainPlume.position.set(0, -0.01, 0.0);
    mainPlume.scale.set(1.0, 1.02, 1.04);
    mainPlume.renderOrder = 2;
    hairGroup.add(mainPlume);

    // 2. Silky translucent outer plasma glow veil hugging the exact same sleek teardrop silhouette
    const outerVeil = new THREE.Mesh(plumeGeo, outerShader);
    outerVeil.position.set(0, -0.01, 0.01);
    outerVeil.scale.set(1.11, 1.08, 1.13);
    outerVeil.renderOrder = 3;
    hairGroup.add(outerVeil);

    // 10 delicate rising glowing ember sparks trailing in the wind
    const emberGeo = new THREE.SphereGeometry(0.02, 8, 8);
    const emberMatA = new THREE.MeshBasicMaterial({
      color: coreColor,
      transparent: true,
      opacity: 0.8,
      depthWrite: false,
    });
    const emberMatB = new THREE.MeshBasicMaterial({
      color: tipColor,
      transparent: true,
      opacity: 0.68,
      depthWrite: false,
    });

    for (let i = 0; i < 10; i++) {
      const ember = new THREE.Mesh(emberGeo, i % 2 === 0 ? emberMatA : emberMatB);
      hairGroup.add(ember);
      embers.push({
        mesh: ember,
        seed: i * 0.93 + 0.27,
        orbitR: 0.11 + (i % 4) * 0.032,
        speed: 1.2 + (i % 4) * 0.34,
        baseY: 0.16 + (i % 5) * 0.06,
      });
    }
  } else {
    // Non-flaming crisp FULL-3D sculpted hair styles with glowing neon tips!
    const baseMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(solidColor),
      roughness: 0.35,
      metalness: 0.18,
    });
    const tipGlowMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(palette[2] || solidColor),
      emissive: new THREE.Color(palette[2] || solidColor),
      emissiveIntensity: 0.72,
      roughness: 0.25,
    });

    switch (hair.shape) {
      case 'mohawk': {
        const finGeo = new THREE.ConeGeometry(0.074, 0.36, 6);
        finGeo.translate(0, 0.17, 0);
        for (let i = 0; i < 7; i++) {
          const t = i / 6;
          const fin = new THREE.Mesh(finGeo, i % 2 === 0 ? baseMat : tipGlowMat);
          const angle = -0.35 + t * 1.15;
          fin.position.set(0, Math.cos(angle) * 0.08 - 0.01, -0.14 + t * 0.32);
          fin.rotation.x = angle;
          const hScale = 1.08 - Math.abs(t - 0.35) * 0.55;
          fin.scale.set(0.95, hScale, 1.25);
          hairGroup.add(fin);
        }
        break;
      }
      case 'dreads': {
        const cap = new THREE.Mesh(
          new THREE.SphereGeometry(0.268, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.54),
          baseMat
        );
        cap.scale.set(1.0, 1.0, 0.94);
        cap.position.y = -0.16;
        hairGroup.add(cap);

        const locGeo = new THREE.CapsuleGeometry(0.038, 0.30, 4, 8);
        const cuffGeo = new THREE.TorusGeometry(0.04, 0.01, 6, 10);
        cuffGeo.rotateX(Math.PI / 2);
        for (let i = 0; i < 10; i++) {
          const a = -0.9 + (i / 9) * 1.8;
          const loc = new THREE.Mesh(locGeo, baseMat);
          loc.position.set(Math.sin(a) * 0.24, -0.08 - (i % 2) * 0.04, Math.cos(a) * 0.21 + 0.04);
          loc.rotation.x = 0.52;
          loc.rotation.z = -Math.sin(a) * 0.3;
          hairGroup.add(loc);

          const cuff = new THREE.Mesh(cuffGeo, tipGlowMat);
          cuff.position.y = -0.12;
          loc.add(cuff);
        }
        break;
      }
      case 'spiky': {
        const spikeGeo = new THREE.ConeGeometry(0.075, 0.3, 6);
        spikeGeo.translate(0, 0.15, 0);
        for (let i = 0; i < 12; i++) {
          const ring = i < 5 ? 0 : 1;
          const idx = ring === 0 ? i : i - 5;
          const count = ring === 0 ? 5 : 7;
          const a = (idx / count) * Math.PI * 2;
          const r = ring === 0 ? 0.095 : 0.19;
          const spike = new THREE.Mesh(spikeGeo, i % 3 === 0 ? tipGlowMat : baseMat);
          spike.position.set(Math.cos(a) * r, ring === 0 ? 0.05 : -0.02, Math.sin(a) * r * 0.9);
          spike.rotation.z = -Math.cos(a) * (ring === 0 ? 0.35 : 0.65);
          spike.rotation.x = Math.sin(a) * (ring === 0 ? 0.35 : 0.65) + 0.16;
          hairGroup.add(spike);
        }
        break;
      }
      case 'pompadour': {
        const pomp = new THREE.Mesh(new THREE.CapsuleGeometry(0.155, 0.28, 8, 14), baseMat);
        pomp.rotation.x = Math.PI * 0.42;
        pomp.position.set(0, 0.1, -0.02);
        pomp.scale.set(1.12, 1.05, 1.05);
        hairGroup.add(pomp);

        const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.032, 0.4), tipGlowMat);
        stripe.position.set(0, 0.22, -0.03);
        stripe.rotation.x = -0.18;
        hairGroup.add(stripe);
        break;
      }
      case 'ponytail': {
        const cap = new THREE.Mesh(
          new THREE.SphereGeometry(0.268, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
          baseMat
        );
        cap.scale.set(1.0, 1.0, 0.94);
        cap.position.y = -0.16;
        hairGroup.add(cap);

        ponytailPivot = new THREE.Group();
        ponytailPivot.position.set(0, 0.04, 0.22);
        const tie = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.02, 8, 14), tipGlowMat);
        ponytailPivot.add(tie);

        const tail = new THREE.Mesh(new THREE.ConeGeometry(0.10, 0.52, 8), baseMat);
        tail.rotation.x = Math.PI * 0.62;
        tail.position.set(0, -0.05, 0.25);
        ponytailPivot.add(tail);

        const tip = new THREE.Mesh(new THREE.ConeGeometry(0.062, 0.2, 8), tipGlowMat);
        tip.rotation.x = Math.PI * 0.62;
        tip.position.set(0, -0.12, 0.46);
        ponytailPivot.add(tip);

        hairGroup.add(ponytailPivot);
        break;
      }
      case 'halo': {
        const tuft = new THREE.Mesh(
          new THREE.SphereGeometry(0.262, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.46),
          baseMat
        );
        tuft.scale.set(1.0, 1.0, 0.94);
        tuft.position.y = -0.16;
        hairGroup.add(tuft);

        haloMesh = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.03, 10, 28), tipGlowMat);
        haloMesh.rotation.x = Math.PI / 2;
        haloMesh.position.set(0, 0.26, 0);
        hairGroup.add(haloMesh);
        break;
      }
      case 'flames':
      default: {
        const finGeo = createTeardropFlameGeometry();
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          const m = new THREE.Mesh(finGeo, i % 2 === 0 ? baseMat : tipGlowMat);
          m.position.set(Math.cos(a) * 0.1, 0, Math.sin(a) * 0.1);
          m.scale.set(0.88, 0.76, 0.88);
          m.rotation.x = 0.3 + Math.sin(a) * 0.24;
          m.rotation.z = -Math.cos(a) * 0.3;
          hairGroup.add(m);
        }
        break;
      }
    }
  }

  const update = (time: number, speedRatio: number, flameBoost: number, whipFactor: number) => {
    if (hair.isFlaming) {
      const clampedBoost = Math.min(1.3, flameBoost);
      const clampedSpeed = Math.min(1.5, speedRatio);
      for (const sh of flameShaders) {
        sh.uniforms.uTime.value = time;
        sh.uniforms.uSpeed.value = clampedSpeed;
        sh.uniforms.uBoost.value = clampedBoost;
        sh.uniforms.uWhip.value = whipFactor;
      }

      // Gently tilt hair group back smoothly with wind & whip
      hairGroup.rotation.x = 0.05 + clampedSpeed * 0.14 + Math.sin(time * 4.5) * 0.03;
      hairGroup.rotation.z = Math.sin(time * 5.2) * (0.035 + whipFactor * 0.25);

      // Animate delicate floating ember sparks trailing gracefully behind the smooth flame!
      for (const e of embers) {
        const cycle = (time * e.speed * (1 + clampedSpeed * 0.75 + clampedBoost * 0.35) + e.seed) % 1;
        const angle = e.seed * 6.28 + time * (2.1 + clampedBoost * 1.4);
        const spread = e.orbitR * (0.85 + cycle * (0.85 + whipFactor * 1.5));
        const trailZ = 0.06 + cycle * (0.34 + clampedSpeed * 0.9 + clampedBoost * 0.32);
        const riseY = e.baseY + cycle * (0.38 + clampedBoost * 0.25);
        e.mesh.position.set(
          Math.cos(angle) * spread + Math.sin(time * 6 + e.seed) * whipFactor * 0.2,
          riseY,
          trailZ + Math.sin(angle) * spread * 0.35
        );
        const s = Math.sin(cycle * Math.PI) * (0.8 + Math.min(1, clampedBoost) * 0.45);
        e.mesh.scale.setScalar(Math.max(0.04, s));
      }

      const rawIntensity = 1.55 + Math.min(1.0, clampedBoost) * 0.38 + Math.min(1.0, whipFactor) * 0.15;
      const pulse = 0.96 + Math.sin(time * 7.5) * 0.04;
      flameLight.intensity = THREE.MathUtils.clamp(rawIntensity * pulse, 1.45, 2.05);
    } else {
      if (ponytailPivot) {
        ponytailPivot.rotation.x = speedRatio * 0.42 + Math.sin(time * 9) * 0.12;
        ponytailPivot.rotation.y = Math.cos(time * 7) * (0.12 + whipFactor * 0.6);
      }
      if (haloMesh) {
        haloMesh.position.y = 0.25 + Math.sin(time * 4.5) * 0.035;
        haloMesh.rotation.z = time * 1.8;
      }
      flameLight.intensity = THREE.MathUtils.clamp(0.65 + flameBoost * 0.9, 0.6, 1.8);
    }
  };

  return { flameLight, update };
}

// ============================================================================
// Main Player 3D Pegman Rig + All 22 Trick / Emote / Surf Animations
// ============================================================================

export function createPegmanRig(gear: ResolvedGearAppearance): PegmanRig {
  const group = new THREE.Group();

  // 1. Traffic-Sign Surfboard
  const boardParts = buildTrafficSignBoard(gear.board);
  const boardGroup = boardParts.group;
  boardGroup.position.y = 0.22;
  group.add(boardGroup);

  // 2. Exact Google Maps Pegman Flat-3D Shape (Big Circular Head, Straight Rectangular Body & Legs, Flush Rounded-Pill Arms!)
  const bodyRoot = new THREE.Group();
  bodyRoot.position.y = 0.38;
  bodyRoot.scale.set(1.04, 1.04, 1.04);
  group.add(bodyRoot);

  // Center-of-mass pivot so aerial flips & windmills spin around the character cleanly
  const centerPivot = new THREE.Group();
  centerPivot.position.y = 0.86;
  bodyRoot.add(centerPivot);

  const bodyMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(gear.body.color),
    emissive: new THREE.Color(gear.body.emissive),
    emissiveIntensity: 0.16,
    metalness: gear.body.metalness,
    roughness: gear.body.roughness,
  });

  // Crisp All-White Tailored Suit Trousers + White Dress Belt + Silver Buckle
  const suitTrouserCol = new THREE.Color(gear.jacket.primaryColor || '#f2f5fa');
  const jeansMat = new THREE.MeshStandardMaterial({
    color: suitTrouserCol,
    roughness: 0.56,
    metalness: 0.05,
  });
  const jeansCuffMat = new THREE.MeshStandardMaterial({
    color: suitTrouserCol.clone().multiplyScalar(0.92),
    roughness: 0.58,
    metalness: 0.05,
  });
  const beltLeatherMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#f8fafc'),
    roughness: 0.36,
    metalness: 0.12,
  });
  const beltBuckleMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#cbd5e1'),
    roughness: 0.22,
    metalness: 0.88,
  });

  // Crisp All-White Leather Dress Boots/Shoes matching the All-White Suit!
  const bootLeatherMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#eef2f8'),
    roughness: 0.34,
    metalness: 0.14,
  });
  const bootSoleMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#cfd8e5'),
    roughness: 0.65,
    metalness: 0.08,
  });

  const bodyType = gear.bodyType ?? 'classic';
  const suitPrimaryCol = new THREE.Color(gear.jacket.primaryColor || '#f5f7fb');
  const suitMat =
    bodyType === 'bubble' || bodyType === 'stickman'
      ? new THREE.MeshPhysicalMaterial({
          color: suitPrimaryCol,
          roughness: 0.15,
          metalness: 0.08,
          clearcoat: 0.92,
          clearcoatRoughness: 0.12,
        })
      : new THREE.MeshStandardMaterial({
          color: suitPrimaryCol,
          roughness: bodyType === 'mech' ? 0.26 : 0.36,
          metalness: bodyType === 'mech' ? 0.62 : 0.16,
        });
  const neonAccentMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(gear.jacket.trimGlow || '#00f5ff'),
  });

  const pelvis = new THREE.Group();
  pelvis.position.y = bodyType === 'bubble' ? -0.34 : -0.24;
  centerPivot.add(pelvis);

  if (bodyType === 'classic') {
    const jeansPelvis = new THREE.Mesh(
      createPegmanTorsoGeometry(0.585, 0.585, 0.145, 0.225, 0.02, 0.012, 0.012),
      jeansMat
    );
    jeansPelvis.position.y = 0.015;
    jeansPelvis.castShadow = true;
    pelvis.add(jeansPelvis);

    const beltMesh = new THREE.Mesh(
      createPegmanTorsoGeometry(0.60, 0.60, 0.048, 0.236, 0.014, 0.01, 0.01),
      beltLeatherMat
    );
    beltMesh.position.y = 0.068;
    pelvis.add(beltMesh);

    const buckleMesh = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.046, 0.022), beltBuckleMat);
    buckleMesh.position.set(0, 0.068, -0.132);
    pelvis.add(buckleMesh);
  } else if (bodyType === 'bubble') {
    const hipBubble = new THREE.Mesh(new THREE.SphereGeometry(0.34, 28, 20), suitMat);
    hipBubble.scale.set(1.14, 0.62, 0.96);
    hipBubble.position.y = 0.01;
    pelvis.add(hipBubble);
  } else if (bodyType === 'stickman') {
    const hipJoint = new THREE.Mesh(new THREE.SphereGeometry(0.125, 20, 16), suitMat);
    hipJoint.scale.set(1.15, 0.85, 0.92);
    hipJoint.position.y = 0.03;
    pelvis.add(hipJoint);
  } else {
    // mech pelvis
    const mechHip = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.18, 0.30), suitMat);
    mechHip.position.y = 0.02;
    pelvis.add(mechHip);
    const mechBelt = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.05, 0.32), neonAccentMat);
    mechBelt.position.y = 0.08;
    pelvis.add(mechBelt);
  }

  const makeLeg = (xSign: number) => {
    const hip = new THREE.Group();
    const hipX = bodyType === 'bubble' ? xSign * 0.20 : bodyType === 'stickman' ? xSign * 0.14 : xSign * 0.175;
    hip.position.set(hipX, -0.03, 0);

    const knee = new THREE.Group();
    knee.position.y = -0.265;
    hip.add(knee);

    const boot = new THREE.Group();
    boot.position.set(0, -0.285, -0.025);

    if (bodyType === 'bubble') {
      knee.position.y = -0.20;
      boot.position.set(0, -0.22, -0.03);
      const thigh = new THREE.Mesh(new THREE.SphereGeometry(0.165, 22, 16), suitMat);
      thigh.scale.set(1.0, 0.92, 1.0);
      thigh.position.y = -0.10;
      hip.add(thigh);
      const shin = new THREE.Mesh(new THREE.SphereGeometry(0.155, 22, 16), suitMat);
      shin.scale.set(1.0, 0.9, 1.0);
      shin.position.y = -0.09;
      knee.add(shin);
      const bubbleShoe = new THREE.Mesh(new THREE.SphereGeometry(0.175, 24, 18), bootLeatherMat);
      bubbleShoe.scale.set(0.98, 0.66, 1.38);
      bubbleShoe.position.set(0, 0.02, -0.035);
      boot.add(bubbleShoe);
      const shoeRim = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.024, 10, 24), neonAccentMat);
      shoeRim.rotation.x = Math.PI / 2;
      shoeRim.scale.set(0.95, 1.32, 1.0);
      shoeRim.position.set(0, -0.04, -0.035);
      boot.add(shoeRim);
    } else if (bodyType === 'stickman') {
      const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.20, 10, 16), suitMat);
      thigh.position.y = -0.135;
      hip.add(thigh);
      const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.20, 10, 16), suitMat);
      shin.position.y = -0.12;
      knee.add(shin);
      const signFoot = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.11, 10, 16), bootLeatherMat);
      signFoot.rotation.x = Math.PI / 2;
      signFoot.position.set(0, 0.02, -0.04);
      boot.add(signFoot);
    } else if (bodyType === 'mech') {
      const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.26, 0.24), suitMat);
      thigh.position.y = -0.135;
      hip.add(thigh);
      const kneeCap = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.09, 0.26), neonAccentMat);
      knee.add(kneeCap);
      const shin = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.23, 0.24), suitMat);
      shin.position.y = -0.115;
      knee.add(shin);
      const mechFoot = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.13, 0.30), bootLeatherMat);
      mechFoot.position.set(0, 0.025, -0.02);
      boot.add(mechFoot);
    } else {
      const thigh = new THREE.Mesh(
        createPegmanTorsoGeometry(0.232, 0.232, 0.26, 0.215, 0.016, 0.01, 0.01),
        jeansMat
      );
      thigh.position.y = -0.135;
      thigh.castShadow = true;
      hip.add(thigh);

      const shin = new THREE.Mesh(
        createPegmanTorsoGeometry(0.230, 0.230, 0.21, 0.212, 0.016, 0.01, 0.01),
        jeansMat
      );
      shin.position.y = -0.105;
      shin.castShadow = true;
      knee.add(shin);

      const jeanCuff = new THREE.Mesh(
        createPegmanTorsoGeometry(0.236, 0.236, 0.04, 0.218, 0.01, 0.008, 0.008),
        jeansCuffMat
      );
      jeanCuff.position.y = -0.205;
      knee.add(jeanCuff);

      const bootBody = new THREE.Mesh(
        createPegmanTorsoGeometry(0.234, 0.238, 0.135, 0.27, 0.016, 0.01, 0.01),
        bootLeatherMat
      );
      bootBody.position.set(0, 0.032, -0.015);
      bootBody.castShadow = true;
      boot.add(bootBody);

      const sole = new THREE.Mesh(new THREE.BoxGeometry(0.244, 0.036, 0.282), bootSoleMat);
      sole.position.set(0, -0.036, -0.015);
      boot.add(sole);
    }

    knee.add(boot);
    pelvis.add(hip);
    return { hip, knee };
  };

  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);

  const torso = new THREE.Group();
  torso.position.y = bodyType === 'bubble' ? 0.25 : 0.37;
  pelvis.add(torso);

  if (bodyType === 'bubble') {
    // Short, cool 3-tier stacked glossy Bubble-Body rider!
    const bellyStack = new THREE.Mesh(new THREE.SphereGeometry(0.37, 32, 24), suitMat);
    bellyStack.scale.set(1.12, 0.68, 0.96);
    bellyStack.position.y = -0.08;
    torso.add(bellyStack);

    const chestStack = new THREE.Mesh(new THREE.SphereGeometry(0.39, 32, 24), suitMat);
    chestStack.scale.set(1.16, 0.72, 0.98);
    chestStack.position.y = 0.14;
    torso.add(chestStack);

    const puffCollar = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.08, 16, 32), suitMat);
    puffCollar.rotation.x = Math.PI / 2;
    puffCollar.position.y = 0.34;
    torso.add(puffCollar);

    const neonChestTrim = new THREE.Mesh(new THREE.TorusGeometry(0.385, 0.018, 10, 32), neonAccentMat);
    neonChestTrim.rotation.x = Math.PI / 2;
    neonChestTrim.scale.set(1.14, 0.95, 1.0);
    neonChestTrim.position.y = 0.03;
    torso.add(neonChestTrim);
  } else if (bodyType === 'stickman') {
    // Iconic Pedestrian Road-Sign Stickman smooth rounded-pill torso & shoulder arch!
    const signTorso = new THREE.Mesh(new THREE.CapsuleGeometry(0.135, 0.36, 12, 20), suitMat);
    signTorso.scale.set(1.08, 1.0, 0.78);
    signTorso.position.y = 0.02;
    torso.add(signTorso);
    const shoulderArch = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.32, 10, 16), suitMat);
    shoulderArch.rotation.z = Math.PI / 2;
    shoulderArch.position.y = 0.24;
    torso.add(shoulderArch);
  } else if (bodyType === 'mech') {
    // Broad armored Cyber-Mech chestplate + glowing arc-reactor core!
    const mechTorso = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.66, 0.34), suitMat);
    mechTorso.position.y = 0.02;
    torso.add(mechTorso);
    const coreRing = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.024, 8, 16), neonAccentMat);
    coreRing.position.set(0, 0.08, -0.18);
    torso.add(coreRing);
  } else {
    const torsoMesh = new THREE.Mesh(
      createPegmanTorsoGeometry(0.585, 0.585, 0.66, 0.22, 0.024, 0.085, 0.015),
      bodyMat
    );
    torsoMesh.position.y = 0.01;
    torsoMesh.castShadow = true;
    torso.add(torsoMesh);
  }

  const makeArm = (xSign: number) => {
    const shoulder = new THREE.Group();
    const shX =
      bodyType === 'bubble'
        ? xSign * 0.49
        : bodyType === 'stickman'
          ? xSign * 0.25
          : bodyType === 'mech'
            ? xSign * 0.45
            : xSign * 0.372;
    shoulder.position.set(shX, 0.265, 0);

    const forearm = new THREE.Group();
    forearm.position.y = -0.275;
    shoulder.add(forearm);

    if (bodyType === 'bubble') {
      shoulder.position.set(xSign * 0.48, 0.21, 0);
      forearm.position.y = -0.20;
      const shPuff = new THREE.Mesh(new THREE.SphereGeometry(0.155, 20, 16), suitMat);
      shPuff.position.y = -0.02;
      shoulder.add(shPuff);
      const upper = new THREE.Mesh(new THREE.SphereGeometry(0.135, 20, 16), suitMat);
      upper.position.y = -0.14;
      shoulder.add(upper);
      const lower = new THREE.Mesh(new THREE.SphereGeometry(0.13, 20, 16), suitMat);
      lower.position.y = -0.08;
      forearm.add(lower);
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.145, 22, 16), bodyMat);
      hand.position.y = -0.20;
      forearm.add(hand);
    } else if (bodyType === 'stickman') {
      shoulder.position.set(xSign * 0.24, 0.24, 0);
      const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.064, 0.19, 10, 16), suitMat);
      upper.position.y = -0.125;
      shoulder.add(upper);
      const lower = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.18, 10, 16), suitMat);
      lower.position.y = -0.105;
      forearm.add(lower);
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.068, 14, 12), bodyMat);
      hand.position.y = -0.235;
      forearm.add(hand);
    } else if (bodyType === 'mech') {
      const pauldron = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.20, 0.28), suitMat);
      pauldron.position.y = 0.04;
      shoulder.add(pauldron);
      const trim = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.04, 0.29), neonAccentMat);
      trim.position.y = 0.12;
      shoulder.add(trim);
      const upper = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.26, 0.18), suitMat);
      upper.position.y = -0.14;
      shoulder.add(upper);
      const lower = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.24, 0.20), suitMat);
      lower.position.y = -0.11;
      forearm.add(lower);
      const hand = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.16), bodyMat);
      hand.position.y = -0.25;
      forearm.add(hand);
    } else {
      const upper = new THREE.Mesh(
        createPegmanArmSlabGeometry(0.15, 0.30, 0.17, true, false, 0.018),
        bodyMat
      );
      upper.position.y = -0.125;
      upper.castShadow = true;
      shoulder.add(upper);

      const lower = new THREE.Mesh(
        createPegmanArmSlabGeometry(0.146, 0.23, 0.165, false, false, 0.016),
        bodyMat
      );
      lower.position.y = -0.095;
      forearm.add(lower);

      const hand = new THREE.Mesh(
        createPegmanArmSlabGeometry(0.148, 0.16, 0.162, false, true, 0.018),
        bodyMat
      );
      hand.position.y = -0.245;
      hand.castShadow = true;
      forearm.add(hand);
    }

    torso.add(shoulder);
    return { shoulder, forearm };
  };

  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);

  if (bodyType === 'classic') {
    attachJacketToTorso(torso, gear.jacket, leftArm.shoulder, rightArm.shoulder, leftArm.forearm, rightArm.forearm);
    addGoldChains(torso, -0.158);
  } else if (bodyType === 'bubble') {
    addGoldChains(torso, -0.40);
  } else if (bodyType === 'stickman') {
    addGoldChains(torso, -0.155);
  } else {
    addGoldChains(torso, -0.185);
  }

  const headGroup = new THREE.Group();
  headGroup.position.set(0, bodyType === 'bubble' ? 0.62 : bodyType === 'stickman' ? 0.72 : 0.675, 0);
  torso.add(headGroup);

  const bubbleHeadMat =
    bodyType === 'bubble' || bodyType === 'stickman'
      ? new THREE.MeshPhysicalMaterial({
          color: new THREE.Color(gear.body.color),
          emissive: new THREE.Color(gear.body.emissive),
          emissiveIntensity: 0.12,
          roughness: 0.14,
          metalness: 0.08,
          clearcoat: 0.95,
          clearcoatRoughness: 0.1,
        })
      : bodyMat;

  const headGeo =
    bodyType === 'mech'
      ? new THREE.BoxGeometry(0.56, 0.56, 0.46)
      : bodyType === 'bubble'
        ? new THREE.SphereGeometry(0.38, 36, 28)
        : new THREE.SphereGeometry(0.325, 32, 24);
  const headMesh = new THREE.Mesh(headGeo, bubbleHeadMat);
  if (bodyType === 'classic') {
    headMesh.scale.set(1.0, 1.0, 0.74);
  } else if (bodyType === 'bubble') {
    headMesh.scale.set(1.06, 0.98, 0.96);
  }
  headMesh.castShadow = true;
  headGroup.add(headMesh);

  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x0b0d14, roughness: 0.08, metalness: 0.25 });
  const whiteScleraMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.12, metalness: 0.05 });
  const glintMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

  if (bodyType === 'bubble') {
    // Big, closer-together expressive modern 3D vinyl eyes seated cleanly on the front of the bubble face!
    for (const s of [-1, 1]) {
      const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.092, 20, 16), whiteScleraMat);
      sclera.scale.set(0.92, 1.12, 0.55);
      sclera.position.set(s * 0.082, 0.04, -0.335);
      headGroup.add(sclera);

      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.062, 18, 14), eyeMat);
      pupil.scale.set(0.92, 1.08, 0.55);
      pupil.position.set(s * 0.076, 0.036, -0.365);
      headGroup.add(pupil);

      const bigGlint = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 10), glintMat);
      bigGlint.position.set(s * 0.056, 0.068, -0.392);
      headGroup.add(bigGlint);

      const miniGlint = new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 8), glintMat);
      miniGlint.position.set(s * 0.094, 0.018, -0.392);
      headGroup.add(miniGlint);
    }

    // Cool confident rider smirk
    const smileGeo = new THREE.TorusGeometry(0.072, 0.016, 10, 20, Math.PI * 0.78);
    const smile = new THREE.Mesh(smileGeo, eyeMat);
    smile.position.set(0, -0.095, -0.335);
    smile.rotation.z = Math.PI * 1.11;
    headGroup.add(smile);

    // Cool raised forehead visor/shades band sitting right above his big eyes so eyes stay 100% visible!
    const visorGroup = new THREE.Group();
    visorGroup.position.set(0, 0.16, -0.10);
    visorGroup.rotation.x = -0.32;
    attachShadesToHead(visorGroup, gear.shades);
    headGroup.add(visorGroup);
  } else {
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.040, 10, 10), eyeMat);
      eye.position.set(s * 0.105, 0.038, -0.222);
      headGroup.add(eye);

      const glint = new THREE.Mesh(new THREE.SphereGeometry(0.014, 6, 6), glintMat);
      glint.position.set(s * 0.094, 0.052, -0.252);
      headGroup.add(glint);
    }

    const smileGeo = new THREE.TorusGeometry(0.082, 0.016, 8, 16, Math.PI * 0.85);
    const smile = new THREE.Mesh(smileGeo, eyeMat);
    smile.position.set(0, -0.068, -0.224);
    smile.rotation.z = Math.PI * 1.075;
    headGroup.add(smile);

    attachShadesToHead(headGroup, gear.shades);
  }
  const hairRig = attachHairToHead(headGroup, gear.hair);

  // --------------------------------------------------------------------------
  // Animation Reset & Update (ALL 18 Tricks + run, surf, roll, slide_front, slide_back, etc.)
  // --------------------------------------------------------------------------

  let boardDeployScale = 1;
  let initialized = false;
  let runPhase = 0;

  const resetPose = () => {
    boardGroup.position.set(0, 0.22, 0);
    boardGroup.rotation.set(0, 0, 0);

    bodyRoot.position.set(0, 0.38, 0);
    bodyRoot.rotation.set(0, 0, 0);

    centerPivot.position.set(0, 0.86, 0);
    centerPivot.rotation.set(0, 0, 0);

    pelvis.position.set(0, -0.24, 0);
    pelvis.rotation.set(0, 0, 0);

    torso.position.set(0, 0.37, 0);
    torso.rotation.set(0, 0, 0);

    headGroup.position.set(0, 0.675, 0);
    headGroup.rotation.set(0, 0, 0);

    leftLeg.hip.rotation.set(0, 0, 0);
    leftLeg.knee.rotation.set(0, 0, 0);
    rightLeg.hip.rotation.set(0, 0, 0);
    rightLeg.knee.rotation.set(0, 0, 0);

    leftArm.shoulder.rotation.set(0, 0, 0);
    leftArm.forearm.rotation.set(0, 0, 0);
    rightArm.shoulder.rotation.set(0, 0, 0);
    rightArm.forearm.rotation.set(0, 0, 0);
  };

  const update = (state: PegmanAnimState) => {
    const { dt, time, speedRatio, leanX, airborne, animType, flameBoost } = state;
    const safeDt = Math.min(0.05, Math.max(0, dt || 0.016));
    const wantBoard = state.boardVisible ?? true;
    const p = Math.min(1, Math.max(0, state.animProgress));
    const easeArc = Math.sin(p * Math.PI); // 0 -> 1 -> 0 smooth bell curve
    let whipFactor = 0;

    // Smoothly pop Traffic-Sign Surfboard in & out (snap cleanly on first frame!)
    const targetBoardScale = wantBoard ? 1 : 0;
    if (!initialized) {
      boardDeployScale = targetBoardScale;
      initialized = true;
    } else {
      const lerpRate = wantBoard ? 13.5 : 11.5;
      boardDeployScale += (targetBoardScale - boardDeployScale) * Math.min(1, safeDt * lerpRate);
      if (Math.abs(targetBoardScale - boardDeployScale) < 0.002) {
        boardDeployScale = targetBoardScale;
      }
    }

    resetPose();

    // Smoothly adjust board visibility, pop-in overshoot scale, & ground/deck height!
    const boardShown = boardDeployScale > 0.015;
    boardGroup.visible = boardShown;
    const deployPop =
      wantBoard && boardDeployScale > 0.02 && boardDeployScale < 0.99
        ? Math.sin(boardDeployScale * Math.PI) * 0.22
        : 0;
    const boardXZScale = Math.max(0.001, boardDeployScale + deployPop);
    boardGroup.scale.set(boardXZScale, Math.max(0.001, boardDeployScale), boardXZScale);

    // Subtle hover bob only when board is active; on foot bodyRoot sits cleanly at 0.0 on the asphalt!
    const hoverBob = (airborne ? 0 : Math.sin(time * (6 + speedRatio * 5)) * 0.03) * boardDeployScale;
    boardGroup.position.y = 0.22 + hoverBob;
    bodyRoot.position.y = THREE.MathUtils.lerp(0.0, 0.38, boardDeployScale) + hoverBob;

    // Thruster flames scale smoothly with speed & boost
    const thrusterScaleZ =
      (0.55 + speedRatio * 1.1 + flameBoost * 0.95 + Math.sin(time * 38) * 0.14) * boardDeployScale;
    for (const flame of boardParts.thrusterFlames) {
      flame.scale.set(
        (1 + Math.min(1, flameBoost) * 0.28) * boardDeployScale,
        (1 + Math.min(1, flameBoost) * 0.28) * boardDeployScale,
        Math.max(0.05, thrusterScaleZ)
      );
    }

    // Apply carving lean for baseline surf & sprint feel
    const carveRoll = -leanX * 0.32;
    const carveYaw = -leanX * 0.14;

    // Advance sprint stride smoothly regardless of frame rate
    if (animType === 'run') {
      runPhase += safeDt * (10.5 + speedRatio * 7.8);
    }

    switch (animType) {
      case 'run': {
        // Ultra-expressive high-speed athletic Pegman sprint on the asphalt!
        if (airborne) {
          // Dynamic mid-air leaping hurdle pose when jumping on foot!
          centerPivot.position.y = 0.86 + 0.08;
          centerPivot.rotation.z = -leanX * 0.22;
          torso.rotation.x = -0.22;
          headGroup.rotation.x = 0.14;
          headGroup.rotation.y = leanX * 0.18;

          // Lead knee tucked forward (+X hip, -X knee), trail leg swept back
          leftLeg.hip.rotation.set(0.88, 0, -0.1);
          leftLeg.knee.rotation.x = -1.12;
          rightLeg.hip.rotation.set(-0.68, 0, 0.12);
          rightLeg.knee.rotation.x = -0.65;

          // Heroic balance arms spread wide
          leftArm.shoulder.rotation.set(-0.45, 0, -0.95 - leanX * 0.25);
          leftArm.forearm.rotation.x = 0.85;
          rightArm.shoulder.rotation.set(0.55, 0, 0.95 - leanX * 0.25);
          rightArm.forearm.rotation.x = 0.95;
          whipFactor = 0.14;
        } else {
          const stride = Math.sin(runPhase);
          const strideAmp = 0.72 + speedRatio * 0.34;
          const bounce = Math.abs(Math.sin(runPhase)) * (0.1 + speedRatio * 0.055);

          // One-foot board-like slide when changing lanes while running:
          // Right foot plants & slides when going right (left foot held up still);
          // Left foot plants & slides when going left (right foot held up still)!
          const slideBlend =
            speedRatio > 0.14
              ? THREE.MathUtils.clamp((Math.abs(leanX) - 0.07) / 0.24, 0, 1)
              : 0;
          const slideSign = leanX >= 0 ? 1 : -1; // +1 = sliding right (right foot down), -1 = sliding left (left foot down)
          const runWeight = 1 - slideBlend;

          // Rhythmic athletic vertical bounce blended into smooth low one-foot carve slide
          centerPivot.position.y = 0.86 + bounce * runWeight - 0.07 * slideBlend;
          centerPivot.rotation.z = -leanX * (0.26 + 0.1 * slideBlend);
          pelvis.rotation.y = (-leanX * 0.14 + stride * 0.15) * runWeight - slideSign * 0.68 * slideBlend;
          pelvis.rotation.z = -stride * 0.06 * runWeight;

          // Forward athletic sprinter lean blended into surfer balance torso
          torso.rotation.x = (-0.24 - speedRatio * 0.18 + Math.abs(stride) * 0.04) * runWeight - 0.12 * slideBlend;
          torso.rotation.y = -stride * 0.2 * runWeight + slideSign * 0.16 * slideBlend;
          torso.rotation.z = -leanX * (0.12 + 0.08 * slideBlend);

          // Head stays locked forward down the neon highway
          headGroup.rotation.x = (0.2 + speedRatio * 0.14 - Math.abs(stride) * 0.03) * runWeight + 0.08 * slideBlend;
          headGroup.rotation.y = (stride * 0.09 + leanX * 0.18) * runWeight + slideSign * 0.54 * slideBlend;
          headGroup.rotation.z = leanX * 0.14;

          // Running leg targets
          const runLHipX = stride * strideAmp;
          const runRHipX = -stride * strideAmp;
          const runLKneeX = -(0.22 + Math.max(0, Math.cos(runPhase - 0.35)) * (0.98 + speedRatio * 0.32));
          const runRKneeX = -(0.22 + Math.max(0, -Math.cos(runPhase - 0.35)) * (0.98 + speedRatio * 0.32));

          // One-foot board-slide targets: planted foot flat & gliding, other foot held up completely still!
          const slideLHipX = slideSign > 0 ? 0.86 : 0.14;
          const slideLHipY = slideSign > 0 ? 0.0 : 0.38;
          const slideLHipZ = slideSign > 0 ? -0.28 : -0.08;
          const slideLKneeX = slideSign > 0 ? -1.32 : -0.24;

          const slideRHipX = slideSign > 0 ? 0.14 : 0.86;
          const slideRHipY = slideSign > 0 ? -0.38 : 0.0;
          const slideRHipZ = slideSign > 0 ? 0.08 : 0.28;
          const slideRKneeX = slideSign > 0 ? -0.24 : -1.32;

          leftLeg.hip.rotation.set(
            THREE.MathUtils.lerp(runLHipX, slideLHipX, slideBlend),
            THREE.MathUtils.lerp(0, slideLHipY, slideBlend),
            THREE.MathUtils.lerp(-0.07, slideLHipZ, slideBlend)
          );
          leftLeg.knee.rotation.x = THREE.MathUtils.lerp(runLKneeX, slideLKneeX, slideBlend);

          rightLeg.hip.rotation.set(
            THREE.MathUtils.lerp(runRHipX, slideRHipX, slideBlend),
            THREE.MathUtils.lerp(0, slideRHipY, slideBlend),
            THREE.MathUtils.lerp(0.07, slideRHipZ, slideBlend)
          );
          rightLeg.knee.rotation.x = THREE.MathUtils.lerp(runRKneeX, slideRKneeX, slideBlend);

          // Pumping sprinter arms blended into wide board-carve balance arms!
          const armSwing = 0.85 + speedRatio * 0.32;
          leftArm.shoulder.rotation.set(
            THREE.MathUtils.lerp(-stride * armSwing - 0.08, -0.14, slideBlend),
            THREE.MathUtils.lerp(0, 0.22 * slideSign, slideBlend),
            THREE.MathUtils.lerp(-0.22 - leanX * 0.16, -1.16, slideBlend)
          );
          leftArm.forearm.rotation.set(
            THREE.MathUtils.lerp(1.22 + Math.max(0, -stride) * 0.36, 0.32, slideBlend),
            0,
            THREE.MathUtils.lerp(0.16, -0.16, slideBlend)
          );
          rightArm.shoulder.rotation.set(
            THREE.MathUtils.lerp(stride * armSwing - 0.08, -0.14, slideBlend),
            THREE.MathUtils.lerp(0, 0.22 * slideSign, slideBlend),
            THREE.MathUtils.lerp(0.22 - leanX * 0.16, 1.16, slideBlend)
          );
          rightArm.forearm.rotation.set(
            THREE.MathUtils.lerp(1.22 + Math.max(0, stride) * 0.36, 0.32, slideBlend),
            0,
            THREE.MathUtils.lerp(-0.16, 0.16, slideBlend)
          );

          whipFactor = 0.08 * speedRatio + 0.18 * slideBlend;
        }
        break;
      }

      case 'board_deploy': {
        // Stylish hop + 360 snap-stomp as the glowing Traffic-Sign Surfboard spins into place!
        const spinP = 1 - Math.pow(1 - p, 2.2);
        const stompFlex = p > 0.72 ? Math.sin(((p - 0.72) / 0.28) * Math.PI) : 0;

        centerPivot.position.y = 0.86 + easeArc * 0.66 - stompFlex * 0.14;
        centerPivot.rotation.y = spinP * Math.PI * 2 - 0.42 * p;
        centerPivot.rotation.z = Math.sin(p * Math.PI * 2) * 0.18;

        torso.rotation.x = -0.18 - stompFlex * 0.16;
        headGroup.rotation.y = 0.35 * p;

        // Tuck knees cleanly during the 360 air spin, then snap-stomp onto the deck!
        const tuck = Math.sin(Math.min(1, p / 0.74) * Math.PI);
        leftLeg.hip.rotation.set(0.65 * tuck - 0.34 * p, 0, -0.2);
        leftLeg.knee.rotation.x = -1.15 * tuck + 0.55 * stompFlex;
        rightLeg.hip.rotation.set(0.5 * tuck + 0.26 * p, 0, 0.2);
        rightLeg.knee.rotation.x = -0.95 * tuck + 0.42 * stompFlex;

        // Expressive spin-deploy arms flaring wide then settling into surf balance
        leftArm.shoulder.rotation.set(-0.25 * tuck, 0, -1.65 * tuck - 1.05 * (1 - tuck));
        leftArm.forearm.rotation.set(0.45 * tuck, 0, -0.2);
        rightArm.shoulder.rotation.set(-0.25 * tuck, 0, 1.65 * tuck + 1.0 * (1 - tuck));
        rightArm.forearm.rotation.set(0.45 * tuck, 0, 0.2);

        // Flashy spinning board materialization underneath Pegman's sneakers!
        boardGroup.position.y = 0.22 + (1 - p) * 0.24 - stompFlex * 0.06;
        boardGroup.rotation.y = -(1 - spinP) * Math.PI * 2;
        boardGroup.rotation.z = Math.sin(p * Math.PI * 2) * 0.28;
        boardGroup.rotation.x = (1 - p) * 0.24;

        whipFactor = 0.75 * easeArc;
        break;
      }

      case 'surf': {
        // Keep iconic upright Pegman silhouette when idling in Workshop (speedRatio <= 0.12),
        // and drop smoothly into a TRUE SIDEWAYS SURFER STANCE (~72°) when carving the highway!
        const surfIntensity = THREE.MathUtils.clamp((speedRatio - 0.12) / 0.42, 0, 1);
        const surfPump = Math.sin(time * (4.8 + speedRatio * 3.5)) * surfIntensity;

        // Authentic surfboard rail carving & nose-up wave riding pitch!
        boardGroup.rotation.z = carveRoll * (1.0 + 0.42 * surfIntensity);
        boardGroup.rotation.y = carveYaw * 1.15;
        boardGroup.rotation.x = airborne
          ? 0.24
          : (0.075 + surfPump * 0.032) * surfIntensity;

        // True Sideways Surfer Stance: hips & chest turned ~72° sideways across deck!
        pelvis.rotation.y = (-1.26 * surfIntensity) + carveYaw * 0.45;
        pelvis.rotation.z = carveRoll * 0.85;
        pelvis.position.y = -0.24 - 0.095 * surfIntensity + surfPump * 0.025 - Math.abs(leanX) * 0.06;

        // Wide staggered surfer feet (front foot forward on nose, back foot driving tail!)
        leftLeg.hip.rotation.set(-0.22 * surfIntensity, 0.14 * surfIntensity, -0.04 - 0.34 * surfIntensity);
        leftLeg.knee.rotation.x = (0.48 + surfPump * 0.08) * surfIntensity;
        rightLeg.hip.rotation.set(0.24 * surfIntensity, -0.18 * surfIntensity, 0.04 + 0.34 * surfIntensity);
        rightLeg.knee.rotation.x = (0.64 - surfPump * 0.08) * surfIntensity;

        // Athletic surfer torso lean & rail counter-rotation, head locked forward looking down the line!
        torso.rotation.x = -0.14 * surfIntensity;
        torso.rotation.z = (0.14 + carveRoll * 0.65) * surfIntensity;
        torso.rotation.y = 0.16 * surfIntensity;
        headGroup.rotation.y = 1.12 * surfIntensity + leanX * 0.18;
        headGroup.rotation.x = 0.08 * surfIntensity + Math.sin(time * 5) * 0.025;
        headGroup.rotation.z = -0.10 * surfIntensity;

        // Expressive flowing surfer balance arms (front arm pointing down the line, back arm counter-balancing!)
        const armWave = Math.sin(time * (4.4 + speedRatio * 3.6)) * (0.04 + 0.14 * surfIntensity);
        leftArm.shoulder.rotation.set(
          0.28 * surfIntensity,
          0.22 * surfIntensity,
          -0.07 - 1.14 * surfIntensity + armWave - leanX * 0.36
        );
        leftArm.forearm.rotation.set(0.32 * surfIntensity, 0, -0.18 * surfIntensity);
        rightArm.shoulder.rotation.set(
          -0.34 * surfIntensity,
          -0.25 * surfIntensity,
          0.07 + 1.02 * surfIntensity - armWave - leanX * 0.36
        );
        rightArm.forearm.rotation.set(0.42 * surfIntensity, 0, 0.22 * surfIntensity);
        break;
      }

      case 'crouch': {
        // Low aerodynamic nitro tuck (used on starting grid & quick duck)
        boardGroup.rotation.z = carveRoll * 0.8;
        pelvis.rotation.y = wantBoard ? -0.28 : -leanX * 0.12;
        pelvis.position.y = -0.44;
        leftLeg.hip.rotation.set(-0.85, 0, -0.18);
        leftLeg.knee.rotation.x = 1.45;
        rightLeg.hip.rotation.set(-0.65, 0, 0.18);
        rightLeg.knee.rotation.x = 1.35;
        torso.rotation.x = -0.58;
        headGroup.rotation.x = 0.42;
        headGroup.rotation.y = wantBoard ? 0.25 : 0;
        leftArm.shoulder.rotation.set(0.85, 0, -0.45);
        leftArm.forearm.rotation.x = -0.6;
        rightArm.shoulder.rotation.set(0.85, 0, 0.45);
        rightArm.forearm.rotation.x = -0.6;
        break;
      }

      case 'roll': {
        // Dynamic on-foot forward tuck-and-roll somersault for ducking underneath barriers & beams!
        const rollAngle = -p * Math.PI * 2;
        bodyRoot.position.y = 0.06;
        centerPivot.position.y = 0.50;
        centerPivot.rotation.set(rollAngle, 0, carveRoll * 0.45);
        pelvis.position.y = -0.18;
        torso.rotation.x = -0.78;
        headGroup.rotation.x = -0.45;
        leftLeg.hip.rotation.set(-1.35, 0, -0.14);
        leftLeg.knee.rotation.x = 1.95;
        rightLeg.hip.rotation.set(-1.35, 0, 0.14);
        rightLeg.knee.rotation.x = 1.95;
        leftArm.shoulder.rotation.set(-1.25, 0, -0.35);
        leftArm.forearm.rotation.x = -1.15;
        rightArm.shoulder.rotation.set(-1.25, 0, 0.35);
        rightArm.forearm.rotation.x = -1.15;
        whipFactor = 0.65;
        break;
      }

      case 'slide_front': {
        // Low FRONT-DOWN Traffic-Sign Board nose-slide! Pegman drops low leaning forward over nose with hand skimming road!
        const slideEase = Math.min(1, Math.sin(Math.min(1, p) * Math.PI) * 1.4 + 0.35);
        boardGroup.position.y = 0.14;
        boardGroup.rotation.set(-0.24 * slideEase, 0.56 * slideEase, -0.22 * slideEase + carveRoll * 0.5);
        bodyRoot.position.y = 0.18;
        pelvis.position.y = -0.48;
        pelvis.rotation.set(-0.28 * slideEase, -0.52 * slideEase, -0.18 * slideEase);
        torso.rotation.set(-0.92 * slideEase, 0.25 * slideEase, -0.14 * slideEase);
        headGroup.rotation.set(0.62 * slideEase, 0.32 * slideEase, 0);
        // Deep front-weighted surf crouch
        leftLeg.hip.rotation.set(-1.15, 0, -0.26);
        leftLeg.knee.rotation.x = 1.65;
        rightLeg.hip.rotation.set(-0.42, 0, 0.28);
        rightLeg.knee.rotation.x = 1.25;
        // Front hand reaches forward low to skim asphalt, back arm extends for balance
        leftArm.shoulder.rotation.set(-1.15, 0, -0.42);
        leftArm.forearm.rotation.x = -0.35;
        rightArm.shoulder.rotation.set(0.85, 0, 0.92);
        rightArm.forearm.rotation.x = -0.25;
        whipFactor = 0.45;
        break;
      }

      case 'slide_back': {
        // Low BACK-DOWN Traffic-Sign Board layback power-slide! Pegman drops flat leaning backward with tail down & nose up!
        const slideEase = Math.min(1, Math.sin(Math.min(1, p) * Math.PI) * 1.4 + 0.35);
        boardGroup.position.y = 0.15;
        boardGroup.rotation.set(0.26 * slideEase, -0.62 * slideEase, 0.24 * slideEase + carveRoll * 0.5);
        bodyRoot.position.y = 0.16;
        pelvis.position.y = -0.50;
        pelvis.rotation.set(0.32 * slideEase, 0.58 * slideEase, 0.2 * slideEase);
        torso.rotation.set(0.84 * slideEase, -0.3 * slideEase, 0.16 * slideEase);
        headGroup.rotation.set(-0.48 * slideEase, -0.32 * slideEase, 0);
        // Extended front leg pushing nose forward, bent back knee dropping low
        leftLeg.hip.rotation.set(-0.52, 0, -0.32);
        leftLeg.knee.rotation.x = 0.72;
        rightLeg.hip.rotation.set(-1.15, 0, 0.24);
        rightLeg.knee.rotation.x = 1.72;
        // Trailing hand drags low off the tail, front arm stretches up-forward for style!
        leftArm.shoulder.rotation.set(-0.85, 0, -0.95);
        leftArm.forearm.rotation.x = -0.3;
        rightArm.shoulder.rotation.set(1.05, 0, 0.58);
        rightArm.forearm.rotation.x = -0.2;
        whipFactor = 0.5;
        break;
      }

      case 'bail': {
        // Comedic wobble stumble recovery!
        const shake = Math.sin(time * 26) * (1 - p * 0.5);
        boardGroup.rotation.z = shake * 0.55;
        boardGroup.rotation.x = Math.cos(time * 20) * 0.22;
        centerPivot.rotation.z = shake * 0.35;
        torso.rotation.x = 0.25;
        leftArm.shoulder.rotation.set(0, 0, -2.2 + shake * 0.6);
        rightArm.shoulder.rotation.set(0, 0, 2.2 + shake * 0.6);
        leftLeg.hip.rotation.x = -0.35 + shake * 0.3;
        rightLeg.hip.rotation.x = 0.35 - shake * 0.3;
        break;
      }

      case 'win_dance': {
        // Celebratory slow-mo victory dance with pumping arms, spinning joy & mega flame!
        const beat = time * 8.5;
        const hop = Math.abs(Math.sin(beat)) * 0.32;
        centerPivot.position.y = 0.86 + hop;
        centerPivot.rotation.y = Math.sin(beat * 0.5) * 0.75 + Math.PI * 0.85; // Face toward camera!
        boardGroup.rotation.z = Math.sin(beat) * 0.16;

        torso.rotation.z = Math.sin(beat) * 0.18;
        headGroup.rotation.z = -Math.sin(beat) * 0.22;
        headGroup.rotation.x = -0.1 + Math.sin(beat * 2) * 0.12;

        // Pumping celebratory fists overhead
        leftArm.shoulder.rotation.set(-0.2, 0, -2.55 + Math.sin(beat) * 0.45);
        leftArm.forearm.rotation.z = 0.4;
        rightArm.shoulder.rotation.set(-0.2, 0, 2.55 + Math.sin(beat) * 0.45);
        rightArm.forearm.rotation.z = -0.4;

        // Bouncy victory kicks
        leftLeg.hip.rotation.set(-Math.max(0, Math.sin(beat)) * 0.65, 0, -0.18);
        leftLeg.knee.rotation.x = Math.max(0, Math.sin(beat)) * 0.7;
        rightLeg.hip.rotation.set(-Math.max(0, -Math.sin(beat)) * 0.65, 0, 0.18);
        rightLeg.knee.rotation.x = Math.max(0, -Math.sin(beat)) * 0.7;
        whipFactor = 0.55;
        break;
      }

      // ---- FLIPS ----
      case 'frontflip': {
        const pitch = -p * Math.PI * 2;
        centerPivot.rotation.x = pitch;
        boardGroup.rotation.x = pitch;
        boardGroup.position.y = 0.22 + easeArc * 0.25;
        // Tight tucked somersault pose
        leftLeg.hip.rotation.x = -1.05 * easeArc;
        leftLeg.knee.rotation.x = 1.45 * easeArc;
        rightLeg.hip.rotation.x = -1.05 * easeArc;
        rightLeg.knee.rotation.x = 1.45 * easeArc;
        leftArm.shoulder.rotation.set(-1.1 * easeArc, 0, -0.55);
        rightArm.shoulder.rotation.set(-1.1 * easeArc, 0, 0.55);
        break;
      }

      case 'backflip': {
        const pitch = p * Math.PI * 2;
        centerPivot.rotation.x = pitch;
        boardGroup.rotation.x = pitch;
        boardGroup.position.y = 0.22 + easeArc * 0.25;
        // Stylish arched-back grab mid-air!
        torso.rotation.x = 0.35 * easeArc;
        leftLeg.hip.rotation.x = -0.65 * easeArc;
        leftLeg.knee.rotation.x = 1.1 * easeArc;
        rightLeg.hip.rotation.x = -0.45 * easeArc;
        rightLeg.knee.rotation.x = 0.95 * easeArc;
        leftArm.shoulder.rotation.set(-0.3, 0, -1.9 * easeArc - 0.4);
        rightArm.shoulder.rotation.set(-0.8 * easeArc, 0, 0.8);
        break;
      }

      case 'double_flip': {
        const pitch = -p * Math.PI * 4;
        centerPivot.rotation.x = pitch;
        boardGroup.rotation.x = pitch;
        boardGroup.position.y = 0.22 + easeArc * 0.35;
        leftLeg.hip.rotation.x = -1.25 * easeArc;
        leftLeg.knee.rotation.x = 1.7 * easeArc;
        rightLeg.hip.rotation.x = -1.25 * easeArc;
        rightLeg.knee.rotation.x = 1.7 * easeArc;
        leftArm.shoulder.rotation.set(-1.35 * easeArc, 0, -0.35);
        rightArm.shoulder.rotation.set(-1.35 * easeArc, 0, 0.35);
        whipFactor = 0.6 * easeArc;
        break;
      }

      case 'corkscrew': {
        centerPivot.rotation.x = -p * Math.PI * 2;
        centerPivot.rotation.y = p * Math.PI * 4;
        centerPivot.rotation.z = Math.sin(p * Math.PI * 2) * 0.65;
        boardGroup.rotation.x = -p * Math.PI * 2;
        boardGroup.rotation.y = p * Math.PI * 4;
        boardGroup.rotation.z = Math.sin(p * Math.PI * 2) * 0.55;
        leftArm.shoulder.rotation.z = -1.75;
        rightArm.shoulder.rotation.z = 1.75;
        leftLeg.hip.rotation.x = -0.4 * easeArc;
        rightLeg.hip.rotation.x = 0.4 * easeArc;
        whipFactor = 0.5 * easeArc;
        break;
      }

      case 'superman': {
        // Pegman leaps horizontally like Superman, fist punched forward (awesome both on-foot & with board!)
        centerPivot.position.y = 0.86 + easeArc * 0.68;
        centerPivot.position.z = easeArc * 0.55;
        centerPivot.rotation.x = -easeArc * 1.38; // Horizontal flying angle
        boardGroup.rotation.x = -easeArc * 0.28;
        boardGroup.position.y = 0.22 - easeArc * 0.08;

        // One hand grips forward/down, one fist punches heroically straight ahead!
        rightArm.shoulder.rotation.set(-2.65 * easeArc, 0, 0.15);
        leftArm.shoulder.rotation.set(-1.45 * easeArc, 0, -0.55 * easeArc);
        leftLeg.hip.rotation.set(0.2 * easeArc, 0, -0.14);
        rightLeg.hip.rotation.set(0.32 * easeArc, 0, 0.14);
        headGroup.rotation.x = easeArc * 0.95; // Looking heroically ahead
        whipFactor = 0.7 * easeArc;
        break;
      }

      // ---- TWIRLS ----
      case 'spin360': {
        const yaw = p * Math.PI * 2;
        centerPivot.rotation.y = yaw;
        boardGroup.rotation.y = yaw;
        boardGroup.rotation.z = easeArc * 0.28;
        leftArm.shoulder.rotation.z = -1.65;
        rightArm.shoulder.rotation.z = 1.15;
        leftLeg.hip.rotation.x = -0.35;
        leftLeg.knee.rotation.x = 0.55;
        rightLeg.hip.rotation.x = 0.22;
        break;
      }

      case 'spin720': {
        const yaw = p * Math.PI * 4;
        centerPivot.rotation.y = yaw;
        boardGroup.rotation.y = yaw;
        boardGroup.rotation.z = Math.sin(p * Math.PI * 2) * 0.35;
        leftArm.shoulder.rotation.set(-0.5, 0, -1.9 * easeArc);
        rightArm.shoulder.rotation.set(-0.5, 0, 1.9 * easeArc);
        leftLeg.hip.rotation.x = -0.45 * easeArc;
        leftLeg.knee.rotation.x = 0.75 * easeArc;
        whipFactor = 0.45 * easeArc;
        break;
      }

      case 'vortex1080': {
        const yaw = p * Math.PI * 6;
        centerPivot.rotation.y = yaw;
        boardGroup.rotation.y = yaw;
        boardGroup.rotation.z = easeArc * 0.45;
        boardGroup.rotation.x = Math.sin(p * Math.PI * 4) * 0.25;
        centerPivot.position.y = 0.86 + easeArc * 0.28;
        leftArm.shoulder.rotation.z = -2.25;
        rightArm.shoulder.rotation.z = 2.25;
        whipFactor = 0.95 * easeArc;
        break;
      }

      case 'heli_grind': {
        // Board spins like helicopter blades beneath (or Pegman spins like a stylish air helicopter on foot!)
        boardGroup.rotation.y = p * Math.PI * 6;
        boardGroup.rotation.z = Math.sin(p * Math.PI * 6) * 0.12;
        centerPivot.position.y = 0.86 + easeArc * 0.42;
        centerPivot.rotation.y = wantBoard ? -0.35 + Math.sin(p * Math.PI * 2) * 0.3 : p * Math.PI * 4;
        leftArm.shoulder.rotation.z = -1.55;
        rightArm.shoulder.rotation.z = 1.55;
        leftLeg.hip.rotation.set(-0.45 * easeArc, 0, -0.25);
        leftLeg.knee.rotation.x = 0.85 * easeArc;
        rightLeg.hip.rotation.set(-0.45 * easeArc, 0, 0.25);
        rightLeg.knee.rotation.x = 0.85 * easeArc;
        break;
      }

      // ---- DANCES ----
      case 'moonwalk': {
        // Iconic smooth mid-air moonwalk glide!
        const stride = Math.sin(p * Math.PI * 6);
        centerPivot.rotation.y = -Math.PI * 0.45; // Side profile for unmistakable moonwalk!
        torso.rotation.x = -0.24;
        headGroup.rotation.y = 0.45;
        headGroup.rotation.x = 0.14;
        // Alternating sliding moonwalk legs
        leftLeg.hip.rotation.x = stride * 0.72;
        leftLeg.knee.rotation.x = Math.max(0, -stride) * 0.78;
        rightLeg.hip.rotation.x = -stride * 0.72;
        rightLeg.knee.rotation.x = Math.max(0, stride) * 0.78;
        // One hand tips invisible hat/flaming crown, other glides smoothly
        rightArm.shoulder.rotation.set(-1.35, 0, 0.65);
        rightArm.forearm.rotation.set(-1.1, 0, -0.3);
        leftArm.shoulder.rotation.set(0.45 + stride * 0.25, 0, -0.75);
        break;
      }

      case 'windmill': {
        // Full breakdance windmill spinning inverted on shoulders/hands!
        const inv = easeArc;
        centerPivot.rotation.z = inv * Math.PI; // Flips upside down onto hands!
        centerPivot.rotation.y = p * Math.PI * 4;
        centerPivot.position.y = 0.86 - inv * 0.14;
        // Wide split breakdance V-legs sweeping through the air!
        leftLeg.hip.rotation.set(Math.sin(p * Math.PI * 4) * 0.55, 0, -0.82 * inv);
        rightLeg.hip.rotation.set(-Math.sin(p * Math.PI * 4) * 0.55, 0, 0.82 * inv);
        leftArm.shoulder.rotation.set(0, 0, -2.5 * inv);
        rightArm.shoulder.rotation.set(0, 0, 2.5 * inv);
        whipFactor = 0.65 * inv;
        break;
      }

      case 'shuffle': {
        // High-speed electric Melbourne shuffle!
        const beat = p * Math.PI * 8;
        const step = Math.sin(beat);
        centerPivot.position.y = 0.86 + Math.abs(Math.cos(beat)) * 0.16;
        centerPivot.rotation.y = Math.PI + Math.sin(beat * 0.5) * 0.35; // Face camera!
        pelvis.rotation.z = step * 0.18;
        leftLeg.hip.rotation.set(step * 0.85, 0, -0.22);
        leftLeg.knee.rotation.x = Math.max(0, step) * 0.95;
        rightLeg.hip.rotation.set(-step * 0.85, 0, 0.22);
        rightLeg.knee.rotation.x = Math.max(0, -step) * 0.95;
        // Pumping opposing shuffle arms
        leftArm.shoulder.rotation.set(-step * 0.95, 0, -0.65);
        leftArm.forearm.rotation.x = -1.1;
        rightArm.shoulder.rotation.set(step * 0.95, 0, 0.65);
        rightArm.forearm.rotation.x = -1.1;
        headGroup.rotation.z = step * 0.18;
        break;
      }

      case 'salsa': {
        // Joyful vibrant Latin salsa groove!
        const groove = p * Math.PI * 6;
        const sway = Math.sin(groove);
        centerPivot.rotation.y = Math.PI * 0.85 + Math.sin(groove * 0.5) * 0.5;
        pelvis.rotation.y = sway * 0.45;
        pelvis.rotation.z = sway * 0.22;
        torso.rotation.y = -sway * 0.35;
        torso.rotation.z = -sway * 0.14;
        // Expressive swirling raised salsa arms
        leftArm.shoulder.rotation.set(-0.6, 0, -1.85 + sway * 0.45);
        leftArm.forearm.rotation.set(-0.85, 0, 0.5);
        rightArm.shoulder.rotation.set(-0.8, 0, 1.45 + sway * 0.45);
        rightArm.forearm.rotation.set(-0.95, 0, -0.4);
        // Quick salsa footwork
        leftLeg.hip.rotation.x = Math.max(0, sway) * 0.45;
        leftLeg.knee.rotation.x = Math.max(0, sway) * 0.65;
        rightLeg.hip.rotation.x = Math.max(0, -sway) * 0.45;
        rightLeg.knee.rotation.x = Math.max(0, -sway) * 0.65;
        headGroup.rotation.z = sway * 0.2;
        break;
      }

      // ---- TAUNTS & EMOTES ----
      case 'hair_whip': {
        // Rockstar head-bang flaming hair whip shooting a massive fire arc!
        const whip = Math.sin(p * Math.PI * 3);
        torso.rotation.x = -0.35 * easeArc + whip * 0.25;
        headGroup.rotation.x = whip * 0.95;
        headGroup.rotation.y = Math.cos(p * Math.PI * 3) * 0.75;
        headGroup.rotation.z = whip * 0.45;
        // Power rockstar stance
        leftLeg.hip.rotation.set(-0.45, 0, -0.3);
        leftLeg.knee.rotation.x = 0.75;
        rightLeg.hip.rotation.set(0.35, 0, 0.3);
        rightLeg.knee.rotation.x = 0.55;
        leftArm.shoulder.rotation.set(0.65, 0, -1.65);
        rightArm.shoulder.rotation.set(0.65, 0, 1.65);
        boardGroup.rotation.z = whip * 0.22;
        whipFactor = 1.45 * easeArc;
        break;
      }

      case 'peg_wave': {
        // Super charming big enthusiastic wave right at the camera!
        centerPivot.rotation.y = easeArc * Math.PI * 0.95; // Turn cheerfully toward chase camera!
        torso.rotation.z = 0.14 * easeArc;
        headGroup.rotation.z = -0.22 * easeArc;
        // Right arm raised high waving vigorously
        rightArm.shoulder.rotation.set(-0.15, 0, 2.75);
        rightArm.forearm.rotation.z = Math.sin(p * Math.PI * 8) * 0.58;
        // Left hand sassily on hip
        leftArm.shoulder.rotation.set(0.1, 0, -0.85);
        leftArm.forearm.rotation.set(0, 0, 1.15);
        leftLeg.hip.rotation.set(-0.22, 0, -0.18);
        rightLeg.hip.rotation.set(0.15, 0, 0.18);
        break;
      }

      case 'finger_guns': {
        // Slick double finger-guns at the camera ("pew-pew!")
        centerPivot.rotation.y = easeArc * Math.PI * 0.92;
        const pew = Math.sin(p * Math.PI * 4);
        torso.rotation.x = 0.18 * easeArc;
        pelvis.rotation.z = 0.16 * easeArc;
        // Both arms snap straight forward toward viewer in alternating double thrusts
        leftArm.shoulder.rotation.set(-1.55 + Math.max(0, pew) * 0.25, 0, -0.22);
        rightArm.shoulder.rotation.set(-1.55 + Math.max(0, -pew) * 0.25, 0, 0.22);
        headGroup.rotation.z = -0.18 * easeArc;
        headGroup.rotation.x = -0.12 + Math.abs(pew) * 0.15;
        break;
      }

      case 'dab_kick': {
        // Iconic DAB + one-leg stylish kick!
        const hold = easeArc;
        centerPivot.rotation.y = hold * Math.PI * 0.78;
        boardGroup.rotation.z = hold * 0.34;
        torso.rotation.z = -0.22 * hold;
        // Dip head cleanly into left elbow while right arm shoots skyward!
        headGroup.rotation.x = -0.45 * hold;
        headGroup.rotation.y = -0.55 * hold;
        leftArm.shoulder.rotation.set(-1.35 * hold, 0, -0.95 * hold);
        leftArm.forearm.rotation.set(-0.4, 0, 1.65 * hold);
        rightArm.shoulder.rotation.set(-0.35 * hold, 0, 2.38 * hold);
        // Back leg kicks high!
        rightLeg.hip.rotation.set(0.85 * hold, 0, 0.55 * hold);
        rightLeg.knee.rotation.x = 0.45 * hold;
        leftLeg.hip.rotation.x = -0.35 * hold;
        leftLeg.knee.rotation.x = 0.55 * hold;
        whipFactor = 0.45 * hold;
        break;
      }

      case 'crown_flex': {
        // Boss crown adjust -> double-bicep power flex + mega flame burst!
        centerPivot.rotation.y = easeArc * Math.PI * 0.95;
        torso.rotation.x = 0.16 * easeArc;
        if (p < 0.42) {
          // Hands frame the blazing crown
          const t = Math.sin((p / 0.42) * Math.PI * 0.5);
          leftArm.shoulder.rotation.set(-0.4 * t, 0, -2.25 * t);
          leftArm.forearm.rotation.z = 1.2 * t;
          rightArm.shoulder.rotation.set(-0.4 * t, 0, 2.25 * t);
          rightArm.forearm.rotation.z = -1.2 * t;
        } else {
          // Explosive double-bicep power flex!
          const t = Math.sin(((p - 0.42) / 0.58) * Math.PI);
          leftArm.shoulder.rotation.set(-0.2, 0, -1.55);
          leftArm.forearm.rotation.z = -1.35 * t - 0.4;
          rightArm.shoulder.rotation.set(-0.2, 0, 1.55);
          rightArm.forearm.rotation.z = 1.35 * t + 0.4;
          whipFactor = 1.15 * t;
        }
        leftLeg.hip.rotation.z = -0.28 * easeArc;
        rightLeg.hip.rotation.z = 0.28 * easeArc;
        break;
      }
    }

    // Apply dramatic sideways wall-run tilt when climbing & running across skyscraper facades!
    const wallTilt = state.wallTilt ?? 0;
    if (Math.abs(wallTilt) > 0.002) {
      bodyRoot.rotation.z += wallTilt;
      boardGroup.rotation.z += wallTilt;
    }

    // Add flashy spin-pop flourish while board is scaling in or out!
    if (boardDeployScale > 0.015 && boardDeployScale < 0.995 && animType !== 'board_deploy') {
      boardGroup.rotation.y += (1 - boardDeployScale) * Math.PI * 2 * (wantBoard ? 1 : -0.65);
    }

    // Update real-time 3D flaming hair, orbiting embers & dynamic flame light
    const effectiveBoost = state.isWinning ? Math.max(flameBoost, 1.15) : flameBoost;
    hairRig.update(time, speedRatio, effectiveBoost, whipFactor);
  };

  const dispose = () => {
    group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          // Do not dispose cached CanvasTextures from signTextures.ts; dispose material itself
          m.dispose();
        }
      }
    });
  };

  return {
    group,
    bodyRoot,
    boardGroup,
    flameLight: hairRig.flameLight,
    update,
    dispose,
  };
}

// ============================================================================
// World Object Builders
// ============================================================================

const RIVAL_PALETTES = [
  { body: '#ff3b7f', neon: '#00f5ff', jacket: '#1b1035', bag: '#39ff14' },
  { body: '#38bdf8', neon: '#ffbe0b', jacket: '#2a0845', bag: '#00ffaa' },
  { body: '#a855f7', neon: '#ff006e', jacket: '#0b2545', bag: '#ffe600' },
  { body: '#22d3ee', neon: '#ff5400', jacket: '#231942', bag: '#70ff00' },
  { body: '#fb7185', neon: '#a3ff12', jacket: '#141b41', bag: '#00ffd5' },
];

export function createRivalPegmanRig(seed: number): {
  group: THREE.Group;
  bagMesh: THREE.Group;
  update: (dt: number, time: number, hasBag: boolean) => void;
} {
  const pal = RIVAL_PALETTES[Math.abs(Math.floor(seed)) % RIVAL_PALETTES.length];
  const group = new THREE.Group();

  // Rival neon sign surfboard
  const boardGroup = new THREE.Group();
  boardGroup.position.y = 0.22;
  const deckGeo = new THREE.BoxGeometry(1.16, 0.08, 2.25);
  const deckMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(pal.jacket),
    emissive: new THREE.Color(pal.neon),
    emissiveIntensity: 0.35,
    metalness: 0.65,
    roughness: 0.25,
  });
  boardGroup.add(new THREE.Mesh(deckGeo, deckMat));

  const rimGlowMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(pal.neon) });
  const sideRailGeo = new THREE.BoxGeometry(0.05, 0.05, 2.28);
  for (const s of [-1, 1]) {
    const rail = new THREE.Mesh(sideRailGeo, rimGlowMat);
    rail.position.set(s * 0.59, 0, 0);
    boardGroup.add(rail);
  }
  const thrusterCone = new THREE.Mesh(
    createSculptedJetConeGeometry(0.125, 0.62),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(pal.neon),
      transparent: true,
      opacity: 0.66,
      depthWrite: false,
    })
  );
  thrusterCone.position.set(0, -0.02, 1.12);
  boardGroup.add(thrusterCone);
  group.add(boardGroup);

  // Rival Pegman body
  const body = new THREE.Group();
  body.position.y = 0.28;
  group.add(body);

  const bodyMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(pal.body),
    emissive: new THREE.Color(pal.body),
    emissiveIntensity: 0.2,
    roughness: 0.25,
    metalness: 0.3,
  });
  const jacketMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(pal.jacket),
    roughness: 0.4,
    metalness: 0.3,
  });

  // Legs
  for (const s of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.46, 6, 10), bodyMat);
    leg.position.set(s * 0.16, 0.34, s * 0.18);
    leg.rotation.x = -s * 0.18;
    body.add(leg);
  }

  // Torso
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.34, 8, 14), jacketMat);
  torso.position.y = 0.92;
  body.add(torso);

  // Arms
  for (const s of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.36, 6, 8), bodyMat);
    arm.position.set(s * 0.36, 0.98, 0);
    arm.rotation.z = s * 0.95;
    body.add(arm);
  }

  // Head + visor + spiky neon mohawk
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 12), bodyMat);
  head.position.y = 1.44;
  body.add(head);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.1, 0.12), rimGlowMat);
  visor.position.set(0, 1.46, -0.2);
  body.add(visor);

  for (let i = 0; i < 4; i++) {
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.28, 6), rimGlowMat);
    spike.position.set(0, 1.72 - i * 0.03, -0.06 + i * 0.09);
    spike.rotation.x = 0.28 + i * 0.22;
    body.add(spike);
  }

  // Glowing Neon Loot Duffel Bag strapped to rival's back (+Z, clearly visible!)
  const bagMesh = new THREE.Group();
  bagMesh.position.set(0, 0.98, 0.34);

  const bagMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(pal.bag),
    emissive: new THREE.Color(pal.bag),
    emissiveIntensity: 0.65,
    roughness: 0.28,
    metalness: 0.25,
  });
  const duffel = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.32, 8, 12), bagMat);
  duffel.rotation.z = Math.PI / 2;
  bagMesh.add(duffel);

  // Glowing cash straps & halo ring around loot duffel so player immediately knows it's SNATCHABLE!
  const strapMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  for (const s of [-1, 1]) {
    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.205, 0.018, 6, 16), strapMat);
    strap.rotation.y = Math.PI / 2;
    strap.position.x = s * 0.14;
    bagMesh.add(strap);
  }

  const beaconRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.42, 0.024, 8, 24),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(pal.bag),
      transparent: true,
      opacity: 0.8,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  bagMesh.add(beaconRing);
  body.add(bagMesh);

  const phase = seed * 1.93;
  const update = (_dt: number, time: number, hasBag: boolean) => {
    const bob = Math.sin(time * 7 + phase) * 0.04;
    const sway = Math.sin(time * 3.2 + phase) * 0.18;
    boardGroup.position.y = 0.22 + bob;
    boardGroup.rotation.z = sway;
    body.position.y = 0.28 + bob;
    body.rotation.z = sway * 0.7;
    body.rotation.y = -0.35 + sway * 0.3;

    thrusterCone.scale.z = 0.9 + Math.sin(time * 32 + phase) * 0.25;

    bagMesh.visible = hasBag;
    if (hasBag) {
      const pulse = 1 + Math.sin(time * 8 + phase) * 0.12;
      beaconRing.scale.setScalar(pulse);
      beaconRing.rotation.z = time * 2.4;
    }
  };

  return { group, bagMesh, update };
}

export function createRampMesh(type: 'kicker' | 'mega' | 'grind' | 'boost'): THREE.Group {
  const group = new THREE.Group();

  if (type === 'boost') {
    const w = 2.8;
    const l = 5.6;
    const tex = getRampChevronTexture('#00f5ff', '#39ff14');
    const pad = new THREE.Mesh(
      new THREE.PlaneGeometry(w, l),
      new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        opacity: 0.96,
      })
    );
    pad.rotation.x = -Math.PI / 2;
    pad.position.y = 0.05;
    group.add(pad);

    // Side glowing emitter bars
    const emitterMat = new THREE.MeshBasicMaterial({ color: 0x00f5ff });
    for (const s of [-1, 1]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, l), emitterMat);
      bar.position.set(s * (w * 0.5 + 0.08), 0.06, 0);
      group.add(bar);
    }
    return group;
  }

  if (type === 'grind') {
    const l = 9.0;
    const h = 1.18;
    const railMat = new THREE.MeshStandardMaterial({
      color: 0xffbe0b,
      emissive: 0xff9f1c,
      emissiveIntensity: 0.75,
      metalness: 0.8,
      roughness: 0.2,
    });
    const postMat = new THREE.MeshStandardMaterial({
      color: 0x2c3348,
      metalness: 0.85,
      roughness: 0.3,
    });

    // Main elevated glowing grind rail
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, l, 12), railMat);
    bar.rotation.x = Math.PI / 2;
    bar.position.y = h;
    group.add(bar);

    // Support stanchions + glowing end beacons
    for (const z of [-l * 0.42, 0, l * 0.42]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, h, 0.18), postMat);
      post.position.set(0, h * 0.5, z);
      group.add(post);

      const base = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.08, 0.45), postMat);
      base.position.set(0, 0.04, z);
      group.add(base);
    }
    const beaconMat = new THREE.MeshBasicMaterial({ color: 0x00f5ff });
    for (const z of [-l * 0.5, l * 0.5]) {
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 10), beaconMat);
      cap.position.set(0, h, z);
      group.add(cap);
    }
    return group;
  }

  // 'kicker' or 'mega' sloped launch wedge (low entry at +Z, high launch lip at -Z!)
  const isMega = type === 'mega';
  const width = isMega ? 3.8 : 3.0;
  const length = isMega ? 7.4 : 5.2;
  const height = isMega ? 2.45 : 1.38;
  const primaryHex = isMega ? '#ff007f' : '#00f5ff';
  const secondaryHex = isMega ? '#ffe600' : '#ffbe0b';

  // Side wedge shape in YZ, extruded across X
  const wedge = new THREE.Shape();
  wedge.moveTo(-length * 0.5, 0);      // launch lip base (-Z)
  wedge.lineTo(length * 0.5, 0);       // entry base (+Z)
  wedge.lineTo(-length * 0.5, height); // launch lip top (-Z)
  wedge.closePath();

  const wedgeGeo = new THREE.ExtrudeGeometry(wedge, {
    depth: width,
    bevelEnabled: false,
  });
  // ExtrudeGeometry extrudes along +Z, so rotate Y by -PI/2 so x maps directly to z (lip at -Z, entry at +Z)
  wedgeGeo.translate(0, 0, -width * 0.5);
  wedgeGeo.rotateY(-Math.PI / 2);

  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x161b2e,
    metalness: 0.72,
    roughness: 0.35,
  });
  const bodyMesh = new THREE.Mesh(wedgeGeo, bodyMat);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  group.add(bodyMesh);

  // Glowing chevron ramp surface deck plane
  const slopeLen = Math.hypot(length, height);
  const slopeAngle = Math.atan2(height, length);
  const deckGeo = new THREE.PlaneGeometry(width * 0.96, slopeLen);
  const deckMat = new THREE.MeshBasicMaterial({
    map: getRampChevronTexture(primaryHex, secondaryHex),
  });
  const deck = new THREE.Mesh(deckGeo, deckMat);
  deck.position.set(0, height * 0.5 + 0.02, 0);
  deck.rotation.x = -Math.PI / 2 + slopeAngle;
  group.add(deck);

  // Glowing side light posts & top launch lip neon strip
  const neonMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(primaryHex) });
  const lipStrip = new THREE.Mesh(new THREE.BoxGeometry(width + 0.12, 0.12, 0.14), neonMat);
  lipStrip.position.set(0, height + 0.02, -length * 0.5);
  group.add(lipStrip);

  for (const s of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, height + 0.65, 8), neonMat);
    post.position.set(s * (width * 0.5 + 0.1), (height + 0.65) * 0.5, -length * 0.5);
    group.add(post);

    const orb = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 10, 10),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(secondaryHex) })
    );
    orb.position.set(s * (width * 0.5 + 0.1), height + 0.72, -length * 0.5);
    group.add(orb);
  }

  if (isMega) {
    // Dramatic neon launch arch over the mega ramp lip!
    const arch = new THREE.Mesh(
      new THREE.TorusGeometry(width * 0.55, 0.09, 8, 22, Math.PI),
      neonMat
    );
    arch.position.set(0, height + 0.55, -length * 0.5);
    group.add(arch);
  }

  return group;
}

export function createDroneMesh(): THREE.Group {
  const group = new THREE.Group();

  const hullMat = new THREE.MeshStandardMaterial({
    color: 0x1b2030,
    metalness: 0.88,
    roughness: 0.22,
  });
  const redGlowMat = new THREE.MeshBasicMaterial({ color: 0xff1e42 });
  const cyanGlowMat = new THREE.MeshBasicMaterial({ color: 0x00f5ff });

  // Central sleek armored pod
  const pod = new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 12), hullMat);
  pod.scale.set(1.25, 0.68, 1.35);
  group.add(pod);

  // Glowing crimson scanner eye facing oncoming player (+Z)
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 10), redGlowMat);
  eye.position.set(0, -0.02, 0.48);
  group.add(eye);

  // 4 angled arms + glowing spinning-look rotor rings
  const armOffsets: Array<[number, number]> = [
    [-0.78, -0.62],
    [0.78, -0.62],
    [-0.78, 0.62],
    [0.78, 0.62],
  ];
  const rotorRings: THREE.Mesh[] = [];
  for (const [ax, az] of armOffsets) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, 0.92), hullMat);
    arm.position.set(ax * 0.5, 0.06, az * 0.5);
    arm.rotation.y = Math.atan2(ax, az);
    group.add(arm);

    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.032, 8, 18), cyanGlowMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(ax, 0.14, az);
    group.add(ring);
    rotorRings.push(ring);

    const blade = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.24, 0.016, 12),
      new THREE.MeshBasicMaterial({
        color: 0x66faff,
        transparent: true,
        opacity: 0.35,
      })
    );
    blade.position.set(ax, 0.14, az);
    group.add(blade);
  }

  // Translucent downward red security spotlight cone
  const coneGeo = new THREE.ConeGeometry(1.35, 3.6, 16, 1, true);
  coneGeo.translate(0, -1.8, 0);
  const coneMat = new THREE.MeshBasicMaterial({
    color: 0xff1e42,
    transparent: true,
    opacity: 0.22,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const spotlight = new THREE.Mesh(coneGeo, coneMat);
  spotlight.position.y = -0.22;
  group.add(spotlight);

  group.userData.rotors = rotorRings;
  return group;
}

export function createLootCrateMesh(rarity: 'cash' | 'gear' | 'relic'): THREE.Group {
  const group = new THREE.Group();

  if (rarity === 'relic') {
    // Extraordinary floating golden faceted State Relic Crystal inside dual neon gyro-rings!
    const crystalMat = new THREE.MeshStandardMaterial({
      color: 0xffd700,
      emissive: 0xffaa00,
      emissiveIntensity: 0.85,
      metalness: 0.9,
      roughness: 0.12,
    });
    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.58, 0), crystalMat);
    crystal.scale.set(0.85, 1.35, 0.85);
    crystal.position.y = 0.95;
    group.add(crystal);

    const ringMatA = new THREE.MeshBasicMaterial({ color: 0x00f5ff });
    const ringMatB = new THREE.MeshBasicMaterial({ color: 0xff00c8 });

    const ringA = new THREE.Mesh(new THREE.TorusGeometry(0.88, 0.042, 8, 28), ringMatA);
    ringA.position.y = 0.95;
    ringA.rotation.x = 0.7;
    group.add(ringA);

    const ringB = new THREE.Mesh(new THREE.TorusGeometry(0.74, 0.036, 8, 28), ringMatB);
    ringB.position.y = 0.95;
    ringB.rotation.y = 0.9;
    ringB.rotation.x = -0.6;
    group.add(ringB);
    return group;
  }

  const isCash = rarity === 'cash';
  const accentHex = isCash ? '#39ff14' : '#00f0ff';
  const bodyHex = isCash ? '#0c2918' : '#181038';

  const boxMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(bodyHex),
    emissive: new THREE.Color(accentHex),
    emissiveIntensity: 0.25,
    metalness: 0.75,
    roughness: 0.28,
  });
  const trimMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(accentHex) });

  const crate = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.96, 0.96), boxMat);
  crate.position.y = 0.78;
  group.add(crate);

  // Neon glowing wireframe edge bars on crate
  const edgesGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.0, 1.0, 1.0));
  const edges = new THREE.LineSegments(
    edgesGeo,
    new THREE.LineBasicMaterial({ color: new THREE.Color(accentHex) })
  );
  edges.position.y = 0.78;
  group.add(edges);

  // Glowing floating halo ring beneath crate
  const aura = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.035, 8, 24), trimMat);
  aura.rotation.x = Math.PI / 2;
  aura.position.y = 0.18;
  group.add(aura);

  return group;
}

export function createCoinMesh(): THREE.Mesh {
  const geo = new THREE.CylinderGeometry(0.45, 0.45, 0.14, 18);
  geo.rotateX(Math.PI / 2);

  const mat = new THREE.MeshStandardMaterial({
    color: 0xffd700,
    emissive: 0xffaa00,
    emissiveIntensity: 0.65,
    metalness: 0.88,
    roughness: 0.16,
  });

  const coin = new THREE.Mesh(geo, mat);
  coin.position.y = 0.72;

  // Inner embossed star/map-pin hub
  const hub = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.22, 0),
    new THREE.MeshBasicMaterial({ color: 0xfff7a8 })
  );
  hub.scale.set(1, 1, 0.45);
  coin.add(hub);

  return coin;
}

export function createBarrierMesh(): THREE.Group {
  const group = new THREE.Group();

  const legMat = new THREE.MeshStandardMaterial({
    color: 0x242a3d,
    metalness: 0.85,
    roughness: 0.35,
  });
  const barMat = new THREE.MeshBasicMaterial({
    map: getHazardStripeTexture(),
  });
  const beaconMat = new THREE.MeshBasicMaterial({ color: 0xff006e });

  // A-frame steel legs
  for (const s of [-1, 1]) {
    const legF = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.24, 0.12), legMat);
    legF.position.set(s * 1.15, 0.6, 0.18);
    legF.rotation.x = -0.22;
    group.add(legF);

    const legB = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.24, 0.12), legMat);
    legB.position.set(s * 1.15, 0.6, -0.18);
    legB.rotation.x = 0.22;
    group.add(legB);

    // Glowing warning beacon on top of each leg
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 10), beaconMat);
    beacon.position.set(s * 1.15, 1.32, 0);
    group.add(beacon);
  }

  // Upper & lower glowing hazard chevron crossbeams
  const topBar = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.38, 0.14), barMat);
  topBar.position.y = 0.96;
  group.add(topBar);

  const botBar = new THREE.Mesh(new THREE.BoxGeometry(2.75, 0.24, 0.12), barMat);
  botBar.position.y = 0.48;
  group.add(botBar);

  return group;
}

export function createGantryMesh(
  title: string,
  subtitle: string,
  highway: string,
  accentHex: string
): THREE.Group {
  const group = new THREE.Group();
  const spanX = 9.0; // Total bridge width = 18 units
  const clearY = 18.5; // Sky-high clearance so even max Mega Ramp + Glide liftoffs stay 100% clear!

  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x39445a,
    metalness: 0.85,
    roughness: 0.32,
  });
  const accentMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(accentHex || '#00f5ff') });

  // Twin vertical truss towers on left & right shoulders
  for (const s of [-1, 1]) {
    const colA = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, clearY + 1.8, 8), steelMat);
    colA.position.set(s * spanX, (clearY + 1.8) * 0.5, -0.45);
    group.add(colA);

    const colB = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, clearY + 1.8, 8), steelMat);
    colB.position.set(s * spanX, (clearY + 1.8) * 0.5, 0.45);
    group.add(colB);

    // Glowing vertical neon pillar accent strip
    const neonStrip = new THREE.Mesh(new THREE.BoxGeometry(0.12, clearY + 1.2, 0.12), accentMat);
    neonStrip.position.set(s * (spanX - 0.3), (clearY + 1.2) * 0.5, 0.52);
    group.add(neonStrip);

    // Concrete foundation pedestal
    const foot = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.9, 1.8), steelMat);
    foot.position.set(s * spanX, 0.45, 0);
    group.add(foot);
  }

  // Horizontal overhead steel truss chords
  const topBeam = new THREE.Mesh(new THREE.BoxGeometry(spanX * 2 + 0.8, 0.34, 0.95), steelMat);
  topBeam.position.set(0, clearY + 1.4, 0);
  group.add(topBeam);

  const botBeam = new THREE.Mesh(new THREE.BoxGeometry(spanX * 2 + 0.8, 0.3, 0.95), steelMat);
  botBeam.position.set(0, clearY - 0.1, 0);
  group.add(botBeam);

  // Huge glowing interstate highway sign board facing approaching player (+Z)
  const signTex = createHighwayGantryTexture(title, subtitle, highway, accentHex);
  const signBoard = new THREE.Mesh(
    new THREE.BoxGeometry(13.2, 3.3, 0.28),
    [
      steelMat,
      steelMat,
      steelMat,
      steelMat,
      new THREE.MeshBasicMaterial({ map: signTex }), // +Z front facing oncoming player!
      steelMat,
    ]
  );
  signBoard.position.set(0, clearY + 0.65, 0.52);
  group.add(signBoard);

  // Overhead highway floodlight bar illuminating the sign
  const lightBar = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.12, 0.18), accentMat);
  lightBar.position.set(0, clearY - 1.12, 0.95);
  group.add(lightBar);

  return group;
}

export function createFinishArchMesh(stopName: string, accentHex: string): THREE.Group {
  const group = new THREE.Group();
  const spanX = 9.2;
  const height = 9.4;

  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x121626,
    metalness: 0.8,
    roughness: 0.26,
  });
  const accentMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(accentHex || '#ff00c8') });
  const goldMat = new THREE.MeshBasicMaterial({ color: 0xffe600 });

  // Towering angled stadium finish pylons
  for (const s of [-1, 1]) {
    const pylon = new THREE.Mesh(new THREE.BoxGeometry(1.35, height + 1.6, 1.8), darkMat);
    pylon.position.set(s * spanX, (height + 1.6) * 0.5, 0);
    pylon.rotation.z = s * 0.08;
    group.add(pylon);

    const neonRib = new THREE.Mesh(new THREE.BoxGeometry(0.22, height + 1.2, 1.95), accentMat);
    neonRib.position.set(s * (spanX - 0.62), (height + 1.2) * 0.5, 0);
    neonRib.rotation.z = s * 0.08;
    group.add(neonRib);

    // Towering celebratory upward searchlight beam cone!
    const beamGeo = new THREE.ConeGeometry(2.6, 22, 14, 1, true);
    beamGeo.translate(0, 11, 0);
    const beamMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(accentHex || '#00f5ff'),
      transparent: true,
      opacity: 0.2,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.set(s * spanX, height + 1.2, 0);
    beam.rotation.z = -s * 0.22;
    group.add(beam);
  }

  // Massive checkered neon FINISH stadium banner
  const bannerTex = getFinishBannerTexture(stopName, accentHex);
  const banner = new THREE.Mesh(
    new THREE.BoxGeometry(spanX * 2 + 1.2, 3.4, 0.55),
    [
      darkMat,
      darkMat,
      goldMat,
      accentMat,
      new THREE.MeshBasicMaterial({ map: bannerTex }),
      new THREE.MeshBasicMaterial({ map: bannerTex }),
    ]
  );
  banner.position.set(0, height - 0.6, 0);
  group.add(banner);

  return group;
}

// ============================================================================
// All 10 Stylized Roadside Landmark Scenery Builders
// ============================================================================

export function createLandmarkScenery(
  style: LandmarkStyle,
  neonPrimary: string,
  neonSecondary: string,
  side: -1 | 1
): THREE.Group {
  const group = new THREE.Group();
  const primaryMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(neonPrimary) });
  const secondaryMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(neonSecondary) });
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x12172b,
    metalness: 0.65,
    roughness: 0.38,
  });

  switch (style) {
    case 'skyscrapers': {
      // Cluster of stepped neon metropolitan skyscrapers with glowing window bands & spire!
      const h1 = 16;
      const t1 = new THREE.Mesh(new THREE.BoxGeometry(5.2, h1, 5.2), darkMat);
      t1.position.set(0, h1 * 0.5, 0);
      group.add(t1);

      for (let y = 2.5; y < h1; y += 2.6) {
        const band = new THREE.Mesh(new THREE.BoxGeometry(5.36, 0.22, 5.36), y % 5.2 < 2.6 ? primaryMat : secondaryMat);
        band.position.y = y;
        group.add(band);
      }

      const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.22, 5.5, 6), primaryMat);
      spire.position.y = h1 + 2.75;
      group.add(spire);

      const t2 = new THREE.Mesh(new THREE.BoxGeometry(3.6, 10.5, 4.2), darkMat);
      t2.position.set(side * 3.8, 5.25, -2.0);
      group.add(t2);
      const t2Rim = new THREE.Mesh(new THREE.BoxGeometry(3.75, 0.26, 4.35), secondaryMat);
      t2Rim.position.set(side * 3.8, 10.3, -2.0);
      group.add(t2Rim);
      break;
    }

    case 'desert_mesa': {
      // Terraced red-rock desert mesa + iconic glowing neon saguaro cactus!
      const rockMat = new THREE.MeshStandardMaterial({
        color: 0x7c2d12,
        roughness: 0.85,
        metalness: 0.08,
      });
      const baseMesa = new THREE.Mesh(new THREE.CylinderGeometry(5.4, 7.8, 5.5, 7), rockMat);
      baseMesa.position.set(side * 2.2, 2.75, 0);
      group.add(baseMesa);

      const topMesa = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 5.1, 4.2, 7), rockMat);
      topMesa.position.set(side * 2.2, 7.4, 0);
      group.add(topMesa);

      const strata = new THREE.Mesh(new THREE.CylinderGeometry(5.15, 5.15, 0.24, 7), secondaryMat);
      strata.position.set(side * 2.2, 5.5, 0);
      group.add(strata);

      // Iconic Saguaro cactus closer to road
      const cactusMat = new THREE.MeshStandardMaterial({
        color: 0x0f766e,
        emissive: new THREE.Color(neonPrimary),
        emissiveIntensity: 0.32,
        roughness: 0.6,
      });
      const trunk = new THREE.Mesh(new THREE.CapsuleGeometry(0.45, 4.2, 6, 10), cactusMat);
      trunk.position.set(-side * 2.2, 2.5, 1.4);
      group.add(trunk);

      const armL = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 1.5, 5, 8), cactusMat);
      armL.position.set(-side * 2.2 - 0.85, 3.0, 1.4);
      armL.rotation.z = 0.25;
      group.add(armL);

      const armR = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 1.3, 5, 8), cactusMat);
      armR.position.set(-side * 2.2 + 0.85, 2.4, 1.4);
      armR.rotation.z = -0.25;
      group.add(armR);
      break;
    }

    case 'palm_beach': {
      // Sweeping tropical neon-rimmed coastal palm tree + surfboard neon pylon!
      const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4a2c2a, roughness: 0.8 });
      for (let i = 0; i < 6; i++) {
        const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.36 - i * 0.035, 0.42 - i * 0.035, 1.8, 8), trunkMat);
        seg.position.set(-side * Math.sin(i * 0.22) * 1.4, 0.9 + i * 1.65, 0);
        seg.rotation.z = side * 0.16;
        group.add(seg);
      }

      const crownX = -side * Math.sin(5 * 0.22) * 1.4;
      const crownY = 10.2;
      const frondMat = new THREE.MeshStandardMaterial({
        color: 0x059669,
        emissive: new THREE.Color(neonPrimary),
        emissiveIntensity: 0.45,
        roughness: 0.45,
      });
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        const frond = new THREE.Mesh(new THREE.ConeGeometry(0.85, 4.4, 5), frondMat);
        frond.position.set(crownX + Math.cos(a) * 1.7, crownY - 0.2, Math.sin(a) * 1.7);
        frond.rotation.z = -Math.cos(a) * 1.15;
        frond.rotation.x = Math.sin(a) * 1.15;
        group.add(frond);
      }

      const neonRing = new THREE.Mesh(new THREE.TorusGeometry(0.65, 0.08, 6, 16), secondaryMat);
      neonRing.rotation.x = Math.PI / 2;
      neonRing.position.set(crownX, crownY - 0.5, 0);
      group.add(neonRing);
      break;
    }

    case 'pine_mountains': {
      // Dramatic faceted mountain peak with glowing neon ridge + tiered alpine pines!
      const mtnMat = new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        roughness: 0.78,
        flatShading: true,
      });
      const peak = new THREE.Mesh(new THREE.ConeGeometry(6.8, 16.5, 5), mtnMat);
      peak.position.set(side * 3.0, 8.25, 0);
      group.add(peak);

      const ridgeRing = new THREE.Mesh(new THREE.TorusGeometry(2.4, 0.1, 6, 5), primaryMat);
      ridgeRing.rotation.x = Math.PI / 2;
      ridgeRing.position.set(side * 3.0, 11.2, 0);
      group.add(ridgeRing);

      // Stylized tiered neon-tipped pine trees in foreground
      const pineMat = new THREE.MeshStandardMaterial({
        color: 0x065f46,
        emissive: new THREE.Color(neonSecondary),
        emissiveIntensity: 0.22,
        flatShading: true,
      });
      for (const offsetZ of [-2.4, 2.2]) {
        const pine = new THREE.Group();
        pine.position.set(-side * 1.8, 0, offsetZ);
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 1.6, 6), darkMat);
        trunk.position.y = 0.8;
        pine.add(trunk);
        for (let t = 0; t < 3; t++) {
          const tier = new THREE.Mesh(new THREE.ConeGeometry(1.8 - t * 0.42, 2.4, 6), pineMat);
          tier.position.y = 2.4 + t * 1.5;
          pine.add(tier);
        }
        group.add(pine);
      }
      break;
    }

    case 'neon_bridge': {
      // Iconic Golden Gate / Brooklyn style glowing suspension bridge tower & cables!
      const towerMat = new THREE.MeshStandardMaterial({
        color: 0xb91c1c,
        emissive: new THREE.Color(neonSecondary),
        emissiveIntensity: 0.3,
        metalness: 0.7,
        roughness: 0.3,
      });
      for (const z of [-2.4, 2.4]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(1.1, 18.5, 1.1), towerMat);
        leg.position.set(side * 1.2, 9.25, z);
        group.add(leg);
      }
      for (const y of [6.5, 12.0, 17.2]) {
        const brace = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.85, 5.6), primaryMat);
        brace.position.set(side * 1.2, y, 0);
        group.add(brace);
      }
      // Sweeping glowing suspension cables
      for (const zDir of [-1, 1]) {
        const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 16, 6), secondaryMat);
        cable.position.set(side * 1.2, 11.5, zDir * 6.5);
        cable.rotation.x = zDir * 0.78;
        group.add(cable);
      }
      break;
    }

    case 'aztec_plaza': {
      // Stepped Mesoamerican / Aztec Pyramid Temple with glowing neon edges & summit brazier!
      const stoneMat = new THREE.MeshStandardMaterial({
        color: 0x44403c,
        roughness: 0.82,
        metalness: 0.12,
      });
      for (let tier = 0; tier < 4; tier++) {
        const size = 9.2 - tier * 1.85;
        const h = 2.2;
        const block = new THREE.Mesh(new THREE.BoxGeometry(size, h, size), stoneMat);
        block.position.set(side * 2.5, tier * h + h * 0.5, 0);
        group.add(block);

        const trim = new THREE.Mesh(new THREE.BoxGeometry(size + 0.16, 0.18, size + 0.16), tier % 2 === 0 ? primaryMat : secondaryMat);
        trim.position.set(side * 2.5, (tier + 1) * h - 0.1, 0);
        group.add(trim);
      }
      // Central glowing stairway facing the highway
      const stair = new THREE.Mesh(new THREE.BoxGeometry(1.4, 9.4, 2.2), stoneMat);
      stair.position.set(side * 2.5 - side * 3.2, 4.4, 0);
      stair.rotation.z = side * 0.44;
      group.add(stair);

      // Glowing temple summit beacon
      const templeTop = new THREE.Mesh(new THREE.OctahedronGeometry(1.1, 0), secondaryMat);
      templeTop.position.set(side * 2.5, 10.4, 0);
      group.add(templeTop);
      break;
    }

    case 'snow_peaks': {
      // Sharp crystalline glacial ice peaks with glowing aurora trim!
      const iceMat = new THREE.MeshStandardMaterial({
        color: 0xdbeafe,
        emissive: new THREE.Color(neonPrimary),
        emissiveIntensity: 0.25,
        metalness: 0.35,
        roughness: 0.18,
        flatShading: true,
      });
      const mainGlacier = new THREE.Mesh(new THREE.ConeGeometry(5.8, 17.5, 6), iceMat);
      mainGlacier.position.set(side * 2.6, 8.75, 0);
      group.add(mainGlacier);

      const sideShard = new THREE.Mesh(new THREE.ConeGeometry(3.2, 10.5, 5), iceMat);
      sideShard.position.set(-side * 1.2, 5.25, 2.6);
      sideShard.rotation.z = side * 0.15;
      group.add(sideShard);

      // Floating glowing aurora ribbon above glacier
      const aurora = new THREE.Mesh(new THREE.TorusGeometry(4.2, 0.14, 6, 20, Math.PI), secondaryMat);
      aurora.position.set(side * 2.2, 14.5, 0);
      aurora.rotation.y = 0.6;
      group.add(aurora);
      break;
    }

    case 'bayou': {
      // Flared bayou cypress tree draped with glowing neon Spanish moss + marsh lantern!
      const barkMat = new THREE.MeshStandardMaterial({ color: 0x3b2f2f, roughness: 0.9 });
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 1.85, 8.5, 8), barkMat);
      trunk.position.set(side * 1.2, 4.25, 0);
      group.add(trunk);

      const canopyMat = new THREE.MeshStandardMaterial({
        color: 0x115e59,
        emissive: new THREE.Color(neonPrimary),
        emissiveIntensity: 0.25,
        roughness: 0.7,
      });
      const canopy = new THREE.Mesh(new THREE.DodecahedronGeometry(3.4, 0), canopyMat);
      canopy.scale.set(1.3, 0.72, 1.2);
      canopy.position.set(side * 1.2, 9.2, 0);
      group.add(canopy);

      // Draped glowing neon moss strands
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const moss = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.02, 3.6, 5), primaryMat);
        moss.position.set(side * 1.2 + Math.cos(a) * 2.6, 6.6, Math.sin(a) * 2.6);
        group.add(moss);
      }

      // Glowing marsh lantern post near road
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 4.2, 6), barkMat);
      post.position.set(-side * 2.0, 2.1, 1.8);
      group.add(post);
      const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 10), secondaryMat);
      lantern.position.set(-side * 2.0, 4.4, 1.8);
      group.add(lantern);
      break;
    }

    case 'canyon': {
      // Sweeping red-rock canyon stone arch + glowing geological neon strata!
      const canyonMat = new THREE.MeshStandardMaterial({
        color: 0x9a3412,
        roughness: 0.85,
        flatShading: true,
      });
      const arch = new THREE.Mesh(new THREE.TorusGeometry(5.6, 1.45, 7, 16, Math.PI), canyonMat);
      arch.position.set(side * 2.0, 0.5, 0);
      arch.rotation.y = Math.PI * 0.35;
      group.add(arch);

      const glowStrata = new THREE.Mesh(new THREE.TorusGeometry(5.6, 0.16, 6, 18, Math.PI), primaryMat);
      glowStrata.position.set(side * 2.0, 2.05, 0);
      glowStrata.rotation.y = Math.PI * 0.35;
      group.add(glowStrata);

      const boulder = new THREE.Mesh(new THREE.DodecahedronGeometry(2.1, 0), canyonMat);
      boulder.position.set(-side * 1.5, 1.4, 2.8);
      group.add(boulder);
      break;
    }

    case 'volcano_island': {
      // Dramatic Hawaiian lava-veined volcano cone + glowing magma caldera + neon tiki torches!
      const basaltMat = new THREE.MeshStandardMaterial({
        color: 0x1c1917,
        roughness: 0.88,
        flatShading: true,
      });
      const lavaMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(neonSecondary) });
      const volcano = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 8.2, 15.5, 9), basaltMat);
      volcano.position.set(side * 3.0, 7.75, 0);
      group.add(volcano);

      const caldera = new THREE.Mesh(new THREE.TorusGeometry(2.25, 0.28, 7, 16), lavaMat);
      caldera.rotation.x = Math.PI / 2;
      caldera.position.set(side * 3.0, 15.5, 0);
      group.add(caldera);

      // Glowing lava rivers running down the volcano flanks
      for (let i = 0; i < 3; i++) {
        const a = (i - 1) * 0.72 + (side > 0 ? Math.PI : 0);
        const vein = new THREE.Mesh(new THREE.BoxGeometry(0.32, 14.2, 0.32), lavaMat);
        vein.position.set(
          side * 3.0 + Math.cos(a) * 4.5,
          7.6,
          Math.sin(a) * 4.5
        );
        vein.rotation.z = -Math.cos(a) * 0.34;
        vein.rotation.x = Math.sin(a) * 0.34;
        group.add(vein);
      }

      // Twin tropical neon tiki torch pylons near the highway
      for (const dz of [-2.4, 2.4]) {
        const torchPole = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 5.4, 6), basaltMat);
        torchPole.position.set(-side * 1.9, 2.7, dz);
        group.add(torchPole);
        const flameOrb = new THREE.Mesh(new THREE.OctahedronGeometry(0.58, 0), primaryMat);
        flameOrb.position.set(-side * 1.9, 5.8, dz);
        group.add(flameOrb);
      }
      break;
    }

    case 'red_rock_arches': {
      // Towering Utah/Arizona Monument Valley double sandstone arches + glowing desert hoodoos!
      const sandstoneMat = new THREE.MeshStandardMaterial({
        color: 0xb45309,
        roughness: 0.86,
        flatShading: true,
      });
      const bigArch = new THREE.Mesh(new THREE.TorusGeometry(6.8, 1.35, 7, 18, Math.PI), sandstoneMat);
      bigArch.position.set(side * 2.4, 1.8, 0);
      bigArch.rotation.y = side * 0.38;
      group.add(bigArch);

      const archNeon = new THREE.Mesh(new THREE.TorusGeometry(6.8, 0.16, 6, 18, Math.PI), secondaryMat);
      archNeon.position.set(side * 2.4, 3.25, 0);
      archNeon.rotation.y = side * 0.38;
      group.add(archNeon);

      // Sculpted desert hoodoo spire closer to the track
      const hoodooBase = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.85, 5.8, 7), sandstoneMat);
      hoodooBase.position.set(-side * 1.7, 2.9, 2.5);
      group.add(hoodooBase);

      const hoodooCap = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 1.25, 1.6, 7), sandstoneMat);
      hoodooCap.position.set(-side * 1.7, 6.4, 2.5);
      group.add(hoodooCap);

      const capRing = new THREE.Mesh(new THREE.TorusGeometry(2.15, 0.12, 6, 14), primaryMat);
      capRing.rotation.x = Math.PI / 2;
      capRing.position.set(-side * 1.7, 6.5, 2.5);
      group.add(capRing);
      break;
    }

    case 'historic_monument': {
      // Classical neon-lit marble obelisk & illuminated civic rotunda columns!
      const marbleMat = new THREE.MeshStandardMaterial({
        color: 0xe2e8f0,
        roughness: 0.36,
        metalness: 0.18,
      });
      const obelisk = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 1.5, 17.0, 4), marbleMat);
      obelisk.position.set(side * 2.8, 8.5, 0);
      obelisk.rotation.y = Math.PI / 4;
      group.add(obelisk);

      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.98, 2.2, 4), primaryMat);
      tip.position.set(side * 2.8, 18.1, 0);
      tip.rotation.y = Math.PI / 4;
      group.add(tip);

      // Classical portico colonnade near roadside
      const baseStep = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.8, 7.6), marbleMat);
      baseStep.position.set(-side * 1.4, 0.4, 0);
      group.add(baseStep);

      for (const dz of [-2.8, -0.95, 0.95, 2.8]) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 5.8, 10), marbleMat);
        col.position.set(-side * 1.4, 3.7, dz);
        group.add(col);
      }

      const entablature = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.75, 7.8), darkMat);
      entablature.position.set(-side * 1.4, 6.95, 0);
      group.add(entablature);

      const corniceGlow = new THREE.Mesh(new THREE.BoxGeometry(3.55, 0.22, 8.0), secondaryMat);
      corniceGlow.position.set(-side * 1.4, 7.4, 0);
      group.add(corniceGlow);
      break;
    }

    case 'coastal_lighthouse': {
      // Striped neon coastal lighthouse tower + glowing beacon lantern + rocky sea stack!
      const whiteTowerMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.42 });
      const stripeMat = new THREE.MeshStandardMaterial({
        color: 0xdc2626,
        emissive: new THREE.Color(neonSecondary),
        emissiveIntensity: 0.32,
        roughness: 0.45,
      });
      const rockMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85, flatShading: true });

      const seaRock = new THREE.Mesh(new THREE.DodecahedronGeometry(3.8, 0), rockMat);
      seaRock.scale.set(1.3, 0.7, 1.3);
      seaRock.position.set(side * 2.2, 1.8, 0);
      group.add(seaRock);

      // Striped lighthouse segments
      for (let seg = 0; seg < 4; seg++) {
        const rTop = 1.65 - seg * 0.2;
        const rBot = 1.85 - seg * 0.2;
        const body = new THREE.Mesh(
          new THREE.CylinderGeometry(rTop, rBot, 3.4, 12),
          seg % 2 === 0 ? whiteTowerMat : stripeMat
        );
        body.position.set(side * 2.2, 4.6 + seg * 3.3, 0);
        group.add(body);
      }

      // Beacon lantern gallery & glowing directional light beam
      const lantern = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 2.0, 12), primaryMat);
      lantern.position.set(side * 2.2, 17.2, 0);
      group.add(lantern);

      const roof = new THREE.Mesh(new THREE.ConeGeometry(1.45, 1.9, 12), stripeMat);
      roof.position.set(side * 2.2, 19.1, 0);
      group.add(roof);

      const beam = new THREE.Mesh(
        new THREE.ConeGeometry(2.6, 12.0, 10, 1, true),
        new THREE.MeshBasicMaterial({
          color: new THREE.Color(neonPrimary),
          transparent: true,
          opacity: 0.24,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      beam.position.set(side * 2.2 - side * 5.8, 17.2, 0);
      beam.rotation.z = side * (Math.PI / 2);
      group.add(beam);
      break;
    }

    case 'plains_neon':
    default: {
      // Towering sleek wind turbine + vintage Route-66 glowing neon starburst pylon!
      const whiteMat = new THREE.MeshStandardMaterial({
        color: 0xe2e8f0,
        metalness: 0.35,
        roughness: 0.3,
      });
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.52, 15.5, 8), whiteMat);
      mast.position.set(side * 2.4, 7.75, 0);
      group.add(mast);

      const hub = new THREE.Mesh(new THREE.SphereGeometry(0.55, 10, 10), primaryMat);
      hub.position.set(side * 2.4, 15.5, 0.45);
      group.add(hub);

      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + 0.4;
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.42, 5.2, 0.12), whiteMat);
        blade.position.set(
          side * 2.4 + Math.cos(a) * 2.6,
          15.5 + Math.sin(a) * 2.6,
          0.52
        );
        blade.rotation.z = a - Math.PI / 2;
        group.add(blade);
      }

      // Vintage glowing neon roadside starburst sign closer to highway
      const signPole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 6.2, 6), darkMat);
      signPole.position.set(-side * 1.8, 3.1, 2.2);
      group.add(signPole);

      const signFrame = new THREE.Mesh(new THREE.OctahedronGeometry(1.35, 0), secondaryMat);
      signFrame.scale.set(1.2, 1.2, 0.35);
      signFrame.position.set(-side * 1.8, 6.6, 2.2);
      group.add(signFrame);
      break;
    }
  }

  return group;
}

// ============================================================================
// Collectable Traffic-Sign Board Pickup Mesh
// ============================================================================

export function createBoardPickupMesh(board: TrafficSignBoard): THREE.Group {
  const group = new THREE.Group();
  const neonColor = new THREE.Color(board.neonGlow || '#00f5ff');
  const accentColor = new THREE.Color(board.accentColor || board.neonGlow || '#ffbe0b');

  // 1. Floating, tilted miniature 3D Traffic-Sign Surfboard using real sign texture & shape!
  const boardParts = buildTrafficSignBoard(board, false);
  const boardHolder = new THREE.Group();
  boardHolder.position.set(0, 1.32, 0);

  const miniBoard = boardParts.group;
  miniBoard.scale.setScalar(0.66);
  // Tilt deck upward toward approaching player (+Z) so sign art is instantly readable while sprinting!
  miniBoard.rotation.set(0.58, 0.0, 0.18);
  boardHolder.add(miniBoard);
  group.add(boardHolder);

  // 2. Rotating glowing neon hoop ring + angled inner gyro ring
  const hoopMat = new THREE.MeshStandardMaterial({
    color: neonColor,
    emissive: neonColor,
    emissiveIntensity: 1.05,
    roughness: 0.2,
    metalness: 0.15,
  });
  const innerHoopMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    emissive: accentColor,
    emissiveIntensity: 0.85,
    roughness: 0.24,
    metalness: 0.2,
  });

  const outerRing = new THREE.Group();
  outerRing.position.set(0, 1.32, 0);
  const outerTorus = new THREE.Mesh(new THREE.TorusGeometry(1.16, 0.044, 10, 32), hoopMat);
  outerRing.add(outerTorus);

  // 4 glowing directional pips around hoop so rotation reads crisply at high speed
  const pipGeo = new THREE.OctahedronGeometry(0.085, 0);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const pip = new THREE.Mesh(pipGeo, innerHoopMat);
    pip.position.set(Math.cos(a) * 1.16, Math.sin(a) * 1.16, 0);
    outerRing.add(pip);
  }
  group.add(outerRing);

  const innerRing = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.024, 8, 28), innerHoopMat);
  innerRing.position.set(0, 1.32, 0);
  innerRing.rotation.set(Math.PI * 0.32, Math.PI * 0.24, 0);
  group.add(innerRing);

  // 3. Subtle vertical translucent light pillar + ground projection halo ring
  const pillarGeo = new THREE.CylinderGeometry(0.56, 0.82, 3.8, 16, 1, true);
  const pillarMat = new THREE.MeshBasicMaterial({
    color: neonColor,
    transparent: true,
    opacity: 0.13,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const pillar = new THREE.Mesh(pillarGeo, pillarMat);
  pillar.position.y = 1.9;
  group.add(pillar);

  const groundRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.92, 0.032, 8, 28),
    new THREE.MeshBasicMaterial({
      color: neonColor,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    })
  );
  groundRing.rotation.x = Math.PI / 2;
  groundRing.position.y = 0.06;
  group.add(groundRing);

  group.userData = {
    boardHolder,
    outerRing,
    innerRing,
    pillar,
  };

  return group;
}

// ============================================================================
// Animated Rabid Super-Fan 3D Rig (Jersey + Sweatband + Foam Finger + Poster!)
// ============================================================================

const RABID_FAN_VARIANTS = [
  {
    jersey: '#ff1f8f',
    trim: '#00f5ff',
    foam: '#00e5ff',
    body: '#ffd43b',
    phrase: 'I ♥ BLAZE!',
    posterAccent: '#ff1f8f',
  },
  {
    jersey: '#00c8ff',
    trim: '#ffe600',
    foam: '#ffbe0b',
    body: '#ffb703',
    phrase: 'SIGN MY BOARD!',
    posterAccent: '#0096ff',
  },
  {
    jersey: '#ffb703',
    trim: '#ff006e',
    foam: '#ff1e7a',
    body: '#ffe066',
    phrase: 'OMG PEGMAN!',
    posterAccent: '#ff006e',
  },
  {
    jersey: '#70e000',
    trim: '#ff3bf0',
    foam: '#ff3bf0',
    body: '#ffd166',
    phrase: 'MARRY ME!!',
    posterAccent: '#d9048e',
  },
  {
    jersey: '#ff5400',
    trim: '#00f5d4',
    foam: '#39ff14',
    body: '#ffbe0b',
    phrase: 'GO ROUTE 66!',
    posterAccent: '#ff5400',
  },
];

export function createRabidFanRig(seed: number): RabidFanRig {
  const variant = RABID_FAN_VARIANTS[Math.abs(Math.floor(seed)) % RABID_FAN_VARIANTS.length];
  const group = new THREE.Group();

  // Root pivot for spinning celebration & cartoonish tumble knocks
  const root = new THREE.Group();
  group.add(root);

  const centerPivot = new THREE.Group();
  centerPivot.position.y = 0.78;
  root.add(centerPivot);

  const skinMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(variant.body),
    emissive: new THREE.Color(variant.body),
    emissiveIntensity: 0.14,
    roughness: 0.28,
    metalness: 0.12,
  });
  const jerseyMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(variant.jersey),
    emissive: new THREE.Color(variant.jersey),
    emissiveIntensity: 0.18,
    roughness: 0.42,
    metalness: 0.1,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(variant.trim),
    emissive: new THREE.Color(variant.trim),
    emissiveIntensity: 0.85,
    roughness: 0.22,
  });
  const foamMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(variant.foam),
    emissive: new THREE.Color(variant.foam),
    emissiveIntensity: 0.55,
    roughness: 0.45,
    metalness: 0.05,
  });
  const sneakerMat = new THREE.MeshStandardMaterial({
    color: 0x161c2e,
    roughness: 0.38,
    metalness: 0.2,
  });

  // Pelvis + hyper-fast articulated legs
  const pelvis = new THREE.Group();
  pelvis.position.y = -0.22;
  centerPivot.add(pelvis);

  const makeFanLeg = (xSign: number) => {
    const hip = new THREE.Group();
    hip.position.set(xSign * 0.135, 0, 0);

    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.082, 0.17, 5, 10), skinMat);
    thigh.position.y = -0.13;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.y = -0.25;
    hip.add(knee);

    const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.16, 5, 10), skinMat);
    shin.position.y = -0.12;
    knee.add(shin);

    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.09, 0.22), sneakerMat);
    shoe.position.set(0, -0.24, -0.03);
    knee.add(shoe);

    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.03, 0.23), trimMat);
    sole.position.set(0, -0.285, -0.03);
    knee.add(sole);

    pelvis.add(hip);
    return { hip, knee };
  };

  const leftLeg = makeFanLeg(-1);
  const rightLeg = makeFanLeg(1);

  // Torso wearing bright athletic Fan Jersey!
  const torso = new THREE.Group();
  torso.position.y = 0.28;
  pelvis.add(torso);

  const jerseyBody = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.265, 0.5, 14), jerseyMat);
  jerseyBody.castShadow = true;
  torso.add(jerseyBody);

  // Contrasting jersey stripes + collar ring
  const jerseyCollar = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.032, 8, 18), trimMat);
  jerseyCollar.rotation.x = Math.PI / 2;
  jerseyCollar.position.y = 0.25;
  torso.add(jerseyCollar);

  const jerseyHem = new THREE.Mesh(new THREE.TorusGeometry(0.262, 0.024, 8, 18), trimMat);
  jerseyHem.rotation.x = Math.PI / 2;
  jerseyHem.position.y = -0.23;
  torso.add(jerseyHem);

  // Bold sporty jersey chest & back number bars
  const frontStripe = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, 0.03), trimMat);
  frontStripe.position.set(0, 0.02, -0.248);
  torso.add(frontStripe);
  const backStripe = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.03), trimMat);
  backStripe.position.set(0, 0.04, 0.248);
  torso.add(backStripe);

  // Head + ecstatic starry eyes + cheering mouth + GLOWING NEON SWEATBAND!
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.52, 0);
  torso.add(headGroup);

  const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.245, 14, 12), skinMat);
  headMesh.scale.set(1.04, 1.04, 0.98);
  headGroup.add(headMesh);

  // Glowing Neon Sweatband + fluttering twin headband tails in back!
  const sweatband = new THREE.Mesh(new THREE.TorusGeometry(0.242, 0.034, 8, 22), trimMat);
  sweatband.rotation.x = Math.PI / 2;
  sweatband.position.y = 0.115;
  headGroup.add(sweatband);

  const bandTails = new THREE.Group();
  bandTails.position.set(0, 0.11, 0.245);
  for (const s of [-1, 1]) {
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.18, 0.018), trimMat);
    tail.position.set(s * 0.042, -0.05, 0.06);
    tail.rotation.x = 0.72;
    tail.rotation.z = s * 0.24;
    bandTails.add(tail);
  }
  headGroup.add(bandTails);

  // Wide excited super-fan eyes + giant open cheering "OMG!" mouth
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x0b0e18, roughness: 0.15 });
  const glintMat = new THREE.MeshBasicMaterial({ color: 0xf4f8ff });
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.044, 10, 10), eyeMat);
    eye.position.set(s * 0.084, 0.02, -0.222);
    headGroup.add(eye);

    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 6), glintMat);
    glint.position.set(s * 0.074, 0.036, -0.258);
    headGroup.add(glint);
  }
  const cheerMouth = new THREE.Mesh(
    new THREE.SphereGeometry(0.062, 10, 10),
    new THREE.MeshStandardMaterial({ color: 0x2b0a18, roughness: 0.4 })
  );
  cheerMouth.scale.set(1.15, 1.25, 0.45);
  cheerMouth.position.set(0, -0.088, -0.222);
  headGroup.add(cheerMouth);

  // Articulated Fan Arms
  const makeFanArm = (xSign: number) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(xSign * 0.28, 0.18, 0);

    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.075, 0.18, 10), jerseyMat);
    sleeve.position.y = -0.09;
    shoulder.add(sleeve);

    const armTube = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.28, 5, 8), skinMat);
    armTube.position.y = -0.24;
    shoulder.add(armTube);

    const wrist = new THREE.Group();
    wrist.position.y = -0.4;
    shoulder.add(wrist);

    torso.add(shoulder);
    return { shoulder, wrist };
  };

  const leftArm = makeFanArm(-1);
  const rightArm = makeFanArm(1);

  // RIGHT HAND: OVERSIZED GLOWING NEON FOAM FINGER!
  const foamFingerGroup = new THREE.Group();
  // Oriented extending outward along -Y from wrist so raising the arm points it skyward!
  foamFingerGroup.position.set(0, -0.08, 0);

  // Chunky oversized foam palm mitten
  const foamPalm = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, 0.1), foamMat);
  foamPalm.position.y = -0.14;
  foamFingerGroup.add(foamPalm);

  // Giant extended pointing index finger!
  const foamIndex = new THREE.Mesh(new THREE.CapsuleGeometry(0.056, 0.34, 6, 10), foamMat);
  foamIndex.position.set(-0.07, -0.42, 0);
  foamFingerGroup.add(foamIndex);

  // Tucked curled fingers + oversized thumb
  const foamThumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.14, 5, 8), foamMat);
  foamThumb.position.set(0.15, -0.14, 0);
  foamThumb.rotation.z = -0.58;
  foamFingerGroup.add(foamThumb);

  // Glowing "#1" vertical stripe accents on front & back of the foam hand
  const numOneMat = new THREE.MeshBasicMaterial({ color: 0xf4f8ff });
  for (const zSide of [-0.056, 0.056]) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.17, 0.012), numOneMat);
    bar.position.set(0.02, -0.14, zSide);
    foamFingerGroup.add(bar);
  }
  rightArm.wrist.add(foamFingerGroup);

  // LEFT HAND: Crisp Animated Fan Poster Sign using createFanSignTexture(...)!
  const signGroup = new THREE.Group();
  signGroup.position.set(0, -0.06, 0);

  const stick = new THREE.Mesh(
    new THREE.CylinderGeometry(0.024, 0.024, 0.62, 6),
    new THREE.MeshStandardMaterial({ color: 0x8d6e63, roughness: 0.75 })
  );
  stick.position.y = -0.28;
  signGroup.add(stick);

  const posterTex = createFanSignTexture(variant.phrase, variant.posterAccent);
  const posterEdgeMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(variant.posterAccent),
    roughness: 0.4,
  });
  const posterFaceMat = new THREE.MeshStandardMaterial({
    map: posterTex,
    emissiveMap: posterTex,
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 0.2,
    roughness: 0.32,
    metalness: 0.05,
  });
  const posterBoard = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.72, 0.036), [
    posterEdgeMat,
    posterEdgeMat,
    posterEdgeMat,
    posterEdgeMat,
    posterFaceMat,
    posterFaceMat,
  ]);
  posterBoard.position.y = -0.74;
  // Flip upside-down in wrist space because arm raises overhead (rotation.z ~ -2.6 rad) so poster sits upright!
  posterBoard.rotation.z = Math.PI;
  signGroup.add(posterBoard);
  leftArm.wrist.add(signGroup);

  // Animation state
  const phase = seed * 2.17;
  let spinYaw = 0;
  let tumbleX = 0;
  let tumbleZ = 0;

  const update = (
    dt: number,
    time: number,
    state: 'vaulting' | 'chasing' | 'celebrating' | 'knocked'
  ) => {
    const safeDt = Math.min(0.05, Math.max(0, dt || 0.016));

    // Reset articulated joints cleanly each frame
    centerPivot.position.set(0, 0.78, 0);
    centerPivot.rotation.set(0, 0, 0);
    pelvis.position.set(0, -0.22, 0);
    pelvis.rotation.set(0, 0, 0);
    torso.rotation.set(0, 0, 0);
    headGroup.rotation.set(0, 0, 0);
    leftLeg.hip.rotation.set(0, 0, 0);
    leftLeg.knee.rotation.set(0, 0, 0);
    rightLeg.hip.rotation.set(0, 0, 0);
    rightLeg.knee.rotation.set(0, 0, 0);
    leftArm.shoulder.rotation.set(0, 0, 0);
    leftArm.wrist.rotation.set(0, 0, 0);
    rightArm.shoulder.rotation.set(0, 0, 0);
    rightArm.wrist.rotation.set(0, 0, 0);

    // Flutter headband tails
    bandTails.rotation.x = Math.sin(time * 16 + phase) * 0.25;
    bandTails.rotation.z = Math.cos(time * 14 + phase) * 0.2;

    switch (state) {
      case 'vaulting': {
        // Athletic hurdle/leap motion jumping over the roadside guardrail!
        root.rotation.set(0, 0, 0);
        const hop = Math.abs(Math.sin(time * 7.5 + phase)) * 0.35;
        centerPivot.position.y = 0.86 + hop;
        torso.rotation.x = -0.34;
        headGroup.rotation.x = 0.24;

        // Lead leg driven forward & high, trail leg bent outward clearing the rail
        leftLeg.hip.rotation.set(1.12, 0, -0.18);
        leftLeg.knee.rotation.x = -0.45;
        rightLeg.hip.rotation.set(-0.55, 0, 0.65);
        rightLeg.knee.rotation.x = -1.15;

        // Arms thrust foam finger & fan sign heroically skyward during the vault!
        leftArm.shoulder.rotation.set(-0.2, 0, -2.72 + Math.sin(time * 10 + phase) * 0.2);
        rightArm.shoulder.rotation.set(-0.25, 0, 2.78 + Math.cos(time * 10 + phase) * 0.2);
        break;
      }

      case 'chasing': {
        // Frantic arms-waving, hyper-fast little legs sprinting across the highway!
        root.rotation.set(0, 0, 0);
        const fastStride = time * 21 + phase;
        const s = Math.sin(fastStride);
        const waddle = Math.cos(fastStride);

        centerPivot.position.y = 0.78 + Math.abs(s) * 0.14;
        pelvis.rotation.z = waddle * 0.14;
        torso.rotation.x = -0.22;
        torso.rotation.z = -waddle * 0.16;
        headGroup.rotation.z = waddle * 0.22;
        headGroup.rotation.x = 0.14 + Math.abs(s) * 0.08;

        // Hyper-fast little legs churning madly!
        leftLeg.hip.rotation.set(s * 0.95, 0, -0.1);
        leftLeg.knee.rotation.x = -0.3 - Math.max(0, Math.cos(fastStride)) * 0.95;
        rightLeg.hip.rotation.set(-s * 0.95, 0, 0.1);
        rightLeg.knee.rotation.x = -0.3 - Math.max(0, -Math.cos(fastStride)) * 0.95;

        // Frantically waving oversized foam finger & shaking fan poster overhead!
        const wave = Math.sin(time * 16 + phase);
        leftArm.shoulder.rotation.set(-0.15, 0, -2.75 + wave * 0.42);
        leftArm.wrist.rotation.z = -wave * 0.35;
        rightArm.shoulder.rotation.set(-0.2, 0, 2.75 + wave * 0.48);
        rightArm.wrist.rotation.z = wave * 0.35;
        break;
      }

      case 'celebrating': {
        // Ecstatic spinning jumping celebration (after getting autographed / high-fived!)
        spinYaw += safeDt * 7.8;
        root.rotation.set(0, spinYaw, 0);

        const beat = time * 11 + phase;
        const jump = Math.abs(Math.sin(beat)) * 0.52;
        centerPivot.position.y = 0.78 + jump;
        torso.rotation.z = Math.sin(beat) * 0.22;
        headGroup.rotation.x = -0.18 + Math.sin(beat * 2) * 0.14;

        // Joyful star-jump kicking legs!
        const kick = Math.abs(Math.sin(beat));
        leftLeg.hip.rotation.set(-0.25 * kick, 0, -0.45 * kick);
        leftLeg.knee.rotation.x = -0.5 * kick;
        rightLeg.hip.rotation.set(-0.25 * kick, 0, 0.45 * kick);
        rightLeg.knee.rotation.x = -0.5 * kick;

        // Furious triumphant overhead pumping of foam finger & fan poster!
        const pump = Math.sin(beat * 2);
        leftArm.shoulder.rotation.set(-0.1, 0, -2.9 + pump * 0.36);
        rightArm.shoulder.rotation.set(-0.1, 0, 2.9 - pump * 0.36);
        break;
      }

      case 'knocked': {
        // Cartoonish comical tumble spin!
        tumbleX += safeDt * 10.5;
        tumbleZ += safeDt * 8.2;
        root.rotation.set(tumbleX, spinYaw, tumbleZ);

        const flail = Math.sin(time * 24 + phase);
        leftLeg.hip.rotation.set(flail * 0.85, 0, -0.75);
        leftLeg.knee.rotation.x = -0.6;
        rightLeg.hip.rotation.set(-flail * 0.85, 0, 0.75);
        rightLeg.knee.rotation.x = -0.6;

        leftArm.shoulder.rotation.set(flail * 0.7, 0, -2.1);
        rightArm.shoulder.rotation.set(-flail * 0.7, 0, 2.1);
        break;
      }
    }
  };

  return { group, update };
}

// ============================================================================
// Same-Lane Throw & Drop Gadget Meshes + Live Multiplayer Nameplate
// ============================================================================

export function createTrackItemPickupMesh(
  type: 'shock_sign' | 'traffic_cone' | 'oil_slick'
): THREE.Group {
  const group = new THREE.Group();
  const colorHex =
    type === 'shock_sign' ? 0x00f5ff : type === 'traffic_cone' ? 0xff6b00 : 0xd946ef;
  const accentHex =
    type === 'shock_sign' ? 0xffe600 : type === 'traffic_cone' ? 0xffffff : 0x39ff14;

  // Translucent glowing holographic item cube
  const cube = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.68, 0),
    new THREE.MeshStandardMaterial({
      color: colorHex,
      emissive: colorHex,
      emissiveIntensity: 0.72,
      roughness: 0.16,
      metalness: 0.35,
      transparent: true,
      opacity: 0.86,
    })
  );
  cube.position.y = 1.25;
  group.add(cube);

  // Spinning outer neon orbit ring
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.95, 0.05, 8, 22),
    new THREE.MeshBasicMaterial({ color: accentHex })
  );
  ring.position.y = 1.25;
  group.add(ring);

  // Ground beacon pad so item pickups are super clear from down the highway!
  const pad = new THREE.Mesh(
    new THREE.RingGeometry(0.55, 0.9, 18),
    new THREE.MeshBasicMaterial({
      color: colorHex,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.55,
    })
  );
  pad.rotation.x = -Math.PI / 2;
  pad.position.y = 0.05;
  group.add(pad);

  group.userData = { cube, ring };
  return group;
}

export function createThrownProjectileMesh(): THREE.Group {
  // High-speed spinning neon Shock-Sign disc thrown straight down the lane!
  const group = new THREE.Group();

  const disc = new THREE.Mesh(
    new THREE.CylinderGeometry(0.62, 0.62, 0.12, 8),
    new THREE.MeshStandardMaterial({
      color: 0x00f5ff,
      emissive: 0x00f5ff,
      emissiveIntensity: 1.1,
      roughness: 0.15,
      metalness: 0.6,
    })
  );
  group.add(disc);

  const boltRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.74, 0.065, 8, 18),
    new THREE.MeshBasicMaterial({ color: 0xffe600 })
  );
  boltRing.rotation.x = Math.PI / 2;
  group.add(boltRing);

  const core = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.32, 0),
    new THREE.MeshBasicMaterial({ color: 0xffffff })
  );
  core.position.y = 0.14;
  group.add(core);

  return group;
}

export function createDroppedHazardMesh(type: 'traffic_cone' | 'oil_slick'): THREE.Group {
  const group = new THREE.Group();

  if (type === 'traffic_cone') {
    // Cluster of 3 glowing neon highway traffic cones blocking that single lane!
    const baseMat = new THREE.MeshStandardMaterial({
      color: 0x1e2436,
      roughness: 0.6,
    });
    const coneMat = new THREE.MeshStandardMaterial({
      color: 0xff5a00,
      emissive: 0xff4500,
      emissiveIntensity: 0.72,
      roughness: 0.25,
    });
    const stripeMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

    const offsets: Array<[number, number]> = [
      [-0.65, 0.15],
      [0, -0.25],
      [0.65, 0.15],
    ];
    for (const [ox, oz] of offsets) {
      const c = new THREE.Group();
      c.position.set(ox, 0, oz);
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.08, 0.46), baseMat);
      base.position.y = 0.04;
      c.add(base);
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.85, 10), coneMat);
      cone.position.y = 0.48;
      c.add(cone);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.145, 0.16, 10), stripeMat);
      band.position.y = 0.54;
      c.add(band);
      group.add(c);
    }
  } else {
    // Shimmering neon iridescent Oil Slick puddle in that single lane!
    const slick = new THREE.Mesh(
      new THREE.CylinderGeometry(1.38, 1.45, 0.05, 18),
      new THREE.MeshStandardMaterial({
        color: 0x1a0b2e,
        emissive: 0xd946ef,
        emissiveIntensity: 0.68,
        metalness: 0.92,
        roughness: 0.08,
      })
    );
    slick.position.y = 0.03;
    group.add(slick);

    const innerRing = new THREE.Mesh(
      new THREE.RingGeometry(0.65, 1.12, 18),
      new THREE.MeshBasicMaterial({
        color: 0x39ff14,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.72,
      })
    );
    innerRing.rotation.x = -Math.PI / 2;
    innerRing.position.y = 0.065;
    group.add(innerRing);
  }

  return group;
}

export function createPlayerNameTagSprite(name: string, accentHex = '#00f5ff'): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 256, 64);
    ctx.fillStyle = 'rgba(7, 11, 24, 0.82)';
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(10, 10, 236, 44, 16);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 24px "Outfit", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const clean = name.slice(0, 14).toUpperCase();
    ctx.fillText(clean, 128, 33);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(2.5, 0.62, 1);
  return sprite;
}

export function createBoardBadgeSprite(label: string, accentHex = '#00ff88'): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 256, 96);
    ctx.fillStyle = 'rgba(7, 11, 24, 0.88)';
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.roundRect(12, 14, 232, 68, 22);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = accentHex;
    ctx.font = '900 32px "Outfit", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 128, 49);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(2.2, 0.82, 1);
  return sprite;
}

export interface ChaserRig {
  type: 'police' | 'dog' | 'dragon';
  group: THREE.Group;
  update: (time: number) => void;
}

export function createChaserRig(type: 'police' | 'dog' | 'dragon'): ChaserRig {
  const group = new THREE.Group();

  if (type === 'police') {
    // 🚓 NEON POLICE INTERCEPTOR CRUISER with flashing red & blue siren lightbars!
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x0b1020, metalness: 0.72, roughness: 0.25 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, metalness: 0.35, roughness: 0.3 });
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.8 });

    const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.65, 4.2), bodyMat);
    chassis.position.y = 0.58;
    group.add(chassis);

    const doorPanel = new THREE.Mesh(new THREE.BoxGeometry(2.16, 0.42, 1.85), whiteMat);
    doorPanel.position.set(0, 0.62, 0.05);
    group.add(doorPanel);

    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.58, 1.9), whiteMat);
    cabin.position.set(0, 1.15, 0.2);
    group.add(cabin);

    const windshield = new THREE.Mesh(
      new THREE.BoxGeometry(1.64, 0.42, 1.98),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, emissive: 0x00f0ff, emissiveIntensity: 0.35 })
    );
    windshield.position.set(0, 1.16, 0.2);
    group.add(windshield);

    const redMat = new THREE.MeshBasicMaterial({ color: 0xff1e42 });
    const blueMat = new THREE.MeshBasicMaterial({ color: 0x00a2ff });
    const sirenRed = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.2, 0.3), redMat);
    sirenRed.position.set(-0.42, 1.54, 0.15);
    group.add(sirenRed);
    const sirenBlue = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.2, 0.3), blueMat);
    sirenBlue.position.set(0.42, 1.54, 0.15);
    group.add(sirenBlue);

    const sirenLight = new THREE.PointLight(0xff1e42, 3.2, 14);
    sirenLight.position.set(0, 2.2, -0.5);
    group.add(sirenLight);

    // Headlights aiming forward (-Z)
    const headMat = new THREE.MeshBasicMaterial({ color: 0xfff7b2 });
    for (const s of [-0.72, 0.72]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.18, 0.1), headMat);
      hl.position.set(s, 0.65, -2.12);
      group.add(hl);
    }

    const wheelGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.26, 12);
    wheelGeo.rotateZ(Math.PI / 2);
    for (const wx of [-1.06, 1.06]) {
      for (const wz of [-1.32, 1.32]) {
        const w = new THREE.Mesh(wheelGeo, wheelMat);
        w.position.set(wx, 0.36, wz);
        group.add(w);
      }
    }

    const badge = createPlayerNameTagSprite('🚓 POLICE CHASE!', '#ff1e42');
    badge.position.set(0, 2.45, 0);
    group.add(badge);

    return {
      type,
      group,
      update: (time: number) => {
        const flip = Math.floor(time * 12) % 2 === 0;
        redMat.color.setHex(flip ? 0xff1e42 : 0x4a0415);
        blueMat.color.setHex(flip ? 0x06204a : 0x00b4ff);
        sirenLight.color.setHex(flip ? 0xff1e42 : 0x00b4ff);
        chassis.position.y = 0.58 + Math.sin(time * 18) * 0.035;
      },
    };
  }

  if (type === 'dog') {
    // 🐕 CYBER GUARD DOG sprinting furiously right behind Pegman!
    const furMat = new THREE.MeshStandardMaterial({ color: 0x9a4c18, roughness: 0.45 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x261409, roughness: 0.4 });
    const collarMat = new THREE.MeshBasicMaterial({ color: 0xff2e93 });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffe600 });

    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.36, 0.95, 8, 12), furMat);
    body.rotation.x = Math.PI / 2;
    body.position.set(0, 0.78, 0);
    group.add(body);

    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.055, 8, 16), collarMat);
    collar.position.set(0, 0.88, -0.52);
    group.add(collar);

    const head = new THREE.Group();
    head.position.set(0, 1.05, -0.78);
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), furMat);
    head.add(skull);
    const snout = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, 0.38), darkMat);
    snout.position.set(0, -0.06, -0.28);
    head.add(snout);
    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.28, 6), darkMat);
      ear.position.set(s * 0.22, 0.26, 0.04);
      ear.rotation.z = -s * 0.24;
      head.add(ear);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), eyeMat);
      eye.position.set(s * 0.13, 0.08, -0.26);
      head.add(eye);
    }
    group.add(head);

    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.55, 6), furMat);
    tail.position.set(0, 1.0, 0.72);
    tail.rotation.x = 0.65;
    group.add(tail);

    const legs: THREE.Mesh[] = [];
    const legGeo = new THREE.CapsuleGeometry(0.095, 0.48, 6, 8);
    for (const [lx, lz] of [
      [-0.24, -0.42],
      [0.24, -0.42],
      [-0.24, 0.42],
      [0.24, 0.42],
    ]) {
      const leg = new THREE.Mesh(legGeo, darkMat);
      leg.position.set(lx, 0.36, lz);
      group.add(leg);
      legs.push(leg);
    }

    const badge = createPlayerNameTagSprite('🐕 GUARD DOG!', '#ffbe0b');
    badge.position.set(0, 2.05, -0.2);
    group.add(badge);

    return {
      type,
      group,
      update: (time: number) => {
        const run = time * 18;
        legs[0].rotation.x = Math.sin(run) * 0.9;
        legs[1].rotation.x = Math.sin(run + 0.5) * 0.9;
        legs[2].rotation.x = -Math.sin(run) * 0.9;
        legs[3].rotation.x = -Math.sin(run + 0.5) * 0.9;
        body.position.y = 0.78 + Math.abs(Math.sin(run)) * 0.14;
        head.position.y = 1.05 + Math.abs(Math.sin(run)) * 0.14;
        tail.rotation.z = Math.sin(time * 20) * 0.45;
      },
    };
  }

  // 🐉 FIRE-BREATHING NEON DRAGON swooping & blasting fire behind Pegman!
  const scaleMat = new THREE.MeshStandardMaterial({
    color: 0x16a34a,
    emissive: 0x064e3b,
    emissiveIntensity: 0.45,
    roughness: 0.3,
    metalness: 0.35,
  });
  const bellyMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xd97706,
    emissiveIntensity: 0.35,
  });
  const wingMat = new THREE.MeshStandardMaterial({
    color: 0xff2e93,
    emissive: 0xff0055,
    emissiveIntensity: 0.55,
    side: THREE.DoubleSide,
  });

  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.45, 1.35, 8, 12), scaleMat);
  body.rotation.x = Math.PI / 2;
  body.position.set(0, 2.05, 0);
  group.add(body);

  const head = new THREE.Group();
  head.position.set(0, 2.35, -1.15);
  const skull = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.52, 0.95), scaleMat);
  head.add(skull);
  const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.18, 0.8), bellyMat);
  jaw.position.set(0, -0.26, -0.1);
  jaw.rotation.x = 0.25;
  head.add(jaw);

  for (const s of [-1, 1]) {
    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.52, 6), bellyMat);
    horn.position.set(s * 0.22, 0.38, 0.28);
    horn.rotation.x = 0.65;
    head.add(horn);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), new THREE.MeshBasicMaterial({ color: 0xffe600 }));
    eye.position.set(s * 0.28, 0.1, -0.25);
    head.add(eye);
  }

  // Roaring Flame Breath Cone blasting forward (-Z)!
  const fireBreath = new THREE.Mesh(
    new THREE.ConeGeometry(0.65, 2.8, 12),
    new THREE.MeshBasicMaterial({
      color: 0xff6a00,
      transparent: true,
      opacity: 0.78,
    })
  );
  fireBreath.rotation.x = Math.PI / 2;
  fireBreath.position.set(0, -0.12, -1.85);
  head.add(fireBreath);

  const fireInner = new THREE.Mesh(
    new THREE.ConeGeometry(0.36, 2.2, 10),
    new THREE.MeshBasicMaterial({
      color: 0xffe600,
      transparent: true,
      opacity: 0.9,
    })
  );
  fireInner.rotation.x = Math.PI / 2;
  fireInner.position.set(0, -0.12, -1.6);
  head.add(fireInner);
  group.add(head);

  const fireLight = new THREE.PointLight(0xff5500, 3.6, 15);
  fireLight.position.set(0, 2.2, -2.5);
  group.add(fireLight);

  // Flapping Neon Wings
  const wingGeo = new THREE.PlaneGeometry(2.3, 1.35);
  const leftWingPivot = new THREE.Group();
  leftWingPivot.position.set(-0.42, 2.25, -0.1);
  const lw = new THREE.Mesh(wingGeo, wingMat);
  lw.position.set(-1.15, 0, 0);
  lw.rotation.x = -Math.PI * 0.35;
  leftWingPivot.add(lw);
  group.add(leftWingPivot);

  const rightWingPivot = new THREE.Group();
  rightWingPivot.position.set(0.42, 2.25, -0.1);
  const rw = new THREE.Mesh(wingGeo, wingMat);
  rw.position.set(1.15, 0, 0);
  rw.rotation.x = -Math.PI * 0.35;
  rightWingPivot.add(rw);
  group.add(rightWingPivot);

  const badge = createPlayerNameTagSprite('🐉 FIRE DRAGON!', '#ff6a00');
  badge.position.set(0, 3.55, -0.2);
  group.add(badge);

  return {
    type,
    group,
    update: (time: number) => {
      const flap = Math.sin(time * 10);
      leftWingPivot.rotation.z = flap * 0.65;
      rightWingPivot.rotation.z = -flap * 0.65;
      group.position.y = Math.sin(time * 5) * 0.25;
      const firePulse = 0.85 + Math.sin(time * 24) * 0.22;
      fireBreath.scale.set(firePulse, 1 + Math.cos(time * 20) * 0.18, firePulse);
      fireInner.scale.set(firePulse * 0.95, 1 + Math.sin(time * 26) * 0.15, firePulse * 0.95);
      fireLight.intensity = 3.0 + Math.sin(time * 24) * 0.9;
    },
  };
}

// ============================================================================
// Moving 3D Neon Highway Traffic Vehicles (Coupe, SUV, Yellow Taxi, Delivery Van)
// ============================================================================

export type TrafficCarVariant = 'coupe' | 'suv' | 'taxi' | 'truck';

export interface TrafficCarMeshResult {
  group: THREE.Group;
  width: number;
  length: number;
  roofY: number;
}

export function createTrafficCarMesh(
  variant: TrafficCarVariant,
  bodyColorHex: string,
  neonAccentHex: string,
  oncoming: boolean
): TrafficCarMeshResult {
  const group = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(variant === 'taxi' ? '#f5b800' : bodyColorHex),
    roughness: 0.28,
    metalness: 0.58,
  });
  const cabinMat = new THREE.MeshStandardMaterial({
    color: 0x0b1020,
    roughness: 0.14,
    metalness: 0.85,
  });
  const wheelMat = new THREE.MeshStandardMaterial({
    color: 0x11141c,
    roughness: 0.78,
    metalness: 0.2,
  });
  const rimMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(neonAccentHex),
  });
  const headlightMat = new THREE.MeshBasicMaterial({ color: 0xf4faff });
  const taillightMat = new THREE.MeshBasicMaterial({ color: 0xff1e42 });
  const underglowMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(neonAccentHex),
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });

  let width = 2.05;
  let length = 4.3;
  let roofY = 1.38;

  if (variant === 'coupe') {
    width = 2.02;
    length = 4.25;
    roofY = 1.24;

    const lower = new THREE.Mesh(new THREE.BoxGeometry(width, 0.54, length), bodyMat);
    lower.position.y = 0.54;
    lower.castShadow = true;
    group.add(lower);

    const cabin = new THREE.Mesh(new THREE.BoxGeometry(width * 0.82, 0.44, length * 0.46), cabinMat);
    cabin.position.set(0, 1.0, 0.18);
    group.add(cabin);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(width * 0.78, 0.08, length * 0.40), bodyMat);
    roof.position.set(0, 1.22, 0.18);
    group.add(roof);

    // Sleek rear spoiler
    const spoiler = new THREE.Mesh(new THREE.BoxGeometry(width * 0.92, 0.08, 0.34), rimMat);
    spoiler.position.set(0, 0.94, length * 0.44);
    group.add(spoiler);
  } else if (variant === 'taxi') {
    width = 2.06;
    length = 4.45;
    roofY = 1.44;

    const lower = new THREE.Mesh(new THREE.BoxGeometry(width, 0.60, length), bodyMat);
    lower.position.y = 0.56;
    lower.castShadow = true;
    group.add(lower);

    const cabin = new THREE.Mesh(new THREE.BoxGeometry(width * 0.86, 0.54, length * 0.52), cabinMat);
    cabin.position.set(0, 1.10, 0.08);
    group.add(cabin);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(width * 0.84, 0.09, length * 0.46), bodyMat);
    roof.position.set(0, 1.38, 0.08);
    group.add(roof);

    // Glowing TAXI roof beacon
    const signBox = new THREE.Mesh(
      new THREE.BoxGeometry(0.66, 0.20, 0.28),
      new THREE.MeshBasicMaterial({ color: 0xfff3a1 })
    );
    signBox.position.set(0, 1.52, 0.05);
    group.add(signBox);
  } else if (variant === 'suv') {
    width = 2.16;
    length = 4.7;
    roofY = 1.66;

    const lower = new THREE.Mesh(new THREE.BoxGeometry(width, 0.68, length), bodyMat);
    lower.position.y = 0.64;
    lower.castShadow = true;
    group.add(lower);

    const cabin = new THREE.Mesh(new THREE.BoxGeometry(width * 0.90, 0.64, length * 0.62), cabinMat);
    cabin.position.set(0, 1.26, 0.25);
    group.add(cabin);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(width * 0.88, 0.10, length * 0.60), bodyMat);
    roof.position.set(0, 1.61, 0.25);
    group.add(roof);
  } else {
    // Delivery Neon Box Truck (tallest — super fun Subway Surfers roof-vault platform!)
    width = 2.26;
    length = 5.4;
    roofY = 2.12;

    const cab = new THREE.Mesh(new THREE.BoxGeometry(width * 0.92, 1.32, 1.55), bodyMat);
    cab.position.set(0, 0.98, -length * 0.34);
    cab.castShadow = true;
    group.add(cab);

    const windshield = new THREE.Mesh(new THREE.BoxGeometry(width * 0.84, 0.56, 0.16), cabinMat);
    windshield.position.set(0, 1.22, -length * 0.48);
    group.add(windshield);

    const cargoMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.36,
      metalness: 0.25,
    });
    const cargo = new THREE.Mesh(new THREE.BoxGeometry(width, 1.68, length * 0.68), cargoMat);
    cargo.position.set(0, 1.28, 0.82);
    cargo.castShadow = true;
    group.add(cargo);

    // Glowing neon racing stripe along both sides of the cargo box
    for (const s of [-1, 1]) {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.22, length * 0.64), rimMat);
      stripe.position.set(s * (width * 0.5 + 0.02), 1.32, 0.82);
      group.add(stripe);
    }
  }

  // 4 Wheels with glowing neon hubcaps
  const wheelGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.24, 12);
  wheelGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.26, 10);
  rimGeo.rotateZ(Math.PI / 2);
  const wheelZ = length * 0.31;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const w = new THREE.Mesh(wheelGeo, wheelMat);
      w.position.set(sx * (width * 0.5 + 0.02), 0.36, sz * wheelZ);
      group.add(w);
      const r = new THREE.Mesh(rimGeo, rimMat);
      r.position.set(sx * (width * 0.5 + 0.02), 0.36, sz * wheelZ);
      group.add(r);
    }
  }

  // Headlights (front = -Z) and Brake Taillights (rear = +Z)
  for (const sx of [-1, 1]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.18, 0.10), headlightMat);
    hl.position.set(sx * (width * 0.32), 0.58, -length * 0.5 - 0.02);
    group.add(hl);

    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.18, 0.10), taillightMat);
    tl.position.set(sx * (width * 0.32), 0.58, length * 0.5 + 0.02);
    group.add(tl);
  }

  // Subtle neon underglow plane on asphalt
  const underglow = new THREE.Mesh(new THREE.PlaneGeometry(width * 1.15, length * 1.06), underglowMat);
  underglow.rotation.x = -Math.PI / 2;
  underglow.position.y = 0.06;
  group.add(underglow);

  // Rotate 180deg if oncoming (drives toward +Z so headlights face approaching Pegman!)
  if (oncoming) {
    group.rotation.y = Math.PI;
  }

  return { group, width, length, roofY };
}

export interface SubwayBusMeshResult {
  group: THREE.Group;
  width: number;
  length: number;
  roofY: number;
  rampLength: number;
}

/**
 * Subway-Surfers style Metro Transit Bus you can hop onto, run along the roof,
 * and hop side-to-side between parallel/staggered buses!
 * Local +Z faces the approaching player; optional front climb-up ramp extends toward +Z.
 */
export function createSubwayBusMesh(
  bodyColorHex: string,
  accentHex: string,
  hasFrontRamp: boolean,
  length = 18.0
): SubwayBusMeshResult {
  const group = new THREE.Group();
  const width = 2.75;
  const roofY = 2.65;
  const rampLength = hasFrontRamp ? 7.2 : 0;

  const bodyMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(bodyColorHex),
    metalness: 0.42,
    roughness: 0.34,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    metalness: 0.25,
    roughness: 0.45,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    metalness: 0.6,
    roughness: 0.32,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    emissive: new THREE.Color(accentHex),
    emissiveIntensity: 0.28,
    metalness: 0.78,
    roughness: 0.16,
  });
  const accentMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(accentHex) });
  const headlightMat = new THREE.MeshBasicMaterial({ color: 0xfff8d6 });
  const taillightMat = new THREE.MeshBasicMaterial({ color: 0xff1e42 });

  // Main transit bus chassis
  const bodyH = roofY - 0.38;
  const body = new THREE.Mesh(new THREE.BoxGeometry(width, bodyH, length), bodyMat);
  body.position.set(0, 0.38 + bodyH * 0.5, 0);
  group.add(body);

  // Smooth rounded modern roof bevels + walkable deck so buses look sleek instead of blocky!
  const roofDeck = new THREE.Mesh(new THREE.BoxGeometry(width * 0.88, 0.12, length * 0.96), roofMat);
  roofDeck.position.set(0, roofY + 0.02, 0);
  group.add(roofDeck);
  const bevelGeo = new THREE.CylinderGeometry(0.14, 0.14, length * 0.96, 12);
  bevelGeo.rotateX(Math.PI / 2);
  for (const sx of [-1, 1]) {
    const bevel = new THREE.Mesh(bevelGeo, bodyMat);
    bevel.position.set(sx * (width * 0.45), roofY - 0.05, 0);
    group.add(bevel);
  }

  for (const sx of [-1, 1]) {
    const roofRail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, length * 0.94), accentMat);
    roofRail.position.set(sx * (width * 0.44), roofY + 0.08, 0);
    group.add(roofRail);
  }

  // Center roof chevron strip (glowing neon guide arrows along the roof!)
  const centerStripe = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.04, length * 0.88), accentMat);
  centerStripe.position.set(0, roofY + 0.09, 0);
  group.add(centerStripe);

  // Side neon transit stripe & long panoramic windows
  for (const sx of [-1, 1]) {
    const sideStripe = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.24, length * 0.96), accentMat);
    sideStripe.position.set(sx * (width * 0.5 + 0.01), 1.05, 0);
    group.add(sideStripe);

    const sideWin = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.85, length * 0.84), glassMat);
    sideWin.position.set(sx * (width * 0.5 + 0.01), 1.85, 0);
    group.add(sideWin);
  }

  // Front windshield & glowing route marquee (at +Z facing player, and -Z rear)
  const frontWin = new THREE.Mesh(new THREE.BoxGeometry(width * 0.86, 0.95, 0.08), glassMat);
  frontWin.position.set(0, 1.82, length * 0.5 + 0.02);
  group.add(frontWin);

  const marquee = new THREE.Mesh(new THREE.BoxGeometry(width * 0.72, 0.24, 0.08), accentMat);
  marquee.position.set(0, roofY - 0.16, length * 0.5 + 0.03);
  group.add(marquee);

  const rearWin = new THREE.Mesh(new THREE.BoxGeometry(width * 0.82, 0.8, 0.08), glassMat);
  rearWin.position.set(0, 1.85, -length * 0.5 - 0.02);
  group.add(rearWin);

  // Bumpers, headlights (+Z), taillights (-Z)
  for (const sz of [-1, 1]) {
    const bumper = new THREE.Mesh(new THREE.BoxGeometry(width + 0.08, 0.28, 0.22), darkMat);
    bumper.position.set(0, 0.42, sz * (length * 0.5 + 0.04));
    group.add(bumper);
  }
  for (const sx of [-1, 1]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.2, 0.08), headlightMat);
    hl.position.set(sx * (width * 0.34), 0.78, length * 0.5 + 0.03);
    group.add(hl);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.2, 0.08), taillightMat);
    tl.position.set(sx * (width * 0.34), 0.78, -length * 0.5 - 0.03);
    group.add(tl);
  }

  // Heavy transit wheels (3 axles)
  const wheelGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.28, 12);
  wheelGeo.rotateZ(Math.PI / 2);
  for (const wz of [-length * 0.34, 0, length * 0.34]) {
    for (const sx of [-1, 1]) {
      const w = new THREE.Mesh(wheelGeo, darkMat);
      w.position.set(sx * (width * 0.5 + 0.02), 0.42, wz);
      group.add(w);
    }
  }

  // Optional Subway-Surfers style sloped front climb-up ramp (extends from z = +length/2 to +length/2 + rampLength)
  if (hasFrontRamp) {
    const hyp = Math.hypot(rampLength, roofY);
    const angle = Math.atan2(roofY, rampLength);
    const rampDeck = new THREE.Mesh(new THREE.BoxGeometry(width * 0.94, 0.18, hyp), darkMat);
    rampDeck.position.set(0, roofY * 0.5, length * 0.5 + rampLength * 0.5);
    rampDeck.rotation.x = angle;
    group.add(rampDeck);

    // Glowing neon side rails & center chevron on the climb ramp so players immediately spot it!
    for (const sx of [-1, 1]) {
      const rRail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, hyp), accentMat);
      rRail.position.set(sx * (width * 0.44), roofY * 0.5 + 0.12, length * 0.5 + rampLength * 0.5);
      rRail.rotation.x = angle;
      group.add(rRail);
    }
    const rMid = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.06, hyp * 0.9), accentMat);
    rMid.position.set(0, roofY * 0.5 + 0.1, length * 0.5 + rampLength * 0.5);
    rMid.rotation.x = angle;
    group.add(rMid);
  }

  return { group, width, length, roofY, rampLength };
}

