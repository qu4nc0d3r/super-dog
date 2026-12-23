import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const ROOT = process.cwd();

/**
 * Minimal in-memory DOM implementation for verifying site/app.js rendering,
 * event handlers, accessibility attributes, and XSS safety in Node without external deps.
 */
function createMockDocument() {
  class MockClassList {
    constructor(el) {
      this._el = el;
      this._set = new Set();
    }
    add(...names) {
      for (const n of names) {
        if (n) this._set.add(n);
      }
      this._el._syncClassAttr();
    }
    remove(...names) {
      for (const n of names) {
        this._set.delete(n);
      }
      this._el._syncClassAttr();
    }
    toggle(name, force) {
      if (force === undefined) {
        if (this._set.has(name)) {
          this._set.delete(name);
          this._el._syncClassAttr();
          return false;
        }
        this._set.add(name);
        this._el._syncClassAttr();
        return true;
      }
      if (force) this._set.add(name);
      else this._set.delete(name);
      this._el._syncClassAttr();
      return Boolean(force);
    }
    contains(name) {
      return this._set.has(name);
    }
    toString() {
      return [...this._set].join(' ');
    }
  }

  class MockElement {
    constructor(tagName) {
      this.tagName = String(tagName).toUpperCase();
      this.attributes = new Map();
      this.children = [];
      this.parentNode = null;
      this.listeners = new Map();
      this.dataset = {};
      this.classList = new MockClassList(this);
      this._textContent = '';
      this._innerHTMLWrites = 0;
      this.hidden = false;
      this.disabled = false;
      this.playsInline = false;
      this.controls = false;
      this.preload = '';
      this.onerror = null;
    }

    _syncClassAttr() {
      const val = this.classList.toString();
      if (val) this.attributes.set('class', val);
      else this.attributes.delete('class');
    }

    get className() {
      return this.classList.toString();
    }
    set className(val) {
      this.classList._set = new Set(String(val ?? '').split(/\s+/).filter(Boolean));
      this._syncClassAttr();
    }

    get textContent() {
      if (this.children.length === 0) return this._textContent;
      return this._textContent + this.children.map((c) => c.textContent).join('');
    }
    set textContent(val) {
      this.children = [];
      this._textContent = String(val ?? '');
    }

    get innerHTML() {
      return this._innerHTML ?? '';
    }
    set innerHTML(val) {
      this._innerHTMLWrites += 1;
      this._innerHTML = String(val ?? '');
      if (this._innerHTML === '') {
        this.children = [];
        this._textContent = '';
      }
    }

    setAttribute(name, value) {
      const key = String(name).toLowerCase();
      const strVal = String(value);
      this.attributes.set(key, strVal);
      if (key === 'class') this.className = strVal;
      if (key === 'disabled') this.disabled = true;
      if (key === 'hidden') this.hidden = true;
      if (key === 'playsinline') this.playsInline = true;
      if (key === 'controls') this.controls = true;
      if (key === 'preload') this.preload = strVal;
      if (key === 'href') this.href = strVal;
      if (key === 'src') this.src = strVal;
      if (key === 'alt') this.alt = strVal;
      if (key === 'type') this.type = strVal;
      if (key === 'role') this.role = strVal;
      if (key === 'id') this.id = strVal;
    }

    getAttribute(name) {
      const key = String(name).toLowerCase();
      return this.attributes.has(key) ? this.attributes.get(key) : null;
    }

    hasAttribute(name) {
      return this.attributes.has(String(name).toLowerCase());
    }

    removeAttribute(name) {
      const key = String(name).toLowerCase();
      this.attributes.delete(key);
      if (key === 'hidden') this.hidden = false;
      if (key === 'disabled') this.disabled = false;
    }

    appendChild(child) {
      if (child.tagName === '#DOCUMENT-FRAGMENT') {
        for (const item of [...child.children]) {
          this.appendChild(item);
        }
        child.children = [];
        return child;
      }
      child.parentNode = this;
      this.children.push(child);
      return child;
    }

    append(...nodes) {
      for (const n of nodes) {
        if (typeof n === 'string') {
          this._textContent += n;
        } else if (n) {
          this.appendChild(n);
        }
      }
    }

    addEventListener(type, fn) {
      if (!this.listeners.has(type)) this.listeners.set(type, []);
      this.listeners.get(type).push(fn);
    }

    dispatchEvent(event) {
      const ev = typeof event === 'string' ? { type: event, target: this } : { target: this, ...event };
      if (ev.type === 'error' && typeof this.onerror === 'function') {
        this.onerror(ev);
      }
      for (const fn of this.listeners.get(ev.type) ?? []) {
        fn(ev);
      }
    }

    findAll(predicate, acc = []) {
      if (predicate(this)) acc.push(this);
      for (const child of this.children) {
        child.findAll(predicate, acc);
      }
      return acc;
    }

    find(predicate) {
      return this.findAll(predicate)[0] ?? null;
    }
  }

  return {
    createElement(tag) {
      return new MockElement(tag);
    },
    createDocumentFragment() {
      return new MockElement('#DOCUMENT-FRAGMENT');
    },
  };
}

function makeEpisodeMeta(slug, overrides = {}) {
  return {
    slug,
    title: overrides.title ?? `Episode ${slug}`,
    topic: overrides.topic ?? `Topic for ${slug}`,
    lang: overrides.lang ?? 'vi',
    fps: overrides.fps ?? 30,
    palette: overrides.palette ?? 'medical_anatomy',
    musicMood: overrides.musicMood ?? 'curious_science',
    tts: {
      enabled: false,
      voice: 'Hải Đăng',
      speed: 1.0,
      refAudio: null,
      ...(overrides.tts ?? {}),
    },
    shortCopy: {
      caption: `Caption cho ${slug}`,
      hashtags: ['#16bit', '#khoahoc'],
      ...(overrides.shortCopy ?? {}),
    },
    createdAt: overrides.createdAt ?? '2026-12-20',
  };
}

function makeRelease(slug, {
  publishedAt = '2026-12-21T10:00:00Z',
  repoSlug = 'tonny-yah/super-dog',
  includeMp4 = true,
  includeThumb = true,
  includeTiming = true,
  draft = false,
  tagName = `ep-${slug}`,
} = {}) {
  const assets = [];
  if (includeMp4) {
    assets.push({
      name: `${slug}.mp4`,
      size: 2_450_000,
      browser_download_url: `https://github.com/${repoSlug}/releases/download/${tagName}/${slug}.mp4`,
    });
  }
  if (includeThumb) {
    assets.push({
      name: `${slug}-thumb.png`,
      size: 42_000,
      browser_download_url: `https://github.com/${repoSlug}/releases/download/${tagName}/${slug}-thumb.png`,
    });
  }
  if (includeTiming) {
    assets.push({
      name: `${slug}-timing.json`,
      size: 1_200,
      browser_download_url: `https://github.com/${repoSlug}/releases/download/${tagName}/${slug}-timing.json`,
    });
  }
  return {
    tag_name: tagName,
    draft,
    prerelease: false,
    published_at: publishedAt,
    created_at: publishedAt,
    html_url: `https://github.com/${repoSlug}/releases/tag/${tagName}`,
    assets,
  };
}

test('buildEpisodesCatalog merges episodes with ep-<slug> Releases, sorts newest first, and handles unreleased episodes cleanly', async () => {
  const { buildEpisodesCatalog } = await import('../site/build-site.mjs');

  const episodes = [
    makeEpisodeMeta('older-ep', {
      title: 'Tập cũ hơn',
      createdAt: '2026-12-18',
      shortCopy: { caption: 'Caption cũ', hashtags: ['#16bit', '#old'] },
    }),
    makeEpisodeMeta('unreleased-ep', {
      title: 'Tập chưa render',
      lang: 'en',
      createdAt: '2026-12-19',
      tts: { enabled: true, voice: 'af_heart', speed: 1.0 },
      shortCopy: { caption: 'Coming soon', hashtags: ['#pixelart'] },
    }),
    makeEpisodeMeta('newest-ep', {
      title: 'Mực xăm tồn tại trong da thế nào?',
      createdAt: '2026-12-20',
      tts: { enabled: true, voice: 'Hải Đăng', speed: 1.0 },
      shortCopy: {
        caption: 'Vì sao hình xăm tồn tại cả đời?',
        hashtags: ['#16bit', '#khoahoc', '#giaithich'],
      },
    }),
  ];

  const releases = [
    makeRelease('older-ep', { publishedAt: '2026-12-20T08:00:00Z' }),
    makeRelease('newest-ep', { publishedAt: '2026-12-22T12:00:00Z' }),
    // Draft release for unreleased-ep must be ignored
    makeRelease('unreleased-ep', { publishedAt: '2026-12-23T00:00:00Z', draft: true }),
    // Non-episode release must be ignored
    makeRelease('unrelated', { tagName: 'v1.0.0', publishedAt: '2026-12-24T00:00:00Z' }),
  ];

  const catalog = buildEpisodesCatalog({
    episodes,
    releases,
    repoSlug: 'tonny-yah/super-dog',
    basePath: '/super-dog',
  });

  assert.equal(catalog.length, 3);
  assert.deepEqual(
    catalog.map((e) => e.slug),
    ['newest-ep', 'older-ep', 'unreleased-ep'],
    'catalog must sort newest first (by publishedAt/createdAt descending)',
  );

  const newest = catalog[0];
  assert.equal(newest.released, true);
  assert.equal(
    newest.mp4Url,
    'https://github.com/tonny-yah/super-dog/releases/download/ep-newest-ep/newest-ep.mp4',
  );
  assert.equal(newest.thumbRel, './assets/newest-ep-thumb.png');
  assert.equal(newest.timingRelFromEngine, '../assets/newest-ep-timing.json');
  assert.equal(
    newest.playerRel,
    './engine/player.html?episode=newest-ep&timing=..%2Fassets%2Fnewest-ep-timing.json',
  );
  assert.equal(newest.publishedAt, '2026-12-22T12:00:00Z');
  assert.deepEqual(newest.shortCopy, {
    caption: 'Vì sao hình xăm tồn tại cả đời?',
    hashtags: ['#16bit', '#khoahoc', '#giaithich'],
  });
  assert.equal(newest.tts.enabled, true);
  assert.equal(newest.tts.voice, 'Hải Đăng');

  const unreleased = catalog[2];
  assert.equal(unreleased.released, false);
  assert.equal(unreleased.mp4Url, null);
  assert.equal(unreleased.thumbRel, null);
  assert.equal(unreleased.timingRelFromEngine, null);
  assert.equal(unreleased.publishedAt, null);
  assert.equal(
    unreleased.playerRel,
    './engine/player.html?episode=unreleased-ep',
    'unreleased episode must still link to interactive player without timing param',
  );
});

test('parseReleasesJson supports single array, gh --slurp nested arrays, and gh --paginate concatenated arrays', async () => {
  const { parseReleasesJson } = await import('../site/build-site.mjs');

  const r1 = makeRelease('ep-one', { publishedAt: '2026-12-20T00:00:00Z' });
  const r2 = makeRelease('ep-two', { publishedAt: '2026-12-21T00:00:00Z' });
  r2.body = 'contains brackets ][ inside string';

  assert.equal(parseReleasesJson(JSON.stringify([r1, r2])).length, 2);
  assert.equal(parseReleasesJson(JSON.stringify([[r1], [r2]])).length, 2);

  const paginatedRaw = `${JSON.stringify([r1])}\n${JSON.stringify([r2])}`;
  const parsed = parseReleasesJson(paginatedRaw);
  assert.equal(parsed.length, 2);
  assert.deepEqual(parsed.map((r) => r.tag_name), ['ep-ep-one', 'ep-ep-two']);
});

test('[Review Focus #5] buildStaticSite preserves all previously released episodes across site/engine-only rebuilds and writes valid /super-dog/ relative URLs', async () => {
  const { buildStaticSite } = await import('../site/build-site.mjs');

  const tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'video16bit-site-test-'));
  try {
    // Stage a minimal realistic repo fixture referencing the real site/ and engine/ files
    await fs.cp(path.join(ROOT, 'site'), path.join(tmpRoot, 'site'), { recursive: true });
    await fs.cp(path.join(ROOT, 'engine'), path.join(tmpRoot, 'engine'), { recursive: true });

    const epSlugs = ['tattoo-ink-skin', 'black-hole-evaporation', 'draft-preview-ep'];
    const metas = {
      'tattoo-ink-skin': makeEpisodeMeta('tattoo-ink-skin', {
        title: 'Mực xăm tồn tại trong da thế nào?',
        lang: 'vi',
        createdAt: '2026-12-20',
      }),
      'black-hole-evaporation': makeEpisodeMeta('black-hole-evaporation', {
        title: 'How Black Holes Evaporate',
        lang: 'en',
        tts: { enabled: true, voice: 'af_heart', speed: 1.0 },
        createdAt: '2026-12-21',
      }),
      'draft-preview-ep': makeEpisodeMeta('draft-preview-ep', {
        title: 'Draft Interactive Episode',
        lang: 'vi',
        createdAt: '2026-12-19',
      }),
    };

    for (const slug of epSlugs) {
      const epDir = path.join(tmpRoot, 'episodes', slug);
      await fs.mkdir(epDir, { recursive: true });
      await fs.writeFile(path.join(epDir, 'meta.json'), JSON.stringify(metas[slug], null, 2), 'utf8');
      await fs.writeFile(
        path.join(epDir, 'scenes.mjs'),
        `export const episode = { scenes: [{ id: 's1', beats: [{ id: 'b1', dialogue: 'OK', minDuration: 2 }], draw() {} }] };\n`,
        'utf8',
      );
    }

    const releases = [
      makeRelease('tattoo-ink-skin', { publishedAt: '2026-12-21T08:00:00Z' }),
      makeRelease('black-hole-evaporation', { publishedAt: '2026-12-22T09:30:00Z' }),
    ];

    const fakePng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
    const fetchedUrls = [];
    const mockFetch = async (url) => {
      const urlStr = String(url);
      fetchedUrls.push(urlStr);
      if (urlStr.endsWith('-thumb.png')) {
        return {
          ok: true,
          status: 200,
          async arrayBuffer() {
            return fakePng.buffer.slice(fakePng.byteOffset, fakePng.byteOffset + fakePng.byteLength);
          },
        };
      }
      if (urlStr.endsWith('-timing.json')) {
        const slug = urlStr.includes('tattoo-ink-skin') ? 'tattoo-ink-skin' : 'black-hole-evaporation';
        const body = JSON.stringify({ episodeSlug: slug, fps: 30, totalDuration: 12.5, scenes: [] });
        return {
          ok: true,
          status: 200,
          async text() {
            return body;
          },
          async arrayBuffer() {
            const buf = Buffer.from(body, 'utf8');
            return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
          },
        };
      }
      return { ok: false, status: 404, async text() { return 'not found'; }, async arrayBuffer() { return new ArrayBuffer(0); } };
    };

    const outDir = path.join(tmpRoot, '_site');
    const firstBuild = await buildStaticSite({
      rootDir: tmpRoot,
      outDir,
      releases,
      repoSlug: 'tonny-yah/super-dog',
      basePath: '/super-dog',
      downloadAssets: true,
      fetchImpl: mockFetch,
    });

    assert.equal(firstBuild.count, 3);
    assert.equal(firstBuild.catalogPath, path.join(outDir, 'episodes.json'));

    // Verify staged files exist and build-site.mjs is NOT leaked into _site/
    for (const rel of [
      'index.html',
      'style.css',
      'app.js',
      'episodes.json',
      '.nojekyll',
      'engine/player.html',
      'engine/player.mjs',
      'engine/fonts/fonts.css',
      'episodes/tattoo-ink-skin/meta.json',
      'episodes/tattoo-ink-skin/scenes.mjs',
      'episodes/black-hole-evaporation/meta.json',
      'episodes/draft-preview-ep/meta.json',
      'assets/tattoo-ink-skin-thumb.png',
      'assets/tattoo-ink-skin-timing.json',
      'assets/black-hole-evaporation-thumb.png',
      'assets/black-hole-evaporation-timing.json',
    ]) {
      const stat = await fs.stat(path.join(outDir, rel));
      assert.ok(stat.isFile(), `_site/${rel} must be staged as a file`);
    }
    await assert.rejects(fs.stat(path.join(outDir, 'build-site.mjs')), 'build-site.mjs must not be copied to _site/');

    // Verify downloaded asset contents
    const thumbBytes = await fs.readFile(path.join(outDir, 'assets/tattoo-ink-skin-thumb.png'));
    assert.deepEqual(thumbBytes, fakePng);
    const timingObj = JSON.parse(await fs.readFile(path.join(outDir, 'assets/tattoo-ink-skin-timing.json'), 'utf8'));
    assert.equal(timingObj.episodeSlug, 'tattoo-ink-skin');
    assert.equal(timingObj.totalDuration, 12.5);

    // Verify relative URL resolution under https://tonny-yah.github.io/super-dog/
    const catalogDoc = JSON.parse(await fs.readFile(firstBuild.catalogPath, 'utf8'));
    assert.equal(catalogDoc.basePath, '/super-dog');
    assert.equal(catalogDoc.repoSlug, 'tonny-yah/super-dog');
    assert.equal(catalogDoc.episodes.length, 3);

    const siteOriginUrl = 'https://tonny-yah.github.io/super-dog/';
    const playerOriginUrl = 'https://tonny-yah.github.io/super-dog/engine/player.html';
    for (const ep of catalogDoc.episodes) {
      assert.ok(!ep.playerRel.startsWith('/'), `playerRel must be relative, got ${ep.playerRel}`);
      const resolvedPlayer = new URL(ep.playerRel, siteOriginUrl);
      assert.equal(resolvedPlayer.origin, 'https://tonny-yah.github.io');
      assert.ok(resolvedPlayer.pathname.startsWith('/super-dog/engine/player.html'));

      if (ep.released) {
        assert.ok(ep.thumbRel && !ep.thumbRel.startsWith('/'), `thumbRel must be relative, got ${ep.thumbRel}`);
        const resolvedThumb = new URL(ep.thumbRel, siteOriginUrl);
        assert.equal(resolvedThumb.pathname, `/super-dog/assets/${ep.slug}-thumb.png`);

        assert.equal(ep.timingRelFromEngine, `../assets/${ep.slug}-timing.json`);
        const resolvedTiming = new URL(ep.timingRelFromEngine, playerOriginUrl);
        assert.equal(resolvedTiming.origin, 'https://tonny-yah.github.io');
        assert.equal(resolvedTiming.pathname, `/super-dog/assets/${ep.slug}-timing.json`);
      }
    }

    // Simulate a site/-only + engine/-only push (no new episodes rendered) and rebuild _site/
    await fs.appendFile(path.join(tmpRoot, 'site', 'style.css'), '\n/* site-only update marker */\n', 'utf8');
    await fs.appendFile(path.join(tmpRoot, 'engine', 'player.html'), '\n<!-- engine-only update marker -->\n', 'utf8');

    const secondBuild = await buildStaticSite({
      rootDir: tmpRoot,
      outDir,
      releases,
      repoSlug: 'tonny-yah/super-dog',
      basePath: '/super-dog',
      downloadAssets: true,
      fetchImpl: mockFetch,
    });

    assert.equal(secondBuild.count, 3);
    const updatedCss = await fs.readFile(path.join(outDir, 'style.css'), 'utf8');
    const updatedPlayer = await fs.readFile(path.join(outDir, 'engine/player.html'), 'utf8');
    assert.match(updatedCss, /site-only update marker/);
    assert.match(updatedPlayer, /engine-only update marker/);

    // Previously released episodes and their assets must still be completely intact
    const rebuiltCatalog = JSON.parse(await fs.readFile(secondBuild.catalogPath, 'utf8'));
    assert.deepEqual(
      rebuiltCatalog.episodes.map((e) => [e.slug, e.released]),
      [
        ['black-hole-evaporation', true],
        ['tattoo-ink-skin', true],
        ['draft-preview-ep', false],
      ],
    );
    await fs.stat(path.join(outDir, 'assets/black-hole-evaporation-thumb.png'));
    await fs.stat(path.join(outDir, 'assets/tattoo-ink-skin-timing.json'));
  } finally {
    await fs.rm(tmpRoot, { recursive: true, force: true });
  }
});

test('buildStaticSite labels TTS from the released timing and drops timing that predates the episode source', async () => {
  const { buildStaticSite } = await import('../site/build-site.mjs');
  const { hashEpisodeSource } = await import('../renderer/source-hash.mjs');

  const tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'video16bit-site-stale-'));
  try {
    await fs.cp(path.join(ROOT, 'site'), path.join(tmpRoot, 'site'), { recursive: true });
    await fs.cp(path.join(ROOT, 'engine'), path.join(tmpRoot, 'engine'), { recursive: true });

    const slugs = ['fresh-ep', 'stale-ep', 'legacy-ep'];
    const hashes = {};
    for (const slug of slugs) {
      const epDir = path.join(tmpRoot, 'episodes', slug);
      await fs.mkdir(epDir, { recursive: true });
      const meta = makeEpisodeMeta(slug, { tts: { enabled: false, voice: 'meta-voice', speed: 1.0 } });
      await fs.writeFile(path.join(epDir, 'meta.json'), JSON.stringify(meta), 'utf8');
      await fs.writeFile(path.join(epDir, 'scenes.mjs'), 'export const episode = { scenes: [] };\n', 'utf8');
      hashes[slug] = await hashEpisodeSource(epDir);
    }
    await fs.appendFile(path.join(tmpRoot, 'episodes/stale-ep/scenes.mjs'), '// edited after render\n', 'utf8');
    delete hashes['legacy-ep'];

    const warnings = [];
    const outDir = path.join(tmpRoot, '_site');
    const { catalogPath } = await buildStaticSite({
      rootDir: tmpRoot,
      outDir,
      releases: slugs.map((slug) => makeRelease(slug)),
      repoSlug: 'tonny-yah/super-dog',
      basePath: '/super-dog',
      downloadAssets: true,
      onWarn: (msg) => warnings.push(msg),
      fetchImpl: async (url) => {
        const slug = slugs.find((s) => String(url).includes(s));
        const body = String(url).endsWith('-timing.json')
          ? JSON.stringify({ totalDuration: 3, scenes: [], ttsEnabled: true, ttsVoice: 'real-voice', sourceHash: hashes[slug] })
          : 'png';
        return new Response(body);
      },
    });

    const { episodes } = JSON.parse(await fs.readFile(catalogPath, 'utf8'));
    const bySlug = Object.fromEntries(episodes.map((e) => [e.slug, e]));
    for (const slug of slugs) {
      assert.equal(bySlug[slug].tts.enabled, true);
      assert.equal(bySlug[slug].tts.voice, 'real-voice');
    }
    assert.equal(bySlug['fresh-ep'].timingRelFromEngine, '../assets/fresh-ep-timing.json');
    assert.equal(bySlug['legacy-ep'].timingRelFromEngine, '../assets/legacy-ep-timing.json');
    assert.equal(bySlug['stale-ep'].timingRelFromEngine, null);
    assert.equal(bySlug['stale-ep'].playerRel, './engine/player.html?episode=stale-ep');
    assert.equal(warnings.length, 1);
    assert.match(warnings[0], /stale-ep/);
    await assert.rejects(fs.stat(path.join(outDir, 'assets/stale-ep-timing.json')), /ENOENT/);
  } finally {
    await fs.rm(tmpRoot, { recursive: true, force: true });
  }
});

test('buildStaticSite supports downloadAssets: false, graceful 404 fallback, empty episodes/, and CLI invocation', async () => {
  const { buildStaticSite } = await import('../site/build-site.mjs');

  const tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'video16bit-site-cli-'));
  try {
    await fs.cp(path.join(ROOT, 'site'), path.join(tmpRoot, 'site'), { recursive: true });
    await fs.cp(path.join(ROOT, 'engine'), path.join(tmpRoot, 'engine'), { recursive: true });

    // 1. Missing episodes/ directory must not crash
    const emptyOut = path.join(tmpRoot, '_site_empty');
    const emptyRes = await buildStaticSite({
      rootDir: tmpRoot,
      outDir: emptyOut,
      releases: [],
      repoSlug: 'tonny-yah/super-dog',
      basePath: '/super-dog',
      downloadAssets: false,
    });
    assert.equal(emptyRes.count, 0);

    // 2. Add 1 episode and test 404 asset fallback during downloadAssets: true
    const epDir = path.join(tmpRoot, 'episodes', 'missing-assets-ep');
    await fs.mkdir(epDir, { recursive: true });
    await fs.writeFile(
      path.join(epDir, 'meta.json'),
      JSON.stringify(makeEpisodeMeta('missing-assets-ep')),
      'utf8',
    );
    await fs.writeFile(path.join(epDir, 'scenes.mjs'), 'export const episode = { scenes: [] };\n', 'utf8');

    const releases = [makeRelease('missing-assets-ep')];
    const failingFetch = async () => ({
      ok: false,
      status: 404,
      async text() { return 'not found'; },
      async arrayBuffer() { return new ArrayBuffer(0); },
    });

    const fallbackOut = path.join(tmpRoot, '_site_fallback');
    const warnings = [];
    const fbRes = await buildStaticSite({
      rootDir: tmpRoot,
      outDir: fallbackOut,
      releases,
      repoSlug: 'tonny-yah/super-dog',
      basePath: '/super-dog',
      downloadAssets: true,
      fetchImpl: failingFetch,
      onWarn: (msg) => warnings.push(msg),
    });
    assert.equal(fbRes.count, 1);
    assert.equal(warnings.length, 2, 'should emit warnings for missing thumb and timing assets');
    const fbDoc = JSON.parse(await fs.readFile(fbRes.catalogPath, 'utf8'));
    assert.equal(fbDoc.episodes[0].thumbRel, null, 'failed thumb download must clear thumbRel');
    assert.equal(fbDoc.episodes[0].timingRelFromEngine, null, 'failed timing download must clear timingRelFromEngine');
    assert.equal(
      fbDoc.episodes[0].playerRel,
      './engine/player.html?episode=missing-assets-ep',
      'playerRel must drop timing param when timing download failed',
    );

    // 3. CLI invocation with --releases-json and --no-download
    const releasesFile = path.join(tmpRoot, 'releases.json');
    await fs.writeFile(releasesFile, JSON.stringify(releases), 'utf8');
    const cliOut = path.join(tmpRoot, '_site_cli');

    const { stdout } = await execFileAsync(
      process.execPath,
      [
        path.join(ROOT, 'site/build-site.mjs'),
        '--root',
        tmpRoot,
        '--out',
        cliOut,
        '--repo',
        'tonny-yah/super-dog',
        '--base-path',
        '/super-dog',
        '--releases-json',
        releasesFile,
        '--no-download',
      ],
      { cwd: ROOT },
    );

    assert.match(stdout, /1 episode/i);
    const cliDoc = JSON.parse(await fs.readFile(path.join(cliOut, 'episodes.json'), 'utf8'));
    assert.equal(cliDoc.episodes.length, 1);
    assert.equal(cliDoc.episodes[0].slug, 'missing-assets-ep');
    assert.equal(cliDoc.episodes[0].thumbRel, './assets/missing-assets-ep-thumb.png');
    assert.equal(cliDoc.episodes[0].timingRelFromEngine, '../assets/missing-assets-ep-timing.json');
  } finally {
    await fs.rm(tmpRoot, { recursive: true, force: true });
  }
});

test('site/index.html, site/style.css, and site/app.js satisfy 16-bit mobile-first constraints and relative asset paths', async () => {
  const html = await fs.readFile(path.join(ROOT, 'site/index.html'), 'utf8');
  const css = await fs.readFile(path.join(ROOT, 'site/style.css'), 'utf8');
  const appSrc = await fs.readFile(path.join(ROOT, 'site/app.js'), 'utf8');

  // Relative paths for /super-dog/ GitHub Pages compatibility
  assert.match(html, /href=["']\.\/engine\/fonts\/fonts\.css["']/);
  assert.match(html, /href=["']\.\/style\.css["']/);
  assert.match(html, /src=["']\.\/app\.js["']/);
  assert.match(html, /name=["']viewport["']/);
  assert.doesNotMatch(html, /https?:\/\/fonts\.googleapis\.com/i, 'must use bundled pixel fonts, not Google Fonts CDN');

  // 16-bit fonts, pixelated rendering, and >= 44px mobile tap targets
  assert.match(css, /['"]Fusion Pixel['"]/);
  assert.match(css, /['"]VT323['"]/);
  assert.match(css, /image-rendering:\s*pixelated/);
  const minHeights = [...css.matchAll(/min-height:\s*(\d+)px/g)].map((m) => Number(m[1]));
  assert.ok(minHeights.some((px) => px >= 44), 'style.css must define >= 44px tap targets');

  // Browser-safe ESM with zero node:* imports
  assert.doesNotMatch(appSrc, /['"]node:/, 'site/app.js must be browser-safe ESM with zero node:* imports');
});

test('site/app.js renders all 3 mobile actions, safe links, XSS-safe text, clipboard copy, and iOS Safari <video> fallback', async () => {
  const {
    buildPlayerHref,
    formatCaptionAndHashtags,
    createEpisodeCard,
  } = await import('../site/app.js');

  const releasedEp = {
    slug: 'tattoo-ink-skin',
    title: 'Mực xăm <script>alert(1)</script> trong da',
    topic: 'how tattoo ink stays in your skin',
    lang: 'vi',
    fps: 30,
    palette: 'medical_anatomy',
    musicMood: 'curious_science',
    tts: { enabled: true, voice: 'Hải Đăng', speed: 1.0 },
    shortCopy: {
      caption: 'Vì sao hình xăm <img src=x onerror=alert(1)> tồn tại cả đời?',
      hashtags: ['#16bit', '#khoahoc'],
    },
    createdAt: '2026-12-22',
    released: true,
    releaseTag: 'ep-tattoo-ink-skin',
    releaseUrl: 'https://github.com/tonny-yah/super-dog/releases/tag/ep-tattoo-ink-skin',
    publishedAt: '2026-12-22T10:00:00Z',
    mp4Url: 'https://github.com/tonny-yah/super-dog/releases/download/ep-tattoo-ink-skin/tattoo-ink-skin.mp4',
    mp4Size: 3_145_728,
    thumbRel: './assets/tattoo-ink-skin-thumb.png',
    timingRelFromEngine: '../assets/tattoo-ink-skin-timing.json',
    playerRel: './engine/player.html?episode=tattoo-ink-skin&timing=..%2Fassets%2Ftattoo-ink-skin-timing.json',
  };

  assert.equal(
    buildPlayerHref(releasedEp),
    './engine/player.html?episode=tattoo-ink-skin&timing=..%2Fassets%2Ftattoo-ink-skin-timing.json',
  );
  assert.equal(
    formatCaptionAndHashtags(releasedEp.shortCopy),
    'Vì sao hình xăm <img src=x onerror=alert(1)> tồn tại cả đời?\n\n#16bit #khoahoc',
  );

  const doc = createMockDocument();
  let copiedText = null;
  const card = createEpisodeCard(releasedEp, {
    doc,
    copyText: async (text) => {
      copiedText = text;
      return true;
    },
  });

  // Verify zero innerHTML writes anywhere in the rendered card tree (prevents XSS)
  const nodesWithInnerHTML = card.findAll((el) => el._innerHTMLWrites > 0);
  assert.equal(nodesWithInnerHTML.length, 0, 'card rendering must use DOM APIs / textContent, never innerHTML');

  // Verify all 3 explicit mobile actions exist
  const links = card.findAll((el) => el.tagName === 'A');
  const buttons = card.findAll((el) => el.tagName === 'BUTTON');

  const downloadLink = links.find((a) => a.textContent.includes('Tải MP4 trực tiếp'));
  assert.ok(downloadLink, 'must render "Tải MP4 trực tiếp" link');
  assert.equal(downloadLink.getAttribute('href'), releasedEp.mp4Url);

  const interactiveLink = links.find((a) => a.textContent.includes('Xem tương tác ngay'));
  assert.ok(interactiveLink, 'must render "Xem tương tác ngay" link');
  assert.equal(
    interactiveLink.getAttribute('href'),
    './engine/player.html?episode=tattoo-ink-skin&timing=..%2Fassets%2Ftattoo-ink-skin-timing.json',
  );

  const copyBtn = buttons.find((b) => b.textContent.includes('Copy Caption & Hashtags'));
  assert.ok(copyBtn, 'must render "Copy Caption & Hashtags" button');

  // Clicking Copy Caption & Hashtags copies formatted shortCopy
  await copyBtn.dispatchEvent({ type: 'click' });
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(copiedText, formatCaptionAndHashtags(releasedEp.shortCopy));

  // Verify language, TTS, and status badges directly
  const badgeTexts = card.findAll((el) => el.classList.contains('badge')).map((el) => el.textContent);
  assert.ok(badgeTexts.includes('VI'), `expected VI badge in ${JSON.stringify(badgeTexts)}`);
  assert.ok(badgeTexts.some((t) => t.includes('Hải Đăng')), `expected TTS voice badge in ${JSON.stringify(badgeTexts)}`);
  assert.ok(badgeTexts.includes('MP4 READY'), `expected MP4 READY badge in ${JSON.stringify(badgeTexts)}`);

  // Verify expandable <video playsinline controls preload="none"> and explicit iOS Safari fallback
  const video = card.find((el) => el.tagName === 'VIDEO');
  assert.ok(video, 'must render <video> preview element for released episode');
  assert.equal(video.playsInline, true, '<video> must enable playsinline');
  assert.equal(video.controls, true, '<video> must enable controls');
  assert.equal(video.preload, 'none', '<video> must use preload="none"');
  assert.equal(video.getAttribute('src'), releasedEp.mp4Url);
  assert.equal(typeof video.onerror, 'function', '<video> must wire explicit onerror handler');

  const fallback = card.find((el) => el.classList.contains('video-fallback'));
  assert.ok(fallback, 'must render .video-fallback hint element');
  assert.match(fallback.textContent, /iOS Safari/i);
  assert.match(fallback.textContent, /Xem tương tác ngay/);
  assert.match(fallback.textContent, /Tải MP4 trực tiếp/);

  // Triggering video onerror promotes fallback into visible alert state
  video.dispatchEvent({ type: 'error' });
  assert.equal(fallback.getAttribute('role'), 'alert');
  assert.equal(fallback.classList.contains('is-error'), true);
  assert.equal(fallback.hidden, false);

  // Verify unreleased episode AND unsafe javascript: URL handling
  const unreleasedUnsafeEp = {
    ...releasedEp,
    slug: 'unreleased-safe',
    released: false,
    mp4Url: 'javascript:alert(1)',
    thumbRel: null,
    timingRelFromEngine: null,
    playerRel: './engine/player.html?episode=unreleased-safe',
    tts: { enabled: false, voice: null, speed: 1.0 },
  };
  const unreleasedCard = createEpisodeCard(unreleasedUnsafeEp, { doc, copyResetMs: 0 });
  const unsafeLinks = unreleasedCard.findAll(
    (el) => el.tagName === 'A' && String(el.getAttribute('href') ?? '').startsWith('javascript:'),
  );
  assert.equal(unsafeLinks.length, 0, 'must reject javascript: URLs');
  const unreleasedInteractive = unreleasedCard
    .findAll((el) => el.tagName === 'A')
    .find((a) => a.textContent.includes('Xem tương tác ngay'));
  assert.ok(unreleasedInteractive, 'unreleased episode must still render interactive player link');
  assert.equal(unreleasedInteractive.getAttribute('href'), './engine/player.html?episode=unreleased-safe');
});

test('filterEpisodes and fetchGitHubReleases handle language/released filtering and Link pagination', async () => {
  const { filterEpisodes } = await import('../site/app.js');
  const { fetchGitHubReleases } = await import('../site/build-site.mjs');

  const sample = [
    { slug: 'vi-rel', lang: 'vi', mp4Url: 'https://github.com/a/b/releases/download/ep-vi-rel/vi-rel.mp4' },
    { slug: 'en-rel', lang: 'en', mp4Url: 'https://github.com/a/b/releases/download/ep-en-rel/en-rel.mp4' },
    { slug: 'vi-draft', lang: 'vi', mp4Url: null },
  ];
  assert.equal(filterEpisodes(sample, 'all').length, 3);
  assert.deepEqual(filterEpisodes(sample, 'vi').map((e) => e.slug), ['vi-rel', 'vi-draft']);
  assert.deepEqual(filterEpisodes(sample, 'en').map((e) => e.slug), ['en-rel']);
  assert.deepEqual(filterEpisodes(sample, 'released').map((e) => e.slug), ['vi-rel', 'en-rel']);

  const page1 = [makeRelease('p1')];
  const page2 = [makeRelease('p2')];
  const calls = [];
  const paginatedFetch = async (url) => {
    calls.push(url);
    if (calls.length === 1) {
      return {
        ok: true,
        status: 200,
        headers: { get: (k) => (k.toLowerCase() === 'link' ? '<https://api.github.com/repos/tonny-yah/super-dog/releases?page=2>; rel="next"' : null) },
        async json() { return page1; },
      };
    }
    return {
      ok: true,
      status: 200,
      headers: { get: () => null },
      async json() { return page2; },
    };
  };

  const fetched = await fetchGitHubReleases({
    repoSlug: 'tonny-yah/super-dog',
    token: null,
    fetchImpl: paginatedFetch,
  });
  assert.equal(calls.length, 2);
  assert.deepEqual(fetched.map((r) => r.tag_name), ['ep-p1', 'ep-p2']);
});
