import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { MUSIC_MOODS, SFX_NAMES } from '../engine/core/constants.mjs';
import { PALETTE_NAMES } from '../engine/gfx/palettes.mjs';
import { ORGANIC_SURFACE_KINDS } from '../engine/gfx/surfaces.mjs';
import { BACKDROPS, CAST, EFFECTS, FIGURES, PORTRAITS, PROPS, REALMS, SPRITES } from '../engine/gfx/xianxia/index.mjs';

const ROOT = process.cwd();
const PLUGIN_DIR = path.join(ROOT, '.agents/plugins/video16bit');
const PLUGIN_JSON_PATH = path.join(PLUGIN_DIR, 'plugin.json');
const AGENTS_MD_PATH = path.join(PLUGIN_DIR, 'rules/AGENTS.md');
const SKILL_MD_PATH = path.join(PLUGIN_DIR, 'skills/video16bit/SKILL.md');
const GUIDE_MD_PATH = path.join(
  PLUGIN_DIR,
  'skills/video16bit/references/art-and-audio-guide.md',
);

/**
 * Parses leading YAML frontmatter (`--- ... ---`) supporting scalar and folded/literal blocks.
 */
function parseFrontmatter(markdown) {
  const match = markdown.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  assert.ok(match, 'SKILL.md must start with valid YAML frontmatter delimited by ---');

  const lines = match[1].split(/\r?\n/);
  const fields = {};
  let currentKey = null;
  let blockLines = [];

  const flushBlock = () => {
    if (currentKey !== null) {
      fields[currentKey] = blockLines.join(' ').trim();
      currentKey = null;
      blockLines = [];
    }
  };

  for (const line of lines) {
    if (currentKey !== null) {
      if (/^[ \t]+/.test(line)) {
        blockLines.push(line.trim());
        continue;
      }
      if (line.trim() === '') {
        continue;
      }
      flushBlock();
    }

    const kv = line.match(/^([a-zA-Z0-9_-]+):\s*(.*)$/);
    if (!kv) continue;
    const [, key, rawVal] = kv;
    const val = rawVal.trim();
    if (val === '>' || val === '>-' || val === '|' || val === '|-') {
      currentKey = key;
      blockLines = [];
    } else {
      fields[key] = val.replace(/^['"]|['"]$/g, '').trim();
    }
  }
  flushBlock();

  return fields;
}

test('plugin.json parses with name "video16bit" and valid metadata', () => {
  assert.ok(fs.existsSync(PLUGIN_JSON_PATH), 'Missing .agents/plugins/video16bit/plugin.json');
  const manifest = JSON.parse(fs.readFileSync(PLUGIN_JSON_PATH, 'utf8'));
  assert.equal(manifest.name, 'video16bit');
  if (manifest.homepage !== undefined) {
    assert.match(manifest.homepage, /^https:\/\//);
  }
  if (manifest.repository !== undefined) {
    const repoUrl = typeof manifest.repository === 'string' ? manifest.repository : manifest.repository?.url;
    assert.match(repoUrl ?? '', /^https:\/\//);
  }
});

test('rules/AGENTS.md enforces pure draw(buf, state), 16-bit art rules, Safe Zone, and public-repo hygiene', () => {
  assert.ok(fs.existsSync(AGENTS_MD_PATH), 'Missing .agents/plugins/video16bit/rules/AGENTS.md');
  const stat = fs.statSync(AGENTS_MD_PATH);
  assert.ok(stat.size > 200, 'rules/AGENTS.md must be non-empty');
  assert.ok(stat.size < 24_000, 'rules/AGENTS.md must stay under Antigravity 24 KB rule limit');

  const rules = fs.readFileSync(AGENTS_MD_PATH, 'utf8');
  assert.match(rules, /draw\(buf,\s*state\)/, 'Must specify draw(buf, state) signature');
  assert.match(rules, /PixelBuffer/, 'Must enforce unified PixelBuffer rendering');
  assert.match(rules, /seek\(t\)/, 'Must enforce pure stateless seek(t) determinism');
  assert.match(rules, /3-tone/i, 'Must require 3-tone shading');
  assert.match(rules, /1px.*outline/i, 'Must require 1px dark outline');
  assert.match(rules, /Bayer/i, 'Must require Bayer dithering');
  assert.match(rules, /Safe Zone/i, 'Must enforce Shorts Safe Zone');
  assert.match(rules, /180/, 'Must state Safe Zone top margin (180)');
  assert.match(rules, /1500/, 'Must state Safe Zone bottom bound (1500)');
  assert.match(rules, /920/, 'Must state Safe Zone right bound (920)');
  assert.match(rules, /public/i, 'Must include public-repo hygiene constraint');
  assert.match(rules, /\.mp4/i, 'Must prohibit committing binary media such as .mp4');

  const rootAgentsPath = path.join(ROOT, 'AGENTS.md');
  assert.ok(fs.existsSync(rootAgentsPath), 'Missing root AGENTS.md for Remote Agents auto-load');
  assert.equal(
    fs.readFileSync(rootAgentsPath, 'utf8'),
    rules,
    'Root AGENTS.md must stay in sync with .agents/plugins/video16bit/rules/AGENTS.md',
  );

  const skillsJsonPath = path.join(ROOT, '.agents/skills.json');
  assert.ok(fs.existsSync(skillsJsonPath), 'Missing .agents/skills.json');
  const skillsConfig = JSON.parse(fs.readFileSync(skillsJsonPath, 'utf8'));
  assert.ok(
    Array.isArray(skillsConfig.entries) &&
      skillsConfig.entries.some((entry) => entry?.path === '.agents/plugins/video16bit/skills'),
    '.agents/skills.json must register .agents/plugins/video16bit/skills',
  );
});

test('SKILL.md has valid YAML frontmatter with name: video16bit and non-empty description', () => {
  assert.ok(fs.existsSync(SKILL_MD_PATH), 'Missing .agents/plugins/video16bit/skills/video16bit/SKILL.md');
  const content = fs.readFileSync(SKILL_MD_PATH, 'utf8');
  const fm = parseFrontmatter(content);
  assert.equal(fm.name, 'video16bit');
  assert.ok(
    typeof fm.description === 'string' && fm.description.length >= 20,
    'SKILL.md frontmatter description must be non-empty and descriptive',
  );
  // claude.ai refuses to save a plugin whose skill description looks like it contains XML tags
  assert.doesNotMatch(fm.description, /[<>]/, 'description must not contain < or >');
  assert.ok(fm.description.length <= 1024, 'description must be at most 1024 characters');
});

test('SKILL.md covers create/edit modes, defaults, PixelBuffer seek(t), 5-point audit, 1-step gate, auto flag, and public URLs', () => {
  const content = fs.readFileSync(SKILL_MD_PATH, 'utf8');

  // Create mode + Edit mode
  assert.match(content, /\/video16bit/, 'Must document /video16bit invocation');
  assert.match(content, /sửa tập <slug>/i, 'Must explicitly document edit mode "sửa tập <slug>"');

  // Installed globally, the skill must locate the repository instead of assuming the cwd is it
  assert.match(content, /## 0\. Find the super-dog Workspace/);
  for (const marker of ['engine/player.mjs', 'renderer/validate-episode.mjs']) {
    assert.ok(content.includes(marker), `Workspace check must look for ${marker}`);
    assert.ok(fs.existsSync(path.join(ROOT, marker)), `Workspace marker ${marker} no longer exists`);
  }

  // Defaults: tts: false, Hải Đăng (VI), af_heart (EN)
  assert.match(content, /tts(?:\.enabled)?\s*[:=]\s*false/i, 'Must document default tts: false');
  assert.match(content, /Hải Đăng/, 'Must document default Vietnamese voice Hải Đăng');
  assert.match(content, /af_heart/, 'Must document default English voice af_heart');

  // Unified PixelBuffer pure seek(t) contract
  assert.match(content, /PixelBuffer/, 'Must document unified PixelBuffer contract');
  assert.match(content, /180\s*[×x]\s*320/, 'Must specify 180x320 PixelBuffer resolution');
  assert.match(content, /seek\(t\)/, 'Must document pure stateless seek(t) contract');
  assert.match(content, /draw\(buf,\s*state\)/, 'Must document scene.draw(buf, state)');

  // Local verification CLI + view_file
  assert.match(content, /npm run validate/, 'Must instruct running npm run validate');
  assert.match(content, /npm run preview/, 'Must instruct running npm run preview');
  assert.match(content, /--safe-zone/, 'Must pass --safe-zone to preview command');
  assert.match(content, /view_file/, 'Must inspect generated PNGs with view_file');

  // 5-point visual self-audit checklist (5 numbered or bulleted checks)
  assert.match(content, /5-point/i, 'Must explicitly present the 5-point visual self-audit checklist');
  assert.match(content, /foreground.*background/i, 'Checklist must cover foreground/background separation');
  assert.match(content, /flat/i, 'Checklist must catch large flat untextured/unshaded areas');
  assert.match(content, /particle/i, 'Checklist must check primary motion + secondary particles');
  assert.match(content, /diacritic|Vietnamese|overflow/i, 'Checklist must check Vietnamese diacritics & box overflow');
  assert.match(content, /Safe Zone/i, 'Checklist must verify HUD/callouts inside Safe Zone');

  // 1-step review gate + auto flag
  assert.match(content, /1-step/i, 'Must document 1-step review gate');
  assert.match(content, /ttsText/, 'Review gate must display ttsText');
  assert.match(content, /estimated.*duration|duration/i, 'Review gate must display estimated durations');
  assert.match(content, /4[–-]6/, 'Review gate must show 4–6 keyframe PNGs');
  assert.match(content, /`auto`/, 'Must document the `auto` flag bypassing the review gate');

  // Publish & public URLs + guide link
  assert.match(content, /episodes\/<slug>\//, 'Must commit/push episodes/<slug>/');
  assert.match(
    content,
    /https:\/\/github\.com\/tonny-yah\/super-dog\/actions/,
    'Must report GitHub Actions URL',
  );
  assert.match(
    content,
    /https:\/\/github\.com\/tonny-yah\/super-dog\/releases\/tag\/ep-<slug>/,
    'Must report GitHub Release tag URL',
  );
  assert.match(
    content,
    /https:\/\/tonny-yah\.github\.io\/super-dog\//,
    'Must report GitHub Pages URL',
  );
  assert.match(
    content,
    /references\/art-and-audio-guide\.md/,
    'Must link to references/art-and-audio-guide.md',
  );
});

test('references/art-and-audio-guide.md documents all 5 PALETTES, 6 surfaces, 4 MUSIC_MOODS, 9 SFX_NAMES, and gfx helpers', () => {
  assert.ok(fs.existsSync(GUIDE_MD_PATH), 'Missing references/art-and-audio-guide.md');
  const guide = fs.readFileSync(GUIDE_MD_PATH, 'utf8');

  for (const paletteName of PALETTE_NAMES) {
    assert.ok(
      guide.includes(paletteName),
      `art-and-audio-guide.md missing palette "${paletteName}"`,
    );
  }
  assert.equal(PALETTE_NAMES.length, 6, 'Expected exactly 6 engine palettes');

  for (const surfaceKind of ORGANIC_SURFACE_KINDS) {
    assert.ok(
      guide.includes(surfaceKind),
      `art-and-audio-guide.md missing organic surface kind "${surfaceKind}"`,
    );
  }
  assert.equal(ORGANIC_SURFACE_KINDS.length, 6, 'Expected exactly 6 organic surface kinds');

  for (const mood of MUSIC_MOODS) {
    assert.ok(
      guide.includes(mood),
      `art-and-audio-guide.md missing music mood "${mood}"`,
    );
  }
  assert.equal(MUSIC_MOODS.length, 4, 'Expected exactly 4 engine music moods');

  for (const sfx of SFX_NAMES) {
    assert.ok(
      guide.includes(sfx),
      `art-and-audio-guide.md missing SFX name "${sfx}"`,
    );
  }
  assert.equal(SFX_NAMES.length, 9, 'Expected exactly 9 engine SFX names');

  // Core gfx / UI / transition APIs
  for (const token of [
    'PixelBuffer',
    'rasterizePath',
    'drawOrganicSurface',
    'selectSpriteFrame',
    'ditherFill',
    'ui.callout',
    'hard_cut',
    'zoom_dive',
    'glitch_rewind',
  ]) {
    assert.ok(
      guide.includes(token),
      `art-and-audio-guide.md missing core API/pattern "${token}"`,
    );
  }
});

const STORY_SKILL_DIR = path.join(PLUGIN_DIR, 'skills/pham-nhan-tu-tien');

test('pham-nhan-tu-tien skill has valid frontmatter and working references', () => {
  const content = fs.readFileSync(path.join(STORY_SKILL_DIR, 'SKILL.md'), 'utf8');
  const fm = parseFrontmatter(content);
  assert.equal(fm.name, 'pham-nhan-tu-tien');
  assert.match(fm.description, /^Use when/);
  assert.doesNotMatch(fm.description, /[<>]/);
  assert.ok(fm.description.length <= 1024);
  for (const [, file] of content.matchAll(/\]\(\.\/([^)#]+)\)/g)) {
    assert.ok(fs.existsSync(path.join(STORY_SKILL_DIR, file)), `Broken link: ${file}`);
  }
  assert.match(content, /"channel": "donghua"/);
  assert.match(content, /"palette": "xianxia_jade"/);
});

test('pham-nhan-tu-tien skill lists exactly the assets the xianxia kit offers', () => {
  const content = fs.readFileSync(path.join(STORY_SKILL_DIR, 'SKILL.md'), 'utf8');
  const kit = { portrait: PORTRAITS, sprite: SPRITES, figure: FIGURES, person: CAST, backdrop: BACKDROPS, prop: PROPS, effect: EFFECTS };
  for (const [method, table] of Object.entries(kit)) {
    const row = content.split('\n').find((line) => line.startsWith(`| \`kit.${method}\``));
    assert.ok(row, `Missing asset row for kit.${method}`);
    const listed = [...row.split('|')[2].matchAll(/`([a-z_]+)`/g)].map((m) => m[1]);
    assert.deepEqual(listed.sort(), Object.keys(table).sort(), `kit.${method} ids are out of date`);
  }
});

test('every pose of a person has the same outfits, all listed in the skill', () => {
  const content = fs.readFileSync(path.join(STORY_SKILL_DIR, 'SKILL.md'), 'utf8');
  for (const [id, poses] of Object.entries(FIGURES)) {
    const outfits = Object.keys(poses.stand.outfits);
    for (const [pose, art] of Object.entries(poses)) {
      assert.deepEqual(Object.keys(art.outfits), outfits, `${id}/${pose}`);
      assert.equal(new Set(Object.values(art.outfits).map((colors) => colors.length)).size, 1, `${id}/${pose}: every outfit replaces every cloth colour`);
    }
    for (const outfit of outfits) assert.ok(content.includes(`\`${outfit}\``), `Missing outfit ${outfit} in the skill`);
    if (outfits.length > 1) assert.deepEqual(Object.keys(PORTRAITS[id].outfits), outfits, `${id}: portrait and figures dress alike`);
  }
});

test('pham-nhan-tu-tien starter scenes normalize into a valid episode', async () => {
  const content = fs.readFileSync(path.join(STORY_SKILL_DIR, 'SKILL.md'), 'utf8');
  const [, code] = content.match(/```js\n([\s\S]*?)```/);
  const engine = new URL('../engine/', import.meta.url).href;
  const source = code.replaceAll('../../engine/', engine);
  const { episode } = await import(`data:text/javascript,${encodeURIComponent(source)}`);
  for (const scene of episode.scenes) {
    assert.equal(typeof scene.draw, 'function');
    for (const { dialogue } of scene.beats ?? [scene]) {
      assert.equal(dialogue, dialogue.toUpperCase().normalize('NFC'));
    }
  }
  assert.equal(episode.scenes.at(-1).transitionIn, 'glitch_rewind');
});

test('pham-nhan-tu-tien glossary matches the kit and donghua episodes follow it', async () => {
  const glossary = fs.readFileSync(path.join(STORY_SKILL_DIR, 'references/thuat-ngu.md'), 'utf8');
  const rows = glossary
    .split('\n')
    .filter((line) => line.startsWith('| **'))
    .map((line) => line.split('|').slice(1, -1).map((cell) => cell.trim()));
  assert.ok(rows.length >= 60, 'glossary looks truncated');
  const terms = rows.map(([term]) => term.replaceAll('*', ''));
  assert.equal(new Set(terms).size, terms.length, 'each term is listed once');
  for (const label of Object.values(REALMS)) assert.ok(terms.includes(label), `Missing realm ${label}`);

  // The last column of a term row lists the spellings to avoid, in backticks
  const fold = (text) => text.normalize('NFC').toLocaleLowerCase('vi');
  const avoid = rows.flatMap((row) => [...row.at(-1).matchAll(/`([^`]+)`/g)].map((m) => [fold(m[1]), row[0]]));
  assert.ok(avoid.length >= 10);
  const wordBefore = (text, term) =>
    new RegExp(`(?<![\\p{L}\\p{N}])${term}(?![\\p{L}\\p{N}])`, 'u').test(text);
  assert.ok(avoid.some(([bad]) => wordBefore(fold('BỊ ĐOẠT XÁC RỒI!'), bad)));
  assert.ok(!avoid.some(([bad]) => wordBefore(fold('BỊ ĐOẠT XÁ RỒI!'), bad)));
  for (const [bad, term] of avoid) assert.notEqual(bad, fold(term.replaceAll('*', '')));

  for (const slug of fs.readdirSync(path.join(ROOT, 'episodes'))) {
    const meta = JSON.parse(fs.readFileSync(path.join(ROOT, 'episodes', slug, 'meta.json'), 'utf8'));
    if (meta.channel !== 'donghua' && slug !== 'pham-nhan-tu-tien') continue;
    const { episode } = await import(`../episodes/${slug}/scenes.mjs`);
    const spoken = episode.scenes
      .flatMap((scene) => scene.beats ?? [scene])
      .flatMap((beat) => [beat.dialogue, beat.ttsText, beat.hudTime?.label]);
    const text = fold([meta.title, meta.shortCopy?.caption, ...spoken].filter(Boolean).join('\n'));
    for (const [bad, term] of avoid) {
      assert.ok(!wordBefore(text, bad), `${slug}: write ${term} instead of "${bad}"`);
    }
  }
});

test('donghua episodes keep one art style, open on the action and end by inviting viewers to follow the channel', async () => {
  const engine = new URL('../engine/', import.meta.url).href;
  const skill = fs.readFileSync(path.join(STORY_SKILL_DIR, 'SKILL.md'), 'utf8');
  const [, code] = skill.match(/```js\n([\s\S]*?)```/);
  const sources = [['starter', code.replaceAll('../../engine/', engine), code]];
  for (const slug of fs.readdirSync(path.join(ROOT, 'episodes'))) {
    const dir = path.join(ROOT, 'episodes', slug);
    const meta = JSON.parse(fs.readFileSync(path.join(dir, 'meta.json'), 'utf8'));
    if (meta.channel !== 'donghua') continue;
    const text = fs.readFileSync(path.join(dir, 'scenes.mjs'), 'utf8');
    sources.push([slug, text.replaceAll('../../engine/', engine), text]);
  }
  assert.ok(sources.length >= 2);
  for (const [name, source, text] of sources) {
    assert.match(text, /Hook candidates:/, `${name}: record the hook candidates in the header comment`);
    const { episode } = await import(`data:text/javascript,${encodeURIComponent(source)}`);
    const opening = episode.scenes[0];
    assert.ok(opening.dialogue ?? opening.beats?.[0].dialogue, `${name}: the hook needs a spoken line`);
    assert.match(opening.draw.toString(), /\.(prop|effect|soulStream)\(/, `${name}: the hook shows an action or evidence, not only a face`);
    assert.doesNotMatch(text, /kit\.(person|flying)\(/, `${name}: draw people with kit.sprite, kit.figure or kit.portrait so the art style matches`);
    assert.doesNotMatch(text, /\b(build|hairColor|sleeve):/, `${name}: save new people in engine/gfx/xianxia/sprites/cast.mjs so later episodes reuse them`);
    if (/'han_lap'/.test(text)) {
      assert.match(text, /Period and clothes:/, `${name}: record the period and why the clothes fit it`);
      for (const [call] of text.matchAll(/kit\.(?:portrait|figure)\((?:'han_lap'|who),[^\n]*/g)) {
        assert.match(call, /outfit/, `${name}: choose Hàn Lập's outfit for the period: ${call}`);
      }
    }
    assert.equal(episode.scenes.at(-1).draw, opening.draw, `${name}: the rewind returns to the hook`);
    const last = episode.scenes.flatMap((scene) => scene.beats ?? [scene]).filter((b) => b.dialogue).at(-1);
    assert.match(last.dialogue, /THEO DÕI.*TIKTOK.*THẾ GIỚI DONGHUA/, `${name}: end with the follow line`);
  }
});
