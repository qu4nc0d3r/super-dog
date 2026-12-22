/**
 * Rich procedural 16-bit SNES/GBA organic and environmental pixel-art surfaces.
 * Every surface is clipped strictly to `rect` and computed purely from (t, seed).
 * Pure browser- and Node-compatible ESM (zero node:* imports).
 */

import { seededValue } from '../core/random.mjs';
import { clamp } from '../core/easing.mjs';
import { getPalette, parseHexColor } from './palettes.mjs';
import { PixelBuffer, BAYER_4X4, ditherFill } from './pixel-buffer.mjs';

export const ORGANIC_SURFACE_KINDS = Object.freeze([
  'epidermis_bricks',
  'collagen_waves',
  'blood_vessel',
  'skin_pores',
  'circuit_grid',
  'starfield_dither',
]);

function putOpaque(data, w, h, x, y, rgba) {
  if (x < 0 || y < 0 || x >= w || y >= h) return;
  const idx = (y * w + x) * 4;
  data[idx] = rgba[0];
  data[idx + 1] = rgba[1];
  data[idx + 2] = rgba[2];
  data[idx + 3] = 255;
}

function drawEpidermisBricks(layer, pal, t, seed) {
  const { width: w, height: h, data } = layer;
  const skin = pal.tones.skin;
  const primary = pal.tones.primary;

  const cSkinHi = parseHexColor(skin.highlight);
  const cSkinMid = parseHexColor(skin.mid);
  const cSkinSh = parseHexColor(skin.shadow);
  const cPriMid = parseHexColor(primary.mid);
  const cPriSh = parseHexColor(primary.shadow);
  const cOutline = parseHexColor(pal.outline);

  // Vertical Bayer-dithered mortar backdrop (lighter near top, richer near basal layer)
  const bands = Math.max(4, Math.ceil(h / 8));
  for (let b = 0; b < bands; b += 1) {
    const y0 = Math.floor((b * h) / bands);
    const y1 = Math.floor(((b + 1) * h) / bands);
    const ratio = clamp(b / Math.max(1, bands - 1), 0, 1);
    ditherFill(layer, 0, y0, w, y1 - y0, skin.shadow, pal.outline, ratio * 0.72);
  }

  // Stacked staggered cellular rows (flattened keratin top layer -> plumper basal cells)
  let y = 1;
  let rowIdx = 0;
  while (y < h - 2) {
    const isTopLayer = rowIdx === 0;
    const isBasalLayer = y + 9 >= h - 2;
    const cellH = isTopLayer ? 5 : isBasalLayer ? Math.min(9, h - y - 2) : 7;
    if (cellH < 3) break;

    const baseCellW = isTopLayer ? 16 : 14;
    const stagger = (rowIdx % 2) * Math.floor(baseCellW / 2);
    let x = -stagger;
    let colIdx = 0;

    while (x < w) {
      const cellId = rowIdx * 97 + colIdx * 13;
      const cellW = baseCellW + Math.floor(seededValue(seed, cellId) * 5) - 2;
      const cx0 = x + 1;
      const cw = Math.max(5, cellW - 1);
      const breath = Math.round(Math.sin(t * 2.2 + seededValue(seed, cellId + 1) * Math.PI * 2) * 0.45);
      const cy0 = y;
      const ch = cellH - 1;

      const bodyColor = isTopLayer ? cSkinHi : isBasalLayer ? cSkinSh : cSkinMid;
      const topRim = cSkinHi;
      const botRim = isBasalLayer ? cPriSh : cSkinSh;
      const ditherTint = isBasalLayer ? cSkinMid : cSkinHi;
      const ditherCut = isBasalLayer ? 6 : 3;

      // Rounded organic brick cell (skipping 4 corner pixels)
      for (let py = 0; py < ch; py += 1) {
        const gy = cy0 + py;
        if (gy < 0 || gy >= h) continue;
        const bayerRow = BAYER_4X4[gy & 3];
        for (let px = 0; px < cw; px += 1) {
          if ((px === 0 || px === cw - 1) && (py === 0 || py === ch - 1)) continue;
          const gx = cx0 + px;
          if (gx < 0 || gx >= w) continue;

          let color = bodyColor;
          if (py === 0 || (px === 0 && py < ch - 1)) {
            color = topRim;
          } else if (py === ch - 1 || px === cw - 1) {
            color = botRim;
          } else if (!isTopLayer && bayerRow[gx & 3] < ditherCut) {
            color = ditherTint;
          }
          putOpaque(data, w, h, gx, gy, color);
        }
      }

      // Living cell nucleus strictly inside cell interior in middle and basal rows
      if (!isTopLayer && ch >= 5 && cw >= 8) {
        const rawNucX = cx0 + Math.floor(cw / 2) - 1 + Math.floor(seededValue(seed, cellId + 2) * 3) - 1;
        const rawNucY = cy0 + Math.floor(ch / 2) - 1 + breath;
        const nucX = clamp(rawNucX, cx0 + 2, cx0 + cw - 5);
        const nucY = clamp(rawNucY, cy0 + 1, cy0 + ch - 3);
        for (let ny = 0; ny < 2; ny += 1) {
          for (let nx = 0; nx < 3; nx += 1) {
            putOpaque(data, w, h, nucX + nx, nucY + ny, nx === 0 && ny === 0 ? cPriMid : cPriSh);
          }
        }
      }

      x += cellW;
      colIdx += 1;
    }

    y += cellH;
    rowIdx += 1;
  }

  // Subtle wavy basal membrane underline along the bottom edge
  const basalPhase = seededValue(seed, 501) * Math.PI * 2;
  for (let gx = 0; gx < w; gx += 1) {
    const wave = Math.round(Math.sin(gx * 0.16 + basalPhase) * 0.8);
    const by = clamp(h - 2 + wave, 0, h - 1);
    putOpaque(data, w, h, gx, by, cPriSh);
    if (by + 1 < h) putOpaque(data, w, h, gx, by + 1, cOutline);
  }
}

function drawCollagenWaves(layer, pal, t, seed) {
  const { width: w, height: h, data } = layer;
  const primary = pal.tones.primary;
  const skin = pal.tones.skin;
  const highlight = pal.tones.highlight;

  const cBg = parseHexColor(pal.bg);
  const cBgDark = parseHexColor(pal.bgDark);
  const cOutline = parseHexColor(pal.outline);
  const cPriSh = parseHexColor(primary.shadow);
  const cPriMid = parseHexColor(primary.mid);
  const cPriHi = parseHexColor(primary.highlight);
  const cSkinSh = parseHexColor(skin.shadow);
  const cSkinMid = parseHexColor(skin.mid);
  const cSkinHi = parseHexColor(skin.highlight);
  const cHiSh = parseHexColor(highlight.shadow);

  // Multi-band Bayer-dithered dermis depth backdrop
  const hDenom = Math.max(1, h - 1);
  for (let py = 0; py < h; py += 1) {
    const v = py / hDenom;
    const bayerRow = BAYER_4X4[py & 3];
    const upper = v < 0.5;
    const cutoff = (upper ? v * 2 : (v - 0.5) * 2) * 16;
    const colA = upper ? cPriSh : cBg;
    const colB = upper ? cBg : cBgDark;
    let idx = py * w * 4;
    for (let px = 0; px < w; px += 1) {
      const col = bayerRow[px & 3] < cutoff ? colB : colA;
      data[idx] = col[0];
      data[idx + 1] = col[1];
      data[idx + 2] = col[2];
      data[idx + 3] = 255;
      idx += 4;
    }
  }

  // Deep background elastin crisscross filaments for parallax depth
  const bgFilaments = Math.max(4, Math.floor(h / 12));
  for (let f = 0; f < bgFilaments; f += 1) {
    const yBase = ((f + 0.5) * h) / bgFilaments;
    const freq = 0.04 + seededValue(seed, f * 11 + 1) * 0.05;
    const phase = seededValue(seed, f * 11 + 2) * Math.PI * 2;
    const amp = 2 + seededValue(seed, f * 11 + 3) * 3.5;
    const drift = (seededValue(seed, f * 11 + 4) - 0.5) * 1.6;
    for (let px = 0; px < w; px += 1) {
      const py = Math.round(yBase + Math.sin(px * freq + phase + t * drift) * amp);
      putOpaque(data, w, h, px, py, cPriSh);
    }
  }

  // Suspended micro dermal specks
  const speckCount = Math.max(10, Math.floor((w * h) / 140));
  for (let i = 0; i < speckCount; i += 1) {
    const sx = Math.floor(seededValue(seed, 300 + i * 3) * w);
    const sy = Math.floor(seededValue(seed, 300 + i * 3 + 1) * h);
    const bright = seededValue(seed, 300 + i * 3 + 2) > 0.65;
    putOpaque(data, w, h, sx, sy, bright ? cHiSh : cPriMid);
  }

  // Foreground 3-tone wavy collagen bundles
  const strandCount = Math.max(3, Math.floor(h / 11));
  const sheenShift = Math.floor(t * 6);
  for (let s = 0; s < strandCount; s += 1) {
    const baseY = ((s + 0.5) * h) / strandCount;
    const freq = 0.05 + seededValue(seed, 700 + s * 7 + 0) * 0.045;
    const phase = seededValue(seed, 700 + s * 7 + 1) * Math.PI * 2;
    const amp = 2.5 + seededValue(seed, 700 + s * 7 + 2) * 3.5;
    const speed = 0.8 + seededValue(seed, 700 + s * 7 + 3) * 1.1;
    const warmVariant = seededValue(seed, 700 + s * 7 + 4) > 0.45;
    const coreColor = warmVariant ? cSkinMid : cPriMid;
    const rimHi = warmVariant ? cSkinHi : cPriHi;
    const rimSh = warmVariant ? cSkinSh : cPriSh;

    for (let px = 0; px < w; px += 1) {
      const wy =
        baseY +
        Math.sin(px * freq + phase + t * speed) * amp +
        Math.cos(px * freq * 0.55 - phase * 0.7) * (amp * 0.35);
      const cy = Math.round(wy);
      const sheen = ((px + sheenShift) & 7) < 5;

      putOpaque(data, w, h, px, cy - 1, sheen ? rimHi : coreColor);
      putOpaque(data, w, h, px, cy, coreColor);
      putOpaque(
        data,
        w,
        h,
        px,
        cy + 1,
        BAYER_4X4[(cy + 1) & 3][px & 3] < 6 ? coreColor : rimSh,
      );
      putOpaque(data, w, h, px, cy + 2, cOutline);
    }
  }
}

function drawBloodVessel(layer, pal, t, seed) {
  const { width: w, height: h, data } = layer;
  const horizontal = w >= h;
  const span = horizontal ? w : h;
  const cross = horizontal ? h : w;

  const cOutline = parseHexColor(pal.outline);
  const cDanHi = parseHexColor(pal.tones.danger.highlight);
  const cDanMid = parseHexColor(pal.tones.danger.mid);
  const cDanSh = parseHexColor(pal.tones.danger.shadow);
  const cPriSh = parseHexColor(pal.tones.primary.shadow);
  const cSkinHi = parseHexColor(pal.tones.skin.highlight);

  const phaseA = seededValue(seed, 11) * Math.PI * 2;
  const phaseB = seededValue(seed, 12) * Math.PI * 2;
  const beatWave = Math.sin(t * 5.2 + phaseA * 0.25);
  const pulse = beatWave > 0 ? Math.pow(beatWave, 4) * Math.min(1.8, cross * 0.08) : 0;
  const baseRadius = Math.max(3, cross * 0.38);
  const sheenOffset = Math.floor(t * 8);

  const topEdges = new Int16Array(span);
  const botEdges = new Int16Array(span);

  const plot = (along, across, rgba) => {
    if (horizontal) {
      putOpaque(data, w, h, along, across, rgba);
    } else {
      putOpaque(data, w, h, across, along, rgba);
    }
  };

  // Draw undulating cylindrical vessel walls and Bayer-dithered crimson lumen
  for (let a = 0; a < span; a += 1) {
    const center = cross * 0.5 + Math.sin(a * 0.075 + phaseA) * Math.min(2.2, cross * 0.09);
    const localPulse = pulse * (0.75 + 0.25 * Math.sin(a * 0.05 - t * 6.0));
    const radius = clamp(
      baseRadius + localPulse + Math.cos(a * 0.11 + phaseB) * 0.7,
      2.5,
      cross * 0.48,
    );
    const topEdge = Math.max(0, Math.round(center - radius));
    const botEdge = Math.min(cross - 1, Math.round(center + radius));
    topEdges[a] = topEdge;
    botEdges[a] = botEdge;

    const wallSpan = Math.max(1, botEdge - topEdge);
    const sheenPhase = (a + sheenOffset) % 9;

    for (let c = topEdge; c <= botEdge; c += 1) {
      const distTop = c - topEdge;
      const distBot = botEdge - c;
      let color;

      if (distTop === 0 || distBot === 0) {
        color = cOutline;
      } else if (distTop === 1) {
        color = cDanMid;
      } else if (distBot === 1) {
        color = cDanSh;
      } else if (distTop === 2 && sheenPhase < 6) {
        color = sheenPhase < 2 ? cSkinHi : cDanHi;
      } else {
        const bayer = BAYER_4X4[c & 3][a & 3];
        const depthRatio = distTop / wallSpan;
        if (depthRatio < 0.35) {
          color = bayer < 6 ? cDanMid : cDanSh;
        } else if (depthRatio > 0.72) {
          color = bayer < 8 ? cOutline : cPriSh;
        } else {
          color = bayer < 7 ? cDanSh : cPriSh;
        }
      }
      plot(a, c, color);
    }
  }

  // Flowing 16-bit biconcave red blood cells strictly clipped inside the lumen walls
  const rbcCount = Math.max(4, Math.floor(span / 14));
  const lumenHalf = Math.max(1.5, baseRadius - 3.5);
  for (let i = 0; i < rbcCount; i += 1) {
    const startPos = seededValue(seed, 100 + i * 5 + 0) * span;
    const speed = 14 + seededValue(seed, 100 + i * 5 + 1) * 16;
    const lane = (seededValue(seed, 100 + i * 5 + 2) * 2 - 1) * Math.max(0.5, lumenHalf - 1.5);
    const bobPhase = seededValue(seed, 100 + i * 5 + 3) * Math.PI * 2;

    const rawAlong = startPos + t * speed;
    const along = Math.floor(((rawAlong % span) + span) % span);
    const center = (topEdges[along] + botEdges[along]) * 0.5;
    const across = Math.round(center + lane + Math.sin(t * 3.1 + bobPhase) * 0.8);

    // 5x3 biconcave pill sprite strictly inside [topEdges[pa] + 2, botEdges[pa] - 2]
    for (let da = -2; da <= 2; da += 1) {
      const pa = along + da;
      if (pa < 0 || pa >= span) continue;
      const minC = topEdges[pa] + 2;
      const maxC = botEdges[pa] - 2;
      for (let dc = -1; dc <= 1; dc += 1) {
        if (Math.abs(da) === 2 && Math.abs(dc) === 1) continue;
        const pc = across + dc;
        if (pc < minC || pc > maxC) continue;

        let cellColor = cDanMid;
        if (dc === -1 && da === -1) {
          cellColor = cSkinHi;
        } else if (dc === -1 && da <= 0) {
          cellColor = cDanHi;
        } else if (dc === 0 && da === 0) {
          cellColor = cPriSh;
        } else if (dc === 1 && da >= 0) {
          cellColor = cDanSh;
        }
        plot(pa, pc, cellColor);
      }
    }
  }
}

function drawSkinPores(layer, pal, t, seed) {
  const { width: w, height: h, data } = layer;
  const cSkinHi = parseHexColor(pal.tones.skin.highlight);
  const cSkinMid = parseHexColor(pal.tones.skin.mid);
  const cSkinSh = parseHexColor(pal.tones.skin.shadow);
  const cOutline = parseHexColor(pal.outline);

  // Directional Bayer-dithered warm skin lighting + crisscross dermal micro-grooves
  const diagSpan = Math.max(1, w + h - 2);
  const spacing = 14;
  const offsetA = seededValue(seed, 21) * spacing;
  const offsetB = seededValue(seed, 22) * spacing;

  for (let py = 0; py < h; py += 1) {
    const bayerRow = BAYER_4X4[py & 3];
    let idx = py * w * 4;
    for (let px = 0; px < w; px += 1) {
      const bVal = bayerRow[px & 3];
      const grad = (px + py) / diagSpan;
      let color = cSkinMid;
      if (grad < 0.35) {
        color = bVal < (grad / 0.35) * 16 ? cSkinMid : cSkinHi;
      } else if (grad > 0.72) {
        color = bVal < ((grad - 0.72) / 0.28) * 16 ? cSkinSh : cSkinMid;
      }

      const waveA = Math.sin(py * 0.12 + px * 0.04) * 0.9;
      const waveB = Math.cos(px * 0.11 - py * 0.05) * 0.9;
      const d1 = (((px + py * 0.65 + offsetA + waveA) % spacing) + spacing) % spacing;
      const d2 = (((px - py * 0.65 + offsetB + waveB) % spacing) + spacing) % spacing;

      if (d1 < 1.05 || d2 < 1.05) {
        color = cSkinSh;
      } else if (((d1 >= 1.05 && d1 < 2.0) || (d2 >= 1.05 && d2 < 2.0)) && bVal < 10) {
        color = cSkinHi;
      }

      data[idx] = color[0];
      data[idx + 1] = color[1];
      data[idx + 2] = color[2];
      data[idx + 3] = 255;
      idx += 4;
    }
  }

  // Seeded recessed pores + occasional fine skin hairs along ridge grid
  const stepX = 14;
  const stepY = 12;
  let poreIdx = 0;
  for (let gy = 4; gy < h - 3; gy += stepY) {
    const rowShift = ((Math.floor(gy / stepY) % 2) * stepX) / 2;
    for (let gx = 4; gx < w - 3; gx += stepX) {
      const jx = Math.floor((seededValue(seed, 400 + poreIdx * 4 + 0) - 0.5) * 6);
      const jy = Math.floor((seededValue(seed, 400 + poreIdx * 4 + 1) - 0.5) * 5);
      const px = clamp(Math.round(gx + rowShift + jx), 2, w - 4);
      const py = clamp(Math.round(gy + jy), 2, h - 4);

      putOpaque(data, w, h, px, py, cOutline);
      putOpaque(data, w, h, px + 1, py, cSkinSh);
      putOpaque(data, w, h, px, py + 1, cSkinSh);
      putOpaque(data, w, h, px + 1, py + 1, cSkinHi);

      if (seededValue(seed, 400 + poreIdx * 4 + 2) < 0.35) {
        const sway = Math.round(Math.sin(t * 1.8 + poreIdx) * 0.4);
        putOpaque(data, w, h, px + 1, py - 1, cOutline);
        putOpaque(data, w, h, px + 2 + sway, py - 2, cSkinSh);
      }
      poreIdx += 1;
    }
  }
}

function drawCircuitGrid(layer, pal, t, seed) {
  const { width: w, height: h, data } = layer;
  const primary = pal.tones.primary;
  const skin = pal.tones.skin;
  const highlight = pal.tones.highlight;

  const cBg = parseHexColor(pal.bg);
  const cBgDark = parseHexColor(pal.bgDark);
  const cPriSh = parseHexColor(primary.shadow);
  const cAccent = parseHexColor(pal.accent);
  const cHiMid = parseHexColor(highlight.mid);
  const cHiHi = parseHexColor(highlight.highlight);

  // Bayer-dithered dark PCB substrate gradient
  const diag = Math.max(1, w + h - 2);
  for (let py = 0; py < h; py += 1) {
    const bayerRow = BAYER_4X4[py & 3];
    let idx = py * w * 4;
    for (let px = 0; px < w; px += 1) {
      const ratio = (px + py) / diag;
      const col = bayerRow[px & 3] < ratio * 16 ? cBgDark : cBg;
      data[idx] = col[0];
      data[idx + 1] = col[1];
      data[idx + 2] = col[2];
      data[idx + 3] = 255;
      idx += 4;
    }
  }

  // Subtle solder-mask alignment dots every 8px
  for (let py = 4; py < h; py += 8) {
    for (let px = 4; px < w; px += 8) {
      putOpaque(data, w, h, px, py, cPriSh);
    }
  }

  // Deterministic PCB traces with 45-degree bends, metallic vias, and animated signal pulses
  const cell = 8;
  const traceCount = Math.max(6, Math.floor((w + h) / 14));

  for (let i = 0; i < traceCount; i += 1) {
    const horizontalStart = seededValue(seed, 800 + i * 9 + 0) > 0.45;
    const copperTone = seededValue(seed, 800 + i * 9 + 1) > 0.65;
    const bodyCol = copperTone ? skin.mid : primary.mid;
    const edgeCol = copperTone ? skin.highlight : primary.highlight;

    const startX = Math.floor(seededValue(seed, 800 + i * 9 + 2) * Math.max(1, Math.floor(w / cell))) * cell + 2;
    const startY = Math.floor(seededValue(seed, 800 + i * 9 + 3) * Math.max(1, Math.floor(h / cell))) * cell + 2;
    const len1 = (2 + Math.floor(seededValue(seed, 800 + i * 9 + 4) * 5)) * cell;
    const bend = (1 + Math.floor(seededValue(seed, 800 + i * 9 + 5) * 2)) * cell;
    const dirX = startX > w * 0.55 ? -1 : startX < w * 0.45 ? 1 : (seededValue(seed, 800 + i * 9 + 6) > 0.5 ? 1 : -1);
    const dirY = startY > h * 0.55 ? -1 : startY < h * 0.45 ? 1 : (seededValue(seed, 800 + i * 9 + 6) > 0.5 ? 1 : -1);
    const len2 = (2 + Math.floor(seededValue(seed, 800 + i * 9 + 7) * 5)) * cell;

    const pts = [];
    if (horizontalStart) {
      const p1x = clamp(startX + len1 * dirX, 2, w - 3);
      const p2x = clamp(p1x + bend * dirX, 2, w - 3);
      const p2y = clamp(startY + bend * dirY, 2, h - 3);
      const p3x = clamp(p2x + len2 * dirX, 2, w - 3);
      pts.push([startX, startY], [p1x, startY], [p2x, p2y], [p3x, p2y]);
    } else {
      const p1y = clamp(startY + len1 * dirY, 2, h - 3);
      const p2x = clamp(startX + bend * dirX, 2, w - 3);
      const p2y = clamp(p1y + bend * dirY, 2, h - 3);
      const p3y = clamp(p2y + len2 * dirY, 2, h - 3);
      pts.push([startX, startY], [startX, p1y], [p2x, p2y], [p2x, p3y]);
    }

    for (let s = 0; s < pts.length - 1; s += 1) {
      const [ax, ay] = pts[s];
      const [bx, by] = pts[s + 1];
      layer.drawLine(ax + 1, ay + 1, bx + 1, by + 1, pal.outline, 1);
      layer.drawLine(ax, ay, bx, by, bodyCol, 1);
    }

    for (const [vx, vy] of [pts[0], pts[pts.length - 1]]) {
      layer.fillRect(vx - 1, vy - 1, 3, 3, bodyCol);
      layer.setPixel(vx - 1, vy - 1, edgeCol);
      layer.setPixel(vx, vy, pal.bgDark);
    }

    let totalLen = 0;
    const segLens = [];
    for (let s = 0; s < pts.length - 1; s += 1) {
      const sl = Math.hypot(pts[s + 1][0] - pts[s][0], pts[s + 1][1] - pts[s][1]);
      segLens.push(sl);
      totalLen += sl;
    }

    if (totalLen > 4) {
      const pulseSpeed = 16 + seededValue(seed, 800 + i * 9 + 8) * 20;
      const phase = seededValue(seed, 900 + i) * totalLen;
      const headDist = (((phase + t * pulseSpeed) % totalLen) + totalLen) % totalLen;

      const sampleAt = (dist) => {
        let acc = 0;
        for (let s = 0; s < segLens.length; s += 1) {
          const sl = segLens[s];
          if (dist <= acc + sl || s === segLens.length - 1) {
            const frac = sl > 0 ? clamp((dist - acc) / sl, 0, 1) : 0;
            return [
              Math.round(pts[s][0] + (pts[s + 1][0] - pts[s][0]) * frac),
              Math.round(pts[s][1] + (pts[s + 1][1] - pts[s][1]) * frac),
            ];
          }
          acc += sl;
        }
        return pts[0];
      };

      for (let tail = 3; tail >= 1; tail -= 1) {
        const td = (((headDist - tail * 2) % totalLen) + totalLen) % totalLen;
        const [tx, ty] = sampleAt(td);
        putOpaque(data, w, h, tx, ty, cHiMid);
      }
      const [hx, hy] = sampleAt(headDist);
      putOpaque(data, w, h, hx, hy, cAccent);
      putOpaque(data, w, h, hx + 1, hy, cHiHi);
    }
  }
}

function drawStarfieldDither(layer, pal, t, seed) {
  const { width: w, height: h, data } = layer;
  const cBg = parseHexColor(pal.bg);
  const cBgDark = parseHexColor(pal.bgDark);
  const cPriSh = parseHexColor(pal.tones.primary.shadow);
  const cPriMid = parseHexColor(pal.tones.primary.mid);
  const cPriHi = parseHexColor(pal.tones.primary.highlight);
  const cSecSh = parseHexColor(pal.tones.secondary.shadow);
  const cSecMid = parseHexColor(pal.tones.secondary.mid);
  const cSecHi = parseHexColor(pal.tones.secondary.highlight);
  const cHiMid = parseHexColor(pal.tones.highlight.mid);
  const cHiHi = parseHexColor(pal.tones.highlight.highlight);
  const cAccent = parseHexColor(pal.accent);

  const nebPhaseX = seededValue(seed, 41) * Math.PI * 2;
  const nebPhaseY = seededValue(seed, 42) * Math.PI * 2;
  const wDenom = Math.max(1, w - 1);
  const hDenom = Math.max(1, h - 1);

  // Dithered deep-space nebula backdrop (curved multi-band Bayer 4x4 clouds)
  for (let py = 0; py < h; py += 1) {
    const ny = py / hDenom;
    const bayerRow = BAYER_4X4[py & 3];
    let idx = py * w * 4;
    for (let px = 0; px < w; px += 1) {
      const nx = px / wDenom;
      const bVal = bayerRow[px & 3];

      const wave =
        0.5 +
        0.32 * Math.sin(nx * 4.2 + ny * 2.6 + nebPhaseX) +
        0.22 * Math.cos(nx * 2.3 - ny * 4.8 + nebPhaseY);
      const cloud = clamp(wave, 0, 1);

      let color = cBgDark;
      if (cloud < 0.42) {
        color = bVal < (cloud / 0.42) * 16 ? cBg : cBgDark;
      } else if (cloud < 0.74) {
        color = bVal < ((cloud - 0.42) / 0.32) * 16 ? cPriSh : cBg;
      } else {
        const cyanWisp = Math.sin(nx * 6.0 - ny * 5.0 + nebPhaseX) > 0.25;
        color = bVal < ((cloud - 0.74) / 0.26) * 11 ? (cyanWisp ? cSecSh : cPriMid) : cPriSh;
      }

      data[idx] = color[0];
      data[idx + 1] = color[1];
      data[idx + 2] = color[2];
      data[idx + 3] = 255;
      idx += 4;
    }
  }

  // 3 depth tiers of deterministic twinkling stars
  const starCount = clamp(Math.floor((w * h) / 65), 14, 140);

  for (let i = 0; i < starCount; i += 1) {
    const tier = seededValue(seed, 600 + i * 7 + 0);
    const baseX = seededValue(seed, 600 + i * 7 + 1) * w;
    const baseY = seededValue(seed, 600 + i * 7 + 2) * h;
    const twinkleFreq = 1.6 + seededValue(seed, 600 + i * 7 + 3) * 3.8;
    const twinklePhase = seededValue(seed, 600 + i * 7 + 4) * Math.PI * 2;
    const driftSpeed = tier > 0.85 ? 1.8 : tier > 0.45 ? 1.0 : 0.4;

    const sx = Math.floor((((baseX - t * driftSpeed) % w) + w) % w);
    const sy = Math.floor(baseY);
    const tw = 0.5 + 0.5 * Math.sin(t * twinkleFreq + twinklePhase);

    if (tier < 0.5) {
      if (tw > 0.3) {
        putOpaque(data, w, h, sx, sy, tw > 0.75 ? cPriHi : cPriMid);
      }
    } else if (tier < 0.86) {
      const warm = seededValue(seed, 600 + i * 7 + 5) > 0.5;
      const col = tw > 0.65
        ? (warm ? cHiHi : cSecHi)
        : (warm ? cHiMid : cSecMid);
      putOpaque(data, w, h, sx, sy, col);
    } else {
      putOpaque(data, w, h, sx, sy, cHiHi);
      if (tw > 0.35) {
        const armCol = tw > 0.7 ? cAccent : cSecHi;
        putOpaque(data, w, h, sx - 1, sy, armCol);
        putOpaque(data, w, h, sx + 1, sy, armCol);
        putOpaque(data, w, h, sx, sy - 1, armCol);
        putOpaque(data, w, h, sx, sy + 1, armCol);
      }
      if (tw > 0.82) {
        putOpaque(data, w, h, sx - 2, sy, cPriHi);
        putOpaque(data, w, h, sx + 2, sy, cPriHi);
        putOpaque(data, w, h, sx, sy - 2, cPriHi);
        putOpaque(data, w, h, sx, sy + 2, cPriHi);
      }
    }
  }
}

/**
 * Draws a rich 16-bit procedural organic/environmental surface strictly inside `rect`.
 * Supported kinds: 'epidermis_bricks', 'collagen_waves', 'blood_vessel',
 * 'skin_pores', 'circuit_grid', 'starfield_dither'.
 *
 * @param {PixelBuffer} buf
 * @param {string} kind
 * @param {{ x: number, y: number, w: number, h: number }} rect
 * @param {string|object} palette
 * @param {number} [t=0]
 * @param {number|string} [seed=0]
 * @returns {PixelBuffer}
 */
export function drawOrganicSurface(buf, kind, rect, palette, t = 0, seed = 0) {
  if (!buf || !rect) return buf;
  const rx = Math.floor(rect.x ?? 0);
  const ry = Math.floor(rect.y ?? 0);
  const rw = Math.floor(rect.w ?? rect.width ?? 0);
  const rh = Math.floor(rect.h ?? rect.height ?? 0);
  if (rw <= 0 || rh <= 0) return buf;

  const pal = getPalette(palette);
  const time = Number.isFinite(t) ? t : 0;
  const layer = new PixelBuffer(rw, rh);

  switch (kind) {
    case 'epidermis_bricks':
      drawEpidermisBricks(layer, pal, time, seed);
      break;
    case 'collagen_waves':
      drawCollagenWaves(layer, pal, time, seed);
      break;
    case 'blood_vessel':
      drawBloodVessel(layer, pal, time, seed);
      break;
    case 'skin_pores':
      drawSkinPores(layer, pal, time, seed);
      break;
    case 'circuit_grid':
      drawCircuitGrid(layer, pal, time, seed);
      break;
    case 'starfield_dither':
      drawStarfieldDither(layer, pal, time, seed);
      break;
    default:
      throw new Error(
        `Unknown organic surface kind "${kind}". Valid kinds: ${ORGANIC_SURFACE_KINDS.join(', ')}`,
      );
  }

  buf.compositeFrom(layer, rx, ry);
  return buf;
}
