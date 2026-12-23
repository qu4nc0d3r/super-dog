import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

import { startStaticServer } from '../renderer/http-server.mjs';
import { validateEpisode } from '../renderer/validate-episode.mjs';
import { findChromeBinary, captureKeyframes } from '../renderer/preview-keyframes.mjs';
import { OUTPUT_WIDTH, OUTPUT_HEIGHT } from '../engine/core/constants.mjs';

const execFileAsync = promisify(execFile);
const ROOT = process.cwd();

function validMeta(overrides = {}) {
  return {
    slug: 'fixture-ep',
    title: 'Mực xăm tồn tại trong da thế nào?',
    topic: 'how tattoo ink stays in your skin',
    lang: 'vi',
    fps: 30,
    palette: 'medical_anatomy',
    musicMood: 'curious_science',
    tts: {
      enabled: false,
      voice: 'Hải Đăng',
      speed: 1.0,
      refAudio: null,
    },
    shortCopy: {
      caption: 'Vì sao hình xăm tồn tại cả đời?',
      hashtags: ['#16bit', '#khoahoc'],
    },
    createdAt: '2026-12-22',
    ...overrides,
  };
}

function validScenesSource() {
  return `
export const episode = {
  scenes: [
    {
      id: 'intro-skin',
      transitionIn: 'none',
      beats: [
        {
          id: 'hour-1',
          hudTime: { icon: 'play', label: 'GIỜ 1' },
          meters: [{ label: 'SƯNG', from: 0.2, to: 0.65, color: '#e63946' }],
          dialogue: 'CƠ THỂ COI MỰC XĂM LÀ KẺ XÂM NHẬP.',
          ttsText: 'Cơ thể coi mực xăm là kẻ xâm nhập.',
          minDuration: 2.5,
          sfxCues: [{ at: 0.2, name: 'pulse' }],
        },
        {
          id: 'hour-6',
          hudTime: { icon: 'ff', label: 'GIỜ 6' },
          meters: [{ label: 'SƯNG', from: 0.65, to: 0.95, color: '#e63946' }],
          dialogue: 'TẾ BÀO DỌN DẸP ĂN MỰC NHƯNG KHÔNG PHÁ ĐƯỢC.',
          minDuration: 3.0,
          sfxCues: [{ at: 0.5, name: 'pop' }],
        },
      ],
      draw(buf, state) {
        const p = state.palette;
        state.gfx.ditherFill(0, 0, 180, 320, p.bgDark, p.bg, 0.5);
        state.gfx.surface('epidermis_bricks', { x: 0, y: 80, w: 180, h: 60 }, p, state.t, state.seed);
        const cx = Math.round(45 + state.sceneProgress * 90);
        buf.fillCircle(cx, 170, 22, p.tones.primary.mid);
        buf.fillCircle(cx - 5, 164, 7, p.tones.primary.highlight);
        state.ui.callout({ x: cx, y: 170, label: 'ĐẠI THỰC BÀO' });
      },
    },
    {
      id: 'rewind-loop',
      transitionIn: 'glitch_rewind',
      hudTime: { icon: 'rewind', label: 'TUA LẠI' },
      dialogue: '',
      minDuration: 1.5,
      sfxCues: [{ at: 0.1, name: 'glitch_rewind' }],
      draw(buf, state) {
        buf.clear(state.palette.bg);
        buf.fillRect(30, 100, 120, 80, state.palette.tones.secondary.mid);
      },
    },
  ],
};
`;
}

async function createTempEpisode({ meta = validMeta(), scenesSrc = validScenesSource() } = {}) {
  const parent = await fs.mkdtemp(path.join(os.tmpdir(), 'video16bit-ep-'));
  const dir = path.join(parent, 'fixture-ep');
  await fs.mkdir(dir);
  if (meta !== null) {
    const metaText = typeof meta === 'string' ? meta : JSON.stringify(meta, null, 2);
    await fs.writeFile(path.join(dir, 'meta.json'), metaText, 'utf8');
  }
  if (scenesSrc !== null) {
    await fs.writeFile(path.join(dir, 'scenes.mjs'), scenesSrc, 'utf8');
  }
  return dir;
}

function rawHttpGet({ port, rawPath, method = 'GET' }) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port,
        path: rawPath,
        method,
        headers: { Connection: 'close' },
      },
      (res) => {
        const chunks = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () => {
          resolve({
            statusCode: res.statusCode,
            headers: res.headers,
            body: Buffer.concat(chunks),
          });
        });
      },
    );
    req.on('error', reject);
    req.end();
  });
}

function parsePngDimensions(pngBuf) {
  const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  assert.ok(pngBuf.length >= 24, `PNG buffer too small (${pngBuf.length} bytes)`);
  assert.deepEqual(pngBuf.subarray(0, 8), PNG_SIG, 'Buffer must start with valid PNG signature');
  assert.equal(pngBuf.subarray(12, 16).toString('ascii'), 'IHDR', 'First PNG chunk must be IHDR');
  return {
    width: pngBuf.readUInt32BE(16),
    height: pngBuf.readUInt32BE(20),
  };
}

test('startStaticServer binds 127.0.0.1:0, serves .mjs/fonts/virtual extraFiles, blocks traversal with 403, and closes cleanly', async () => {
  const tmpExtraDir = await fs.mkdtemp(path.join(os.tmpdir(), 'video16bit-http-'));
  const diskFilePath = path.join(tmpExtraDir, 'mapped.json');
  await fs.writeFile(diskFilePath, JSON.stringify({ mapped: true }), 'utf8');

  const virtualTiming = JSON.stringify({ episodeSlug: 'virtual', totalDuration: 5.5, scenes: [] });
  const server = await startStaticServer({
    rootDir: ROOT,
    extraFiles: {
      '/__timing.json': virtualTiming,
      '/episodes/virtual-ep/meta.json': { filePath: diskFilePath },
      '/__custom.txt': { content: 'hello-16bit', contentType: 'text/plain; charset=utf-8' },
    },
  });

  try {
    assert.ok(Number.isInteger(server.port) && server.port > 0);
    assert.equal(server.url, `http://127.0.0.1:${server.port}`);

    // Serves .mjs with application/javascript
    const mjsRes = await fetch(`${server.url}/engine/core/constants.mjs`);
    assert.equal(mjsRes.status, 200);
    assert.match(mjsRes.headers.get('content-type') || '', /^application\/javascript\b/);
    const mjsBody = await mjsRes.text();
    assert.match(mjsBody, /OUTPUT_WIDTH\s*=\s*1080/);

    // Serves bundled fonts with explicit MIME types
    const woff2Res = await fetch(`${server.url}/engine/fonts/fusion-pixel-12px-proportional-latin.woff2`);
    assert.equal(woff2Res.status, 200);
    assert.equal(woff2Res.headers.get('content-type'), 'font/woff2');

    const ttfRes = await fetch(`${server.url}/engine/fonts/VT323-Regular.ttf`);
    assert.equal(ttfRes.status, 200);
    assert.equal(ttfRes.headers.get('content-type'), 'font/ttf');

    // Serves player.html
    const htmlRes = await fetch(`${server.url}/engine/player.html`);
    assert.equal(htmlRes.status, 200);
    assert.match(htmlRes.headers.get('content-type') || '', /^text\/html\b/);

    // Serves virtual extraFiles (string, { filePath }, { content, contentType })
    const timingRes = await fetch(`${server.url}/__timing.json`);
    assert.equal(timingRes.status, 200);
    assert.match(timingRes.headers.get('content-type') || '', /^application\/json\b/);
    assert.deepEqual(await timingRes.json(), JSON.parse(virtualTiming));

    const mappedRes = await fetch(`${server.url}/episodes/virtual-ep/meta.json`);
    assert.equal(mappedRes.status, 200);
    assert.match(mappedRes.headers.get('content-type') || '', /^application\/json\b/);
    assert.deepEqual(await mappedRes.json(), { mapped: true });

    const customRes = await fetch(`${server.url}/__custom.txt`);
    assert.equal(customRes.status, 200);
    assert.equal(customRes.headers.get('content-type'), 'text/plain; charset=utf-8');
    assert.equal(await customRes.text(), 'hello-16bit');

    // Rejects path traversal attempts with 403
    const rawTraversal = await rawHttpGet({ port: server.port, rawPath: '/../etc/passwd' });
    assert.equal(rawTraversal.statusCode, 403, 'Raw /../etc/passwd must be rejected with 403');

    const encodedTraversal = await rawHttpGet({ port: server.port, rawPath: '/%2e%2e/etc/passwd' });
    assert.equal(encodedTraversal.statusCode, 403, 'Encoded /%2e%2e/etc/passwd must be rejected with 403');

    const nestedTraversal = await rawHttpGet({ port: server.port, rawPath: '/engine/../../etc/passwd' });
    assert.equal(nestedTraversal.statusCode, 403, 'Nested /engine/../../etc/passwd must be rejected with 403');

    // Non-existent path -> 404; non-GET/HEAD -> 405
    const missingRes = await fetch(`${server.url}/does-not-exist-12345.json`);
    assert.equal(missingRes.status, 404);

    const postRes = await rawHttpGet({ port: server.port, rawPath: '/__timing.json', method: 'POST' });
    assert.equal(postRes.statusCode, 405);
  } finally {
    await server.close();
    await fs.rm(tmpExtraDir, { recursive: true, force: true });
  }

  // Verify server is actually closed after close()
  await assert.rejects(() => rawHttpGet({ port: server.port, rawPath: '/__timing.json' }));
});

test('validateEpisode passes a valid multi-beat + shorthand fixture and computes summary with ttsText and speech estimates', async () => {
  const epDir = await createTempEpisode();
  try {
    const result = await validateEpisode(epDir);
    assert.equal(result.ok, true, `Expected valid fixture, got errors: ${result.errors.join('; ')}`);
    assert.deepEqual(result.errors, []);
    assert.ok(result.summary.totalDuration > 0);
    assert.ok(result.summary.estimatedTtsDuration > 0);
    assert.equal(result.summary.beats.length, 3);

    assert.equal(result.summary.beats[0].sceneId, 'intro-skin');
    assert.equal(result.summary.beats[0].beatId, 'hour-1');
    assert.equal(result.summary.beats[0].ttsText, 'Cơ thể coi mực xăm là kẻ xâm nhập.');
    assert.ok(result.summary.beats[0].estimatedSpeechDuration > 0);

    // Beat 2 falls back ttsText -> dialogue
    assert.equal(result.summary.beats[1].ttsText, 'TẾ BÀO DỌN DẸP ĂN MỰC NHƯNG KHÔNG PHÁ ĐƯỢC.');
    // Beat 3 is empty-dialogue transition beat
    assert.equal(result.summary.beats[2].estimatedSpeechDuration, 0);

    // CLI invocation prints beat-by-beat table including ttsText and estimated speech duration
    const { stdout } = await execFileAsync(process.execPath, [
      path.join(ROOT, 'renderer/validate-episode.mjs'),
      epDir,
    ]);
    assert.match(stdout, /VALID/i);
    assert.match(stdout, /intro-skin\/hour-1/);
    assert.match(stdout, /Cơ thể coi mực xăm/);
    assert.match(stdout, /Estimated TTS/i);
  } finally {
    await fs.rm(path.dirname(epDir), { recursive: true, force: true });
  }
});

test('validateEpisode fails loudly on invalid meta.json fields, invalid lang, unknown palette/musicMood, and unknown sfxCues', async () => {
  const dirs = [];
  try {
    // Missing required meta.json fields
    const missingMeta = validMeta();
    delete missingMeta.title;
    delete missingMeta.shortCopy;
    const d1 = await createTempEpisode({ meta: missingMeta });
    dirs.push(d1);
    const r1 = await validateEpisode(d1);
    assert.equal(r1.ok, false);
    assert.ok(r1.errors.some((e) => /title/i.test(e)), `Expected title error, got: ${r1.errors}`);
    assert.ok(r1.errors.some((e) => /shortCopy/i.test(e)), `Expected shortCopy error, got: ${r1.errors}`);

    // Invalid lang
    const d2 = await createTempEpisode({ meta: validMeta({ lang: 'jp' }) });
    dirs.push(d2);
    const r2 = await validateEpisode(d2);
    assert.equal(r2.ok, false);
    assert.ok(r2.errors.some((e) => /lang/i.test(e)), `Expected lang error, got: ${r2.errors}`);

    // Unknown palette and musicMood
    const d3 = await createTempEpisode({
      meta: validMeta({ palette: 'neon_vaporwave', musicMood: 'death_metal' }),
    });
    dirs.push(d3);
    const r3 = await validateEpisode(d3);
    assert.equal(r3.ok, false);
    assert.ok(r3.errors.some((e) => /palette/i.test(e)), `Expected palette error, got: ${r3.errors}`);
    assert.ok(r3.errors.some((e) => /musicMood/i.test(e)), `Expected musicMood error, got: ${r3.errors}`);

    // Unknown sfxCues[].name + out-of-range sfxCues[].at + out-of-range meters[].from/to
    const badCuesScenes = `
export const episode = {
  scenes: [
    {
      id: 'bad-cues',
      dialogue: 'OK.',
      minDuration: 2.0,
      meters: [{ label: 'SƯNG', from: -0.2, to: 1.4 }],
      sfxCues: [
        { at: 0.5, name: 'airhorn_mlg' },
        { at: 1.5, name: 'pop' },
      ],
      draw() {},
    },
  ],
};
`;
    const d4 = await createTempEpisode({ scenesSrc: badCuesScenes });
    dirs.push(d4);
    const r4 = await validateEpisode(d4);
    assert.equal(r4.ok, false);
    assert.ok(r4.errors.some((e) => /airhorn_mlg/i.test(e)), `Expected unknown sfx error, got: ${r4.errors}`);
    assert.ok(r4.errors.some((e) => /sfxCues.*at/i.test(e)), `Expected sfxCues[].at range error, got: ${r4.errors}`);
    assert.ok(r4.errors.some((e) => /meters.*from/i.test(e)), `Expected meters[].from range error, got: ${r4.errors}`);
    assert.ok(r4.errors.some((e) => /meters.*to/i.test(e)), `Expected meters[].to range error, got: ${r4.errors}`);
  } finally {
    await Promise.all(dirs.map((d) => fs.rm(path.dirname(d), { recursive: true, force: true })));
  }
});

test('[Review Focus #1] validateEpisode fails loudly on overflowing Vietnamese dialogue, missing draw(), and invalid minDuration', async () => {
  const dirs = [];
  try {
    // Vietnamese dialogue exceeding MAX_DIALOGUE_LINES (3 lines of <=26 chars)
    const overflowScenes = `
export const episode = {
  scenes: [
    {
      id: 'overflow-scene',
      dialogue: 'NHỮNG TẾ BÀO ĐẠI THỰC BÀO ĐANG LIÊN TỤC BẢO VỆ LỚP BIỂU BÌ VÀ HẠ BÌ CỦA BẠN SUỐT HÀNG CHỤC NĂM TRỜI KHÔNG NGỪNG NGHỈ',
      minDuration: 3.0,
      draw() {},
    },
  ],
};
`;
    const d1 = await createTempEpisode({ scenesSrc: overflowScenes });
    dirs.push(d1);
    const r1 = await validateEpisode(d1);
    assert.equal(r1.ok, false);
    assert.ok(
      r1.errors.some((e) => /overflow|MAX_DIALOGUE_LINES|lines/i.test(e)),
      `Expected dialogue overflow error, got: ${r1.errors}`,
    );

    // Missing draw() function
    const missingDrawScenes = `
export const episode = {
  scenes: [
    {
      id: 'no-draw',
      dialogue: 'THIẾU HÀM VẼ.',
      minDuration: 2.0,
    },
  ],
};
`;
    const d2 = await createTempEpisode({ scenesSrc: missingDrawScenes });
    dirs.push(d2);
    const r2 = await validateEpisode(d2);
    assert.equal(r2.ok, false);
    assert.ok(r2.errors.some((e) => /draw/i.test(e)), `Expected missing draw() error, got: ${r2.errors}`);

    // Non-numeric and <= 0 minDuration
    const badDurScenes = `
export const episode = {
  scenes: [
    {
      id: 'bad-dur',
      beats: [
        { id: 'b1', dialogue: 'ZERO.', minDuration: 0 },
        { id: 'b2', dialogue: 'NEG.', minDuration: -1.5 },
        { id: 'b3', dialogue: 'STR.', minDuration: '2.5' },
      ],
      draw() {},
    },
  ],
};
`;
    const d3 = await createTempEpisode({ scenesSrc: badDurScenes });
    dirs.push(d3);
    const r3 = await validateEpisode(d3);
    assert.equal(r3.ok, false);
    const durErrors = r3.errors.filter((e) => /minDuration/i.test(e));
    assert.equal(durErrors.length, 3, `Expected 3 minDuration errors, got: ${r3.errors}`);

    // CLI exits non-zero on invalid episode
    await assert.rejects(
      () => execFileAsync(process.execPath, [path.join(ROOT, 'renderer/validate-episode.mjs'), d1]),
      (err) => err.code === 1,
    );
  } finally {
    await Promise.all(dirs.map((d) => fs.rm(path.dirname(d), { recursive: true, force: true })));
  }
});

test('validateEpisode rejects a slug that differs from the directory name', async () => {
  const dir = await createTempEpisode({ meta: validMeta({ slug: 'other-slug' }) });
  try {
    const result = await validateEpisode(dir);
    assert.equal(result.ok, false);
    assert.ok(result.errors.some((e) => /"other-slug".*directory name.*"fixture-ep"/.test(e)), String(result.errors));
  } finally {
    await fs.rm(path.dirname(dir), { recursive: true, force: true });
  }
});

test('validateEpisode runs draw() and rejects crashes and nondeterministic output', async () => {
  const scenesWithDraw = (body, prelude = '') => `${prelude}
export const episode = {
  scenes: [{ id: 'probe', dialogue: 'OK', minDuration: 2, draw(buf, state) { ${body} } }],
};
`;
  const cases = [
    { src: scenesWithDraw('if (state.sceneProgress > 0.6) state.missing.x;'), expected: /"probe": draw\(\) threw/ },
    {
      src: scenesWithDraw(
        "state.gfx.rasterizePath({ fillHex: '#ffffff', drawPathFn(ctx) { ctx.rect(0, 0, 4, 4); ctx.fill(); null.x; } });",
      ),
      expected: /"probe": draw\(\) threw/,
    },
    {
      src: scenesWithDraw("buf.fillRect(Math.floor(Math.random() * 150), 90, 20, 20, '#ff0000');"),
      expected: /"probe": draw\(\) is not deterministic/,
    },
    {
      src: scenesWithDraw("x += 1; state.ui.callout({ x, y: 90, label: 'A' });", 'let x = 0;'),
      expected: /"probe": draw\(\) is not deterministic/,
    },
  ];
  await Promise.all(
    cases.map(async ({ src, expected }) => {
      const dir = await createTempEpisode({ scenesSrc: src });
      try {
        const result = await validateEpisode(dir);
        assert.equal(result.ok, false);
        assert.equal(result.errors.length, 1, String(result.errors));
        assert.match(result.errors[0], expected);
      } finally {
        await fs.rm(path.dirname(dir), { recursive: true, force: true });
      }
    }),
  );
});

test('validateEpisode fails on unknown transitionIn, duplicate IDs, empty beats[], and missing episode files', async () => {
  const dirs = [];
  try {
    const badScenes = `
export const episode = {
  scenes: [
    { id: 'dup', transitionIn: 'slide_left', dialogue: 'OK.', minDuration: 2.0, draw() {} },
    { id: 'dup', beats: [{ id: 'b1', dialogue: 'A.', minDuration: 1.0 }, { id: 'b1', dialogue: 'B.', minDuration: 1.0 }], draw() {} },
    { id: 'empty-beats', beats: [], draw() {} },
  ],
};
`;
    const d1 = await createTempEpisode({ scenesSrc: badScenes });
    dirs.push(d1);
    const r1 = await validateEpisode(d1);
    assert.equal(r1.ok, false);
    assert.ok(r1.errors.some((e) => /transitionIn/i.test(e)), `Expected transitionIn error, got: ${r1.errors}`);
    assert.ok(r1.errors.some((e) => /beats must be a non-empty array/i.test(e)), `Expected empty beats error, got: ${r1.errors}`);

    const dupOnlyScenes = `
export const episode = {
  scenes: [
    { id: 'dup', dialogue: 'A.', minDuration: 2.0, draw() {} },
    { id: 'dup', beats: [{ id: 'b1', dialogue: 'A.', minDuration: 1.0 }, { id: 'b1', dialogue: 'B.', minDuration: 1.0 }], draw() {} },
  ],
};
`;
    const d2 = await createTempEpisode({ scenesSrc: dupOnlyScenes });
    dirs.push(d2);
    const r2 = await validateEpisode(d2);
    assert.equal(r2.ok, false);
    assert.ok(r2.errors.some((e) => /duplicate scene id "dup"/i.test(e)), `Expected duplicate scene id error, got: ${r2.errors}`);
    assert.ok(r2.errors.some((e) => /duplicate beat id "b1"/i.test(e)), `Expected duplicate beat id error, got: ${r2.errors}`);

    const d3 = await createTempEpisode({ meta: null, scenesSrc: null });
    dirs.push(d3);
    const r3 = await validateEpisode(d3);
    assert.equal(r3.ok, false);
    assert.ok(r3.errors.some((e) => /Missing meta\.json/i.test(e)));
    assert.ok(r3.errors.some((e) => /Missing scenes\.mjs/i.test(e)));
  } finally {
    await Promise.all(dirs.map((d) => fs.rm(path.dirname(d), { recursive: true, force: true })));
  }
});

test('findChromeBinary respects CHROME_BIN, falls back to /usr/bin/google-chrome, and throws actionable message when none exist', async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'video16bit-chrome-bin-'));
  const fakeBin = path.join(tmpDir, 'fake-chrome');
  await fs.writeFile(fakeBin, '#!/bin/sh\nexit 0\n', 'utf8');
  await fs.chmod(fakeBin, 0o755);

  try {
    // Respects CHROME_BIN
    assert.equal(findChromeBinary({ CHROME_BIN: fakeBin }), fakeBin);

    // Falls back to /usr/bin/google-chrome on this devbox
    assert.equal(findChromeBinary({}), '/usr/bin/google-chrome');

    // Throws actionable error when CHROME_BIN is invalid
    assert.throws(
      () => findChromeBinary({ CHROME_BIN: path.join(tmpDir, 'does-not-exist') }),
      /CHROME_BIN/i,
    );

    // Throws actionable error when no Chrome candidates exist
    assert.throws(
      () =>
        findChromeBinary(
          {},
          { candidates: [path.join(tmpDir, 'missing-chrome'), path.join(tmpDir, 'missing-chromium')] },
        ),
      /CHROME_BIN|Chrome|Chromium/i,
    );
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test('[Review Focus #1] captureKeyframes renders 2 real 1080x1920 PNGs via Chrome CDP with Fusion Pixel + VT323 fonts loaded and supports timingPath/CLI', async () => {
  const epDir = await createTempEpisode({
    meta: validMeta({ slug: 'cdp-preview-fixture' }),
  });
  const outDir = await fs.mkdtemp(path.join(os.tmpdir(), 'video16bit-keyframes-'));
  const cliOutDir = await fs.mkdtemp(path.join(os.tmpdir(), 'video16bit-keyframes-cli-'));
  const customTimingPath = path.join(epDir, 'custom-timing.json');

  await fs.writeFile(
    customTimingPath,
    JSON.stringify(
      {
        episodeSlug: 'cdp-preview-fixture',
        fps: 30,
        ttsEnabled: true,
        totalDuration: 8.0,
        scenes: [
          {
            id: 'intro-skin',
            start: 0,
            end: 6.5,
            beats: [
              { id: 'hour-1', start: 0, end: 3.0, speechStart: 0.25, speechEnd: 2.55, wavFile: null },
              { id: 'hour-6', start: 3.0, end: 6.5, speechStart: 3.25, speechEnd: 6.05, wavFile: null },
            ],
          },
          {
            id: 'rewind-loop',
            start: 6.5,
            end: 8.0,
            beats: [{ id: 'beat-1', start: 6.5, end: 8.0, speechStart: null, speechEnd: null, wavFile: null }],
          },
        ],
      },
      null,
      2,
    ),
    'utf8',
  );

  try {
    const result = await captureKeyframes({
      episodeDir: epDir,
      outDir,
      count: 2,
      safeZone: true,
      timingPath: customTimingPath,
    });

    assert.equal(
      result.fontsLoaded,
      true,
      'Chrome must load both bundled Fusion Pixel and VT323 fonts before capturing',
    );
    assert.equal(result.files.length, 2, 'Expected exactly 2 captured keyframe PNG files');

    const pngBuffers = [];
    for (const filePath of result.files) {
      const buf = await fs.readFile(filePath);
      assert.ok(buf.length > 1000, `Expected non-trivial PNG (>1KB), got ${buf.length} bytes for ${filePath}`);
      const dims = parsePngDimensions(buf);
      assert.equal(dims.width, OUTPUT_WIDTH, `Expected PNG width ${OUTPUT_WIDTH}, got ${dims.width}`);
      assert.equal(dims.height, OUTPUT_HEIGHT, `Expected PNG height ${OUTPUT_HEIGHT}, got ${dims.height}`);
      pngBuffers.push(buf);
    }

    // Two different timestamps in our animated fixture should render visually distinct PNGs
    assert.notDeepEqual(
      pngBuffers[0],
      pngBuffers[1],
      'Keyframes captured at different timestamps should not be identical frozen frames',
    );

    // Verify CLI invocation with --out, --count, and --safe-zone
    const { stdout } = await execFileAsync(process.execPath, [
      path.join(ROOT, 'renderer/preview-keyframes.mjs'),
      epDir,
      '--out',
      cliOutDir,
      '--count',
      '1',
      '--safe-zone',
    ]);
    assert.match(stdout, /fontsLoaded=true/);
    const cliPng = await fs.readFile(path.join(cliOutDir, 'keyframe-01.png'));
    assert.deepEqual(parsePngDimensions(cliPng), { width: OUTPUT_WIDTH, height: OUTPUT_HEIGHT });
  } finally {
    await fs.rm(path.dirname(epDir), { recursive: true, force: true });
    await fs.rm(outDir, { recursive: true, force: true });
    await fs.rm(cliOutDir, { recursive: true, force: true });
  }
});
