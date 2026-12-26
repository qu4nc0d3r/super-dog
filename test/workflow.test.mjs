import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

import {
  ZERO_SHA,
  classifyChangedFiles,
  parseDispatchSlugs,
  discoverAllEpisodes,
  detectChanges,
} from '../renderer/detect-changes.mjs';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WORKFLOW_PATH = path.join(REPO_ROOT, '.github', 'workflows', 'render-episode.yml');
const DETECT_CLI_PATH = path.join(REPO_ROOT, 'renderer', 'detect-changes.mjs');

async function makeTempDir(prefix) {
  return fs.mkdtemp(path.join(os.tmpdir(), prefix));
}

async function writeEpisodeFixture(rootDir, slug) {
  const epDir = path.join(rootDir, 'episodes', slug);
  await fs.mkdir(epDir, { recursive: true });
  await fs.writeFile(
    path.join(epDir, 'meta.json'),
    JSON.stringify({ slug, title: slug, lang: 'vi' }, null, 2) + '\n',
    'utf8',
  );
  await fs.writeFile(
    path.join(epDir, 'scenes.mjs'),
    'export const episode = { scenes: [] };\n',
    'utf8',
  );
}

async function runGit(cwd, args) {
  const { stdout } = await execFileAsync('git', args, {
    cwd,
    env: {
      ...process.env,
      GIT_AUTHOR_NAME: 'Test Bot',
      GIT_AUTHOR_EMAIL: 'test@example.com',
      GIT_COMMITTER_NAME: 'Test Bot',
      GIT_COMMITTER_EMAIL: 'test@example.com',
    },
  });
  return stdout.trim();
}

const RENDER_ONE_PATH = path.join(REPO_ROOT, '.github', 'workflows', 'render-one.yml');

async function parseWorkflowYaml(workflowPath = WORKFLOW_PATH) {
  const raw = await fs.readFile(workflowPath, 'utf8');

  // Prefer yq (YAML 1.2), falling back to Ruby Psych (YAML 1.1 where unquoted `on:` parses as boolean true).
  try {
    const { stdout } = await execFileAsync('yq', ['.', workflowPath]);
    const doc = JSON.parse(stdout);
    return { raw, doc };
  } catch {
    const rubyScript = [
      'require "yaml"',
      'require "json"',
      'doc = YAML.safe_load(File.read(ARGV[0]), permitted_classes: [], aliases: false)',
      'doc["on"] = doc.delete(true) if doc.is_a?(Hash) && doc.key?(true) && !doc.key?("on")',
      'puts JSON.generate(doc)',
    ].join('; ');
    const { stdout } = await execFileAsync('ruby', ['-e', rubyScript, workflowPath]);
    return { raw, doc: JSON.parse(stdout) };
  }
}

test('classifyChangedFiles detects single and multiple episodes, engine/site-only, and unrelated files (Review Focus #5)', () => {
  assert.deepEqual(
    classifyChangedFiles(['episodes/tattoo-ink-skin/scenes.mjs']),
    { episodes: ['tattoo-ink-skin'], deployPages: true },
  );

  assert.deepEqual(
    classifyChangedFiles(['episodes/ep-a/meta.json', 'episodes/ep-b/scenes.mjs']),
    { episodes: ['ep-a', 'ep-b'], deployPages: true },
  );

  // Deduplicates multiple files inside the same episode folder
  assert.deepEqual(
    classifyChangedFiles(['episodes/ep-a/scenes.mjs', 'episodes/ep-a/meta.json']),
    { episodes: ['ep-a'], deployPages: true },
  );

  // Engine or site changes skip episode rendering while still deploying Pages
  assert.deepEqual(
    classifyChangedFiles(['engine/gfx/palettes.mjs']),
    { episodes: [], deployPages: true },
  );
  assert.deepEqual(
    classifyChangedFiles(['site/app.js']),
    { episodes: [], deployPages: true },
  );

  // Unrelated docs/tests trigger neither render nor Pages deploy
  assert.deepEqual(
    classifyChangedFiles(['README.md']),
    { episodes: [], deployPages: false },
  );
  assert.deepEqual(
    classifyChangedFiles(['docs/plan.md', 'episodes/README.md', 'test/setup.test.mjs']),
    { episodes: [], deployPages: false },
  );

  // Normalizes Windows-style separators and leading ./
  assert.deepEqual(
    classifyChangedFiles(['./episodes\\ep-win\\meta.json']),
    { episodes: ['ep-win'], deployPages: true },
  );
});

test('classifyChangedFiles with rootDir excludes deleted episodes from render list while keeping deployPages true', async () => {
  const tmpDir = await makeTempDir('video16bit-classify-');
  try {
    await writeEpisodeFixture(tmpDir, 'ep-alive');

    assert.deepEqual(
      classifyChangedFiles(
        ['episodes/ep-alive/scenes.mjs', 'episodes/ep-deleted/meta.json'],
        { rootDir: tmpDir },
      ),
      { episodes: ['ep-alive'], deployPages: true },
    );

    assert.deepEqual(
      classifyChangedFiles(['episodes/ep-deleted/meta.json'], { rootDir: tmpDir }),
      { episodes: [], deployPages: true },
    );
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test('parseDispatchSlugs trims, deduplicates in input order, handles empty input, and rejects unsafe slugs', () => {
  assert.deepEqual(
    parseDispatchSlugs('tattoo-ink-skin, black-hole-evaporation , '),
    ['tattoo-ink-skin', 'black-hole-evaporation'],
  );

  assert.deepEqual(
    parseDispatchSlugs('ep-b, ep-a, ep-b, , ep-c'),
    ['ep-b', 'ep-a', 'ep-c'],
  );

  assert.deepEqual(parseDispatchSlugs(''), []);
  assert.deepEqual(parseDispatchSlugs(' ,  , '), []);
  assert.deepEqual(parseDispatchSlugs(null), []);

  assert.throws(() => parseDispatchSlugs('../etc/passwd'), /invalid/i);
  assert.throws(() => parseDispatchSlugs('tattoo-ink-skin; rm -rf /'), /invalid/i);
  assert.throws(() => parseDispatchSlugs('bad slug'), /invalid/i);
});

test('discoverAllEpisodes finds valid episodes/*/ directories and ignores incomplete or hidden entries', async () => {
  const tmpDir = await makeTempDir('video16bit-discover-');
  try {
    await writeEpisodeFixture(tmpDir, 'zeta-ep');
    await writeEpisodeFixture(tmpDir, 'alpha-ep');
    // Incomplete directory (missing scenes.mjs)
    await fs.mkdir(path.join(tmpDir, 'episodes', 'missing-scenes'), { recursive: true });
    await fs.writeFile(path.join(tmpDir, 'episodes', 'missing-scenes', 'meta.json'), '{}', 'utf8');
    // Hidden directory
    await writeEpisodeFixture(tmpDir, '.hidden-draft');
    // Plain file inside episodes/
    await fs.writeFile(path.join(tmpDir, 'episodes', 'README.md'), '# hi\n', 'utf8');

    assert.deepEqual(discoverAllEpisodes(tmpDir), ['alpha-ep', 'zeta-ep']);
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test('initial push (before === 0000...0000) discovers all valid episodes and sets deployPages true', async () => {
  const tmpOutDir = await makeTempDir('video16bit-ghout-');
  try {
    await writeEpisodeFixture(tmpOutDir, 'zeta-ep');
    await writeEpisodeFixture(tmpOutDir, 'alpha-ep');

    const result = detectChanges({
      rootDir: tmpOutDir,
      before: ZERO_SHA,
      after: 'HEAD',
    });
    assert.deepEqual(result.episodes, ['alpha-ep', 'zeta-ep']);
    assert.equal(result.deployPages, true);

    const ghOut = path.join(tmpOutDir, 'github_output.txt');
    await fs.writeFile(ghOut, '', 'utf8');

    const { stdout } = await execFileAsync(process.execPath, [
      DETECT_CLI_PATH,
      '--root',
      tmpOutDir,
      '--before',
      '0000000000000000000000000000000000000000',
      '--after',
      'HEAD',
      '--github-output',
      ghOut,
    ]);
    const parsed = JSON.parse(stdout);
    assert.deepEqual(parsed.episodes, ['alpha-ep', 'zeta-ep']);
    assert.equal(parsed.hasEpisodes, true);
    assert.equal(parsed.deployPages, true);

    const ghOutText = await fs.readFile(ghOut, 'utf8');
    assert.match(ghOutText, /^episodes_json=\["alpha-ep","zeta-ep"\]$/m);
    assert.match(ghOutText, /^has_episodes=true$/m);
    assert.match(ghOutText, /^deploy_pages=true$/m);
  } finally {
    await fs.rm(tmpOutDir, { recursive: true, force: true });
  }
});

test('detect-changes CLI handles git diffs, deleted episodes, and workflow_dispatch modes end-to-end', async () => {
  const tmpDir = await makeTempDir('video16bit-gitdiff-');
  try {
    await runGit(tmpDir, ['init', '-b', 'main']);
    await writeEpisodeFixture(tmpDir, 'ep-one');
    await fs.mkdir(path.join(tmpDir, 'site'), { recursive: true });
    await fs.writeFile(path.join(tmpDir, 'site', 'app.js'), '// v1\n', 'utf8');
    await fs.writeFile(path.join(tmpDir, 'README.md'), '# init\n', 'utf8');
    await runGit(tmpDir, ['add', '.']);
    await runGit(tmpDir, ['commit', '-m', 'init']);
    const sha1 = await runGit(tmpDir, ['rev-parse', 'HEAD']);

    // Commit 2: site-only edit
    await fs.writeFile(path.join(tmpDir, 'site', 'app.js'), '// v2\n', 'utf8');
    await runGit(tmpDir, ['add', '.']);
    await runGit(tmpDir, ['commit', '-m', 'site update']);
    const sha2 = await runGit(tmpDir, ['rev-parse', 'HEAD']);

    const siteOnly = JSON.parse(
      (
        await execFileAsync(process.execPath, [
          DETECT_CLI_PATH,
          '--root',
          tmpDir,
          '--before',
          sha1,
          '--after',
          sha2,
        ])
      ).stdout,
    );
    assert.deepEqual(siteOnly, { episodes: [], hasEpisodes: false, deployPages: true });

    // Commit 3: README-only edit
    await fs.writeFile(path.join(tmpDir, 'README.md'), '# updated\n', 'utf8');
    await runGit(tmpDir, ['add', '.']);
    await runGit(tmpDir, ['commit', '-m', 'docs update']);
    const sha3 = await runGit(tmpDir, ['rev-parse', 'HEAD']);

    const docsOnly = JSON.parse(
      (
        await execFileAsync(process.execPath, [
          DETECT_CLI_PATH,
          '--root',
          tmpDir,
          '--before',
          sha2,
          '--after',
          sha3,
        ])
      ).stdout,
    );
    assert.deepEqual(docsOnly, { episodes: [], hasEpisodes: false, deployPages: false });

    // Commit 4: delete ep-one
    await fs.rm(path.join(tmpDir, 'episodes', 'ep-one'), { recursive: true, force: true });
    await runGit(tmpDir, ['add', '-A']);
    await runGit(tmpDir, ['commit', '-m', 'delete ep-one']);
    const sha4 = await runGit(tmpDir, ['rev-parse', 'HEAD']);

    const afterDelete = JSON.parse(
      (
        await execFileAsync(process.execPath, [
          DETECT_CLI_PATH,
          '--root',
          tmpDir,
          '--before',
          sha3,
          '--after',
          sha4,
        ])
      ).stdout,
    );
    assert.deepEqual(afterDelete, { episodes: [], hasEpisodes: false, deployPages: true });

    // Dispatch empty slug => rebuild Pages only
    const emptyDispatch = JSON.parse(
      (
        await execFileAsync(process.execPath, [
          DETECT_CLI_PATH,
          '--root',
          REPO_ROOT,
          '--dispatch-slugs=',
        ])
      ).stdout,
    );
    assert.deepEqual(emptyDispatch, { episodes: [], hasEpisodes: false, deployPages: true });

    // Dispatch comma-separated slugs
    const multiDispatch = JSON.parse(
      (
        await execFileAsync(process.execPath, [
          DETECT_CLI_PATH,
          '--root',
          REPO_ROOT,
          '--dispatch-slugs=tattoo-ink-skin, black-hole-evaporation , ',
        ])
      ).stdout,
    );
    assert.deepEqual(multiDispatch, {
      episodes: ['tattoo-ink-skin', 'black-hole-evaporation'],
      hasEpisodes: true,
      deployPages: true,
    });

    // Dispatch nonexistent slug fails cleanly
    await assert.rejects(
      execFileAsync(process.execPath, [
        DETECT_CLI_PATH,
        '--root',
        REPO_ROOT,
        '--dispatch-slugs=does-not-exist',
      ]),
    );
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test('.github/workflows/render-episode.yml is valid YAML and enforces all critical CI & security guardrails', async () => {
  const { doc } = await parseWorkflowYaml();
  const { doc: one } = await parseWorkflowYaml(RENDER_ONE_PATH);

  // Trigger configuration: push to main + workflow_dispatch with typed inputs
  assert.ok(doc.on, 'workflow must define triggers under "on:"');
  assert.deepEqual(doc.on.push?.branches, ['main']);
  const inputs = doc.on.workflow_dispatch?.inputs ?? {};
  for (const inputName of ['episode_slug', 'tts_override', 'voice_override']) {
    assert.ok(inputs[inputName], `workflow_dispatch missing input "${inputName}"`);
  }
  assert.deepEqual(inputs.tts_override.options, ['auto', 'on', 'off']);

  // Four jobs: test -> plan -> render -> deploy-pages on ubuntu-24.04
  const { plan, render: caller, 'deploy-pages': deployPages } = doc.jobs ?? {};
  const { render, publish } = one.jobs ?? {};
  assert.ok(plan, 'missing "plan" job');
  assert.ok(render, 'missing "render" job');
  assert.ok(deployPages, 'missing "deploy-pages" job');
  assert.equal(plan['runs-on'], 'ubuntu-24.04');
  assert.equal(render['runs-on'], 'ubuntu-24.04');
  assert.equal(deployPages['runs-on'], 'ubuntu-24.04');

  // Tests run alongside plan and render, but must still block publish and deploy-pages
  assert.equal(doc.jobs.test?.uses, './.github/workflows/test.yml');
  assert.equal(one.jobs.test?.uses, './.github/workflows/test.yml');
  assert.equal(plan.needs, undefined);

  // plan job: fetch-depth: 0
  const planCheckout = plan.steps.find((s) => String(s.uses || '').startsWith('actions/checkout@'));
  assert.ok(planCheckout, 'plan job must use actions/checkout');
  assert.equal(planCheckout.with?.['fetch-depth'], 0, 'plan checkout must set fetch-depth: 0');

  // Third-party code runs with a read-only token; only the publish job can write, and only on main
  assert.equal(caller.uses, './.github/workflows/render-one.yml');
  assert.deepEqual(caller.with, { slug: '${{ matrix.slug }}' });
  assert.deepEqual(render.permissions, { contents: 'read' });
  assert.deepEqual(publish.permissions, { contents: 'write' });
  assert.deepEqual(publish.needs, ['test', 'render']);
  assert.equal(publish.if, "github.ref == 'refs/heads/main'");
  const publishRunText = publish.steps.map((s) => s.run || '').join('\n');
  assert.doesNotMatch(publishRunText, /npm (ci|install)|pip install|apt-get|seek2mp4/);
  // One exception, approved by the owner: the private voice sample, readable only by the step that restores it.
  const VOICE_SECRET = '${{ secrets.VOICE_REF_DONGHUA_B64 }}';
  const voiceStep = render.steps.find((s) => s.env?.VOICE_REF_B64 === VOICE_SECRET);
  assert.ok(voiceStep, 'render job must restore the private voice sample');
  const renderWithoutVoiceStep = { ...render, steps: render.steps.filter((s) => s !== voiceStep) };
  assert.doesNotMatch(JSON.stringify(renderWithoutVoiceStep), /github\.token|secrets[.[]/);
  assert.equal(JSON.stringify(voiceStep).match(/secrets[.[]/g).length, 1);
  assert.doesNotMatch(JSON.stringify(voiceStep), /github\.token/);
  assert.doesNotMatch(voiceStep.run, /\$\{\{|\bnpm\b|\bpip\b|\bnode\b|\bpython/);
  assert.match(voiceStep.if, /tts_enabled == 'true'/);
  assert.match(voiceStep.if, /ref_audio == 'audio\/voices\/private\/donghua\.ogg'/);
  // Restored only after every install step, so package install scripts never see it.
  const lastInstall = render.steps.findLastIndex((s) => /npm ci|pip install/.test(s.run || ''));
  assert.ok(render.steps.indexOf(voiceStep) > lastInstall);
  // Both workflows name this one secret; neither inherits all of them.
  assert.deepEqual(caller.secrets, { VOICE_REF_DONGHUA_B64: VOICE_SECRET });
  assert.deepEqual(Object.keys(one.on.workflow_call.secrets), ['VOICE_REF_DONGHUA_B64']);

  assert.equal(caller.strategy?.['max-parallel'], 2);
  assert.deepEqual(caller.concurrency, {
    group: 'render-${{ matrix.slug }}',
    'cancel-in-progress': false,
  });
  assert.equal(caller.strategy?.['fail-fast'], false);
  assert.match(String(caller.if ?? ''), /needs\.plan\.outputs\.has_episodes == 'true'/);
  assert.match(
    String(caller.strategy?.matrix?.slug ?? ''),
    /fromJson\(needs\.plan\.outputs\.episodes_json\)/,
  );

  const renderRunText = render.steps.map((s) => s.run || '').join('\n');
  for (const pkg of [
    'libnss3',
    'libgtk-3-0t64',
    'libgbm1',
    'libasound2t64',
    'libxkbcommon0',
    'libdrm2',
  ]) {
    assert.match(renderRunText, new RegExp(`\\b${pkg}\\b`), `render job must ensure required package: ${pkg}`);
  }

  // Static FFmpeg is pinned by checksum, and checked on every run including cache hits
  const ffmpegStep = render.steps.find((s) => String(s.run || '').includes('ffmpeg-static'));
  assert.ok(ffmpegStep, 'render job must install static FFmpeg');
  assert.equal(ffmpegStep.if, undefined);
  assert.match(ffmpegStep.run, /sha256sum --check --strict/);
  for (const tool of ['ffmpeg', 'ffprobe']) {
    assert.match(ffmpegStep.run, new RegExp(`[0-9a-f]{64}  ${tool}\\n`));
  }

  // Node 22 + renderer/ci-deps/package-lock.json + ~/.cache/electron + seek2mp4 setup
  const renderNodeStep = render.steps.find((s) => String(s.uses || '').startsWith('actions/setup-node@'));
  assert.ok(renderNodeStep, 'render job must set up Node');
  assert.equal(String(renderNodeStep.with?.['node-version']), '22');
  assert.equal(renderNodeStep.with?.['cache-dependency-path'], 'renderer/ci-deps/package-lock.json');

  const electronCacheStep = render.steps.find(
    (s) => String(s.uses || '').startsWith('actions/cache@') && String(s.with?.path || '').includes('~/.cache/electron'),
  );
  assert.ok(electronCacheStep, 'render job must cache ~/.cache/electron');
  assert.match(String(electronCacheStep.with?.key || ''), /hashFiles\('renderer\/ci-deps\/package-lock\.json'\)/);
  assert.match(renderRunText, /npm ci --prefix renderer\/ci-deps/);
  assert.match(renderRunText, /renderer\/ci-deps\/node_modules\/\.bin\/seek2mp4 setup/);

  // Conditional Python setup exposes exact resolved patch version for venv cache keys
  const setupPythonStep = render.steps.find((s) =>
    String(s.uses || '').startsWith('actions/setup-python@'),
  );
  assert.ok(setupPythonStep, 'render job must set up Python when TTS is enabled');
  assert.equal(setupPythonStep.id, 'setup-python', 'setup-python step must have id: setup-python');
  assert.match(String(setupPythonStep.if || ''), /tts_enabled == 'true'/);

  // Conditional VI TTS cache & install gated on tts_enabled == 'true' && lang == 'vi'
  const viCacheStep = render.steps.find(
    (s) => String(s.uses || '').startsWith('actions/cache@') && String(s.with?.path || '').includes('.venv-vi'),
  );
  assert.ok(viCacheStep, 'render job must cache .venv-vi & ~/.cache/huggingface');
  assert.match(String(viCacheStep.with?.path || ''), /~\/\.cache\/huggingface/);
  assert.match(String(viCacheStep.with?.key || ''), /hashFiles\('audio\/requirements-vi\.lock'\)/);
  assert.match(
    String(viCacheStep.with?.key || ''),
    /py\$\{\{\s*steps\.setup-python\.outputs\.python-version\s*\}\}/,
    'tts-vi cache key must include exact resolved steps.setup-python.outputs.python-version to prevent stale venv symlinks',
  );
  assert.match(String(viCacheStep.if || ''), /tts_enabled == 'true'/);
  assert.match(String(viCacheStep.if || ''), /lang == 'vi'/);

  // Conditional EN TTS cache & install gated on tts_enabled == 'true' && lang == 'en'
  const enCacheStep = render.steps.find(
    (s) => String(s.uses || '').startsWith('actions/cache@') && String(s.with?.path || '').includes('.venv-en'),
  );
  assert.ok(enCacheStep, 'render job must cache .venv-en & ~/.cache/kokoro-v1.1');
  assert.match(String(enCacheStep.with?.path || ''), /~\/\.cache\/kokoro-v1\.1/);
  assert.match(String(enCacheStep.with?.key || ''), /audio\/requirements-en\.lock/);
  assert.match(
    String(enCacheStep.with?.key || ''),
    /py\$\{\{\s*steps\.setup-python\.outputs\.python-version\s*\}\}/,
    'tts-en cache key must include exact resolved steps.setup-python.outputs.python-version to prevent stale venv symlinks',
  );
  assert.match(String(enCacheStep.if || ''), /tts_enabled == 'true'/);
  assert.match(String(enCacheStep.if || ''), /lang == 'en'/);

  const kokoroDownloadStep = render.steps.find((s) =>
    String(s.run || '').includes('audio/download_kokoro_models.py'),
  );
  assert.ok(kokoroDownloadStep, 'render job must invoke audio/download_kokoro_models.py');
  assert.match(String(kokoroDownloadStep.if || ''), /tts_enabled == 'true'/);
  assert.match(String(kokoroDownloadStep.if || ''), /lang == 'en'/);
  assert.match(String(kokoroDownloadStep.run || ''), /--cache-dir\s+"\$HOME\/\.cache\/kokoro-v1\.1"/);

  // Render command flags match renderer/render-episode.mjs CLI 100%
  const renderExecStep = render.steps.find((s) =>
    String(s.run || '').includes('node renderer/render-episode.mjs'),
  );
  assert.ok(renderExecStep, 'render job must invoke renderer/render-episode.mjs');
  for (const flag of ['--out-dir', '--tts', '--voice', '--kokoro-cache', '--python-bin']) {
    assert.ok(
      String(renderExecStep.run || '').includes(flag),
      `render-episode.mjs invocation missing expected flag ${flag}`,
    );
  }
  // Only a real dispatch override becomes --voice: that flag clears tts.refAudio, which would drop a cloned voice.
  assert.equal(renderExecStep.env?.VOICE_OVERRIDE, '${{ github.event.inputs.voice_override }}');
  assert.match(renderExecStep.run, /--voice" "\$\{VOICE_OVERRIDE\}"/);
  assert.equal(renderExecStep.env?.RESOLVED_VOICE, undefined);
  assert.doesNotMatch(
    String(renderExecStep.run || ''),
    /"~\/\.cache\/kokoro-v1\.1"/,
    'must use $HOME/.cache/kokoro-v1.1 instead of quoted tilde so bash expands home dir for Node path.resolve',
  );

  // Atomic GitHub Release step uses ep-${{ matrix.slug }}, --clobber, GH_TOKEN
  const releaseStep = publish.steps.find((s) => String(s.run || '').includes('gh release'));
  assert.ok(releaseStep, 'render job must publish via gh release');
  assert.equal(releaseStep.env?.GH_TOKEN, '${{ github.token }}');
  assert.equal(releaseStep.env?.RELEASE_TAG, 'ep-${{ inputs.slug }}');
  assert.match(String(releaseStep.run || ''), /gh release view/);
  assert.match(String(releaseStep.run || ''), /gh release upload[\s\S]*--clobber/);
  assert.match(String(releaseStep.run || ''), /gh release edit[\s\S]*--notes-file/);
  assert.match(String(releaseStep.run || ''), /gh release create[\s\S]*--notes-file/);

  // deploy-pages job: Review Focus #5 resilience, concurrency, permissions, environment, GH_TOKEN, Pages actions
  assert.deepEqual(deployPages.needs, ['test', 'plan', 'render']);
  assert.equal(
    deployPages.if,
    "always() && !cancelled() && github.ref == 'refs/heads/main' && needs.plan.outputs.deploy_pages == 'true' && needs.plan.result == 'success' && needs.test.result == 'success'",
  );
  assert.match(
    String(deployPages.if),
    /!cancelled\(\)/,
    'deploy-pages must guard with !cancelled() so cancelled workflows do not deploy Pages',
  );
  assert.doesNotMatch(
    String(deployPages.if),
    /needs\.render\.result/,
    'deploy-pages must NOT gate on needs.render.result so partial matrix failure still publishes succeeded releases',
  );
  assert.deepEqual(deployPages.concurrency, {
    group: 'pages-deploy',
    'cancel-in-progress': false,
  });
  assert.deepEqual(deployPages.permissions, {
    contents: 'read',
    pages: 'write',
    'id-token': 'write',
  });
  assert.deepEqual(deployPages.environment, {
    name: 'github-pages',
    url: '${{ steps.deployment.outputs.page_url }}',
  });

  const siteBuildStep = deployPages.steps.find((s) =>
    String(s.run || '').includes('site/build-site.mjs'),
  );
  assert.ok(siteBuildStep, 'deploy-pages must run site/build-site.mjs');
  assert.equal(siteBuildStep.env?.GH_TOKEN, '${{ github.token }}');
  assert.match(String(siteBuildStep.run || ''), /gh api .*\/releases.*--paginate.*--slurp/);
  assert.match(String(siteBuildStep.run || ''), /--out _site/);
  assert.match(String(siteBuildStep.run || ''), /--repo/);
  assert.match(String(siteBuildStep.run || ''), /--base-path/);
  assert.match(String(siteBuildStep.run || ''), /--releases-json/);

  const uploadPagesStep = deployPages.steps.find((s) =>
    String(s.uses || '').startsWith('actions/upload-pages-artifact@'),
  );
  assert.ok(uploadPagesStep, 'deploy-pages must use actions/upload-pages-artifact');
  assert.equal(uploadPagesStep.with?.path, '_site');
  // Artifacts outlive a failed attempt, so a fixed name makes "Re-run failed jobs" find two and fail.
  assert.match(String(uploadPagesStep.with?.name), /\$\{\{ github\.run_attempt \}\}/);

  const deployActionStep = deployPages.steps.find((s) =>
    String(s.uses || '').startsWith('actions/deploy-pages@'),
  );
  assert.ok(deployActionStep, 'deploy-pages must use actions/deploy-pages');
  assert.equal(deployActionStep.id, 'deployment');
  assert.equal(deployActionStep.with?.artifact_name, uploadPagesStep.with.name);

  // Security guardrail: never interpolate github.event.inputs.* or inputs.* directly inside run: shell scripts
  for (const [jobName, job] of [...Object.entries(doc.jobs), ...Object.entries(one.jobs)]) {
    for (const step of job.steps ?? []) {
      const runText = String(step.run || '');
      assert.doesNotMatch(
        runText,
        /\$\{\{\s*(github\.event\.)?inputs\./,
        `Job "${jobName}" step "${step.name || '(unnamed)'}" interpolates untrusted inputs directly in run:; pass via env: instead`,
      );
    }
  }
});

test('workflows pin actions to commit SHAs, drop checkout credentials, and hash-lock Python packages', async () => {
  const dir = path.join(REPO_ROOT, '.github', 'workflows');
  for (const name of await fs.readdir(dir)) {
    const { raw, doc } = await parseWorkflowYaml(path.join(dir, name));
    for (const [, ref] of raw.matchAll(/uses: (.+)/g)) {
      assert.match(ref, /^\.\/|^[\w-]+\/[\w-]+@[0-9a-f]{40} # v\d+\.\d+\.\d+$/, `${name}: ${ref}`);
    }
    for (const step of Object.values(doc.jobs).flatMap((job) => job.steps ?? [])) {
      if (String(step.uses).startsWith('actions/checkout@')) {
        assert.equal(step.with?.['persist-credentials'], false, `${name}: checkout must not persist the token`);
      }
      for (const line of String(step.run || '').split('\n').filter((l) => l.includes('pip install'))) {
        assert.match(line, /--require-hashes .*\.lock$/);
      }
    }
  }

  for (const lang of ['vi', 'en']) {
    const read = (ext) => fs.readFile(path.join(REPO_ROOT, 'audio', `requirements-${lang}.${ext}`), 'utf8');
    const [source, lock] = await Promise.all([read('txt'), read('lock')]);
    for (const [, pkg, version] of source.matchAll(/^([\w-]+)(?:==(\S+))?/gm)) {
      assert.ok(lock.includes(`\n${pkg}==${version ?? ''}`), `requirements-${lang}.lock is missing ${pkg}`);
    }
  }
});

test('.github/workflows/test.yml runs Node and Python tests read-only on PRs and as a reusable workflow', async () => {
  const { doc } = await parseWorkflowYaml(path.join(REPO_ROOT, '.github', 'workflows', 'test.yml'));
  assert.ok('pull_request' in doc.on, 'test.yml must run on pull_request');
  assert.ok('workflow_call' in doc.on, 'test.yml must be callable from render-episode.yml');
  assert.deepEqual(doc.permissions, { contents: 'read' });

  const runs = doc.jobs.test.steps.map((s) => String(s.run || '')).join('\n');
  assert.match(runs, /npm test/);
  assert.match(runs, /python3 -m unittest discover -s test/);
});

test('every run: script in the render workflows passes bash -n syntax check', async () => {
  const { doc: main } = await parseWorkflowYaml();
  const { doc: one } = await parseWorkflowYaml(RENDER_ONE_PATH);
  const jobs = [...Object.entries(main.jobs), ...Object.entries(one.jobs)];
  const tmpDir = await makeTempDir('video16bit-bash-syntax-');
  try {
    let checked = 0;
    for (const [jobName, job] of jobs) {
      for (const [idx, step] of (job.steps ?? []).entries()) {
        if (!step.run) continue;
        const scriptPath = path.join(tmpDir, `${jobName}-${idx}.sh`);
        await fs.writeFile(scriptPath, step.run, 'utf8');
        await execFileAsync('bash', ['-n', scriptPath]);
        checked += 1;
      }
    }
    assert.ok(checked >= 8, `expected to check at least 8 run scripts, checked ${checked}`);
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test('workflow resolve-meta step executes cleanly for Mode 1 (VI TTS), Mode 2 (VI no-TTS override), and Mode 3 (EN Kokoro)', async () => {
  const { doc } = await parseWorkflowYaml(RENDER_ONE_PATH);
  const resolveStep = doc.jobs.render.steps.find((s) => s.id === 'resolve-meta');
  assert.ok(resolveStep?.run, 'render job must have a resolve-meta step with run script');

  const tmpDir = await makeTempDir('video16bit-resolve-meta-');
  try {
    const runResolve = async (envOverrides) => {
      const ghOut = path.join(tmpDir, `gh-out-${Math.random().toString(16).slice(2)}.txt`);
      await fs.writeFile(ghOut, '', 'utf8');
      await execFileAsync('bash', ['-c', resolveStep.run], {
        cwd: REPO_ROOT,
        env: {
          ...process.env,
          GITHUB_OUTPUT: ghOut,
          TTS_OVERRIDE: '',
          VOICE_OVERRIDE: '',
          ...envOverrides,
        },
      });
      const text = await fs.readFile(ghOut, 'utf8');
      const out = {};
      for (const line of text.split(/\r?\n/)) {
        const idx = line.indexOf('=');
        if (idx !== -1) out[line.slice(0, idx)] = line.slice(idx + 1);
      }
      return out;
    };

    // Mode 1: push tattoo-ink-skin (VI VieNeu-TTS)
    assert.deepEqual(await runResolve({ EPISODE_SLUG: 'tattoo-ink-skin' }), {
      tts_enabled: 'true',
      tts_flag: 'on',
      lang: 'vi',
      voice: 'Hải Đăng',
      ref_audio: '',
    });

    // Mode 2: workflow_dispatch tattoo-ink-skin with tts_override=off
    assert.deepEqual(
      await runResolve({
        EPISODE_SLUG: 'tattoo-ink-skin',
        TTS_OVERRIDE: 'off',
      }),
      {
        tts_enabled: 'false',
        tts_flag: 'off',
        lang: 'vi',
        voice: 'Hải Đăng',
        ref_audio: '',
      },
    );

    // Mode 3: push black-hole-evaporation (EN Kokoro-82M)
    assert.deepEqual(await runResolve({ EPISODE_SLUG: 'black-hole-evaporation' }), {
      tts_enabled: 'true',
      tts_flag: 'on',
      lang: 'en',
      voice: 'af_heart',
      ref_audio: '',
    });
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test('workflow restores the private voice sample from the secret and fails loudly without it', async () => {
  const { doc } = await parseWorkflowYaml(RENDER_ONE_PATH);
  const { steps } = doc.jobs.render;
  const step = steps.find((s) => s.name === 'Restore private voice sample');
  const tmpDir = await makeTempDir('video16bit-private-voice-');
  try {
    const run = (VOICE_REF_B64) =>
      execFileAsync('bash', ['-c', step.run], { cwd: tmpDir, env: { ...process.env, VOICE_REF_B64 } });
    await assert.rejects(run(''), /VOICE_REF_DONGHUA_B64|exit|Command failed/);

    // A pasted secret often carries line breaks.
    const sample = Buffer.from([0x4f, 0x67, 0x67, 0x53, 0, 1, 2, 250]);
    await run(`${sample.toString('base64').slice(0, 5)}\n${sample.toString('base64').slice(5)}\n`);
    assert.deepEqual(await fs.readFile(path.join(tmpDir, 'audio/voices/private/donghua.ogg')), sample);
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
  // Public repo: git must ignore the restored file.
  await execFileAsync('git', ['check-ignore', '-q', 'audio/voices/private/donghua.ogg'], { cwd: REPO_ROOT });
});

test('workflow Publish GitHub Release step generates shortCopy notes and atomically creates or updates via --clobber', async () => {
  const { doc } = await parseWorkflowYaml(RENDER_ONE_PATH);
  const releaseStep = doc.jobs.publish.steps.find((s) =>
    String(s.run || '').includes('gh release view'),
  );
  assert.ok(releaseStep?.run, 'render job must have a Publish GitHub Release step');

  const tmpDir = await makeTempDir('video16bit-release-step-');
  try {
    const binDir = path.join(tmpDir, 'bin');
    const epDir = path.join(tmpDir, 'episodes', 'tattoo-ink-skin');
    const distDir = path.join(tmpDir, 'dist', 'tattoo-ink-skin');
    await fs.mkdir(binDir, { recursive: true });
    await fs.mkdir(epDir, { recursive: true });
    await fs.mkdir(distDir, { recursive: true });

    await fs.copyFile(
      path.join(REPO_ROOT, 'episodes', 'tattoo-ink-skin', 'meta.json'),
      path.join(epDir, 'meta.json'),
    );
    await fs.writeFile(path.join(distDir, 'tattoo-ink-skin.mp4'), 'mp4-bytes', 'utf8');
    await fs.writeFile(path.join(distDir, 'tattoo-ink-skin-thumb.png'), 'png-bytes', 'utf8');
    await fs.writeFile(
      path.join(distDir, 'tattoo-ink-skin-timing.json'),
      JSON.stringify({ totalDuration: 36.4, fps: 30 }),
      'utf8',
    );

    const ghLogPath = path.join(tmpDir, 'gh-calls.log');
    const fakeGhPath = path.join(binDir, 'gh');
    await fs.writeFile(
      fakeGhPath,
      [
        '#!/usr/bin/env bash',
        'printf "%s\\n" "$*" >> "$GH_LOG"',
        'if [ "$1" = "release" ] && [ "$2" = "view" ]; then',
        '  if [ "${FAKE_RELEASE_EXISTS:-0}" = "1" ]; then exit 0; else exit 1; fi',
        'fi',
        'exit 0',
        '',
      ].join('\n'),
      { mode: 0o755 },
    );

    const baseEnv = {
      ...process.env,
      PATH: `${binDir}:${process.env.PATH}`,
      GH_LOG: ghLogPath,
      GH_TOKEN: 'dummy-token',
      REPO_SLUG: 'tonny-yah/super-dog',
      RELEASE_TAG: 'ep-tattoo-ink-skin',
      EPISODE_SLUG: 'tattoo-ink-skin',
      RESOLVED_TTS_ENABLED: 'false',
      RESOLVED_LANG: 'vi',
      RESOLVED_VOICE: 'Hải Đăng',
      COMMIT_SHA: 'deadbeef1234567890',
    };

    // Case 1: Release does not exist -> calls gh release create
    await fs.writeFile(ghLogPath, '', 'utf8');
    await execFileAsync('bash', ['-c', releaseStep.run], {
      cwd: tmpDir,
      env: { ...baseEnv, FAKE_RELEASE_EXISTS: '0' },
    });
    const createCalls = (await fs.readFile(ghLogPath, 'utf8')).trim().split('\n');
    assert.equal(createCalls.length, 2);
    assert.match(createCalls[0], /^release view ep-tattoo-ink-skin --repo tonny-yah\/super-dog$/);
    assert.match(createCalls[1], /^release create ep-tattoo-ink-skin /);
    assert.match(createCalls[1], /--target deadbeef1234567890/);
    assert.match(createCalls[1], /--notes-file dist\/tattoo-ink-skin\/release-notes\.md/);

    const notesText = await fs.readFile(path.join(distDir, 'release-notes.md'), 'utf8');
    assert.match(notesText, /Vì sao hình xăm tồn tại cả đời/);
    assert.match(notesText, /#16bit #pixelart #khoahoc #giaithich/);
    assert.match(notesText, /36\.40s @ 30 fps/);

    // Case 2: Release already exists -> calls gh release upload --clobber + gh release edit
    await fs.writeFile(ghLogPath, '', 'utf8');
    await execFileAsync('bash', ['-c', releaseStep.run], {
      cwd: tmpDir,
      env: {
        ...baseEnv,
        FAKE_RELEASE_EXISTS: '1',
        RESOLVED_TTS_ENABLED: 'true',
      },
    });
    const updateCalls = (await fs.readFile(ghLogPath, 'utf8')).trim().split('\n');
    assert.equal(updateCalls.length, 3);
    assert.match(updateCalls[0], /^release view ep-tattoo-ink-skin --repo tonny-yah\/super-dog$/);
    assert.match(updateCalls[1], /^release upload ep-tattoo-ink-skin .*--clobber$/);
    assert.match(updateCalls[2], /^release edit ep-tattoo-ink-skin .*--notes-file dist\/tattoo-ink-skin\/release-notes\.md$/);

    const updatedNotes = await fs.readFile(path.join(distDir, 'release-notes.md'), 'utf8');
    assert.match(updatedNotes, /ON \(vi, voice: Hải Đăng\)/);
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});


