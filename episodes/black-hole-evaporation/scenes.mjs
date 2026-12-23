/**
 * Reference Episode 2 (English): "How Black Holes Evaporate"
 * 4 scenes (~18.1s total): cosmic accretion disk (with "100%" & "10^67 years" for
 * authentic Kokoro-82M verification), dialogue-free zoom_dive transition beat, multi-beat
 * quantum Hawking pair production + shrinking blazing finale, and glitch_rewind seamless loop.
 * Pure stateless seek(t) PixelBuffer(180x320) art — zero Math.random(), zero cross-frame state.
 */

import { clamp, easeInOut, easeOutCubic, lerp } from '../../engine/core/easing.mjs';
import { seededValue } from '../../engine/core/random.mjs';
import { BAYER_4X4 } from '../../engine/gfx/pixel-buffer.mjs';

// ---------------------------------------------------------------------------
// Multi-Frame 9x9 Quantum Particle ASCII Sprites (Hawking Photon & Anti-Particle)
// ---------------------------------------------------------------------------

const PHOTON_FRAMES = [
  [
    '....C....',
    '....G....',
    '..C.W.C..',
    '...GWG...',
    'CGWWWWWGC',
    '...GWG...',
    '..C.W.C..',
    '....G....',
    '....C....',
  ],
  [
    '....B....',
    '..C.C.C..',
    '...GWG...',
    '.CWWWWWGC',
    'B.WWWWW.B',
    '.CWWWWWGC',
    '...GWG...',
    '..C.C.C..',
    '....B....',
  ],
];

const PHOTON_MAP = Object.freeze({
  W: '#ffffff',
  G: '#fff1b8',
  C: '#7cd4e8',
  B: '#348aa7',
});

const ANTIPARTICLE_FRAMES = [
  [
    '...HHH...',
    '.HHMMMHH.',
    '.HMDDDMH.',
    'HMDDWDDMH',
    'HMDWDWDMH',
    'HMDDWDDMH',
    '.SMDDDMS.',
    '.SSMMMSS.',
    '...SSS...',
  ],
  [
    '...MMM...',
    '.HHMMMHH.',
    '.HMWDWMS.',
    'HMDWDDDMH',
    'HMDDWDDMH',
    'HMDDDWDMH',
    '.SMDDWMS.',
    '.SSMMMSS.',
    '...SSS...',
  ],
];

const ANTIPARTICLE_MAP = Object.freeze({
  W: '#ffd6e5',
  H: '#f77ea3',
  M: '#c93b6b',
  S: '#7d1e4a',
  D: '#14081f',
});

// ---------------------------------------------------------------------------
// Shared Cosmic Pixel-Art Helpers
// ---------------------------------------------------------------------------

function drawGravitationalLensGlow(buf, cx, cy, outerR, t, p) {
  const pulse = 0.5 + 0.5 * Math.sin(t * 2.8);
  const y0 = Math.max(0, Math.floor(cy - outerR));
  const y1 = Math.min(buf.height - 1, Math.ceil(cy + outerR));
  const x0 = Math.max(0, Math.floor(cx - outerR));
  const x1 = Math.min(buf.width - 1, Math.ceil(cx + outerR));

  for (let y = y0; y <= y1; y += 1) {
    const dy = y - cy;
    const bRow = BAYER_4X4[y & 3];
    for (let x = x0; x <= x1; x += 1) {
      const dx = x - cx;
      const dist = Math.hypot(dx, dy);
      if (dist > outerR) continue;
      const norm = dist / outerR;
      const weight = (1 - norm) * (0.48 + pulse * 0.14);
      if (bRow[x & 3] < weight * 16) {
        const col =
          norm < 0.48
            ? p.tones.danger.shadow
            : norm < 0.76
              ? p.tones.primary.shadow
              : p.tones.secondary.shadow;
        buf.blendPixel(x, y, col, 0.55);
      }
    }
  }

  // Subtle distorted Einstein rings around black hole
  for (const ringR of [outerR * 0.62, outerR * 0.84]) {
    const steps = Math.round(ringR * 4.5);
    for (let i = 0; i < steps; i += 2) {
      const a = (i / steps) * Math.PI * 2 + t * 0.18;
      const rx = Math.round(cx + Math.cos(a) * ringR);
      const ry = Math.round(cy + Math.sin(a) * ringR * 0.92);
      buf.blendPixel(rx, ry, p.tones.primary.highlight, 0.28);
    }
  }
}

function drawAccretionDiskHalf(buf, cx, cy, rxOuter, ryOuter, rxInner, ryInner, frontHalf, t, p) {
  const yStart = Math.max(0, Math.floor(cy - ryOuter - 2));
  const yEnd = Math.min(buf.height - 1, Math.ceil(cy + ryOuter + 2));
  const xStart = Math.max(0, Math.floor(cx - rxOuter - 2));
  const xEnd = Math.min(buf.width - 1, Math.ceil(cx + rxOuter + 2));

  for (let y = yStart; y <= yEnd; y += 1) {
    const dy = y - cy;
    if (frontHalf && dy < 0) continue;
    if (!frontHalf && dy > 0) continue;
    const bRow = BAYER_4X4[y & 3];

    for (let x = xStart; x <= xEnd; x += 1) {
      const dx = x - cx;
      const outerD = (dx * dx) / (rxOuter * rxOuter) + (dy * dy) / (ryOuter * ryOuter);
      const innerD = (dx * dx) / (rxInner * rxInner) + (dy * dy) / (ryInner * ryInner);
      if (outerD > 1 || innerD < 1) continue;

      const radial = clamp((Math.sqrt(outerD) - rxInner / rxOuter) / (1 - rxInner / rxOuter), 0, 1);
      const angle = Math.atan2(dy / ryOuter, dx / rxOuter);
      const swirl = Math.sin(angle * 4 - t * 4.6 + radial * 9.0) * 0.14;
      // Relativistic Doppler beaming makes left approaching side hotter & brighter
      const doppler = clamp(-dx / rxOuter, -1, 1) * 0.16;
      const heat = clamp(1 - radial + swirl + doppler, 0, 1);
      const bVal = bRow[x & 3];

      let color = p.tones.danger.shadow;
      if (heat > 0.82) {
        color = bVal < 11 ? '#fff7d6' : p.tones.highlight.highlight;
      } else if (heat > 0.62) {
        color = bVal < 9 ? p.tones.highlight.highlight : p.tones.highlight.mid;
      } else if (heat > 0.42) {
        color = bVal < 9 ? p.tones.highlight.mid : p.tones.highlight.shadow;
      } else if (heat > 0.22) {
        color = bVal < 8 ? p.tones.danger.mid : p.tones.danger.shadow;
      } else if (bVal >= 9) {
        continue;
      }

      buf.setPixel(x, y, color);
    }
  }
}

function drawLensedArch(buf, cx, cy, bhRadius, t, p) {
  // Relativistic bent upper & lower photon arches curving over the event horizon
  const archR = bhRadius + 10;
  const xStart = Math.max(0, Math.floor(cx - archR - 2));
  const xEnd = Math.min(buf.width - 1, Math.ceil(cx + archR + 2));
  const yStart = Math.max(0, Math.floor(cy - archR - 2));
  const yEnd = Math.min(buf.height - 1, Math.ceil(cy + archR + 2));

  for (let y = yStart; y <= yEnd; y += 1) {
    const dy = y - cy;
    const bRow = BAYER_4X4[y & 3];
    for (let x = xStart; x <= xEnd; x += 1) {
      const dx = x - cx;
      const dist = Math.hypot(dx, dy * 1.06);
      if (dist < bhRadius || dist > archR) continue;
      // Stronger arch over top and subtle inverted arch below
      const vertBias = Math.abs(dy) / Math.max(1, dist);
      if (vertBias < 0.22) continue;
      const frac = (dist - bhRadius) / (archR - bhRadius);
      const doppler = clamp(-dx / archR, -1, 1) * 0.14;
      const swirl = Math.sin(Math.atan2(dy, dx) * 5 + t * 3.8) * 0.1;
      const heat = clamp(1 - frac + doppler + swirl, 0, 1);

      if (heat > 0.72) {
        buf.setPixel(x, y, p.tones.highlight.highlight);
      } else if (heat > 0.48) {
        buf.setPixel(x, y, bRow[x & 3] < 10 ? p.tones.highlight.mid : p.tones.highlight.shadow);
      } else if (heat > 0.24 && bRow[x & 3] < 9) {
        buf.setPixel(x, y, p.tones.danger.mid);
      }
    }
  }
}

function drawEventHorizonCore(buf, cx, cy, radius, t, p, hotFactor = 0) {
  // Incandescent photon ring
  const ringR = radius + 1.5;
  const steps = Math.max(40, Math.round(ringR * 7));
  for (let i = 0; i < steps; i += 1) {
    const a = (i / steps) * Math.PI * 2;
    const shimmer = 0.5 + 0.5 * Math.sin(a * 6 - t * 8);
    const rx = Math.round(cx + Math.cos(a) * ringR);
    const ry = Math.round(cy + Math.sin(a) * ringR);
    const col =
      hotFactor > 0.5
        ? shimmer > 0.45
          ? '#ffffff'
          : '#7cd4e8'
        : shimmer > 0.55
          ? '#fff7d6'
          : p.accent;
    buf.setPixel(rx, ry, col);
  }

  // Pitch-black void interior
  buf.fillCircle(cx, cy, radius, '#05050d');

  // Razor-sharp inner violet-blue shadow contour on bottom-right edge
  for (let i = 0; i < steps; i += 2) {
    const a = (i / steps) * Math.PI * 2;
    if (Math.cos(a) < -0.15) {
      const rx = Math.round(cx + Math.cos(a) * (radius - 0.5));
      const ry = Math.round(cy + Math.sin(a) * (radius - 0.5));
      buf.setPixel(rx, ry, hotFactor > 0.4 ? '#fff1b8' : p.tones.highlight.mid);
    }
  }
}

function drawBlazingFinale(buf, state, { showCallout = true } = {}) {
  const { gfx, palette: p, t, beatProgress, seed } = state;
  const cx = 82;
  const cy = 144;

  gfx.surface('starfield_dither', { x: 0, y: 0, w: 180, h: 320 }, p, t * 1.4, `${seed}:finale-stars`);

  const shrinkP = easeOutCubic(clamp(beatProgress / 0.62, 0, 1));
  const burstP = clamp((beatProgress - 0.24) / 0.76, 0, 1);
  const bhRadius = Math.max(2.5, lerp(16, 2.5, shrinkP));

  // Intense expanding thermal radiation glow
  drawGravitationalLensGlow(buf, cx, cy, Math.round(lerp(56, 78, shrinkP)), t * 2, p);

  // Rapid concentric Hawking radiation waves pulsing outward
  gfx.radarPulse(cx, cy, 86, (t * 1.4) % 1, '#7cd4e8');
  gfx.radarPulse(cx, cy, 74, (t * 1.4 + 0.35) % 1, '#fff1b8');
  gfx.radarPulse(cx, cy, 62, (t * 1.4 + 0.7) % 1, '#f77ea3');

  // Shrinking superheated white-blue accretion ring
  const diskRx = Math.round(lerp(56, 16, shrinkP));
  const diskRy = Math.round(lerp(13, 5, shrinkP));
  drawAccretionDiskHalf(buf, cx, cy, diskRx, diskRy, bhRadius, Math.max(2, bhRadius * 0.32), false, t * 2.5, p);
  drawEventHorizonCore(buf, cx, cy, bhRadius, t * 2.5, p, shrinkP);
  drawAccretionDiskHalf(buf, cx, cy, diskRx, diskRy, bhRadius, Math.max(2, bhRadius * 0.32), true, t * 2.5, p);

  // Escaping high-energy Hawking photon sprites shooting out radially
  const photonSpokes = 6;
  for (let i = 0; i < photonSpokes; i += 1) {
    const a = (i / photonSpokes) * Math.PI * 2 + t * 0.7;
    const dist = bhRadius + 10 + ((t * 36 + i * 11) % 58);
    const px = Math.round(cx + Math.cos(a) * dist);
    const py = Math.round(cy + Math.sin(a) * dist);
    const frame = gfx.selectSpriteFrame(PHOTON_FRAMES, t + i * 0.2, 8);
    gfx.sprite(frame, PHOTON_MAP, px - 4, py - 4, { scale: 1, outlineHex: p.outline });
  }

  // Blazing final gamma burst rays & particle storm
  if (burstP > 0) {
    const rayCount = 24;
    const maxRay = lerp(24, 96, easeOutCubic(burstP));
    for (let i = 0; i < rayCount; i += 1) {
      const a = (i / rayCount) * Math.PI * 2 + seededValue(seed, i) * 0.14;
      const len = maxRay * (0.55 + seededValue(seed, 100 + i) * 0.55);
      const col = i % 3 === 0 ? '#ffffff' : i % 2 === 0 ? '#fff1b8' : '#7cd4e8';
      buf.drawLine(cx, cy, cx + Math.cos(a) * len, cy + Math.sin(a) * len, col, i % 4 === 0 ? 2 : 1);
    }

    const coreFlashR = Math.round(lerp(8, 28, Math.sin(burstP * Math.PI)));
    if (coreFlashR > 2) {
      buf.fillCircle(cx, cy, coreFlashR + 6, '#7cd4e8', 0.35);
      buf.fillCircle(cx, cy, coreFlashR, '#fff1b8', 0.85);
      buf.fillCircle(cx, cy, Math.max(2, Math.round(coreFlashR * 0.55)), '#ffffff', 1);
    }

    const burstSparks = gfx.particleBurst({
      seed: `${seed}:final-flash`,
      t: burstP * 0.9,
      originX: cx,
      originY: cy,
      count: 40,
      speed: 92,
      gravity: 0,
      life: 1.0,
      spread: Math.PI * 2,
    });
    for (const sp of burstSparks) {
      const col = sp.id % 3 === 0 ? '#ffffff' : sp.id % 2 === 0 ? '#7cd4e8' : '#f77ea3';
      buf.fillRect(Math.round(sp.x), Math.round(sp.y), sp.size, sp.size, col, sp.alpha);
    }
  }

  // Deterministic camera rumble intensifying before evaporation burst
  const shakeAmp = lerp(0.5, 2.2, shrinkP) * (1 - burstP * 0.4);
  const cam = gfx.cameraTransform({ zoom: 1 + shrinkP * 0.04, shakeAmp, t, seed });
  gfx.applyCamera(cam, p.bgDark);

  if (showCallout) {
    state.ui.callout({
      label: 'HAWKING FLASH',
      targetX: cx,
      targetY: cy - Math.round(bhRadius),
      labelX: 80,
      labelY: 78,
      color: '#fff1b8',
    });
  }
}

// ---------------------------------------------------------------------------
// Episode Definition (4 scenes, ~18.1s total)
// ---------------------------------------------------------------------------

export const episode = {
  scenes: [
    // Scene 1: Sun-mass black hole with 3-tone glowing accretion disk & gravitational lens rings
    {
      id: 'accretion-disk',
      transitionIn: 'none',
      hudTime: { icon: 'play', label: 'YEAR 0' },
      meters: [{ label: 'MASS', from: 1.0, to: 0.95, color: '#f6c667' }],
      dialogue: 'A SUN-MASS BLACK HOLE NEEDS OVER 10^67 YEARS TO VANISH 100%.',
      ttsText: 'A sun-mass black hole needs over 10 to the 67th years to vanish 100%.',
      minDuration: 4.0,
      sfxCues: [
        { at: 0.14, name: 'pulse' },
        { at: 0.72, name: 'spark' },
      ],
      draw(buf, state) {
        const { gfx, palette: p, t, seed } = state;
        const cx = 82;
        const cy = 148;
        const bhRadius = 21;

        gfx.surface('starfield_dither', { x: 0, y: 0, w: 180, h: 320 }, p, t, `${seed}:stars`);

        // Outer relativistic lensing halo + bent Einstein rings
        drawGravitationalLensGlow(buf, cx, cy, 62, t, p);

        // Relativistic bent upper & lower photon arches
        drawLensedArch(buf, cx, cy, bhRadius, t, p);

        // Back half of 3-tone glowing accretion disk
        drawAccretionDiskHalf(buf, cx, cy, 66, 15, bhRadius + 1, 6, false, t, p);

        // Pitch-black event horizon with shimmering photon ring
        drawEventHorizonCore(buf, cx, cy, bhRadius, t, p, 0);

        // Front half of accretion disk slicing in front of the black hole equator
        drawAccretionDiskHalf(buf, cx, cy, 66, 15, bhRadius + 1, 6, true, t, p);

        // Orbiting incandescent plasma streaks along the front accretion flow
        const plasma = gfx.flow({
          seed: `${seed}:plasma`,
          t,
          points: [
            [cx - 60, cy + 2],
            [cx - 24, cy + 12],
            [cx + 24, cy + 12],
            [cx + 60, cy + 2],
          ],
          count: 18,
          speed: 44,
          jitter: 2.5,
        });
        for (const pt of plasma) {
          const col = pt.id % 3 === 0 ? '#ffffff' : pt.id % 2 === 0 ? '#fff1b8' : p.tones.highlight.mid;
          buf.fillRect(Math.round(pt.x), Math.round(pt.y), pt.size, 1, col);
        }

        state.ui.callout({
          label: 'ACCRETION DISK',
          targetX: cx + 44,
          targetY: cy + 6,
          labelX: 74,
          labelY: 94,
          color: p.accent,
        });
      },
    },

    // Scene 2: Dialogue-free kinetic zoom_dive transition down to the quantum event horizon
    {
      id: 'horizon-zoom-dive',
      transitionIn: 'zoom_dive',
      hudTime: { icon: 'ff', label: 'ZOOM IN' },
      meters: [{ label: 'MASS', from: 0.95, to: 0.95, color: '#f6c667' }],
      dialogue: '',
      minDuration: 1.6,
      sfxCues: [{ at: 0.1, name: 'zoom_whoosh' }],
      draw(buf, state) {
        const { gfx, palette: p, t, sceneProgress, seed } = state;

        gfx.surface('starfield_dither', { x: 0, y: 0, w: 180, h: 320 }, p, t * 2.2, `${seed}:dive`);

        // Massive curved event horizon swelling upward as camera dives to the quantum boundary
        const hCx = 56;
        const hCy = Math.round(lerp(278, 232, easeOutCubic(sceneProgress)));
        const hR = Math.round(lerp(76, 118, easeOutCubic(sceneProgress)));

        // Glowing horizon shear ring
        for (let band = 14; band >= 1; band -= 1) {
          const col =
            band > 9
              ? p.tones.danger.shadow
              : band > 5
                ? p.tones.danger.mid
                : band > 2
                  ? p.tones.highlight.mid
                  : '#fff1b8';
          buf.fillCircle(hCx, hCy, hR + band, col, band > 6 ? 0.35 : 0.78);
        }
        buf.fillCircle(hCx, hCy, hR, '#05050d');

        // Vacuum energy sparks flashing along the approaching horizon rim
        const foam = gfx.particleBurst({
          seed: `${seed}:foam`,
          t: 0.1 + sceneProgress * 0.85,
          originX: 88,
          originY: 146,
          count: 24,
          speed: 72,
          gravity: 0,
          life: 1.1,
          spread: Math.PI * 2,
        });
        for (const sp of foam) {
          const col = sp.id % 3 === 0 ? '#7cd4e8' : sp.id % 2 === 0 ? '#fff1b8' : '#f77ea3';
          buf.fillRect(Math.round(sp.x), Math.round(sp.y), sp.size, sp.size, col, sp.alpha);
        }
      },
    },

    // Scene 3 (MULTI-BEAT): Quantum pair splitting at event horizon -> Shrinking blazing finale
    {
      id: 'hawking-evaporation',
      transitionIn: 'hard_cut',
      beats: [
        {
          id: 'quantum-pairs',
          hudTime: { icon: 'play', label: 'QUANTUM EDGE' },
          meters: [{ label: 'MASS', from: 0.95, to: 0.15, color: '#f0ad4e' }],
          dialogue: 'QUANTUM PAIRS SPLIT: ONE FALLS IN, ONE ESCAPES AS LIGHT.',
          ttsText: 'Quantum pairs split at the horizon: one falls in, and one escapes as light.',
          minDuration: 4.8,
          sfxCues: [
            { at: 0.14, name: 'pop' },
            { at: 0.46, name: 'spark' },
            { at: 0.78, name: 'pulse' },
          ],
        },
        {
          id: 'final-burst',
          hudTime: { icon: 'ff', label: 'FINAL SECOND' },
          meters: [{ label: 'MASS', from: 0.15, to: 0.02, color: '#f77ea3' }],
          dialogue: 'AS IT SHRINKS, IT HEATS UP AND EXPLODES IN A BRIGHT FLASH.',
          ttsText: 'As it shrinks, it heats up and explodes in a bright flash.',
          minDuration: 5.4,
          sfxCues: [
            { at: 0.25, name: 'alert' },
            { at: 0.65, name: 'crack' },
            { at: 0.86, name: 'ding' },
          ],
        },
      ],
      draw(buf, state) {
        const { gfx, palette: p, t, beatId, beatProgress, seed } = state;

        if (beatId === 'final-burst') {
          drawBlazingFinale(buf, state, { showCallout: true });
          return;
        }

        // Beat 1 (QUANTUM EDGE): Close-up on the sweeping curved Event Horizon
        gfx.surface('starfield_dither', { x: 0, y: 0, w: 180, h: 320 }, p, t, `${seed}:q-stars`);

        const hCx = 24;
        const hCy = 252;
        const hR = 114;

        // Warped violet-cyan spacetime grid arcs curving down into the horizon
        for (let g = 0; g < 5; g += 1) {
          const arcR = hR + 18 + g * 18;
          for (let deg = -82; deg <= 8; deg += 2) {
            const rad = (deg * Math.PI) / 180;
            const gx = Math.round(hCx + Math.cos(rad) * arcR);
            const gy = Math.round(hCy + Math.sin(rad) * arcR);
            if (((gx + gy) & 1) === 0) {
              buf.blendPixel(gx, gy, p.tones.primary.mid, 0.34);
            }
          }
        }

        // Bayer-dithered glowing accretion/ergosphere shear band hugging the event horizon (full height to y=320)
        for (let y = 96; y < 320; y += 1) {
          const dy = y - hCy;
          const bRow = BAYER_4X4[y & 3];
          for (let x = 0; x < 180; x += 1) {
            const dx = x - hCx;
            const dist = Math.hypot(dx, dy);
            if (dist < hR) {
              buf.setPixel(x, y, '#05050d');
            } else if (dist < hR + 20) {
              const frac = (dist - hR) / 20;
              const swirl = Math.sin(Math.atan2(dy, dx) * 10 - t * 4.2) * 0.1;
              const heat = clamp(1 - frac + swirl, 0, 1);
              const bVal = bRow[x & 3];
              if (heat > 0.85) {
                buf.setPixel(x, y, '#fff7d6');
              } else if (heat > 0.62) {
                buf.setPixel(x, y, bVal < 10 ? p.tones.highlight.mid : p.tones.highlight.shadow);
              } else if (heat > 0.36 && bVal < 11) {
                buf.setPixel(x, y, p.tones.danger.mid);
              } else if (heat > 0.14 && bVal < 7) {
                buf.blendPixel(x, y, p.tones.danger.shadow, 0.7);
              }
            }
          }
        }

        // Subtle dark violet curvature ripples inside the pitch-black horizon edge
        for (let deg = -78; deg <= 4; deg += 3) {
          const rad = (deg * Math.PI) / 180;
          const rx = Math.round(hCx + Math.cos(rad) * (hR - 4));
          const ry = Math.round(hCy + Math.sin(rad) * (hR - 4));
          buf.blendPixel(rx, ry, p.tones.primary.shadow, 0.45);
        }

        // Escaping Hawking radiation photon stream flowing outward along curved trajectories
        const photonFlow = gfx.flow({
          seed: `${seed}:hawking-out`,
          t,
          points: [
            [78, 146],
            [96, 128],
            [118, 110],
            [144, 88],
          ],
          count: 14,
          speed: 32,
          jitter: 2.2,
        });
        for (const pt of photonFlow) {
          const col = pt.id % 3 === 0 ? '#ffffff' : pt.id % 2 === 0 ? '#7cd4e8' : '#fff1b8';
          buf.fillRect(Math.round(pt.x), Math.round(pt.y), pt.size, pt.size, col);
        }

        // Infalling negative-energy anti-particle absorption trail plunging across horizon
        const infallFlow = gfx.flow({
          seed: `${seed}:anti-in`,
          t,
          points: [
            [78, 146],
            [68, 164],
            [54, 184],
            [38, 204],
          ],
          count: 10,
          speed: 24,
          jitter: 1.6,
        });
        for (const pt of infallFlow) {
          const col = pt.id % 2 === 0 ? '#f77ea3' : '#c93b6b';
          buf.fillRect(Math.round(pt.x), Math.round(pt.y), pt.size, pt.size, col);
        }

        // Hero virtual particle-antiparticle pair continuously cycling right at center horizon edge
        const pairPhase = clamp(0.28 + ((beatProgress * 1.45) % 0.72), 0.25, 0.98);
        const spawnX = 80;
        const spawnY = 145;

        // Quantum creation burst right at spawn point
        const popPhase = t * 1.2;
        const popPeriod = 0.85;
        const popCycleIdx = Math.floor(popPhase / popPeriod);
        const popT = popPhase - popCycleIdx * popPeriod;
        const popSparks = gfx.particleBurst({
          seed: `${seed}:qpop:${popCycleIdx}`,
          t: popT,
          originX: spawnX,
          originY: spawnY,
          count: 12,
          speed: 24,
          gravity: 0,
          life: 0.82,
          spread: Math.PI * 2,
        });
        for (const sp of popSparks) {
          const col = sp.id % 2 === 0 ? '#fff1b8' : '#7cd4e8';
          buf.fillRect(Math.round(sp.x), Math.round(sp.y), sp.size, sp.size, col, sp.alpha);
        }

        // Hero escaping Hawking photon sprite (curving up-right)
        const phX = Math.round(lerp(spawnX + 6, 126, easeOutCubic(pairPhase)));
        const phY = Math.round(lerp(spawnY - 6, 102, easeOutCubic(pairPhase)) + Math.sin(t * 9) * 2);
        const phFrame = gfx.selectSpriteFrame(PHOTON_FRAMES, t, 8);
        gfx.sprite(phFrame, PHOTON_MAP, phX - 4, phY - 4, { scale: 1, outlineHex: p.outline });

        // Hero infalling anti-particle sprite (plunging down-left into dark horizon)
        const apX = Math.round(lerp(spawnX - 4, 54, easeInOut(pairPhase)));
        const apY = Math.round(lerp(spawnY + 6, 180, easeInOut(pairPhase)));
        const apFrame = gfx.selectSpriteFrame(ANTIPARTICLE_FRAMES, t, 6);
        gfx.sprite(apFrame, ANTIPARTICLE_MAP, apX - 4, apY - 4, { scale: 1, outlineHex: p.outline });

        // Secondary quantum pairs along upper-left and lower-right horizon arc (clear of callout leader lines)
        const secondaryPairs = [
          { sx: 22, sy: 138, outDx: 8, outDy: -26, inDx: -6, inDy: 24, offset: 0.35 },
          { sx: 112, sy: 174, outDx: 24, outDy: -16, inDx: -20, inDy: 14, offset: 0.7 },
        ];
        for (const pair of secondaryPairs) {
          const pFrac = (t * 0.55 + pair.offset) % 1;
          const ox = Math.round(pair.sx + pair.outDx * easeOutCubic(pFrac));
          const oy = Math.round(pair.sy + pair.outDy * easeOutCubic(pFrac));
          const ix = Math.round(pair.sx + pair.inDx * easeInOut(pFrac));
          const iy = Math.round(pair.sy + pair.inDy * easeInOut(pFrac));
          gfx.sprite(phFrame, PHOTON_MAP, ox - 4, oy - 4, { scale: 1, outlineHex: p.outline });
          gfx.sprite(apFrame, ANTIPARTICLE_MAP, ix - 4, iy - 4, { scale: 1, outlineHex: p.outline });
        }

        // Crisp non-overlapping diagram callouts inside Safe Zone
        state.ui.callout({
          label: 'PHOTON',
          targetX: phX,
          targetY: phY,
          labelX: 102,
          labelY: 70,
          color: '#7cd4e8',
        });
        state.ui.callout({
          label: 'EVENT HORIZON',
          targetX: 50,
          targetY: 144,
          labelX: 12,
          labelY: 88,
          color: p.accent,
        });
        state.ui.callout({
          label: 'ANTI-PARTICLE',
          targetX: apX,
          targetY: apY,
          labelX: 72,
          labelY: 196,
          color: '#f77ea3',
        });
      },
    },

    // Scene 4: REWIND — Seamless VHS/CRT glitch rewind converging byte-identically to frame 0
    {
      id: 'rewind-loop',
      transitionIn: 'glitch_rewind',
      hudTime: { icon: 'rewind', label: 'REWIND' },
      meters: [],
      dialogue: '',
      minDuration: 1.6,
      sfxCues: [{ at: 0.1, name: 'glitch_rewind' }],
      draw(buf, state) {
        drawBlazingFinale(buf, { ...state, beatProgress: 0.88 }, { showCallout: false });
      },
    },
  ],
};
