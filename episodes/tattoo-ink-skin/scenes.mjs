/**
 * Reference Episode 1 (Vietnamese): "Mực xăm tồn tại trong da thế nào?"
 * 7 scenes (including 2 multi-beat scenes, zoom_dive, and glitch_rewind seamless loop).
 * Pure stateless seek(t) PixelBuffer(180x320) art — zero Math.random(), zero cross-frame state.
 */

import { clamp, easeInOut, easeOutCubic, lerp } from '../../engine/core/easing.mjs';
import { seededValue } from '../../engine/core/random.mjs';
import { BAYER_4X4 } from '../../engine/gfx/pixel-buffer.mjs';

// ---------------------------------------------------------------------------
// Shared Material Ramps & Derived Palettes (harmonized with medical_anatomy)
// ---------------------------------------------------------------------------

const SILVER_TONE = Object.freeze({
  shadow: '#5b6b82',
  mid: '#b8c7d9',
  highlight: '#f1f5f9',
});

const MACHINE_TONE = Object.freeze({
  shadow: '#1e273d',
  mid: '#3e4e6e',
  highlight: '#7d92b5',
});

const COIL_TONE = Object.freeze({
  shadow: '#7c3214',
  mid: '#d47426',
  highlight: '#fbbf24',
});

const GLOVE_TONE = Object.freeze({
  shadow: '#273a6b',
  mid: '#4467ad',
  highlight: '#82b1f2',
});

const INK_TONE = Object.freeze({
  shadow: '#090812',
  mid: '#1b1a30',
  highlight: '#3c3a63',
});

const SCAB_TONE = Object.freeze({
  shadow: '#542428',
  mid: '#8f4438',
  highlight: '#c77a58',
});

function makeVeinPalette(p) {
  return {
    ...p,
    tones: {
      ...p.tones,
      danger: p.tones.secondary,
      primary: { shadow: '#1c244a', mid: '#344c8a', highlight: '#6c91d4' },
    },
  };
}

function makeWarmDermisPalette(p) {
  return {
    ...p,
    bg: '#4d1f36',
    bgDark: '#2b1224',
    tones: {
      ...p.tones,
      primary: { shadow: '#752946', mid: '#b5455d', highlight: '#e37784' },
      skin: { shadow: '#a65446', mid: '#d4816a', highlight: '#f2b89b' },
    },
  };
}

// ---------------------------------------------------------------------------
// Multi-Frame 18x18 Macrophage ASCII Sprites (Golden Active & Ink-Filled)
// ---------------------------------------------------------------------------

const MACROPHAGE_ACTIVE_FRAMES = [
  [
    '......HHHH........',
    '....HHMMMMHH......',
    '...HMMMMGHHMH.....',
    '..HMHHMMMMMMMH....',
    '.HMMHMMMMMMSSMH...',
    'HMMMMMMMMMMSSSMH..',
    'HMMMSNNMMMMSSSMMH.',
    '.HMMSNNNMMMSSSMMH.',
    '..MMSNNNMSSSSSMM..',
    '..MMSSSSMSSSSSM...',
    '.HMMSMMSSSSSSSSMH.',
    '.HMMMMMMMMSSSMMMH.',
    '..HMMMMMMSSSSMMH..',
    '...HMMSSSSSSSSM...',
    '....HHMSSSSSMH....',
    '......HSSSSMH.....',
    '.......SSSS.......',
    '..................',
  ],
  [
    '....HHHH..........',
    '...HMMMMHHH.......',
    '..HMMGHHMMMH......',
    '.HMMHHMMMMMMHH....',
    '.HMMMMMMMMMSSMH...',
    '.HMMMSNNMMMSSSMH..',
    'HMMMMSNNNMMSSSMMH.',
    'HMMMMMNNNMMSSSSMH.',
    '.HMMMMSSMMSSSSMM..',
    '..HMMMSSSSSSSSMMH.',
    '..HMMMMMMSSSSSMMH.',
    '.HMMMMMMMSSSSSMH..',
    '..HMMMMMSSSSSMH...',
    '...HHMMSSSSSMH....',
    '.....HSSSSSMH.....',
    '......SSSSSS......',
    '..................',
    '..................',
  ],
  [
    '.......HHHH.......',
    '.....HHMMMMHH.....',
    '...HHMMGHHMMMH....',
    '..HMMMHHMMMMMMH...',
    '.HMMMMMMMMMMSSMH..',
    '.HMMMMSNNMMMSSMH..',
    'HMMMMMSNNNMMSSSMH.',
    '.HMMMMSNNMMSSSSMH.',
    '.HMMMMMSSMSSSSMMH.',
    '..MMMMSSSSSSSSMM..',
    '...HMMMMSSSSSSMMH.',
    '..HMMMMMMSSSSSMMH.',
    '..HMMMMMSSSSSSMH..',
    '....HMMSSSSSSMH...',
    '.....HMSSSSSMH....',
    '......HSSSSMH.....',
    '........SSS.......',
    '..................',
  ],
];

const MACROPHAGE_INKED_FRAMES = [
  [
    '......HHHH........',
    '....HHMMMMHH......',
    '...HMKMMGHHMH.....',
    '..HMHHKKMKMMMH....',
    '.HMMHMKIKKMSSMH...',
    'HMMMKKIIKKMSSSMH..',
    'HMMMKIIKKIMSSSMMH.',
    '.HMMKKIKKIKSSSMMH.',
    '..MMKIIKIKSSSSMM..',
    '..MMSSKKKSSSSSM...',
    '.HMMSMKIKSSSSSSMH.',
    '.HMMMMKKMMSSSMMMH.',
    '..HMMMMMMSSSSMMH..',
    '...HMMSSSSSSSSM...',
    '....HHMSSSSSMH....',
    '......HSSSSMH.....',
    '.......SSSS.......',
    '..................',
  ],
  [
    '....HHHH..........',
    '...HMMMMHHH.......',
    '..HMMGHHKMMH......',
    '.HMMHHMKKKMMHH....',
    '.HMMMKIIKKMSSMH...',
    '.HMMKKIIKKMSSSMH..',
    'HMMMKIIKKIMSSSMMH.',
    'HMMMMKKIKKMSSSSMH.',
    '.HMMMMKKMMSSSSMM..',
    '..HMMMKIKSSSSSMMH.',
    '..HMMMMKKSSSSSMMH.',
    '.HMMMMMMMSSSSSMH..',
    '..HMMMMMSSSSSMH...',
    '...HHMMSSSSSMH....',
    '.....HSSSSSMH.....',
    '......SSSSSS......',
    '..................',
    '..................',
  ],
  [
    '.......HHHH.......',
    '.....HHMMMMHH.....',
    '...HHMMGHHMMMH....',
    '..HMMMHHKKMMMMH...',
    '.HMMMMKIIKMMSSMH..',
    '.HMMMKIIKKMMSSMH..',
    'HMMMMKKIIKMSSSSMH.',
    '.HMMMMKIKKMSSSSMH.',
    '.HMMMMMKKMSSSSMMH.',
    '..MMMMKIKSSSSSMM..',
    '...HMMMMKKSSSSMMH.',
    '..HMMMMMMSSSSSMMH.',
    '..HMMMMMSSSSSSMH..',
    '....HMMSSSSSSMH...',
    '.....HMSSSSSMH....',
    '......HSSSSMH.....',
    '........SSS.......',
    '..................',
  ],
];

const MACROPHAGE_ACTIVE_MAP = Object.freeze({
  G: '#fffbeb',
  H: '#fde68a',
  M: '#f59e0b',
  S: '#b45309',
  N: '#7c2d12',
});

const MACROPHAGE_INKED_MAP = Object.freeze({
  G: '#fef3c7',
  H: '#f5c26b',
  M: '#c97828',
  S: '#783c18',
  K: '#262442',
  I: '#0c0b17',
});

const MACROPHAGE_DYING_MAP = Object.freeze({
  G: '#ffffff',
  H: '#fff3b0',
  M: '#ff8a3d',
  S: '#d63447',
  K: '#2e294e',
  I: '#121024',
});

const SCAB_CHIP_SPRITES = [
  ['.HHM.', 'HMMSS', '.SSS.'],
  ['.HH.', 'HMSS', '.SS.'],
  ['HHMM', 'MMSS'],
];

// ---------------------------------------------------------------------------
// Geometry & Pixel-Art Helpers
// ---------------------------------------------------------------------------

function sampleHeartPoint(u, cx, cy, scale) {
  // u in [0, 1] starts at top cleft and sweeps clockwise around right lobe -> bottom -> left lobe
  const theta = u * Math.PI * 2;
  const sinT = Math.sin(theta);
  const hx = (16 * sinT * sinT * sinT) / 16;
  const hy = -(13 * Math.cos(theta) - 5 * Math.cos(2 * theta) - 2 * Math.cos(3 * theta) - Math.cos(4 * theta)) / 16;
  return {
    x: cx + hx * scale,
    y: cy + hy * scale,
  };
}

function buildHeartPolygon(cx, cy, scale, steps = 40) {
  const pts = [];
  for (let i = 0; i < steps; i += 1) {
    const pt = sampleHeartPoint(i / steps, cx, cy, scale);
    pts.push([pt.x, pt.y]);
  }
  return pts;
}

function drawDitheredVignetteBars(gfx, p) {
  // Smooth stepped Bayer fade at top & bottom edges (colorA=null transparent, colorB=translucent bg)
  gfx.ditherFill(0, 0, 180, 18, null, '#1d1024dd', 0.92);
  gfx.ditherFill(0, 18, 180, 14, null, '#1d1024cc', 0.68);
  gfx.ditherFill(0, 32, 180, 14, null, '#26172ebb', 0.42);
  gfx.ditherFill(0, 46, 180, 16, null, '#26172e99', 0.22);

  gfx.ditherFill(0, 252, 180, 14, null, '#26172e99', 0.24);
  gfx.ditherFill(0, 266, 180, 16, null, '#26172ebb', 0.5);
  gfx.ditherFill(0, 282, 180, 38, null, '#1d1024dd', 0.85);
}

function drawDashedRing(buf, cx, cy, radius, color, phase = 0) {
  const steps = Math.max(16, Math.round(radius * 5));
  for (let i = 0; i < steps; i += 1) {
    if (((i + Math.floor(phase)) % 4) >= 2) continue;
    const angle = (i / steps) * Math.PI * 2;
    const px = Math.round(cx + Math.cos(angle) * radius);
    const py = Math.round(cy + Math.sin(angle) * radius);
    buf.setPixel(px, py, color);
  }
}

function drawGlowingHeartStencil(buf, gfx, cx, cy, scale, traceFrac, t) {
  const pulse = 0.5 + 0.5 * Math.sin(t * 5.2);
  const steps = 72;
  const pts = [];
  for (let i = 0; i <= steps; i += 1) {
    pts.push(sampleHeartPoint(i / steps, cx, cy, scale));
  }

  // Translucent purple stencil glow halo along the contour
  for (let i = 0; i < steps; i += 2) {
    const pt = pts[i];
    buf.fillCircle(pt.x, pt.y, 4, '#9b4dff', 0.14 + pulse * 0.08);
    buf.fillCircle(pt.x, pt.y, 2, '#d6a4ff', 0.22 + pulse * 0.1);
  }

  // Crisp glowing violet stencil line + subtle inner dash pattern
  for (let i = 0; i < steps; i += 1) {
    const a = pts[i];
    const b = pts[i + 1];
    buf.drawLine(a.x, a.y, b.x, b.y, '#4d1f7a', 3, 0.45);
    buf.drawLine(a.x, a.y, b.x, b.y, i % 3 === 0 ? '#f0d6ff' : '#b76cff', 1, 0.95);
  }

  // Subtle decorative inner heart guide dots (authentic tattoo transfer stencil)
  for (let i = 0; i < 24; i += 1) {
    const inner = sampleHeartPoint(i / 24, cx, cy, scale * 0.78);
    if (i % 2 === 0) {
      buf.blendPixel(Math.round(inner.x), Math.round(inner.y), '#d6a4ff', 0.45);
    }
  }

  // Traced fresh black ink trail up to traceFrac
  const tracedCount = Math.floor(clamp(traceFrac, 0, 1) * steps);
  for (let i = 0; i < tracedCount; i += 1) {
    const a = pts[i];
    const b = pts[i + 1];
    // Faint fresh crimson skin irritation halo around newly inked track
    buf.drawLine(a.x, a.y, b.x, b.y, '#d63447', 5, 0.2);
    // Crisp dark 16-bit ink stroke with deep indigo specular edge
    buf.drawLine(a.x, a.y, b.x, b.y, '#0a0914', 3, 1);
    if (i % 2 === 0) {
      buf.setPixel(Math.round(a.x - 1), Math.round(a.y - 1), '#353257');
    }
  }

  const activeIdx = clamp(tracedCount, 0, steps);
  return pts[activeIdx];
}

function drawTattooMachineAndGlovedHand(buf, gfx, p, tipX, tipY, t) {
  // Rapid needle buzz oscillation along machine axis (-42 deg diagonal from upper-right)
  const buzz = Math.sin(t * 54) * 0.9;
  const bx = Math.round(tipX + buzz * 0.6);
  const by = Math.round(tipY - buzz * 0.6);

  // Soft cast shadow on skin beneath hand & machine
  const shadowPts = [
    [bx + 4, by + 6],
    [bx + 44, by - 14],
    [bx + 86, by - 36],
    [bx + 94, by - 6],
    [bx + 36, by + 18],
  ];
  buf.fillPolygon(shadowPts, p.outline, 0.28);

  // 1. Power cord trailing cleanly from machine back toward upper-right off-frame
  for (let s = 0; s < 22; s += 1) {
    const u = s / 21;
    const cx0 = bx + 44 + u * 48;
    const cy0 = by - 56 - Math.sin(u * Math.PI * 1.3 + t * 2.2) * 8 - u * 18;
    buf.fillCircle(cx0, cy0, 2, p.outline);
    buf.setPixel(Math.round(cx0), Math.round(cy0 - 1), '#475569');
  }

  // 2. Metallic silver needle tip & tapered nozzle (rasterizePath with 3-tone shading + 1px outline)
  gfx.rasterizePath({
    drawPathFn(ctx) {
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(bx + 14, by - 16);
      ctx.lineTo(bx + 19, by - 11);
      ctx.lineTo(bx + 3, by + 2);
      ctx.closePath();
      ctx.fill();
    },
    tone: SILVER_TONE,
    outlineHex: p.outline,
  });

  // 3. Ergonomic ribbed cyan/teal grip tube
  gfx.rasterizePath({
    drawPathFn(ctx) {
      ctx.beginPath();
      ctx.moveTo(bx + 11, by - 16);
      ctx.lineTo(bx + 30, by - 36);
      ctx.lineTo(bx + 41, by - 25);
      ctx.lineTo(bx + 21, by - 6);
      ctx.closePath();
      ctx.fill();
    },
    tone: p.tones.highlight,
    outlineHex: p.outline,
  });

  // Crisp 1px grip ribbing grooves across cyan collar
  for (let r = 0; r < 3; r += 1) {
    const gx = bx + 17 + r * 6;
    const gy = by - 14 - r * 6;
    buf.drawLine(gx, gy - 3, gx + 7, gy + 4, p.tones.highlight.shadow, 1);
    buf.drawLine(gx - 1, gy - 4, gx + 6, gy + 3, p.tones.highlight.highlight, 1);
  }

  // 4. Rotary/Coil tattoo machine chassis (upper-right behind grip)
  gfx.rasterizePath({
    drawPathFn(ctx) {
      ctx.beginPath();
      ctx.moveTo(bx + 26, by - 35);
      ctx.lineTo(bx + 44, by - 56);
      ctx.quadraticCurveTo(bx + 52, by - 62, bx + 60, by - 54);
      ctx.lineTo(bx + 64, by - 46);
      ctx.lineTo(bx + 40, by - 22);
      ctx.closePath();
      ctx.fill();
    },
    tone: MACHINE_TONE,
    outlineHex: p.outline,
  });

  // Twin copper electromagnetic coil accent cylinder on top of machine frame
  gfx.rasterizePath({
    drawPathFn(ctx) {
      ctx.beginPath();
      ctx.moveTo(bx + 32, by - 46);
      ctx.lineTo(bx + 44, by - 59);
      ctx.lineTo(bx + 52, by - 52);
      ctx.lineTo(bx + 40, by - 39);
      ctx.closePath();
      ctx.fill();
    },
    tone: COIL_TONE,
    outlineHex: p.outline,
  });

  // 5. Detailed medical-blue nitrile gloved hand gripping machine + wrist cuff
  // Palm & back of hand
  gfx.rasterizePath({
    drawPathFn(ctx) {
      ctx.beginPath();
      ctx.moveTo(bx + 26, by - 22);
      ctx.bezierCurveTo(bx + 34, by - 40, bx + 56, by - 48, bx + 78, by - 42);
      ctx.lineTo(bx + 102, by - 26);
      ctx.lineTo(bx + 88, by + 4);
      ctx.bezierCurveTo(bx + 62, by + 8, bx + 38, by + 2, bx + 26, by - 12);
      ctx.closePath();
      ctx.fill();
    },
    tone: GLOVE_TONE,
    outlineHex: p.outline,
  });

  // Foreground index finger & thumb wrapping around cyan grip (separate layered 3-tone paths!)
  gfx.rasterizePath({
    drawPathFn(ctx) {
      ctx.beginPath();
      ctx.moveTo(bx + 18, by - 20);
      ctx.quadraticCurveTo(bx + 28, by - 30, bx + 42, by - 24);
      ctx.quadraticCurveTo(bx + 44, by - 15, bx + 31, by - 11);
      ctx.quadraticCurveTo(bx + 20, by - 11, bx + 18, by - 20);
      ctx.closePath();
      ctx.fill();
    },
    tone: GLOVE_TONE,
    outlineHex: p.outline,
  });

  // Curled middle & ring finger cushions under grip
  gfx.rasterizePath({
    drawPathFn(ctx) {
      ctx.beginPath();
      ctx.moveTo(bx + 24, by - 9);
      ctx.quadraticCurveTo(bx + 38, by - 12, bx + 48, by - 4);
      ctx.quadraticCurveTo(bx + 46, by + 6, bx + 32, by + 5);
      ctx.quadraticCurveTo(bx + 22, by + 1, bx + 24, by - 9);
      ctx.closePath();
      ctx.fill();
    },
    tone: GLOVE_TONE,
    outlineHex: p.outline,
  });

  // Specular glove knuckle & fingertip gleam pixels
  buf.fillRect(bx + 26, by - 22, 4, 1, '#c7e0ff');
  buf.fillRect(bx + 48, by - 32, 6, 2, '#a8cdfa');
  buf.setPixel(bx + 5, by - 5, '#ffffff');
}

// ---------------------------------------------------------------------------
// Shared Anatomical Skin Cross-Section Backdrop (Scenes 3, 4, 5-beat2, 6)
// ---------------------------------------------------------------------------

function drawSkinCrossSection(buf, state, { swelling = 0, punctureX = 84, showWound = false } = {}) {
  const { gfx, palette: p, t, seed } = state;
  const dermisPal = makeWarmDermisPalette(p);
  const veinPal = makeVeinPalette(p);

  // 1. Deep navy-plum atmospheric header sky above skin surface (y: 0..76)
  gfx.ditherFill(0, 0, 180, 26, '#0d1528', '#14213d', 0.45);
  gfx.ditherFill(0, 26, 180, 26, '#14213d', '#1f1833', 0.55);
  gfx.ditherFill(0, 52, 180, 24, '#1f1833', p.bg, 0.5);

  // Subtle floating micro air dust in the upper backdrop
  const motes = gfx.flakes({
    seed: `${seed}:sky-motes`,
    t,
    bounds: { x: 8, y: 18, w: 164, h: 52 },
    count: 14,
    vy: -3,
    driftAmp: 3,
  });
  for (const m of motes) {
    buf.blendPixel(Math.round(m.x), Math.round(m.y), p.hudBorder, m.alpha * 0.35);
  }

  // 2. Stratified epidermis bricks (y: 74..108)
  const epiY = 74;
  const epiH = 34;
  gfx.surface('epidermis_bricks', { x: 0, y: epiY, w: 180, h: epiH }, p, t, `${seed}:epi`);

  // Crisp top skin ridge & optional inflammatory swelling dome
  for (let x = 0; x < 180; x += 1) {
    const dist = Math.abs(x - punctureX);
    const bump = swelling > 0.05 ? Math.round(Math.exp(-(dist * dist) / 720) * swelling * 7) : 0;
    const topY = epiY - bump;
    if (bump > 0) {
      for (let fy = topY; fy < epiY + 2; fy += 1) {
        const useRed = ((x + fy) & 1) === 0 || fy <= topY + 2;
        buf.setPixel(x, fy, useRed ? p.tones.danger.highlight : p.tones.skin.mid);
      }
      buf.setPixel(x, topY, p.outline);
      buf.setPixel(x, topY + 1, p.tones.skin.highlight);
    } else {
      buf.setPixel(x, epiY, p.outline);
      buf.setPixel(x, epiY + 1, p.tones.skin.highlight);
    }
  }

  // 3. Warm terracotta dermis with wavy 3-tone collagen bundles (y: 108..234)
  gfx.surface('collagen_waves', { x: 0, y: 108, w: 180, h: 126 }, dermisPal, t, `${seed}:derm`);

  // Inflammatory heat blush in upper dermis when swelling is high
  if (swelling > 0.15) {
    const heatR = Math.round(28 + swelling * 34);
    for (let py = 108; py < 178; py += 1) {
      const bayerRow = BAYER_4X4[py & 3];
      for (let px = Math.max(0, punctureX - heatR); px < Math.min(180, punctureX + heatR); px += 1) {
        const d = Math.hypot(px - punctureX, (py - 122) * 1.2) / heatR;
        if (d < 1) {
          const w = (1 - d) * swelling * 0.52;
          if (bayerRow[px & 3] < w * 16) {
            buf.blendPixel(px, py, p.tones.danger.mid, 0.36);
          }
        }
      }
    }
  }

  // Subtle dermal papillae seam separating epidermis and dermis
  for (let x = 0; x < 180; x += 1) {
    const wave = Math.round(Math.sin(x * 0.22) * 1.4);
    buf.setPixel(x, 108 + wave, p.tones.primary.shadow);
    buf.setPixel(x, 109 + wave, p.outline);
  }

  // 4. Lower subcutaneous hypodermis fat lobules (y: 230..320 — calm rich texture behind dialogue box)
  gfx.ditherFill(0, 230, 180, 18, dermisPal.bgDark, p.bg, 0.5);
  gfx.ditherFill(0, 248, 180, 72, p.bg, p.bgDark, 0.65);
  for (let i = 0; i < 11; i += 1) {
    const lx = i * 18 + (i % 2) * 4;
    const ly = 242 + (i % 3) * 14;
    buf.fillCircle(lx, ly, 9, '#331b38', 0.45);
    buf.fillCircle(lx - 2, ly - 2, 3, '#52294f', 0.35);
  }

  // 5. Crimson artery & royal-blue vein at bottom of dermis (y: 184..218)
  gfx.surface('blood_vessel', { x: 0, y: 184, w: 180, h: 17 }, p, t, `${seed}:artery`);
  gfx.surface('blood_vessel', { x: 0, y: 201, w: 180, h: 17 }, veinPal, -t * 0.85, `${seed}:vein`);

  // Optional tiny vertical wound channel through epidermis
  if (showWound) {
    for (let y = epiY - 1; y < 124; y += 1) {
      const wobble = Math.round(Math.sin(y * 0.45) * 0.6);
      buf.blendPixel(punctureX + wobble, y, p.tones.danger.mid, 0.72);
      buf.blendPixel(punctureX + wobble + 1, y, p.tones.danger.shadow, 0.55);
    }
  }
}

function drawSpeckledInkCloud(buf, cx, cy, density, radiusX, radiusY, t, seed) {
  // Subtle dark pigment mist beneath speckled granules for clear focal silhouette
  buf.fillCircle(cx, cy, Math.round(radiusY * 0.85), '#0e0c1c', clamp(density * 0.34, 0.12, 0.42));
  const count = Math.round(165 * clamp(density, 0.15, 1.3));
  for (let i = 0; i < count; i += 1) {
    const a = seededValue(seed, i * 5 + 0) * Math.PI * 2;
    const r = Math.sqrt(seededValue(seed, i * 5 + 1));
    const drift = Math.sin(t * 2.2 + seededValue(seed, i * 5 + 2) * 6.28) * 0.9;
    const px = Math.round(cx + Math.cos(a) * r * radiusX + drift);
    const py = Math.round(cy + Math.sin(a) * r * radiusY);
    const kind = seededValue(seed, i * 5 + 3);
    const size = seededValue(seed, i * 5 + 4) > 0.54 ? 2 : 1;

    const color =
      kind < 0.56
        ? '#0a0914'
        : kind < 0.84
          ? '#1e1d36'
          : kind < 0.95
            ? '#383863'
            : '#6cc7bc';
    buf.fillRect(px, py, size, size, color);
  }
}

function drawMacrophage(gfx, p, x, y, t, { inked = false, dying = false, flipX = false, phaseOffset = 0 } = {}) {
  const frames = inked ? MACROPHAGE_INKED_FRAMES : MACROPHAGE_ACTIVE_FRAMES;
  const map = dying ? MACROPHAGE_DYING_MAP : inked ? MACROPHAGE_INKED_MAP : MACROPHAGE_ACTIVE_MAP;
  const frame = gfx.selectSpriteFrame(frames, t + phaseOffset, 4.5);
  gfx.sprite(frame, map, Math.round(x - 9), Math.round(y - 9), {
    scale: 1,
    flipX,
    outlineHex: p.outline,
  });
}

function drawFinishedBlackHeartTattoo(buf, gfx, p, cx, cy, scale, inflammation, t) {
  // Fading pink-crimson inflammation halo around fresh tattoo
  if (inflammation > 0.02) {
    const haloSteps = 56;
    for (let i = 0; i < haloSteps; i += 1) {
      const pt = sampleHeartPoint(i / haloSteps, cx, cy, scale + 2);
      buf.fillCircle(pt.x, pt.y, 10, p.tones.danger.highlight, inflammation * 0.12);
      buf.fillCircle(pt.x, pt.y, 5, p.tones.danger.mid, inflammation * 0.16);
    }
  }

  // Thick solid 16-bit heart silhouette with 3-tone charcoal bevel + dark outline
  const layer = gfx.createLayer(180, 320);
  const outerPts = buildHeartPolygon(cx, cy, scale, 48);
  layer.fillPolygon(outerPts, INK_TONE.mid);
  layer.applyThreeToneShading(INK_TONE);
  layer.applyAutoOutline('#07060e');
  gfx.composite(layer, 0, 0);

  // Inner carved highlight heart filigree (gives authentic 16-bit tattoo art depth!)
  const innerPts = buildHeartPolygon(cx, cy, scale * 0.56, 36);
  for (let i = 0; i < innerPts.length; i += 1) {
    const a = innerPts[i];
    const b = innerPts[(i + 1) % innerPts.length];
    buf.drawLine(a[0], a[1], b[0], b[1], p.tones.skin.mid, 2);
    buf.drawLine(a[0], a[1], b[0], b[1], p.tones.skin.shadow, 1);
  }
  buf.fillPolygon(buildHeartPolygon(cx, cy, scale * 0.5, 32), p.tones.skin.mid);
  // Subtle skin pore dots inside inner negative-space heart
  buf.setPixel(cx - 4, cy - 2, p.tones.skin.shadow);
  buf.setPixel(cx + 5, cy + 3, p.tones.skin.shadow);
  buf.setPixel(cx, cy - 5, p.tones.skin.highlight);

  // Crisp 16-bit curved specular gloss pixels along upper-left heart lobe
  const glint = 0.6 + 0.4 * Math.sin(t * 4.2);
  for (let i = 0; i < 6; i += 1) {
    const pt = sampleHeartPoint(0.76 + i * 0.018, cx, cy, scale * 0.84);
    buf.blendPixel(Math.round(pt.x), Math.round(pt.y), '#8b8bbd', glint);
  }
}

function drawTranslucentPurpleHeartOverlay(buf, gfx, cx, cy, scale, t) {
  const pulse = 0.5 + 0.5 * Math.sin(t * 3.0);
  const layer = gfx.createLayer(180, 320);
  const pts = buildHeartPolygon(cx, cy, scale, 44);
  layer.fillPolygon(pts, '#a855f7');

  // Bayer-dithered translucent holographic heart interior so macrophages show cleanly through it
  const { width: w, height: h, data } = layer;
  for (let y = 0; y < h; y += 1) {
    const bRow = BAYER_4X4[y & 3];
    for (let x = 0; x < w; x += 1) {
      const idx = (y * w + x) * 4;
      if (data[idx + 3] > 0) {
        if (bRow[x & 3] >= 6) {
          data[idx + 3] = 0;
        } else {
          data[idx + 3] = Math.round(115 + pulse * 35);
        }
      }
    }
  }
  gfx.composite(layer, 0, 0);

  // Crisp pulsing lavender heart outline
  for (let i = 0; i < pts.length; i += 1) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    buf.drawLine(a[0], a[1], b[0], b[1], i % 2 === 0 ? '#e9d5ff' : '#c084fc', 1, 0.72 + pulse * 0.2);
  }
}

function drawCellularRelayScene(buf, state, { showCallouts = true } = {}) {
  const { gfx, palette: p, t, beatProgress, seed } = state;
  drawSkinCrossSection(buf, state, { swelling: 0, punctureX: 84, showWound: false });

  // Translucent glowing purple heart silhouette overlaid on dermis showing permanent shape
  drawTranslucentPurpleHeartOverlay(buf, gfx, 80, 146, 30, t);

  // Background stable anchored ink-filled macrophages
  const stablePositions = [
    { x: 42, y: 132, phase: 0.2 },
    { x: 118, y: 130, phase: 1.4 },
    { x: 78, y: 166, phase: 2.3 },
  ];
  for (const pos of stablePositions) {
    const bobY = Math.sin(t * 2.1 + pos.phase) * 1.4;
    drawMacrophage(gfx, p, pos.x, pos.y + bobY, t, { inked: true, phaseOffset: pos.phase });
  }

  // Relay choreography: left cell glows orange & dies, releasing ink dots grabbed by right neighbor
  const dyingX = 60;
  const dyingY = 144;
  const newStartX = 114;
  const newEndX = 92;
  const approachFrac = easeInOut(clamp((beatProgress - 0.18) / 0.55, 0, 1));
  const newX = lerp(newStartX, newEndX, approachFrac);
  const newY = 144 + Math.sin(t * 3.5) * 1.5;

  const isGlowing = beatProgress < 0.52;
  const isBursting = beatProgress >= 0.38;
  const hasEngulfed = beatProgress >= 0.68;

  // Dying cell glows bright orange-gold then fragments
  if (isGlowing) {
    const glowR = 13 + Math.sin(t * 14) * 2;
    drawDashedRing(buf, dyingX, dyingY, glowR, '#ffd166', t * 14);
    buf.fillCircle(dyingX, dyingY, 12, '#ff8a3d', 0.22);
    drawMacrophage(gfx, p, dyingX, dyingY, t * 1.4, {
      inked: true,
      dying: beatProgress > 0.2,
      phaseOffset: 0.7,
    });
  } else {
    // Fading apoptotic fragments of old cell
    const fadeP = clamp((beatProgress - 0.52) / 0.35, 0, 1);
    if (fadeP < 0.9) {
      drawDashedRing(buf, dyingX, dyingY, 12 + fadeP * 8, '#ff8a3d', t * 10);
    }
  }

  // Released ink dots & golden lysis sparks bursting from dying cell
  if (isBursting) {
    const burstAge = clamp((beatProgress - 0.38) * 1.9, 0, 0.95);
    const lysisSparks = gfx.particleBurst({
      seed: `${seed}:lysis`,
      t: burstAge,
      originX: dyingX,
      originY: dyingY,
      count: 18,
      speed: 26,
      gravity: 0,
      life: 0.95,
      spread: Math.PI * 2,
    });
    for (const sp of lysisSparks) {
      const col = sp.id % 3 === 0 ? '#ff8a3d' : sp.id % 2 === 0 ? '#111020' : '#ffd166';
      buf.fillRect(Math.round(sp.x), Math.round(sp.y), sp.size, sp.size, col, sp.alpha);
    }

    // Ink particles streaming across into the neighboring fresh macrophage
    const relayStream = gfx.flow({
      seed: `${seed}:relay`,
      t: t * 1.2,
      points: [
        [dyingX + 2, dyingY],
        [(dyingX + newX) * 0.5, dyingY - 5],
        [newX - 3, newY],
      ],
      count: 14,
      speed: 28,
      jitter: 3,
    });
    for (const pt of relayStream) {
      const col = pt.id % 4 === 0 ? p.accent : pt.id % 2 === 0 ? '#0b0a16' : '#2c294a';
      buf.fillRect(Math.round(pt.x), Math.round(pt.y), pt.size, pt.size, col);
    }
  }

  // Neighboring macrophage grabbing the ink dots
  if (hasEngulfed) {
    drawDashedRing(buf, newX, newY, 13, p.accent, -t * 10);
  }
  drawMacrophage(gfx, p, newX, newY, t, {
    inked: hasEngulfed,
    flipX: true,
    phaseOffset: 1.9,
  });

  if (showCallouts) {
    state.ui.callout({
      label: 'CHUYỂN GIAO MỰC',
      targetX: Math.round((dyingX + newX) * 0.5),
      targetY: dyingY - 3,
      labelX: 66,
      labelY: 50,
      color: '#d896ff',
    });
    state.ui.callout({
      label: 'TẾ BÀO MỚI',
      targetX: Math.round(newX),
      targetY: Math.round(newY + 4),
      labelX: 84,
      labelY: 170,
      color: '#fbbf24',
    });
  }
}

// ---------------------------------------------------------------------------
// Episode Definition (7 scenes, ~39.0s total)
// ---------------------------------------------------------------------------

export const episode = {
  scenes: [
    // Scene 1: Top-down skin surface + glowing purple heart stencil + gloved hand & tattoo machine
    {
      id: 'surface-tattooing',
      transitionIn: 'none',
      hudTime: { icon: 'play', label: 'GIỜ 0' },
      meters: [],
      dialogue: 'MŨI KIM ĐÂM HÀNG NGHÌN LẦN MỖI PHÚT ĐỂ XĂM HÌNH.',
      ttsText: 'Mũi kim đâm hàng nghìn lần mỗi phút để xăm hình.',
      minDuration: 4.4,
      sfxCues: [
        { at: 0.14, name: 'jab' },
        { at: 0.45, name: 'spark' },
        { at: 0.76, name: 'jab' },
      ],
      draw(buf, state) {
        const { gfx, palette: p, t, beatProgress, seed } = state;

        // Full-bleed textured skin pore surface
        gfx.surface('skin_pores', { x: 0, y: 0, w: 180, h: 320 }, p, t, `${seed}:pores`);
        drawDitheredVignetteBars(gfx, p);

        // Glowing purple heart stencil with active black ink trail (starts clearly visible at t=0.4s)
        const traceFrac = clamp(0.24 + beatProgress * 0.62, 0, 0.92);
        const tip = drawGlowingHeartStencil(buf, gfx, 70, 152, 29, traceFrac, t);

        // Gloved hand & multi-part shaded tattoo machine anchored right on the active needle tip
        drawTattooMachineAndGlovedHand(buf, gfx, p, tip.x, tip.y, t);

        // Repeating crisp sparks & ink spray from vibrating needle tip
        const sparkPhase = t * 2.4;
        const sparkPeriod = 0.6;
        const sparkCycleIdx = Math.floor(sparkPhase / sparkPeriod);
        const sparkCycle = sparkPhase - sparkCycleIdx * sparkPeriod;
        const sparks = gfx.particleBurst({
          seed: `${seed}:sparks:${sparkCycleIdx}`,
          t: sparkCycle,
          originX: tip.x,
          originY: tip.y,
          count: 16,
          speed: 36,
          gravity: 48,
          life: 0.58,
          spread: Math.PI * 1.5,
          baseAngle: -Math.PI * 0.72,
        });
        for (const sp of sparks) {
          const sx = Math.round(sp.x);
          const sy = Math.round(sp.y);
          if (sp.id % 4 === 0) {
            buf.setPixel(sx, sy, '#ffffff');
            buf.blendPixel(sx - 1, sy, p.accent, sp.alpha);
            buf.blendPixel(sx + 1, sy, p.accent, sp.alpha);
            buf.blendPixel(sx, sy - 1, '#ffd166', sp.alpha);
            buf.blendPixel(sx, sy + 1, '#ffd166', sp.alpha);
          } else {
            const col = sp.id % 3 === 0 ? '#ffd166' : sp.id % 2 === 0 ? p.accent : '#141224';
            buf.fillRect(sx, sy, sp.size, sp.size, col, sp.alpha);
          }
        }

        state.ui.callout({
          label: 'KIM XĂM',
          targetX: Math.round(tip.x + 12),
          targetY: Math.round(tip.y - 12),
          labelX: 66,
          labelY: 74,
          color: p.accent,
        });
      },
    },

    // Scene 2: Kinetic zoom_dive transition into skin interior
    {
      id: 'skin-zoom-dive',
      transitionIn: 'zoom_dive',
      hudTime: { icon: 'ff', label: 'PHÓNG TO' },
      meters: [],
      dialogue: '',
      minDuration: 1.6,
      sfxCues: [
        { at: 0.05, name: 'zoom_whoosh' },
        { at: 0.68, name: 'jab' },
      ],
      draw(buf, state) {
        const { gfx, palette: p, t, sceneProgress, seed } = state;
        const cx = 82;
        const cy = 148;

        // Outer skin pores rushing outward as tunnel opens into dermis
        gfx.surface('skin_pores', { x: 0, y: 0, w: 180, h: 320 }, p, t, `${seed}:outer`);

        // Expanding Bayer-dithered impact tunnel into dark crimson dermis interior
        const tunnelR = Math.round(lerp(24, 118, easeOutCubic(sceneProgress)));
        for (let y = 0; y < 320; y += 1) {
          const dy = y - cy;
          const bRow = BAYER_4X4[y & 3];
          for (let x = 0; x < 180; x += 1) {
            const dist = Math.hypot(x - cx, dy);
            if (dist < tunnelR * 0.62) {
              buf.setPixel(x, y, dist < tunnelR * 0.34 ? p.bgDark : '#451a33');
            } else if (dist < tunnelR) {
              const frac = (dist - tunnelR * 0.62) / Math.max(1, tunnelR * 0.38);
              if (bRow[x & 3] >= frac * 16) {
                buf.setPixel(x, y, p.tones.primary.shadow);
              }
            }
          }
        }

        // Expanding dithered impact & shockwave rings
        gfx.radarPulse(cx, cy, 92, sceneProgress, p.accent);
        gfx.radarPulse(cx, cy, 68, (sceneProgress + 0.35) % 1, p.tones.danger.highlight);

        // Ink droplets rushing radially past camera
        const droplets = gfx.particleBurst({
          seed: `${seed}:dive-drops`,
          t: 0.12 + sceneProgress * 0.9,
          originX: cx,
          originY: cy,
          count: 26,
          speed: 78,
          gravity: 0,
          life: 1.2,
          spread: Math.PI * 2,
        });
        for (const d of droplets) {
          const col = d.id % 3 === 0 ? p.accent : d.id % 2 === 0 ? '#121024' : p.tones.danger.highlight;
          buf.fillRect(Math.round(d.x), Math.round(d.y), d.size, d.size, col, d.alpha);
        }
      },
    },

    // Scene 3: GIỜ 1 anatomical cross-section — needle depositing ink cloud into dermis
    {
      id: 'hour-1-cross-section',
      transitionIn: 'hard_cut',
      hudTime: { icon: 'play', label: 'GIỜ 1' },
      meters: [{ label: 'SƯNG', from: 0.05, to: 0.22, color: '#e63946' }],
      dialogue: 'MỰC XĂM ĐƯỢC BƠM SÂU XUỐNG LỚP TRUNG BÌ DƯỚI DA.',
      ttsText: 'Mực xăm được bơm sâu xuống lớp trung bì dưới da.',
      minDuration: 5.0,
      sfxCues: [
        { at: 0.12, name: 'jab' },
        { at: 0.44, name: 'jab' },
        { at: 0.74, name: 'pop' },
      ],
      draw(buf, state) {
        const { gfx, palette: p, t, beatProgress, seed } = state;
        const needleX = 84;
        const piston = Math.sin(t * 15.0);
        const tipY = Math.round(134 + piston * 14);
        const swelling = lerp(0.08, 0.25, beatProgress);

        drawSkinCrossSection(buf, state, { swelling, punctureX: needleX, showWound: true });

        // Vertical crimson micro-hemorrhage streaks left in dermis along puncture tracks
        for (const ox of [-5, 0, 4]) {
          const topS = 75;
          const botS = 122 + (ox === 0 ? 12 : 4);
          buf.drawLine(needleX + ox, topS, needleX + ox, botS, p.tones.danger.mid, 1, 0.65);
        }

        // Speckled dark ink cloud expanding in dermis
        const cloudDensity = lerp(0.55, 1.1, beatProgress);
        drawSpeckledInkCloud(buf, needleX, 148, cloudDensity, 24, 15, t, `${seed}:ink`);

        // Fresh ink dispersion particles shooting out of needle tip on downward stroke
        const sprayPhase = t * 2.4;
        const sprayPeriod = 0.62;
        const sprayCycleIdx = Math.floor(sprayPhase / sprayPeriod);
        const burstT = sprayPhase - sprayCycleIdx * sprayPeriod;
        const inkSpray = gfx.particleBurst({
          seed: `${seed}:spray:${sprayCycleIdx}`,
          t: burstT,
          originX: needleX,
          originY: Math.max(122, tipY),
          count: 14,
          speed: 28,
          gravity: 16,
          life: 0.6,
          spread: Math.PI * 1.1,
          baseAngle: Math.PI * 0.5,
        });
        for (const sp of inkSpray) {
          buf.fillRect(
            Math.round(sp.x),
            Math.round(sp.y),
            sp.size,
            sp.size,
            sp.id % 4 === 0 ? p.accent : '#100e1e',
            sp.alpha,
          );
        }

        // Pistoning silver tattoo needle cartridge & shaft (3-tone shaded + 1px dark outline)
        gfx.rasterizePath({
          drawPathFn(ctx) {
            ctx.beginPath();
            ctx.moveTo(needleX - 6, 0);
            ctx.lineTo(needleX + 6, 0);
            ctx.lineTo(needleX + 5, 52);
            ctx.lineTo(needleX - 5, 52);
            ctx.closePath();
            ctx.fill();
          },
          tone: p.tones.highlight,
          outlineHex: p.outline,
        });

        gfx.rasterizePath({
          drawPathFn(ctx) {
            ctx.beginPath();
            ctx.moveTo(needleX - 4, 51);
            ctx.lineTo(needleX + 4, 51);
            ctx.lineTo(needleX + 2, 74);
            ctx.lineTo(needleX + 1, tipY - 4);
            ctx.lineTo(needleX, tipY);
            ctx.lineTo(needleX - 1, tipY - 4);
            ctx.lineTo(needleX - 2, 74);
            ctx.closePath();
            ctx.fill();
          },
          tone: SILVER_TONE,
          outlineHex: p.outline,
        });

        // Glossy 3-tone crimson blood droplets pooling on epidermis surface
        const dropLayer = gfx.createLayer(28, 16);
        dropLayer.fillCircle(14, 10, 4, p.tones.danger.mid);
        dropLayer.fillCircle(8, 11, 2.5, p.tones.danger.mid);
        dropLayer.fillCircle(20, 11, 2.2, p.tones.danger.mid);
        dropLayer.applyThreeToneShading(p.tones.danger);
        dropLayer.applyAutoOutline(p.outline);
        dropLayer.setPixel(12, 8, '#ffffff');
        gfx.composite(dropLayer, needleX - 14, 62);

        // Micro impact camera shake during needle downstroke
        if (piston > 0.45) {
          const cam = gfx.cameraTransform({ zoom: 1.01, shakeAmp: 0.9, t, seed });
          gfx.applyCamera(cam, p.bgDark);
        }

        state.ui.callout({
          label: 'BIỂU BÌ',
          targetX: 118,
          targetY: 88,
          labelX: 102,
          labelY: 48,
          color: p.tones.skin.highlight,
        });
        state.ui.callout({
          label: 'MỰC XĂM',
          targetX: needleX - 8,
          targetY: 148,
          labelX: 14,
          labelY: 162,
          color: p.accent,
        });
      },
    },

    // Scene 4 (MULTI-BEAT): GIỜ 2 -> GIỜ 6 Immune alarm & macrophages engulfing ink
    {
      id: 'immune-response-macrophages',
      transitionIn: 'none',
      beats: [
        {
          id: 'hour-2',
          hudTime: { icon: 'play', label: 'GIỜ 2' },
          meters: [{ label: 'SƯNG', from: 0.22, to: 0.56, color: '#e63946' }],
          dialogue: 'HỆ MIỄN DỊCH PHÁT TÍN HIỆU BÁO ĐỘNG ĐẾN VẾT THƯƠNG.',
          ttsText: 'Hệ miễn dịch phát tín hiệu báo động đến vết thương.',
          minDuration: 5.2,
          sfxCues: [
            { at: 0.12, name: 'pulse' },
            { at: 0.48, name: 'alert' },
            { at: 0.8, name: 'pulse' },
          ],
        },
        {
          id: 'hour-6',
          hudTime: { icon: 'ff', label: 'GIỜ 6' },
          meters: [{ label: 'SƯNG', from: 0.56, to: 0.92, color: '#e63946' }],
          dialogue: 'ĐẠI THỰC BÀO NUỐT MỰC XĂM NHƯNG KHÔNG PHÁ HỦY ĐƯỢC.',
          ttsText: 'Đại thực bào nuốt mực xăm nhưng không phá hủy được.',
          minDuration: 5.8,
          sfxCues: [
            { at: 0.2, name: 'pop' },
            { at: 0.52, name: 'pop' },
            { at: 0.82, name: 'alert' },
          ],
        },
      ],
      draw(buf, state) {
        const { gfx, palette: p, t, beatId, beatProgress, seed } = state;
        const isHour6 = beatId === 'hour-6';
        const cx = 84;
        const cy = 146;
        const swelling = isHour6 ? lerp(0.56, 0.92, beatProgress) : lerp(0.22, 0.56, beatProgress);

        drawSkinCrossSection(buf, state, { swelling, punctureX: cx, showWound: !isHour6 });

        // Surface tiny scab plug forming by hour 6
        if (isHour6) {
          const plug = gfx.createLayer(18, 10);
          plug.fillRect(4, 3, 10, 4, SCAB_TONE.mid);
          plug.applyThreeToneShading(SCAB_TONE);
          plug.applyAutoOutline(p.outline);
          gfx.composite(plug, cx - 9, 66);
        }

        // Speckled ink cloud (shrinks modestly as macrophages engulf outer pigment in hour 6)
        const inkDensity = isHour6 ? lerp(0.95, 0.52, beatProgress) : 1.0;
        drawSpeckledInkCloud(buf, cx, cy, inkDensity, isHour6 ? 19 : 23, isHour6 ? 12 : 14, t, `${seed}:ink`);

        if (!isHour6) {
          // Beat 1 (GIỜ 2): Radar alarm rings radiating outward from ink cloud
          gfx.radarPulse(cx, cy, 58, (t * 0.85) % 1, p.tones.danger.highlight);
          gfx.radarPulse(cx, cy, 58, (t * 0.85 + 0.5) % 1, '#ffd166');

          // Immune chemotaxis particles streaming out of lower blood vessels toward ink cloud
          const leftFlow = gfx.flow({
            seed: `${seed}:immune-L`,
            t,
            points: [
              [14, 192],
              [48, 191],
              [62, 174],
              [76, 154],
            ],
            count: 14,
            speed: 30,
            jitter: 2.2,
          });
          const rightFlow = gfx.flow({
            seed: `${seed}:immune-R`,
            t,
            points: [
              [164, 208],
              [122, 206],
              [106, 178],
              [92, 154],
            ],
            count: 14,
            speed: 28,
            jitter: 2.2,
          });
          for (const pt of [...leftFlow, ...rightFlow]) {
            const col = pt.id % 3 === 0 ? '#ffffff' : pt.id % 2 === 0 ? '#fde68a' : p.accent;
            buf.fillRect(Math.round(pt.x), Math.round(pt.y), pt.size, pt.size, col);
          }

          // 5 golden-orange multi-frame macrophages converging on ink cloud
          const approach = easeInOut(beatProgress);
          const squad = [
            { sx: 18, sy: 132, ex: 54, ey: 138, flip: false, ph: 0.1 },
            { sx: 148, sy: 130, ex: 114, ey: 138, flip: true, ph: 0.9 },
            { sx: 28, sy: 174, ex: 60, ey: 162, flip: false, ph: 1.7 },
            { sx: 140, sy: 176, ex: 108, ey: 162, flip: true, ph: 2.4 },
            { sx: 84, sy: 180, ex: 84, ey: 168, flip: false, ph: 3.1 },
          ];
          for (const m of squad) {
            const mx = lerp(m.sx, m.ex, approach);
            const my = lerp(m.sy, m.ey, approach) + Math.sin(t * 3.8 + m.ph) * 1.8;
            drawMacrophage(gfx, p, mx, my, t, { inked: false, flipX: m.flip, phaseOffset: m.ph });
          }

          state.ui.callout({
            label: 'TÍN HIỆU VIÊM',
            targetX: cx + 26,
            targetY: cy - 34,
            labelX: 84,
            labelY: 48,
            color: p.tones.danger.highlight,
          });
          state.ui.callout({
            label: 'ĐẠI THỰC BÀO',
            targetX: Math.round(lerp(18, 54, approach)),
            targetY: Math.round(lerp(132, 138, approach)),
            labelX: 12,
            labelY: 164,
            color: '#fbbf24',
          });
        } else {
          // Beat 2 (GIỜ 6): Macrophages surround & engulf ink, turning speckled amber-brown with dashed rings
          const engulf = easeInOut(beatProgress);
          const ringCells = [
            { x: lerp(54, 62, engulf), y: lerp(138, 139, engulf), flip: false, ph: 0.2, turnAt: 0.15 },
            { x: lerp(114, 106, engulf), y: lerp(138, 140, engulf), flip: true, ph: 1.0, turnAt: 0.25 },
            { x: lerp(60, 68, engulf), y: lerp(162, 158, engulf), flip: false, ph: 1.8, turnAt: 0.35 },
            { x: lerp(108, 100, engulf), y: lerp(162, 158, engulf), flip: true, ph: 2.6, turnAt: 0.45 },
            { x: 84, y: lerp(168, 162, engulf), flip: false, ph: 3.3, turnAt: 0.55 },
          ];

          // Ink particles being pulled into macrophage vacuoles
          for (let i = 0; i < ringCells.length; i += 1) {
            const c = ringCells[i];
            const pull = gfx.flow({
              seed: `${seed}:pull-${i}`,
              t: t * 1.3,
              points: [
                [cx, cy],
                [c.x, c.y],
              ],
              count: 5,
              speed: 22,
              jitter: 1.6,
            });
            for (const pt of pull) {
              buf.fillRect(Math.round(pt.x), Math.round(pt.y), pt.size, pt.size, '#100e1e');
            }
          }

          for (const c of ringCells) {
            const bob = Math.sin(t * 3.2 + c.ph) * 1.4;
            const isInked = beatProgress >= c.turnAt;
            if (isInked) {
              drawDashedRing(buf, c.x, c.y + bob, 12, '#f5c26b', t * 8 + c.ph * 4);
            }
            drawMacrophage(gfx, p, c.x, c.y + bob, t, {
              inked: isInked,
              flipX: c.flip,
              phaseOffset: c.ph,
            });
          }

          state.ui.callout({
            label: 'ĐẠI THỰC BÀO',
            targetX: Math.round(ringCells[1].x),
            targetY: Math.round(ringCells[1].y),
            labelX: 82,
            labelY: 48,
            color: '#fbbf24',
          });
          state.ui.callout({
            label: 'MỰC XĂM',
            targetX: cx,
            targetY: cy,
            labelX: 14,
            labelY: 168,
            color: p.accent,
          });
        }
      },
    },

    // Scene 5 (MULTI-BEAT): NGÀY 1 (top-down healing tattoo) -> NGÀY 7 (cross-section peeling scab flakes)
    {
      id: 'healing-scab-shed',
      transitionIn: 'hard_cut',
      beats: [
        {
          id: 'day-1',
          hudTime: { icon: 'play', label: 'NGÀY 1' },
          meters: [{ label: 'SƯNG', from: 0.6, to: 0.25, color: '#e63946' }],
          dialogue: 'MẶT DA DẦN DỊU LẠI VÀ HÌNH XĂM HIỆN RÕ NÉT HƠN.',
          ttsText: 'Mặt da dần dịu lại và hình xăm hiện rõ nét hơn.',
          minDuration: 4.2,
          sfxCues: [{ at: 0.28, name: 'ding' }],
        },
        {
          id: 'day-7',
          hudTime: { icon: 'ff', label: 'NGÀY 7' },
          meters: [{ label: 'SƯNG', from: 0.25, to: 0.05, color: '#6cc7bc' }],
          dialogue: 'LỚP DA NGOÀI BONG VẢY, MỰC VẪN NẰM CHẶT Ở TRUNG BÌ.',
          ttsText: 'Lớp da ngoài bong vảy, mực vẫn nằm chặt ở trung bì.',
          minDuration: 5.4,
          sfxCues: [
            { at: 0.2, name: 'crack' },
            { at: 0.58, name: 'crack' },
          ],
        },
      ],
      draw(buf, state) {
        const { gfx, palette: p, t, beatId, beatProgress, seed } = state;

        if (beatId === 'day-1') {
          // Top-down finished black heart tattoo on skin_pores with fading pink inflammation halo
          gfx.surface('skin_pores', { x: 0, y: 0, w: 180, h: 320 }, p, t, `${seed}:pores-heal`);
          drawDitheredVignetteBars(gfx, p);

          const inflammation = lerp(0.85, 0.28, beatProgress);
          drawFinishedBlackHeartTattoo(buf, gfx, p, 80, 148, 34, inflammation, t);

          // Gentle healing sparkle motes rising around the tattoo
          const healMotes = gfx.flakes({
            seed: `${seed}:heal-sparks`,
            t,
            bounds: { x: 24, y: 86, w: 112, h: 116 },
            count: 16,
            vy: -10,
            driftAmp: 4,
          });
          for (const m of healMotes) {
            buf.fillRect(Math.round(m.x), Math.round(m.y), m.size, m.size, p.accent, m.alpha * 0.75);
          }

          state.ui.callout({
            label: 'HÌNH XĂM',
            targetX: 98,
            targetY: 136,
            labelX: 96,
            labelY: 84,
            color: p.accent,
          });
        } else {
          // Beat 2 (NGÀY 7): Cross-section with peeling epidermal scab flakes lifting away
          const swelling = lerp(0.18, 0.03, beatProgress);
          drawSkinCrossSection(buf, state, { swelling, punctureX: 84, showWound: false });

          // Anchored ink-filled macrophages peacefully holding pigment inside dermis
          const anchored = [
            { x: 56, y: 142, flip: false, ph: 0.4 },
            { x: 84, y: 136, flip: true, ph: 1.2 },
            { x: 110, y: 144, flip: true, ph: 2.0 },
            { x: 70, y: 160, flip: false, ph: 2.8 },
            { x: 98, y: 160, flip: true, ph: 3.5 },
          ];
          for (const c of anchored) {
            const bob = Math.sin(t * 2.0 + c.ph) * 1.1;
            drawMacrophage(gfx, p, c.x, c.y + bob, t, {
              inked: true,
              flipX: c.flip,
              phaseOffset: c.ph,
            });
          }

          // Peeling scab crust strip lifting off the epidermis surface
          for (let i = 0; i < 8; i += 1) {
            const sx = 34 + i * 14;
            const lift = Math.round(
              clamp((beatProgress * 1.4 - i * 0.06) * 8, 0, 10) + Math.sin(t * 4 + i) * 1.2,
            );
            const sprite = SCAB_CHIP_SPRITES[i % SCAB_CHIP_SPRITES.length];
            gfx.sprite(
              sprite,
              { H: SCAB_TONE.highlight, M: SCAB_TONE.mid, S: SCAB_TONE.shadow },
              sx,
              72 - lift,
              { scale: 1, outlineHex: p.outline },
            );
          }

          // Drifting peeled epidermal scab flakes lifting away into air (floatingFlakes, clear of top-left HUD)
          const flakes = gfx.flakes({
            seed: `${seed}:scabs`,
            t,
            bounds: { x: 24, y: 26, w: 128, h: 48 },
            count: 20,
            vy: -14,
            driftAmp: 5,
          });
          for (const fl of flakes) {
            const fx = Math.round(fl.x);
            const fy = Math.round(fl.y);
            if (fx < 82 && fy < 66) continue;
            const chip = SCAB_CHIP_SPRITES[fl.id % SCAB_CHIP_SPRITES.length];
            gfx.sprite(
              chip,
              { H: SCAB_TONE.highlight, M: SCAB_TONE.mid, S: SCAB_TONE.shadow },
              fx,
              fy,
              { scale: 1, outlineHex: p.outline },
            );
          }

          state.ui.callout({
            label: 'BONG VẢY',
            targetX: 100,
            targetY: 60,
            labelX: 98,
            labelY: 42,
            color: p.tones.skin.highlight,
          });
          state.ui.callout({
            label: 'ĐẠI THỰC BÀO',
            targetX: 84,
            targetY: 138,
            labelX: 12,
            labelY: 168,
            color: '#fbbf24',
          });
        }
      },
    },

    // Scene 6: NHIỀU NĂM SAU — Cellular relay + translucent purple heart silhouette
    {
      id: 'years-later-relay',
      transitionIn: 'hard_cut',
      hudTime: { icon: 'clock', label: 'NHIỀU NĂM SAU' },
      meters: [],
      dialogue: 'TẾ BÀO CŨ CHẾT ĐI, TẾ BÀO MỚI LẠI NUỐT LẤY HẠT MỰC.',
      ttsText: 'Tế bào cũ chết đi, tế bào mới lại nuốt lấy hạt mực.',
      minDuration: 5.8,
      sfxCues: [
        { at: 0.34, name: 'crack' },
        { at: 0.62, name: 'pop' },
        { at: 0.86, name: 'ding' },
      ],
      draw(buf, state) {
        drawCellularRelayScene(buf, state);
      },
    },

    // Scene 7: TUA LẠI — Seamless VHS/CRT glitch rewind converging byte-identically to frame 0
    {
      id: 'rewind-loop',
      transitionIn: 'glitch_rewind',
      hudTime: { icon: 'rewind', label: 'TUA LẠI' },
      meters: [],
      dialogue: '',
      minDuration: 1.6,
      sfxCues: [{ at: 0.1, name: 'glitch_rewind' }],
      draw(buf, state) {
        drawCellularRelayScene(buf, { ...state, beatProgress: 0.92 }, { showCallouts: false });
      },
    },
  ],
};
