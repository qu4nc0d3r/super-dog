/**
 * Episode (Vietnamese): "Vì sao rắm khi tắm nước nóng thối gấp đôi?"
 * 7 scenes (including 2 multi-beat scenes, zoom_dive into nasal mucosa, and glitch_rewind seamless loop).
 * Pure stateless seek(t) PixelBuffer(180x320) art — zero Math.random(), zero cross-frame state.
 */

import { clamp, easeInOut, easeOutCubic, lerp } from '../../engine/core/easing.mjs';
import { seededValue } from '../../engine/core/random.mjs';
import { BAYER_4X4 } from '../../engine/gfx/pixel-buffer.mjs';

// ---------------------------------------------------------------------------
// Shared Material Ramps (harmonized with chemistry_heat palette)
// ---------------------------------------------------------------------------

const CHROME_TONE = Object.freeze({
  shadow: '#4a5f7a',
  mid: '#9eb6cf',
  highlight: '#eef6ff',
});

const SULFUR_TONE = Object.freeze({
  shadow: '#3b6622',
  mid: '#84cc3b',
  highlight: '#e5ff7a',
});

const STEAM_TONE = Object.freeze({
  shadow: '#547394',
  mid: '#9bc4e2',
  highlight: '#e6f5ff',
});

const DENIM_TONE = Object.freeze({
  shadow: '#243a63',
  mid: '#446ca6',
  highlight: '#82b0e8',
});

const SKIN_WARM_TONE = Object.freeze({
  shadow: '#9c5c43',
  mid: '#d99373',
  highlight: '#f7cbb0',
});

const HAIR_TONE = Object.freeze({
  shadow: '#1a1224',
  mid: '#342647',
  highlight: '#5e487a',
});

const MUCUS_TONE = Object.freeze({
  shadow: '#1c6d75',
  mid: '#3ec7c0',
  highlight: '#b8fff6',
});

const NEURON_TONE = Object.freeze({
  shadow: '#9e5316',
  mid: '#f09d35',
  highlight: '#fff099',
});

function makeNasalTissuePalette(p) {
  return {
    ...p,
    bg: '#471b2d',
    bgDark: '#260e1a',
    tones: {
      ...p.tones,
      primary: { shadow: '#73243f', mid: '#b5435e', highlight: '#eb7a8d' },
      skin: { shadow: '#9c4e46', mid: '#cf7c6b', highlight: '#f2b29d' },
    },
  };
}

// ---------------------------------------------------------------------------
// Multi-Frame 16-Bit Pixel Sprites
// ---------------------------------------------------------------------------

// Animated H2S sulfur gas molecule (11x11, 2-frame wiggle)
const H2S_FRAMES = [
  [
    '....HHH....',
    '..HHMMMHH..',
    '.HMGMMMMMH.',
    '.HMMMMMMSS.',
    'HMMMMMMSSSH',
    'HMMMMMMSSSH',
    '.HMMMMSSSS.',
    '.SMMMSSSSS.',
    '..SSSSSSS..',
    '....SSS....',
    '...........',
  ],
  [
    '...HHHHH...',
    '..HMGMMMH..',
    '.HMMMMMMMH.',
    'HMMMMMMSSSH',
    'HMMMMMMSSSH',
    '.HMMMMSSSH.',
    '.HMMSSSSSS.',
    '..SSSSSSS..',
    '...SSSSS...',
    '...........',
    '...........',
  ],
];

const H2S_MAP = Object.freeze({
  G: '#f7ffbd',
  H: '#d4f55d',
  M: '#7cc736',
  S: '#396b21',
});

// Water vapor droplet sprite (7x9)
const WATER_DROP_FRAMES = [
  [
    '...H...',
    '..HHH..',
    '.HHGMH.',
    '.HMMMM.',
    'HMMMMSS',
    'HMMMSSS',
    '.MMSSS.',
    '..SSS..',
    '.......',
  ],
  [
    '...H...',
    '..HMH..',
    '.HHGMH.',
    '.HMMMM.',
    'HMMMMSS',
    'HMMMSSS',
    '.MMSSS.',
    '..SSS..',
    '.......',
  ],
];

const WATER_DROP_MAP = Object.freeze({
  G: '#ffffff',
  H: '#c4f1ff',
  M: '#5ec3e6',
  S: '#2d6c9e',
});

// Shocked sweat drop / stink spark icon (5x7)
const SWEAT_SPRITE = [
  '..H..',
  '.HGH.',
  '.HMM.',
  'HMMSS',
  'MMSSS',
  '.SSS.',
];

// 4 miniature 16-bit factor icons for Scene 6 medallions (11x11)
const ICON_CLOTH_X = [
  '.RR.....RR.',
  '..RRMMMRR..',
  '..HMRRRMM..',
  '.HMMM.RMMH.',
  '.HMSS.SRMH.',
  '.HMS...SRH.',
  '..RR...RR..',
  '.RR.....RR.',
];

const ICON_FLAME = [
  '.....H.....',
  '....HHH....',
  '...HHMHH...',
  '..HHMGMHH..',
  '.HMMGGGMMH.',
  '.HMMMGGMMH.',
  '.SMMMMMMMS.',
  '..SMMMMMS..',
  '...SSSSS...',
];

const ICON_BOX = [
  '.HHHHHHHHH.',
  'HMMMMMMMMMH',
  'HMSSSSSSSMH',
  'HMS..G..SMH',
  'HMS.GGG.SMH',
  'HMS..G..SMH',
  'HMSSSSSSSMH',
  'SSSSSSSSSSS',
];

const ICON_HUMID = [
  '....H......',
  '...HHH..H..',
  '..HHGM.HHH.',
  '..HMMMHGMH.',
  '.HMMMMMMMMS',
  '.HMMSSMMSS.',
  '..SSSS.SS..',
];

// Crisp pixel "X2" badge sprite (17x11)
const X2_BADGE_SPRITE = [
  'HH...HH...HHHHHH.',
  'HH...HH..HHMMMMHH',
  '.HH.HH...HH....HH',
  '..HHH.........HH.',
  '...H.........HH..',
  '..HHH.......HH...',
  '.HH.HH.....HH....',
  'MM...MM...HH.....',
  'SS...SS..HHHHHHHH',
  'SS...SS..SSSSSSSS',
];

// ---------------------------------------------------------------------------
// Shared Backdrop & Environmental Helpers
// ---------------------------------------------------------------------------

function drawDitheredVignetteBars(gfx, p) {
  gfx.ditherFill(0, 0, 180, 18, null, '#110c16e0', 0.9);
  gfx.ditherFill(0, 18, 180, 14, null, '#170f1dcc', 0.65);
  gfx.ditherFill(0, 32, 180, 16, null, '#1e1624aa', 0.36);

  gfx.ditherFill(0, 250, 180, 16, null, '#1e1624aa', 0.28);
  gfx.ditherFill(0, 266, 180, 18, null, '#170f1dcc', 0.56);
  gfx.ditherFill(0, 284, 180, 36, null, '#110c16e6', 0.88);
}

/**
 * Rich 16-bit tiled bathroom wall with Bayer-dithered warm steam gradient,
 * bevelled ceramic tiles, specular glaze gleams, and sliding condensation streaks.
 */
function drawSteamyBathroomTiles(buf, gfx, p, t, seed, steamIntensity = 0.55) {
  // Base warm-to-cool tiled bathroom gradient
  gfx.ditherFill(0, 0, 180, 88, '#172338', '#223654', 0.5);
  gfx.ditherFill(0, 88, 180, 96, '#223654', '#2c4669', 0.52);
  gfx.ditherFill(0, 184, 180, 72, '#2c4669', '#202d45', 0.5);
  gfx.ditherFill(0, 256, 180, 64, '#202d45', p.bgDark, 0.72);

  // Ceramic tile grid (18x18 tiles with top-left glaze highlight & dark grout lines)
  const tileSize = 18;
  for (let ty = 0; ty < 320; ty += tileSize) {
    // Horizontal grout line + bright bevel right below it
    buf.drawLine(0, ty, 179, ty, '#121b2b', 1, 0.85);
    buf.drawLine(0, ty + 1, 179, ty + 1, '#4c6e99', 1, 0.36);
    const rowOffset = ((ty / tileSize) % 2) * 9;
    for (let tx = rowOffset; tx < 180; tx += tileSize) {
      buf.drawLine(tx, ty, tx, Math.min(319, ty + tileSize - 1), '#121b2b', 1, 0.8);
      buf.drawLine(tx + 1, ty + 1, tx + 1, Math.min(319, ty + tileSize - 2), '#4c6e99', 1, 0.28);

      // Subtle diagonal ceramic specular sparkle on alternating tiles
      const hVal = seededValue(seed, tx * 13 + ty * 7);
      if (hVal > 0.58) {
        buf.blendPixel(tx + 3, ty + 3, '#8ab7e8', 0.32);
        buf.blendPixel(tx + 4, ty + 3, '#c8e4ff', 0.28);
        buf.blendPixel(tx + 3, ty + 4, '#8ab7e8', 0.25);
      }
      // Occasional tile tint variation via Bayer dither
      if (hVal < 0.26) {
        gfx.ditherFill(tx + 1, ty + 1, tileSize - 2, tileSize - 2, null, '#15223688', 0.35);
      }
    }
  }

  // Sliding condensation droplets on bathroom tiles
  const drops = gfx.flakes({
    seed: `${seed}:wall-drops`,
    t,
    bounds: { x: 8, y: 40, w: 164, h: 200 },
    count: 22,
    vy: 10,
    driftAmp: 0.4,
  });
  for (const d of drops) {
    const dx = Math.round(d.x);
    const dy = Math.round(d.y);
    buf.blendPixel(dx, dy - 1, '#8ab7e8', 0.32);
    buf.blendPixel(dx, dy, '#d4eeff', 0.65);
    buf.blendPixel(dx, dy + 1, '#121b2b', 0.45);
  }

  // Warm Bayer-dithered upper steam haze rolling across bathroom
  if (steamIntensity > 0.05) {
    for (let y = 32; y < 228; y += 1) {
      const bRow = BAYER_4X4[y & 3];
      const wave = Math.sin(y * 0.06 + t * 1.4) * 0.5 + 0.5;
      for (let x = 0; x < 180; x += 1) {
        const plume = Math.sin(x * 0.05 - t * 1.2 + y * 0.03) * 0.5 + 0.5;
        const density = steamIntensity * 0.24 * wave * plume;
        if (bRow[x & 3] < density * 16) {
          buf.blendPixel(x, y, '#d8ecff', 0.24);
        }
      }
    }
  }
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

function drawShowerheadAndHotSpray(buf, gfx, p, headX, headY, t, seed) {
  // Wall pipe extending from right edge to showerhead
  gfx.rasterizePath({
    drawPathFn(ctx) {
      ctx.beginPath();
      ctx.moveTo(headX + 2, headY - 12);
      ctx.lineTo(180, headY - 12);
      ctx.lineTo(180, headY - 6);
      ctx.lineTo(headX + 8, headY - 6);
      ctx.lineTo(headX + 4, headY - 1);
      ctx.lineTo(headX - 2, headY - 3);
      ctx.closePath();
      ctx.fill();
    },
    tone: CHROME_TONE,
    outlineHex: p.outline,
  });

  // 3-tone metallic showerhead bell angled down-left
  gfx.rasterizePath({
    drawPathFn(ctx) {
      ctx.beginPath();
      ctx.moveTo(headX - 10, headY - 4);
      ctx.lineTo(headX + 6, headY - 8);
      ctx.lineTo(headX + 12, headY + 4);
      ctx.lineTo(headX - 12, headY + 10);
      ctx.closePath();
      ctx.fill();
    },
    tone: CHROME_TONE,
    outlineHex: p.outline,
  });

  // Specular highlight glint on chrome head
  buf.fillRect(headX - 4, headY - 3, 4, 1, '#ffffff');
  buf.setPixel(headX + 1, headY - 2, '#eef6ff');

  // Hot water streams spraying down-left with warm steam glow
  const nozzles = [-8, -3, 2, 7];
  for (let i = 0; i < nozzles.length; i += 1) {
    const sx = headX + nozzles[i];
    const sy = headY + 8 - i * 1.2;
    const ex = sx - 44 - i * 5;
    const ey = sy + 114;
    const drops = gfx.flow({
      seed: `${seed}:spray-${i}`,
      t: t * 1.6,
      points: [
        [sx, sy],
        [(sx + ex) * 0.5, (sy + ey) * 0.5],
        [ex, ey],
      ],
      count: 10,
      speed: 85,
      jitter: 1.5,
    });
    for (const d of drops) {
      const px = Math.round(d.x);
      const py = Math.round(d.y);
      buf.drawLine(px, py, px - 2, py + 4, '#9ee6ff', 1, 0.72);
      buf.blendPixel(px, py, '#ffffff', 0.85);
    }
  }
}

function drawSulfurCloudPuff(gfx, p, cx, cy, radius, t, phase = 0) {
  const pulse = Math.sin(t * 4.5 + phase) * 1.5;
  const layer = gfx.createLayer(Math.ceil(radius * 3.2), Math.ceil(radius * 2.8));
  const lx = Math.floor(layer.width / 2);
  const ly = Math.floor(layer.height / 2);
  layer.fillCircle(lx, ly, radius + pulse * 0.4, SULFUR_TONE.mid);
  layer.fillCircle(lx - radius * 0.65, ly + 2, radius * 0.72, SULFUR_TONE.mid);
  layer.fillCircle(lx + radius * 0.65, ly + 1, radius * 0.75, SULFUR_TONE.mid);
  layer.fillCircle(lx - radius * 0.25, ly - radius * 0.45, radius * 0.62, SULFUR_TONE.mid);
  layer.fillCircle(lx + radius * 0.3, ly - radius * 0.35, radius * 0.55, SULFUR_TONE.mid);
  layer.applyThreeToneShading(SULFUR_TONE);
  layer.applyAutoOutline(p.outline);

  // Subtle internal Bayer dither pockets so cloud looks gaseous & 16-bit
  for (let y = 0; y < layer.height; y += 1) {
    for (let x = 0; x < layer.width; x += 1) {
      if (((x + y) & 3) === 0 && (x & 1) === 0) {
        const idx = (y * layer.width + x) * 4;
        if (layer.data[idx + 3] > 200 && layer.data[idx] > 80) {
          layer.blendPixel(x, y, '#e5ff7a', 0.25);
        }
      }
    }
  }
  gfx.composite(layer, Math.round(cx - lx), Math.round(cy - ly));
}

function drawStinkLines(buf, cx, cy, height, t, phase = 0) {
  for (let i = 0; i < height; i += 1) {
    const wave = Math.round(Math.sin(i * 0.38 - t * 6.5 + phase) * 2.2);
    const px = Math.round(cx + wave);
    const py = Math.round(cy - i);
    buf.blendPixel(px - 1, py, '#170f1d', 0.55);
    buf.setPixel(px, py, i % 4 === 0 ? '#e5ff7a' : '#84cc3b');
  }
}

function drawShowerCharacter(buf, gfx, p, cx, cy, t, shocked = 1) {
  const bob = Math.round(Math.sin(t * 3.2) * 1.2);
  const y = cy + bob;

  // Shoulders, upper torso & subtle arm separation (3-tone warm skin + 1px dark outline)
  gfx.rasterizePath({
    drawPathFn(ctx) {
      ctx.beginPath();
      ctx.moveTo(cx - 24, y + 66);
      ctx.lineTo(cx - 22, y + 28);
      ctx.quadraticCurveTo(cx - 20, y + 15, cx - 8, y + 13);
      ctx.lineTo(cx + 8, y + 13);
      ctx.quadraticCurveTo(cx + 20, y + 15, cx + 22, y + 28);
      ctx.lineTo(cx + 24, y + 66);
      ctx.closePath();
      ctx.fill();
    },
    tone: SKIN_WARM_TONE,
    outlineHex: p.outline,
  });

  // Subtle collarbone, arm creases & wet water glint droplets on shoulders so torso has 16-bit detail
  buf.drawLine(cx - 11, y + 22, cx - 3, y + 24, SKIN_WARM_TONE.shadow, 1);
  buf.drawLine(cx + 3, y + 24, cx + 11, y + 22, SKIN_WARM_TONE.shadow, 1);
  buf.drawLine(cx - 14, y + 32, cx - 15, y + 54, SKIN_WARM_TONE.shadow, 1);
  buf.drawLine(cx + 14, y + 32, cx + 15, y + 54, SKIN_WARM_TONE.shadow, 1);
  buf.setPixel(cx - 12, y + 19, '#e6f5ff');
  buf.setPixel(cx + 11, y + 20, '#e6f5ff');
  buf.setPixel(cx - 6, y + 30, '#c4f1ff');
  buf.setPixel(cx + 7, y + 34, '#c4f1ff');

  // Neck
  const neck = gfx.createLayer(16, 14);
  neck.fillRect(4, 2, 8, 10, SKIN_WARM_TONE.mid);
  neck.applyThreeToneShading(SKIN_WARM_TONE);
  neck.applyAutoOutline(p.outline);
  gfx.composite(neck, cx - 8, y + 5);

  // Ears
  const ears = gfx.createLayer(36, 12);
  ears.fillCircle(4, 6, 3, SKIN_WARM_TONE.mid);
  ears.fillCircle(32, 6, 3, SKIN_WARM_TONE.mid);
  ears.applyThreeToneShading(SKIN_WARM_TONE);
  ears.applyAutoOutline(p.outline);
  gfx.composite(ears, cx - 18, y - 10);

  // Head oval (3-tone skin + outline)
  const head = gfx.createLayer(36, 38);
  head.fillCircle(18, 19, 14, SKIN_WARM_TONE.mid);
  head.fillCircle(18, 22, 12, SKIN_WARM_TONE.mid);
  head.applyThreeToneShading(SKIN_WARM_TONE);
  head.applyAutoOutline(p.outline);
  gfx.composite(head, cx - 18, y - 24);

  // Wet spiky 16-bit hair cap on top of head
  gfx.rasterizePath({
    drawPathFn(ctx) {
      ctx.beginPath();
      ctx.moveTo(cx - 15, y - 8);
      ctx.quadraticCurveTo(cx - 16, y - 24, cx - 2, y - 25);
      ctx.quadraticCurveTo(cx + 14, y - 24, cx + 15, y - 7);
      ctx.lineTo(cx + 10, y - 12);
      ctx.lineTo(cx + 4, y - 10);
      ctx.lineTo(cx - 2, y - 13);
      ctx.lineTo(cx - 8, y - 9);
      ctx.closePath();
      ctx.fill();
    },
    tone: HAIR_TONE,
    outlineHex: p.outline,
  });

  // Facial expression: shocked wide eyes, furrowed brows, pinched nose / gasping mouth
  // Left & right eyes
  buf.fillRect(cx - 9, y - 7, 5, 5, '#ffffff');
  buf.fillRect(cx + 4, y - 7, 5, 5, '#ffffff');
  buf.setPixel(cx - 7, y - 5, p.outline);
  buf.setPixel(cx - 6, y - 5, p.outline);
  buf.setPixel(cx + 6, y - 5, p.outline);
  buf.setPixel(cx + 7, y - 5, p.outline);
  // Dark eyebrows raised in shock
  buf.drawLine(cx - 10, y - 10, cx - 5, y - 9, p.outline, 1);
  buf.drawLine(cx + 5, y - 9, cx + 10, y - 10, p.outline, 1);

  // Cheek blush / green nauseous tint when odor hits
  if (shocked > 0.35) {
    buf.fillRect(cx - 11, y - 1, 4, 2, '#9fd959', 0.65);
    buf.fillRect(cx + 7, y - 1, 4, 2, '#9fd959', 0.65);
  }

  // Open shocked mouth + nose
  buf.setPixel(cx, y - 2, SKIN_WARM_TONE.shadow);
  buf.fillRect(cx - 3, y + 1, 6, 4, p.outline);
  buf.fillRect(cx - 2, y + 2, 4, 2, '#cf2b3e');

  // Raised hand pinching nose when odor peaks
  if (shocked > 0.45) {
    gfx.rasterizePath({
      drawPathFn(ctx) {
        ctx.beginPath();
        ctx.moveTo(cx + 16, y + 26);
        ctx.lineTo(cx + 4, y + 4);
        ctx.lineTo(cx + 9, y - 3);
        ctx.lineTo(cx + 22, y + 18);
        ctx.closePath();
        ctx.fill();
      },
      tone: SKIN_WARM_TONE,
      outlineHex: p.outline,
    });
  }

  // Animated anime-style pixel sweat drop on temple
  const dropY = y - 14 + Math.round((t * 10) % 6);
  gfx.sprite(
    SWEAT_SPRITE,
    { G: '#ffffff', H: '#c4f1ff', M: '#5ec3e6', S: '#2d6c9e' },
    cx - 17,
    dropY,
    { scale: 1, outlineHex: p.outline },
  );
}

function drawH2SMolecule(gfx, p, x, y, t, phase = 0, scale = 1) {
  const frame = gfx.selectSpriteFrame(H2S_FRAMES, t + phase, 5);
  gfx.sprite(frame, H2S_MAP, Math.round(x - 5 * scale), Math.round(y - 5 * scale), {
    scale,
    outlineHex: p.outline,
  });
}

function drawWaterDroplet(gfx, p, x, y, t, phase = 0) {
  const frame = gfx.selectSpriteFrame(WATER_DROP_FRAMES, t + phase, 4);
  gfx.sprite(frame, WATER_DROP_MAP, Math.round(x - 3), Math.round(y - 4), {
    scale: 1,
    outlineHex: p.outline,
  });
}

// ---------------------------------------------------------------------------
// Scene 6 Shared Finale (reused cleanly by Scene 7 glitch_rewind)
// ---------------------------------------------------------------------------

function drawComboFinale(buf, state, { showCallouts = true } = {}) {
  const { gfx, palette: p, t, beatProgress, seed } = state;

  drawSteamyBathroomTiles(buf, gfx, p, t, `${seed}:finale-tiles`, 0.7);
  drawDitheredVignetteBars(gfx, p);

  const cx = 82;
  const cy = 144;

  // Radial warm-danger Bayer-dithered aura behind central badge
  const auraR = Math.round(48 + Math.sin(t * 5) * 4);
  for (let y = cy - auraR; y <= cy + auraR; y += 1) {
    if (y < 36 || y > 246) continue;
    const bRow = BAYER_4X4[y & 3];
    for (let x = cx - auraR; x <= cx + auraR; x += 1) {
      if (x < 8 || x > 156) continue;
      const d = Math.hypot(x - cx, y - cy) / auraR;
      if (d < 1) {
        const w = (1 - d) * 0.62;
        if (bRow[x & 3] < w * 16) {
          buf.blendPixel(x, y, d < 0.55 ? '#84cc3b' : '#cf2b3e', 0.42);
        }
      }
    }
  }

  // Expanding danger radar pulses from center
  gfx.radarPulse(cx, cy, 62, (t * 0.8) % 1, '#e5ff7a');
  gfx.radarPulse(cx, cy, 62, (t * 0.8 + 0.5) % 1, p.tones.danger.highlight);

  // 4 Factor Medallions orbiting at corners inside Safe Zone
  const factors = [
    { x: 36, y: 102, icon: ICON_CLOTH_X, tone: DENIM_TONE, col: '#82b0e8', ph: 0.0 },
    { x: 128, y: 102, icon: ICON_FLAME, tone: p.tones.primary, col: '#f79f4a', ph: 1.4 },
    { x: 36, y: 186, icon: ICON_BOX, tone: p.tones.danger, col: '#ff7066', ph: 2.8 },
    { x: 128, y: 186, icon: ICON_HUMID, tone: p.tones.highlight, col: '#9eedd5', ph: 4.2 },
  ];

  // Energy streams flowing from all 4 medallions into central odor core
  for (let i = 0; i < factors.length; i += 1) {
    const f = factors[i];
    const stream = gfx.flow({
      seed: `${seed}:combo-flow-${i}`,
      t: t * 1.4,
      points: [
        [f.x, f.y],
        [(f.x + cx) * 0.5, (f.y + cy) * 0.5],
        [cx, cy],
      ],
      count: 8,
      speed: 34,
      jitter: 2,
    });
    for (const pt of stream) {
      buf.fillRect(Math.round(pt.x), Math.round(pt.y), pt.size, pt.size, f.col);
    }
  }

  // Draw each 3-tone shaded medallion + crisp 16-bit icon
  for (const f of factors) {
    const bobY = Math.round(Math.sin(t * 3.4 + f.ph) * 2);
    const med = gfx.createLayer(32, 32);
    med.fillCircle(16, 16, 12, f.tone.mid);
    med.applyThreeToneShading(f.tone);
    med.applyAutoOutline(p.outline);
    med.fillCircle(16, 16, 9, p.hudBg);
    gfx.composite(med, f.x - 16, f.y + bobY - 16);

    gfx.sprite(
      f.icon,
      {
        H: '#ffffff',
        G: '#fff3a1',
        M: f.col,
        S: f.tone.shadow,
        R: '#ff7066',
      },
      f.x - 5,
      f.y + bobY - 4,
      { scale: 1, outlineHex: p.outline },
    );
  }

  // Central giant 3-tone sulfur cloud core + bright "X2" pixel emblem
  drawSulfurCloudPuff(gfx, p, cx, cy, 20, t, 0.5);
  drawDashedRing(buf, cx, cy, 29, '#f6a84c', t * 10);

  const badgePop = easeOutCubic(clamp(beatProgress * 2.6, 0.25, 1));
  const badgeScale = badgePop > 0.65 ? 2 : 1;
  const bw = 17 * badgeScale;
  const bh = 10 * badgeScale;
  gfx.sprite(
    X2_BADGE_SPRITE,
    { H: '#fff8c4', M: '#ff7066', S: '#87182b' },
    Math.round(cx - bw / 2),
    Math.round(cy - bh / 2),
    { scale: badgeScale, outlineHex: p.outline },
  );

  // Rising celebratory/toxic odor sparkles
  const motes = gfx.flakes({
    seed: `${seed}:finale-motes`,
    t,
    bounds: { x: 18, y: 66, w: 128, h: 148 },
    count: 22,
    vy: -18,
    driftAmp: 4,
  });
  for (const m of motes) {
    const col = m.id % 3 === 0 ? '#e5ff7a' : m.id % 2 === 0 ? '#f79f4a' : '#9eedd5';
    buf.fillRect(Math.round(m.x), Math.round(m.y), m.size, m.size, col, m.alpha * 0.85);
  }

  if (showCallouts) {
    state.ui.callout({
      label: '4 YẾU TỐ',
      targetX: 128,
      targetY: 94,
      labelX: 88,
      labelY: 50,
      color: '#f6a84c',
    });
    state.ui.callout({
      label: 'MÙI GẤP ĐÔI',
      targetX: cx,
      targetY: cy + 16,
      labelX: 16,
      labelY: 196,
      color: '#e5ff7a',
    });
  }
}

// ---------------------------------------------------------------------------
// Episode Definition (7 scenes, ~37.4s no-TTS / ~39s TTS)
// ---------------------------------------------------------------------------

export const episode = {
  scenes: [
    // Scene 1: Hook — Steamy hot shower, character shocked as toxic sulfur cloud shoots straight up
    {
      id: 'shower-hook',
      transitionIn: 'none',
      hudTime: { icon: 'play', label: 'PHÚT 0' },
      meters: [{ label: 'MÙI', from: 0.12, to: 0.96, color: '#cf2b3e' }],
      dialogue: 'XÌ HƠI KHI TẮM NƯỚC NÓNG SAO LẠI THỐI GẤP ĐÔI BÌNH THƯỜNG?',
      ttsText: 'Xì hơi khi tắm nước nóng sao lại thối gấp đôi bình thường?',
      minDuration: 4.5,
      sfxCues: [
        { at: 0.16, name: 'pop' },
        { at: 0.52, name: 'alert' },
      ],
      draw(buf, state) {
        const { gfx, palette: p, t, beatProgress, seed } = state;

        // 1. Steamy glazed bathroom ceramic tiles backdrop
        drawSteamyBathroomTiles(buf, gfx, p, t, `${seed}:s1-tiles`, 0.65);
        drawDitheredVignetteBars(gfx, p);

        // 2. Glowing warm floor steam pool at bottom of shower
        gfx.ditherFill(0, 206, 180, 24, null, '#d9622b66', 0.45);
        gfx.ditherFill(0, 222, 180, 28, null, '#9bc4e255', 0.4);

        // 3. Chrome showerhead & hot spraying water streams at upper-right
        drawShowerheadAndHotSpray(buf, gfx, p, 134, 80, t, `${seed}:s1-shower`);

        // 4. Shocked 16-bit JRPG character standing under shower
        drawShowerCharacter(buf, gfx, p, 72, 136, t, beatProgress);

        // 5. Erupting green-yellow sulfur gas plume curling straight up to character's nose!
        const rise = easeOutCubic(clamp(beatProgress * 1.25, 0.15, 1));
        const cloudY = lerp(212, 146, rise);
        drawSulfurCloudPuff(gfx, p, 52, cloudY + 34, 14, t, 0.2);
        drawSulfurCloudPuff(gfx, p, 94, cloudY + 28, 12, t, 1.5);
        drawSulfurCloudPuff(gfx, p, 70, cloudY + 8, 11 + rise * 4, t, 2.4);

        // Wavy comic 16-bit stink ribbons curling straight upward from the clouds
        drawStinkLines(buf, 48, cloudY + 12, 26, t, 0.3);
        drawStinkLines(buf, 72, cloudY - 4, 28, t, 1.7);
        drawStinkLines(buf, 96, cloudY + 8, 24, t, 3.1);

        // Flowing odor particles & wavy stink ribbons rising into nose
        const odorFlow = gfx.flow({
          seed: `${seed}:s1-odor`,
          t: t * 1.5,
          points: [
            [70, 214],
            [56, 184],
            [80, 158],
            [72, 134],
          ],
          count: 18,
          speed: 44,
          jitter: 5,
        });
        for (const pt of odorFlow) {
          const col = pt.id % 3 === 0 ? '#e5ff7a' : pt.id % 2 === 0 ? '#84cc3b' : '#4eb8a0';
          buf.fillRect(Math.round(pt.x), Math.round(pt.y), pt.size, pt.size, col);
        }

        // Animated H2S molecule sprites bobbing up around the character
        drawH2SMolecule(gfx, p, 44, lerp(200, 132, rise), t, 0.3);
        drawH2SMolecule(gfx, p, 102, lerp(206, 140, rise), t, 1.1);
        drawH2SMolecule(gfx, p, 60, lerp(194, 118, rise), t, 2.2);

        // Rising hot steam motes across the shower stall
        const steamFlakes = gfx.flakes({
          seed: `${seed}:s1-steam`,
          t,
          bounds: { x: 14, y: 68, w: 136, h: 150 },
          count: 24,
          vy: -22,
          driftAmp: 5,
        });
        for (const fl of steamFlakes) {
          buf.fillRect(Math.round(fl.x), Math.round(fl.y), fl.size, fl.size, '#e6f5ff', fl.alpha * 0.55);
        }

        // Micro comic alarm shake as smell hits peak
        if (beatProgress > 0.55 && beatProgress < 0.85) {
          const cam = gfx.cameraTransform({ zoom: 1.02, shakeAmp: 1.1, t, seed });
          gfx.applyCamera(cam, p.bgDark);
        }

        state.ui.callout({
          label: 'NƯỚC NÓNG',
          targetX: 128,
          targetY: 82,
          labelX: 90,
          labelY: 48,
          color: '#f6a84c',
        });
        state.ui.callout({
          label: 'KHÍ LƯU HUỲNH',
          targetX: 52,
          targetY: Math.round(cloudY + 24),
          labelX: 12,
          labelY: 184,
          color: '#e5ff7a',
        });
      },
    },

    // Scene 2 (MULTI-BEAT): Reason 1 — Clothes filter normally vs Naked escape in shower
    {
      id: 'no-clothes-filter',
      transitionIn: 'hard_cut',
      beats: [
        {
          id: 'normal-filter',
          hudTime: { icon: 'play', label: 'LÝ DO 1' },
          meters: [{ label: 'LỌC KHÍ', from: 0.78, to: 0.68, color: '#4eb8a0' }],
          dialogue: 'BÌNH THƯỜNG, QUẦN ÁO ĐÃ GIỮ VÀ LỌC BỚT MỘT PHẦN KHÍ MÙI.',
          ttsText: 'Bình thường, quần áo đã giữ và lọc bớt một phần khí mùi.',
          minDuration: 4.6,
          sfxCues: [
            { at: 0.2, name: 'pulse' },
            { at: 0.72, name: 'pop' },
          ],
        },
        {
          id: 'naked-escape',
          hudTime: { icon: 'ff', label: 'KHI TẮM' },
          meters: [{ label: 'LỌC KHÍ', from: 0.68, to: 0.04, color: '#cf2b3e' }],
          dialogue: 'KHI TẮM KHÔNG CÓ VẢI CHE, TOÀN BỘ KHÍ THOÁT RA NGAY.',
          ttsText: 'Khi tắm không có vải che, toàn bộ khí thoát ra ngay.',
          minDuration: 4.8,
          sfxCues: [
            { at: 0.18, name: 'crack' },
            { at: 0.6, name: 'alert' },
          ],
        },
      ],
      draw(buf, state) {
        const { gfx, palette: p, t, beatId, beatProgress, seed } = state;
        const isNaked = beatId === 'naked-escape';

        // 1. Deep Bayer-dithered micro-lab backdrop with subtle grid lines
        gfx.ditherFill(0, 0, 180, 96, '#120d1c', '#1e162e', 0.55);
        gfx.ditherFill(0, 96, 180, 110, '#1e162e', '#2b1e36', 0.5);
        gfx.ditherFill(0, 206, 180, 114, '#2b1e36', p.bgDark, 0.7);
        for (let gy = 54; gy < 240; gy += 16) {
          buf.drawLine(8, gy, 156, gy, '#392a4f', 1, 0.28);
        }
        for (let gx = 16; gx < 160; gx += 16) {
          buf.drawLine(gx, 54, gx, 236, '#392a4f', 1, 0.28);
        }
        drawDitheredVignetteBars(gfx, p);

        // Source odor glow at lower frame
        for (let y = 186; y < 236; y += 1) {
          const bRow = BAYER_4X4[y & 3];
          const w = clamp((y - 186) / 50, 0, 1) * 0.55;
          for (let x = 22; x < 142; x += 1) {
            if (bRow[x & 3] < w * 16) {
              buf.blendPixel(x, y, '#84cc3b', 0.35);
            }
          }
        }

        // 2. Woven 16-bit textile barrier (closed in beat 1, parting wide open in beat 2)
        const openGap = isNaked ? Math.round(easeOutCubic(clamp(beatProgress * 1.45, 0, 1)) * 62) : 0;
        const leftEnd = 82 - openGap;
        const rightStart = 82 + openGap;

        const drawFabricPanel = (x0, x1) => {
          if (x1 - x0 < 6) return;
          const panelW = x1 - x0;
          const layer = gfx.createLayer(panelW + 6, 36);
          const cell = 8;

          // Alternating over-under woven cotton/denim threads
          for (let row = 0; row < 4; row += 1) {
            const ry = 3 + row * 7;
            for (let col = 0; col * cell < panelW; col += 1) {
              const cx = 3 + col * cell;
              const cw = Math.min(cell, panelW - col * cell);
              const isHorizOver = ((row + col) & 1) === 0;
              if (isHorizOver) {
                // Horizontal yarn passing OVER vertical thread
                layer.fillRect(cx, ry + 1, cw, 5, DENIM_TONE.mid);
                layer.fillRect(cx + 1, ry + 1, Math.max(1, cw - 2), 1, DENIM_TONE.highlight);
                layer.fillRect(cx, ry + 5, cw, 1, DENIM_TONE.shadow);
                // Soft shadow on left/right tuck where thread dips under
                layer.setPixel(cx, ry + 2, DENIM_TONE.shadow);
                layer.setPixel(cx + cw - 1, ry + 2, DENIM_TONE.shadow);
              } else {
                // Vertical yarn passing OVER horizontal thread
                const vw = Math.min(5, cw);
                layer.fillRect(cx + 1, ry, vw, 7, DENIM_TONE.mid);
                layer.fillRect(cx + 2, ry + 1, 1, 5, DENIM_TONE.highlight);
                layer.fillRect(cx + vw, ry, 1, 7, DENIM_TONE.shadow);
                // Dim horizontal thread glimpsed underneath
                layer.setPixel(cx, ry + 3, DENIM_TONE.shadow);
              }
            }
          }
          // Subtle fuzzy cotton micro-fibers along top/bottom edge
          for (let fx = 6; fx < panelW; fx += 9) {
            layer.setPixel(fx, 1, DENIM_TONE.highlight);
            layer.setPixel(fx + 4, 32, DENIM_TONE.shadow);
          }
          layer.applyAutoOutline(p.outline);
          gfx.composite(layer, x0 - 3, 128);
        };

        if (!isNaked) {
          drawFabricPanel(14, 150);
        } else {
          drawFabricPanel(8, leftEnd);
          drawFabricPanel(rightStart, 156);
        }

        // 3. Sulfur molecules behavior
        if (!isNaked) {
          // Most H2S molecules hit fabric weave & bounce/get trapped inside fibers
          const trapped = [
            { x: 34, y: 168, bx: 36, by: 158, ph: 0.2 },
            { x: 58, y: 178, bx: 60, by: 160, ph: 1.1 },
            { x: 82, y: 172, bx: 84, by: 156, ph: 2.0 },
            { x: 106, y: 180, bx: 104, by: 162, ph: 2.9 },
            { x: 128, y: 170, bx: 126, by: 158, ph: 3.7 },
          ];
          for (const m of trapped) {
            const cycle = (t * 0.9 + m.ph) % 1;
            const arc = Math.sin(cycle * Math.PI);
            const mx = m.x + Math.sin(t * 4 + m.ph) * 3;
            const my = lerp(m.y + 18, m.by, arc);
            drawH2SMolecule(gfx, p, mx, my, t, m.ph);
            if (arc > 0.85) {
              gfx.radarPulse(mx, 156, 12, (arc - 0.85) / 0.15, '#82b0e8');
            }
          }

          // Trapped glowing sulfur specks stuck inside cloth pores
          for (let i = 0; i < 12; i += 1) {
            const sx = 24 + i * 10 + Math.round(Math.sin(t * 5 + i) * 1);
            const sy = 138 + (i % 3) * 6;
            buf.fillRect(sx, sy, 2, 2, i % 2 === 0 ? '#e5ff7a' : '#84cc3b');
          }

          // Only 2 small molecules manage to sneak past the top of the fabric
          const sneakFlow = gfx.flow({
            seed: `${seed}:sneak`,
            t: t * 0.65,
            points: [
              [72, 130],
              [76, 102],
              [68, 76],
            ],
            count: 4,
            speed: 18,
            jitter: 6,
          });
          for (const pt of sneakFlow) {
            buf.fillRect(Math.round(pt.x), Math.round(pt.y), 2, 2, '#9eedd5');
          }
          drawH2SMolecule(gfx, p, 88, lerp(124, 84, (t * 0.35) % 1), t, 0.5);

          state.ui.callout({
            label: 'SỢI VẢI LỌC',
            targetX: 112,
            targetY: 138,
            labelX: 86,
            labelY: 50,
            color: '#82b0e8',
          });
          state.ui.callout({
            label: 'KHÍ BỊ GIỮ',
            targetX: 58,
            targetY: 168,
            labelX: 14,
            labelY: 196,
            color: '#e5ff7a',
          });
        } else {
          // Barrier gone: huge unrestricted surge of H2S molecules shooting straight upward!
          const surgeStreams = [48, 66, 82, 98, 116];
          for (let i = 0; i < surgeStreams.length; i += 1) {
            const sx = surgeStreams[i];
            const stream = gfx.flow({
              seed: `${seed}:surge-${i}`,
              t: t * 1.9,
              points: [
                [sx, 212],
                [sx + Math.sin(i * 2) * 6, 144],
                [sx, 70],
              ],
              count: 8,
              speed: 68,
              jitter: 4,
            });
            for (const pt of stream) {
              const col = pt.id % 3 === 0 ? '#e5ff7a' : pt.id % 2 === 0 ? '#84cc3b' : '#ff7066';
              buf.fillRect(Math.round(pt.x), Math.round(pt.y), pt.size, pt.size, col);
            }
          }

          // 8 bold animated H2S sprites racing upward through the open gap
          for (let i = 0; i < 8; i += 1) {
            const prog = (t * 0.75 + i * 0.13) % 1;
            const mx = 46 + (i % 4) * 24 + Math.sin(t * 5 + i) * 4;
            const my = lerp(206, 74, prog);
            drawH2SMolecule(gfx, p, mx, my, t, i * 0.7);
          }

          // Burst of danger sparks as fabric parts open
          const burst = gfx.particleBurst({
            seed: `${seed}:open-burst`,
            t: clamp(beatProgress * 1.3, 0, 0.95),
            originX: 82,
            originY: 144,
            count: 20,
            speed: 42,
            gravity: -18,
            life: 0.95,
            spread: Math.PI * 1.8,
          });
          for (const sp of burst) {
            buf.fillRect(
              Math.round(sp.x),
              Math.round(sp.y),
              sp.size,
              sp.size,
              sp.id % 2 === 0 ? '#e5ff7a' : '#ff7066',
              sp.alpha,
            );
          }

          state.ui.callout({
            label: 'KHÔNG VẢI CHE',
            targetX: 82,
            targetY: 132,
            labelX: 74,
            labelY: 50,
            color: '#ff7066',
          });
          state.ui.callout({
            label: 'THOÁT 100%',
            targetX: 66,
            targetY: 176,
            labelX: 14,
            labelY: 196,
            color: '#e5ff7a',
          });
        }
      },
    },

    // Scene 3 (MULTI-BEAT): Reason 2 — Hot thermal convection + enclosed shower stall trap
    {
      id: 'heat-convection-trap',
      transitionIn: 'hard_cut',
      beats: [
        {
          id: 'thermal-boost',
          hudTime: { icon: 'play', label: 'LÝ DO 2' },
          meters: [{ label: 'NHIỆT ĐỘ', from: 0.32, to: 0.94, color: '#f6a84c' }],
          dialogue: 'NƯỚC NÓNG LÀM KHÍ BAY NHANH VÀ BỐC THẲNG LÊN MŨI BẠN.',
          ttsText: 'Nước nóng làm khí bay nhanh và bốc thẳng lên mũi bạn.',
          minDuration: 4.8,
          sfxCues: [
            { at: 0.15, name: 'spark' },
            { at: 0.62, name: 'pulse' },
          ],
        },
        {
          id: 'closed-box',
          hudTime: { icon: 'ff', label: 'PHÒNG KÍN' },
          meters: [{ label: 'NỒNG ĐỘ', from: 0.4, to: 0.98, color: '#cf2b3e' }],
          dialogue: 'PHÒNG TẮM NHỎ VÀ KÍN GIỮ CHẶT ĐÁM KHÍ ĐẶC QUÁNH QUANH BẠN.',
          ttsText: 'Phòng tắm nhỏ và kín giữ chặt đám khí đặc quánh quanh bạn.',
          minDuration: 5.0,
          sfxCues: [
            { at: 0.25, name: 'pop' },
            { at: 0.72, name: 'alert' },
          ],
        },
      ],
      draw(buf, state) {
        const { gfx, palette: p, t, beatId, beatProgress, seed } = state;
        const isClosed = beatId === 'closed-box';

        // 1. Dark exterior bathroom tiles behind cutaway shower cabin
        drawSteamyBathroomTiles(buf, gfx, p, t, `${seed}:s3-outer`, 0.3);
        gfx.ditherFill(0, 0, 180, 320, null, '#110c16aa', 0.45);
        drawDitheredVignetteBars(gfx, p);

        // 2. Enclosed glass/tile shower cabin cutaway (x: 24..140, y: 68..214)
        const boxL = 24;
        const boxR = 140;
        const boxT = 68;
        const boxB = 214;

        // Interior warm steamy thermal gradient (hotter orange at bottom, dense toxic mist in beat 2)
        gfx.ditherFill(boxL + 3, boxT + 3, boxR - boxL - 6, 48, '#261a36', '#3d2438', 0.55);
        gfx.ditherFill(boxL + 3, boxT + 51, boxR - boxL - 6, 52, '#3d2438', '#6b3124', 0.55);
        gfx.ditherFill(boxL + 3, boxT + 103, boxR - boxL - 6, 40, '#6b3124', '#a84722', 0.62);

        // Dense toxic green-yellow fog building up inside enclosed box during beat 2
        if (isClosed) {
          const mistStrength = lerp(0.32, 0.78, beatProgress);
          for (let y = boxT + 4; y < boxB - 4; y += 1) {
            const bRow = BAYER_4X4[y & 3];
            const swirl = Math.sin(y * 0.09 + t * 2.6) * 0.5 + 0.5;
            for (let x = boxL + 4; x < boxR - 4; x += 1) {
              const wave = Math.cos(x * 0.08 - t * 2.0) * 0.5 + 0.5;
              if (bRow[x & 3] < mistStrength * (0.45 + 0.55 * swirl * wave) * 16) {
                buf.blendPixel(x, y, '#84cc3b', 0.34);
              }
            }
          }
        }

        // Hot water puddle ripples on shower tray floor
        for (let x = boxL + 4; x < boxR - 4; x += 1) {
          const rip = Math.round(Math.sin(x * 0.25 + t * 8) * 1.2);
          buf.setPixel(x, boxB - 6 + rip, '#f79f4a');
          buf.setPixel(x, boxB - 5 + rip, '#fff099');
        }

        // 3. Rising hot convection streams (orange-gold thermal currents pushing upward)
        for (let i = 0; i < 4; i += 1) {
          const cx = 42 + i * 26;
          const thermal = gfx.flow({
            seed: `${seed}:conv-${i}`,
            t: t * (isClosed ? 1.5 : 2.1),
            points: [
              [cx, boxB - 10],
              [cx + Math.sin(t * 3 + i) * 5, 146],
              [cx - Math.sin(t * 3 + i) * 4, boxT + 14],
            ],
            count: 9,
            speed: isClosed ? 42 : 66,
            jitter: 2.5,
          });
          for (const pt of thermal) {
            const col = pt.id % 3 === 0 ? '#fff099' : pt.id % 2 === 0 ? '#f79f4a' : '#d9622b';
            buf.fillRect(Math.round(pt.x), Math.round(pt.y), pt.size, pt.size, col);
          }
        }

        // 4. Expressive 16-bit side-profile character bust inside shower cabin (facing right, nose sniffing rising gas)
        // Neck & upper shoulder silhouette
        gfx.rasterizePath({
          drawPathFn(ctx) {
            ctx.beginPath();
            ctx.moveTo(64, 114);
            ctx.lineTo(84, 114);
            ctx.quadraticCurveTo(90, 122, 92, 130);
            ctx.lineTo(58, 130);
            ctx.quadraticCurveTo(60, 120, 64, 114);
            ctx.closePath();
            ctx.fill();
          },
          tone: SKIN_WARM_TONE,
          outlineHex: p.outline,
        });

        // Sculpted profile head with forehead, prominent nose, lips & chin
        gfx.rasterizePath({
          drawPathFn(ctx) {
            ctx.beginPath();
            ctx.moveTo(68, 80);
            ctx.quadraticCurveTo(86, 78, 91, 90);
            ctx.lineTo(93, 95); // brow/bridge
            ctx.lineTo(99, 102); // crisp nose tip
            ctx.lineTo(93, 105); // under nose
            ctx.lineTo(94, 109); // upper lip
            ctx.lineTo(92, 114); // chin
            ctx.quadraticCurveTo(80, 118, 69, 114);
            ctx.quadraticCurveTo(61, 102, 68, 80);
            ctx.closePath();
            ctx.fill();
          },
          tone: SKIN_WARM_TONE,
          outlineHex: p.outline,
        });

        // Wet dark spiky hair cap covering crown & back of head
        gfx.rasterizePath({
          drawPathFn(ctx) {
            ctx.beginPath();
            ctx.moveTo(64, 106);
            ctx.quadraticCurveTo(58, 92, 66, 79);
            ctx.quadraticCurveTo(79, 73, 91, 83);
            ctx.lineTo(87, 89);
            ctx.lineTo(81, 86);
            ctx.lineTo(75, 92);
            ctx.lineTo(71, 96);
            ctx.lineTo(70, 106);
            ctx.closePath();
            ctx.fill();
          },
          tone: HAIR_TONE,
          outlineHex: p.outline,
        });

        // Crisp side-profile facial details: eye, eyebrow, ear contour, gasping mouth & nostril
        buf.fillRect(85, 93, 4, 4, '#ffffff');
        buf.setPixel(88, 95, p.outline);
        buf.setPixel(88, 94, p.outline);
        buf.drawLine(84, 90, 90, 91, p.outline, 1); // furrowed brow
        buf.drawLine(72, 99, 72, 103, SKIN_WARM_TONE.shadow, 1); // ear crease
        buf.setPixel(95, 103, p.outline); // nostril
        buf.fillRect(90, 108, 3, 2, '#cf2b3e'); // dismayed open mouth
        if (isClosed) {
          // Green nauseous cheek tint when cabin fills with dense gas
          buf.fillRect(81, 100, 4, 3, '#9fd959', 0.65);
        }

        // Subtle diagonal glass reflection streaks on enclosed shower cabin
        buf.drawLine(boxL + 10, boxT + 14, boxL + 26, boxT + 30, '#e6f5ff', 1, 0.24);
        buf.drawLine(boxL + 10, boxT + 20, boxL + 20, boxT + 30, '#e6f5ff', 1, 0.16);
        buf.drawLine(boxR - 26, boxB - 30, boxR - 10, boxB - 14, '#e6f5ff', 1, 0.2);

        // 5. H2S molecules shooting up (beat 1) vs ricocheting & piling up against cabin walls (beat 2)
        if (!isClosed) {
          for (let i = 0; i < 7; i += 1) {
            const prog = (t * 0.9 + i * 0.14) % 1;
            const startX = 44 + (i % 4) * 24;
            const mx = lerp(startX, 106, prog * 0.65) + Math.sin(t * 8 + i * 2) * 3;
            const my = lerp(boxB - 14, 104, prog);
            drawH2SMolecule(gfx, p, mx, my, t, i * 0.6);
          }
          // Glowing upward chevron arrows showing thermal lift
          for (let a = 0; a < 3; a += 1) {
            const ay = Math.round(lerp(196, 126, ((t * 0.9 + a * 0.33) % 1)));
            buf.drawLine(42, ay, 48, ay - 5, '#fff099', 1);
            buf.drawLine(54, ay, 48, ay - 5, '#fff099', 1);
            buf.drawLine(112, ay, 118, ay - 5, '#fff099', 1);
            buf.drawLine(124, ay, 118, ay - 5, '#fff099', 1);
          }
        } else {
          // Ricocheting crowded molecules trapped around the cabin walls (kept clear of character's face!)
          const orbitZones = [
            { x0: 34, x1: 52, y0: 84, y1: 196 },
            { x0: 104, x1: 128, y0: 84, y1: 196 },
            { x0: 36, x1: 126, y0: 140, y1: 198 },
          ];
          for (let i = 0; i < 10; i += 1) {
            const z = orbitZones[i % orbitZones.length];
            const vx = seededValue(seed, i * 7 + 1) * 1.3 + 0.8;
            const vy = seededValue(seed, i * 7 + 2) * 1.3 + 0.7;
            const phX = seededValue(seed, i * 7 + 3) * 6.28;
            const phY = seededValue(seed, i * 7 + 4) * 6.28;
            const mx = z.x0 + (0.5 + 0.5 * Math.sin(t * vx * 3.0 + phX)) * (z.x1 - z.x0);
            const my = z.y0 + (0.5 + 0.5 * Math.cos(t * vy * 2.7 + phY)) * (z.y1 - z.y0);
            drawH2SMolecule(gfx, p, mx, my, t, i * 0.5);
          }
          // Wall bounce pulse rings showing trapped gas unable to escape
          gfx.radarPulse(boxL + 4, 128, 16, (t * 1.3) % 1, '#ff7066');
          gfx.radarPulse(boxR - 4, 152, 16, (t * 1.3 + 0.45) % 1, '#ff7066');
          gfx.radarPulse(82, boxT + 4, 16, (t * 1.3 + 0.75) % 1, '#e5ff7a');
        }

        // 6. Thick 3-tone cabin walls & glass frame (pulses crimson in beat 2 to highlight confinement)
        const frameCol = isClosed ? p.tones.danger.highlight : CHROME_TONE.highlight;
        const frameMid = isClosed ? p.tones.danger.mid : CHROME_TONE.mid;
        buf.fillRect(boxL, boxT, boxR - boxL, 4, frameMid);
        buf.fillRect(boxL, boxB - 4, boxR - boxL, 4, frameMid);
        buf.fillRect(boxL, boxT, 4, boxB - boxT, frameMid);
        buf.fillRect(boxR - 4, boxT, 4, boxB - boxT, frameMid);
        // Inner specular edge + dark 1px outline
        buf.drawLine(boxL + 1, boxT + 1, boxR - 2, boxT + 1, frameCol, 1);
        buf.drawLine(boxL + 1, boxT + 1, boxL + 1, boxB - 2, frameCol, 1);
        buf.drawLine(boxL - 1, boxT - 1, boxR, boxT - 1, p.outline, 1);
        buf.drawLine(boxL - 1, boxB, boxR, boxB, p.outline, 1);
        buf.drawLine(boxL - 1, boxT - 1, boxL - 1, boxB, p.outline, 1);
        buf.drawLine(boxR, boxT - 1, boxR, boxB, p.outline, 1);

        if (!isClosed) {
          state.ui.callout({
            label: 'ĐỐI LƯU NÓNG',
            targetX: 52,
            targetY: 162,
            labelX: 12,
            labelY: 196,
            color: '#f6a84c',
          });
          state.ui.callout({
            label: 'BỐC LÊN MŨI',
            targetX: 98,
            targetY: 102,
            labelX: 84,
            labelY: 48,
            color: '#e5ff7a',
          });
        } else {
          state.ui.callout({
            label: 'PHÒNG KÍN',
            targetX: boxR - 2,
            targetY: 112,
            labelX: 88,
            labelY: 48,
            color: '#ff7066',
          });
          state.ui.callout({
            label: 'KHÍ ĐẶC QUÁNH',
            targetX: 68,
            targetY: 158,
            labelX: 12,
            labelY: 196,
            color: '#e5ff7a',
          });
        }
      },
    },

    // Scene 4: Kinetic zoom_dive transition straight into the moist nasal cavity
    {
      id: 'nose-zoom-dive',
      transitionIn: 'zoom_dive',
      hudTime: { icon: 'ff', label: 'VÀO MŨI' },
      meters: [],
      dialogue: '',
      minDuration: 1.6,
      sfxCues: [
        { at: 0.05, name: 'zoom_whoosh' },
        { at: 0.68, name: 'pop' },
      ],
      draw(buf, state) {
        const { gfx, palette: p, t, sceneProgress, seed } = state;
        const cx = 82;
        const cy = 148;

        drawSteamyBathroomTiles(buf, gfx, p, t, `${seed}:dive-outer`, 0.5);

        // Expanding Bayer-dithered tunnel diving into warm crimson nasal cavity
        const tunnelR = Math.round(lerp(22, 122, easeOutCubic(sceneProgress)));
        for (let y = 0; y < 320; y += 1) {
          const dy = y - cy;
          const bRow = BAYER_4X4[y & 3];
          for (let x = 0; x < 180; x += 1) {
            const dist = Math.hypot(x - cx, dy);
            if (dist < tunnelR * 0.6) {
              buf.setPixel(x, y, dist < tunnelR * 0.3 ? '#260e1a' : '#571c36');
            } else if (dist < tunnelR) {
              const frac = (dist - tunnelR * 0.6) / Math.max(1, tunnelR * 0.4);
              if (bRow[x & 3] >= frac * 16) {
                buf.setPixel(x, y, '#8f2e4c');
              }
            }
          }
        }

        gfx.radarPulse(cx, cy, 94, sceneProgress, '#9eedd5');
        gfx.radarPulse(cx, cy, 70, (sceneProgress + 0.35) % 1, '#e5ff7a');

        // Water vapor + sulfur odor molecules rushing past camera into nose
        const rush = gfx.particleBurst({
          seed: `${seed}:dive-rush`,
          t: 0.1 + sceneProgress * 0.92,
          originX: cx,
          originY: cy,
          count: 28,
          speed: 82,
          gravity: 0,
          life: 1.2,
          spread: Math.PI * 2,
        });
        for (const d of rush) {
          const col = d.id % 3 === 0 ? '#9eedd5' : d.id % 2 === 0 ? '#e5ff7a' : '#ff7066';
          buf.fillRect(Math.round(d.x), Math.round(d.y), d.size, d.size, col, d.alpha);
        }
      },
    },

    // Scene 5: Reason 3 — High humidity moistens nasal mucus & supercharges olfactory receptors
    {
      id: 'humidity-receptors',
      transitionIn: 'hard_cut',
      hudTime: { icon: 'play', label: 'LÝ DO 3' },
      meters: [{ label: 'NHẠY MÙI', from: 0.36, to: 0.98, color: '#4eb8a0' }],
      dialogue: 'HƠI ẨM LÀM NIÊM MẠC MŨI ƯỚT, GIÚP HÒA TAN MÙI CỰC NHẠY.',
      ttsText: 'Hơi ẩm làm niêm mạc mũi ướt, giúp hòa tan mùi cực nhạy.',
      minDuration: 5.5,
      sfxCues: [
        { at: 0.18, name: 'pulse' },
        { at: 0.52, name: 'spark' },
        { at: 0.82, name: 'ding' },
      ],
      draw(buf, state) {
        const { gfx, palette: p, t, beatProgress, seed } = state;
        const tissuePal = makeNasalTissuePalette(p);

        // 1. Steamy upper nasal airway (y: 0..108)
        gfx.ditherFill(0, 0, 180, 42, '#140c1f', '#261430', 0.55);
        gfx.ditherFill(0, 42, 180, 68, '#261430', '#3d1c3d', 0.55);

        // 2. Organic nasal mucosa epithelial tissue (y: 144..242) + deep base (y: 242..320)
        gfx.surface('epidermis_bricks', { x: 0, y: 144, w: 180, h: 36 }, tissuePal, t, `${seed}:mucosa-epi`);
        gfx.surface('collagen_waves', { x: 0, y: 178, w: 180, h: 72 }, tissuePal, t, `${seed}:mucosa-derm`);
        gfx.ditherFill(0, 246, 180, 74, tissuePal.bg, p.bgDark, 0.72);

        // 3. Shimmering moist cyan-teal nasal mucus layer (y: 108..146) with animated wavy liquid surface
        for (let y = 104; y < 148; y += 1) {
          const bRow = BAYER_4X4[y & 3];
          for (let x = 0; x < 180; x += 1) {
            const topWave = 110 + Math.sin(x * 0.11 + t * 3.2) * 2.8;
            if (y < topWave) continue;
            const depth = clamp((y - topWave) / 36, 0, 1);
            if (y - topWave < 2.2) {
              buf.setPixel(x, y, MUCUS_TONE.highlight);
            } else if (depth < 0.45) {
              const col = bRow[x & 3] < 8 ? MUCUS_TONE.mid : MUCUS_TONE.highlight;
              buf.blendPixel(x, y, col, 0.52);
            } else {
              const col = bRow[x & 3] < 10 ? MUCUS_TONE.shadow : MUCUS_TONE.mid;
              buf.blendPixel(x, y, col, 0.62);
            }
          }
        }

        // 4. Four 3-tone shaded olfactory receptor neurons embedded in mucosa with waving cilia in mucus
        const receptors = [36, 68, 100, 132];
        for (let i = 0; i < receptors.length; i += 1) {
          const rx = receptors[i];
          const firing = clamp((beatProgress * 1.4 - i * 0.14), 0, 1);

          // Waving sensory cilia hairs reaching up into the wet mucus layer
          for (const dx of [-7, -3, 1, 5]) {
            const sway = Math.sin(t * 4.5 + i + dx) * 2.5;
            buf.drawLine(rx + dx * 0.5, 142, rx + dx + sway, 122, p.outline, 2);
            buf.drawLine(
              rx + dx * 0.5,
              142,
              rx + dx + sway,
              122,
              firing > 0.35 ? '#fff099' : MUCUS_TONE.highlight,
              1,
            );
          }

          // Bulbous 3-tone neuron dendrite + cell body + axon extending down toward brain
          gfx.rasterizePath({
            drawPathFn(ctx) {
              ctx.beginPath();
              ctx.moveTo(rx - 3, 140);
              ctx.lineTo(rx + 3, 140);
              ctx.lineTo(rx + 5, 158);
              ctx.quadraticCurveTo(rx + 9, 170, rx + 4, 180);
              ctx.lineTo(rx + 2, 218);
              ctx.lineTo(rx - 2, 218);
              ctx.lineTo(rx - 4, 180);
              ctx.quadraticCurveTo(rx - 9, 170, rx - 5, 158);
              ctx.closePath();
              ctx.fill();
            },
            tone: NEURON_TONE,
            outlineHex: p.outline,
          });

          // Glowing nerve impulse pulse racing down the axon once sulfur dissolves & docks
          if (firing > 0.18) {
            const signalFlow = gfx.flow({
              seed: `${seed}:nerve-${i}`,
              t: t * 1.8,
              points: [
                [rx, 140],
                [rx, 176],
                [rx, 214],
              ],
              count: 5,
              speed: 52,
              jitter: 0.8,
            });
            for (const spt of signalFlow) {
              buf.fillCircle(Math.round(spt.x), Math.round(spt.y), 2, '#fff8c4', 0.9);
              buf.setPixel(Math.round(spt.x), Math.round(spt.y), '#ffffff');
            }
            // Radar binding sparkle right at the receptor dock
            gfx.radarPulse(rx, 134, 16, (t * 1.4 + i * 0.25) % 1, '#e5ff7a');
          }
        }

        // 5. Humid H2O droplets + H2S odor molecules descending from airway and dissolving into mucus
        for (let i = 0; i < 4; i += 1) {
          const rx = receptors[i];
          const prog = (t * 0.6 + i * 0.25) % 1;
          const my = lerp(66, 134, prog);
          const mx = rx + Math.sin(t * 3 + i * 2) * 5;
          drawH2SMolecule(gfx, p, mx, my, t, i * 0.8);
          // Pairing water droplet right beside odorant helping dissolve it
          drawWaterDroplet(gfx, p, mx - 11, lerp(60, 120, (prog + 0.35) % 1), t, i);
        }

        // Sparkling dissolved odor particles inside mucus
        const dissolved = gfx.flakes({
          seed: `${seed}:dissolved`,
          t,
          bounds: { x: 16, y: 112, w: 136, h: 30 },
          count: 24,
          vy: 10,
          driftAmp: 3,
        });
        for (const d of dissolved) {
          const col = d.id % 2 === 0 ? '#e5ff7a' : '#ffffff';
          buf.fillRect(Math.round(d.x), Math.round(d.y), d.size, d.size, col, d.alpha * 0.9);
        }

        drawDitheredVignetteBars(gfx, p);

        state.ui.callout({
          label: 'DỊCH NHẦY ẨM',
          targetX: 114,
          targetY: 116,
          labelX: 78,
          labelY: 50,
          color: '#9eedd5',
        });
        state.ui.callout({
          label: 'THỤ THỂ MŨI',
          targetX: 68,
          targetY: 170,
          labelX: 14,
          labelY: 190,
          color: '#fff099',
        });
      },
    },

    // Scene 6: Payoff — 4 factors combining into X2 smell multiplier
    {
      id: 'combo-verdict',
      transitionIn: 'hard_cut',
      hudTime: { icon: 'clock', label: 'KẾT QUẢ' },
      meters: [{ label: 'ĐỘ THỐI', from: 0.5, to: 1.0, color: '#cf2b3e' }],
      dialogue: 'KHÔNG VẢI, NÓNG, KÍN VÀ ẨM ĐẨY MÙI THỐI MẠNH GẤP ĐÔI!',
      ttsText: 'Không vải, nóng, kín và ẩm đẩy mùi thối mạnh gấp đôi!',
      minDuration: 5.0,
      sfxCues: [
        { at: 0.16, name: 'pop' },
        { at: 0.46, name: 'alert' },
        { at: 0.82, name: 'ding' },
      ],
      draw(buf, state) {
        drawComboFinale(buf, state, { showCallouts: true });
      },
    },

    // Scene 7: Seamless VHS/CRT glitch rewind converging byte-identically to frame 0
    {
      id: 'rewind-loop',
      transitionIn: 'glitch_rewind',
      hudTime: { icon: 'rewind', label: 'TUA LẠI' },
      meters: [],
      dialogue: '',
      minDuration: 1.6,
      sfxCues: [{ at: 0.1, name: 'glitch_rewind' }],
      draw(buf, state) {
        drawComboFinale(buf, { ...state, beatProgress: 0.92 }, { showCallouts: false });
      },
    },
  ],
};
