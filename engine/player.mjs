/**
 * Shared 16-bit RPG Episode Player (`seek2mp4` bridge + Interactive Web Player).
 * Manages the unified PixelBuffer(180, 320) lifecycle, transitions (zoom_dive, glitch_rewind),
 * optional 360x640 portrait layer, 360x640 UI layer compositing, and synchronous window.ready / window.__fx bootstrap.
 * Pure browser- and Node-compatible ESM (zero node:* imports).
 */

import {
  DEFAULT_FPS,
  PIXEL_WIDTH,
  PIXEL_HEIGHT,
  TEXT_WIDTH,
  TEXT_HEIGHT,
} from './core/constants.mjs';
import { clamp } from './core/easing.mjs';
import { normalizeEpisode } from './core/normalize.mjs';
import { computeDefaultTiming, resolveTimelineState } from './core/timeline.mjs';
import { createStageCompositor } from './core/surface.mjs';
import {
  PixelBuffer,
  getPalette,
  createGfxToolkit,
  applyCameraToBuffer,
  drawZoomDiveTransition,
  zoomDiveScale,
  applyGlitchRewind,
} from './gfx/index.mjs';
import {
  drawHud,
  drawDialogueBox,
  drawCallouts,
  drawWatermark,
  drawSafeZoneOverlay,
} from './ui/index.mjs';

const ZOOM_DIVE_INTRO_SEC = 0.45;
const SLUG_RE = /^[a-zA-Z0-9_-]+$/;

/**
 * Parses `player.html` query parameters cleanly.
 * @param {string} [search='']
 * @returns {{ episode: string|null, timing: string|null, render: boolean, safeZone: boolean }}
 */
export function parsePlayerParams(search = '') {
  const params = new URLSearchParams(search);
  const rawEpisode = params.get('episode');
  const rawTiming = params.get('timing');
  const rawRender = params.get('render');
  const rawSafeZone = params.get('safeZone');

  return {
    episode: rawEpisode ? rawEpisode.trim() : null,
    timing: rawTiming ? rawTiming.trim() : null,
    render: rawRender === '1' || rawRender === 'true',
    safeZone: rawSafeZone === '1' || rawSafeZone === 'true',
  };
}

/**
 * Runs one scene's `draw(buf, state)` at time `t` into a fresh PixelBuffer, before transitions
 * and the UI layer. Shared by the player and the episode validator.
 *
 * @param {{ meta: object, episode: object, timing: object, t: number, palette: object, scratchCtx?: object|null }} options
 *   `episode` must already be normalized.
 */
export function drawSceneStage({ meta, episode, timing, t, palette, scratchCtx = null }) {
  const timelineState = resolveTimelineState(episode, timing, t);
  const scene =
    episode.scenes.find((s) => s.id === timelineState.sceneId) ??
    episode.scenes[timelineState.sceneIndex] ??
    null;
  const beat =
    scene?.beats?.find((b) => b.id === timelineState.beatId) ??
    scene?.beats?.[timelineState.beatIndex] ??
    null;

  // Fresh unified 180x320 framebuffer per seek(t)
  const buf = new PixelBuffer(PIXEL_WIDTH, PIXEL_HEIGHT);
  buf.clear(palette.bgDark);

  const gfx = createGfxToolkit(buf, scratchCtx);
  const callouts = [];
  // 360x640 portrait layer, created only when a scene draws on it
  let fine = null;
  const fineLayer = () => (fine ??= new PixelBuffer(TEXT_WIDTH, TEXT_HEIGHT));
  const ui = {
    callouts,
    callout(item) {
      if (item && typeof item === 'object') {
        callouts.push(item);
      }
    },
  };

  const episodeSeed = meta?.slug ?? timing?.episodeSlug ?? 'episode';
  const state = {
    ...timelineState,
    scene,
    beat,
    meta,
    buf,
    fineLayer,
    gfx,
    ui,
    palette,
    seed: `${episodeSeed}:${timelineState.sceneId}`,
  };

  if (typeof scene?.draw === 'function') {
    scene.draw(buf, state);
  }

  return { buf, fine, state, callouts };
}

/**
 * Creates a stateless, deterministic frame renderer for a loaded episode.
 * Pre-renders frame 0 into a fresh PixelBuffer(180, 320) and stores its snapshot
 * so `glitch_rewind` transitions converge seamlessly to frame 0.
 *
 * @param {{ meta: object, episode: object, timing: object, compositor: ReturnType<typeof createStageCompositor>, safeZone?: boolean }} options
 */
export function createEpisodeRenderer({
  meta,
  episode,
  timing,
  compositor,
  safeZone = false,
}) {
  if (!compositor) {
    throw new Error('createEpisodeRenderer requires a stage compositor');
  }

  const normalizedEpisode = normalizeEpisode(episode);
  const palette = getPalette(meta?.palette);
  const episodeSeed = meta?.slug ?? timing?.episodeSlug ?? 'episode';
  const fps =
    typeof timing?.fps === 'number' && Number.isFinite(timing.fps) && timing.fps > 0
      ? timing.fps
      : typeof meta?.fps === 'number' && Number.isFinite(meta.fps) && meta.fps > 0
        ? meta.fps
        : DEFAULT_FPS;
  const duration =
    typeof timing?.totalDuration === 'number' && Number.isFinite(timing.totalDuration)
      ? Math.max(0, timing.totalDuration)
      : 0;

  let showSafeZone = Boolean(safeZone);
  let frame0Snapshot = null;
  let frame0Fine = null;

  function renderPixelStage(t, { skipRewind = false } = {}) {
    const { buf, fine: sceneFine, state, callouts } = drawSceneStage({
      meta,
      episode: normalizedEpisode,
      timing,
      t,
      palette,
      scratchCtx: compositor.scratchCtx,
    });
    let fine = sceneFine;
    const { scene, seed } = state;
    const timelineState = state;

    const transitionIn = scene?.transitionIn ?? timelineState.transitionIn ?? 'none';

    if (
      transitionIn === 'zoom_dive' &&
      timelineState.sceneDuration > 0 &&
      timelineState.sceneTime < ZOOM_DIVE_INTRO_SEC
    ) {
      const diveWindow = Math.min(ZOOM_DIVE_INTRO_SEC, timelineState.sceneDuration);
      const diveProgress = diveWindow > 0 ? clamp(timelineState.sceneTime / diveWindow, 0, 1) : 0;
      drawZoomDiveTransition(buf, diveProgress, palette, `${seed}:zoom_dive`);
      if (fine) applyCameraToBuffer(fine, { scale: zoomDiveScale(diveProgress) });
    } else if (!skipRewind && transitionIn === 'glitch_rewind' && frame0Snapshot) {
      const finalFrameThreshold =
        timelineState.sceneDuration > 0
          ? Math.max(0.9, (timelineState.sceneDuration - 1 / fps) / timelineState.sceneDuration) - 1e-6
          : 1;
      const rewindProgress =
        timelineState.sceneProgress >= finalFrameThreshold
          ? 1
          : clamp(timelineState.sceneProgress / finalFrameThreshold, 0, 1);
      applyGlitchRewind(buf, frame0Snapshot, rewindProgress, `${episodeSeed}:glitch_rewind`);
      if (fine || frame0Fine) {
        fine ??= new PixelBuffer(TEXT_WIDTH, TEXT_HEIGHT);
        const target = frame0Fine ?? new PixelBuffer(TEXT_WIDTH, TEXT_HEIGHT);
        applyGlitchRewind(fine, target, rewindProgress, `${episodeSeed}:glitch_rewind`, TEXT_WIDTH / PIXEL_WIDTH);
      }
    }

    return { buf, fine, state, callouts };
  }

  // Pre-render frame 0 snapshot once for seamless glitch_rewind looping
  const frame0 = renderPixelStage(0, { skipRewind: true });
  frame0Snapshot = frame0.buf.snapshot();
  frame0Fine = frame0.fine;

  function renderFrame(t) {
    const safeT = Number.isFinite(Number(t)) ? Number(t) : 0;
    const { buf, fine, state, callouts } = renderPixelStage(safeT, { skipRewind: false });

    // Single authoritative PixelBuffer blit onto pixelCtx
    buf.blitToContext(compositor.pixelCtx);
    if (fine) fine.blitToContext(compositor.fineCtx);

    // Clear and draw crisp 360x640 UI layer
    compositor.clearText();
    drawCallouts(compositor.textCtx, callouts, palette);
    drawHud(compositor.textCtx, {
      hudTime: state.hudTime,
      meters: state.meters,
      palette,
    });
    drawDialogueBox(compositor.textCtx, {
      text: state.dialogue,
      progress: state.speechProgress,
      t: state.t,
      palette,
    });

    drawWatermark(compositor.textCtx, meta?.channel);

    if (showSafeZone) {
      drawSafeZoneOverlay(compositor.textCtx);
    }

    // Nearest-neighbor composite (6x pixel + 3x text) onto 1080x1920 outputCanvas
    compositor.composite({ fine: Boolean(fine) });
    return state;
  }

  return {
    meta,
    episode: normalizedEpisode,
    timing,
    duration,
    fps,
    renderFrame,
    getFrame0Snapshot() {
      return new Uint8ClampedArray(frame0Snapshot);
    },
    getSafeZone() {
      return showSafeZone;
    },
    setSafeZone(enabled) {
      showSafeZone = Boolean(enabled);
    },
  };
}

async function ensureFontsReady() {
  if (typeof document === 'undefined' || !document.fonts) {
    return;
  }
  if (typeof document.fonts.load === 'function') {
    await Promise.allSettled([
      document.fonts.load('12px "Fusion Pixel"', 'TẾ BÀO ĐẠI THỰC BÀO NHỮNG Ữ Ệ Ắ Ồ Ợ Ử ▼'),
      document.fonts.load('16px "VT323"', 'GIỜ NGÀY TUA LẠI SƯNG 0123456789%'),
      document.fonts.load('12px "VT323"', 'BIỂU BÌ MỰC XĂM © GIẢI MÃ QUANH TA SAFE ZONE 1080x1920'),
    ]);
  }
  if (document.fonts.ready) {
    await document.fonts.ready;
  }
}

function formatTime(sec) {
  const s = Number.isFinite(sec) ? Math.max(0, sec) : 0;
  return `${s.toFixed(1)}s`;
}

function showPlayerError(message) {
  if (typeof document === 'undefined') return;
  const banner = document.getElementById('error-banner');
  if (banner) {
    banner.textContent = message;
    banner.hidden = false;
  }
}

/**
 * Browser runtime bootstrapper: loads episode meta/scenes/timing, waits for bundled
 * fonts, initializes the unified PixelBuffer renderer, wires interactive controls,
 * and fulfills `window.ready` + `window.__fx`.
 */
export async function bootstrapPlayer() {
  const params = parsePlayerParams(window.location.search);

  if (params.render) {
    document.documentElement.classList.add('render-mode');
    const controlsEl = document.getElementById('controls');
    if (controlsEl) {
      controlsEl.style.display = 'none';
    }
  }

  if (!params.episode || !SLUG_RE.test(params.episode)) {
    const msg = 'Missing or invalid ?episode=<slug> query parameter.';
    showPlayerError(msg);
    throw new Error(msg);
  }

  const stageCanvas = document.getElementById('stage');
  if (!stageCanvas) {
    throw new Error('Missing <canvas id="stage"> in player.html');
  }

  const metaUrl = new URL(`../episodes/${encodeURIComponent(params.episode)}/meta.json`, import.meta.url);
  const scenesUrl = new URL(`../episodes/${encodeURIComponent(params.episode)}/scenes.mjs`, import.meta.url);

  const metaResp = await fetch(metaUrl.href);
  if (!metaResp.ok) {
    throw new Error(`Failed to load episode metadata (${metaResp.status}): ${metaUrl.href}`);
  }
  const meta = await metaResp.json();

  const scenesMod = await import(scenesUrl.href);
  const episode = scenesMod.episode ?? scenesMod.default;
  if (!episode || !Array.isArray(episode.scenes)) {
    throw new Error(`Episode module "${scenesUrl.href}" must export { episode: { scenes: [...] } }`);
  }

  let timing;
  if (params.timing) {
    const timingUrl = new URL(params.timing, window.location.href);
    const timingResp = await fetch(timingUrl.href);
    if (!timingResp.ok) {
      throw new Error(`Failed to load timing manifest (${timingResp.status}): ${timingUrl.href}`);
    }
    timing = await timingResp.json();
  } else {
    timing = computeDefaultTiming(meta, episode);
  }

  await ensureFontsReady();

  const compositor = createStageCompositor(stageCanvas);
  const renderer = createEpisodeRenderer({
    meta,
    episode,
    timing,
    compositor,
    safeZone: params.safeZone,
  });

  const duration = renderer.duration;
  const fps = renderer.fps;

  let currentTime = 0;
  let playing = false;
  let rafId = null;
  let lastWallMs = 0;

  // Interactive control DOM references (hidden in ?render=1 mode)
  const titleEl = document.getElementById('episode-title');
  const btnPlay = document.getElementById('btn-play');
  const btnReplay = document.getElementById('btn-replay');
  const btnSafeZone = document.getElementById('btn-safezone');
  const scrubber = document.getElementById('scrubber');
  const timeReadout = document.getElementById('time-readout');

  if (titleEl) {
    titleEl.textContent = meta.title || meta.slug || params.episode;
  }
  if (scrubber) {
    scrubber.max = String(Math.max(0.001, duration));
    scrubber.step = String(Number((1 / fps).toFixed(4)));
  }

  function syncControlsUi() {
    if (params.render) return;
    if (btnPlay) {
      btnPlay.textContent = playing ? 'PAUSE' : 'PLAY';
      btnPlay.setAttribute('aria-pressed', String(playing));
    }
    if (btnSafeZone) {
      const active = renderer.getSafeZone();
      btnSafeZone.textContent = active ? 'SAFE ZONE: ON' : 'SAFE ZONE: OFF';
      btnSafeZone.setAttribute('aria-pressed', String(active));
    }
    if (scrubber) {
      scrubber.value = String(clamp(currentTime, 0, duration));
    }
    if (timeReadout) {
      timeReadout.textContent = `${formatTime(currentTime)} / ${formatTime(duration)}`;
    }
  }

  function seek(t) {
    const nextT = clamp(Number.isFinite(Number(t)) ? Number(t) : 0, 0, duration);
    currentTime = nextT;
    renderer.renderFrame(nextT);
    syncControlsUi();
  }

  function pause() {
    playing = false;
    if (rafId !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    syncControlsUi();
  }

  function tick(nowMs) {
    if (!playing) return;
    const dt = lastWallMs > 0 ? Math.max(0, (nowMs - lastWallMs) / 1000) : 0;
    lastWallMs = nowMs;
    const nextT = currentTime + dt;
    if (nextT >= duration) {
      seek(duration);
      pause();
      return;
    }
    seek(nextT);
    rafId = requestAnimationFrame(tick);
  }

  function play() {
    if (duration <= 0) return;
    if (currentTime >= duration - 1e-3) {
      currentTime = 0;
    }
    if (playing) return;
    playing = true;
    lastWallMs = performance.now();
    syncControlsUi();
    rafId = requestAnimationFrame(tick);
  }

  if (!params.render) {
    btnPlay?.addEventListener('click', () => {
      if (playing) pause();
      else play();
    });

    btnReplay?.addEventListener('click', () => {
      pause();
      seek(0);
      play();
    });

    btnSafeZone?.addEventListener('click', () => {
      renderer.setSafeZone(!renderer.getSafeZone());
      seek(currentTime);
    });

    scrubber?.addEventListener('input', (ev) => {
      pause();
      seek(Number(ev.target.value));
    });

    window.addEventListener('keydown', (ev) => {
      if (ev.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(ev.target.tagName)) {
        return;
      }
      if (ev.code === 'Space') {
        ev.preventDefault();
        if (playing) pause();
        else play();
      } else if (ev.code === 'ArrowRight') {
        ev.preventDefault();
        pause();
        seek(currentTime + (ev.shiftKey ? 0.5 : 1 / fps));
      } else if (ev.code === 'ArrowLeft') {
        ev.preventDefault();
        pause();
        seek(currentTime - (ev.shiftKey ? 0.5 : 1 / fps));
      } else if (ev.key === 'r' || ev.key === 'R') {
        pause();
        seek(0);
        play();
      }
    });
  }

  const fxBridge = {
    bridge: 1,
    ready: true,
    duration,
    fps,
    seek,
    play,
    pause,
  };

  // Render initial frame 0 before flipping window.__fx.ready = true and resolving window.ready
  seek(0);

  window.seek = seek;
  window.__fx = fxBridge;

  return fxBridge;
}

// Browser auto-bootstrap: synchronously expose window.__fx & window.ready before any await
if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  const initialParams = parsePlayerParams(window.location.search);
  if (initialParams.render) {
    document.documentElement.classList.add('render-mode');
  }

  if (!window.__fx) {
    window.__fx = {
      bridge: 1,
      ready: false,
      duration: 0,
      fps: DEFAULT_FPS,
    };
  }

  const startPromise = bootstrapPlayer();

  if (
    typeof window.__resolvePlayerReady === 'function' &&
    typeof window.__rejectPlayerReady === 'function'
  ) {
    startPromise.then(
      (fx) => window.__resolvePlayerReady(fx),
      (err) => {
        showPlayerError(err?.message || String(err));
        window.__rejectPlayerReady(err);
      },
    );
  } else {
    window.ready = startPromise.catch((err) => {
      showPlayerError(err?.message || String(err));
      throw err;
    });
  }
}
