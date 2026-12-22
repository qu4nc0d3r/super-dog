/**
 * Mobile-first 16-bit RPG Gallery runtime for GitHub Pages (`/super-dog/`).
 *
 * Pure browser- and Node-compatible ESM (zero `node:*` imports).
 * Uses safe DOM APIs (`createElement` / `textContent`) exclusively to prevent XSS.
 */

const SLUG_RE = /^[a-zA-Z0-9_-]+$/;
const REPO_SLUG_RE = /^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/;
const RELATIVE_THUMB_RE = /^\.\/assets\/[a-zA-Z0-9_.-]+$/;
const RELATIVE_TIMING_RE = /^\.\.\/assets\/[a-zA-Z0-9_.-]+\.json$/;

const IOS_VIDEO_HINT_DEFAULT =
  'Mẹo iOS Safari: Nếu trình duyệt di động chặn phát MP4 inline từ GitHub Release, hãy bấm "Xem tương tác ngay" hoặc "Tải MP4 trực tiếp".';

const IOS_VIDEO_HINT_ERROR =
  'Trình duyệt (ví dụ iOS Safari) không phát được MP4 inline do chính sách tải tệp của GitHub Release. Hãy bấm "Xem tương tác ngay" (luôn mượt 100%) hoặc "Tải MP4 trực tiếp" để lưu về máy.';

/**
 * Validates external download URLs strictly (`https:` or `http:` only).
 * @param {unknown} value
 * @returns {string|null}
 */
export function sanitizeExternalUrl(value) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.href;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Validates same-origin relative thumbnail path (`./assets/<file>`).
 * @param {unknown} value
 * @returns {string|null}
 */
export function sanitizeRelativeThumb(value) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!RELATIVE_THUMB_RE.test(trimmed) || trimmed.includes('..')) {
    return null;
  }
  return trimmed;
}

/**
 * Builds the exact same-origin relative interactive player URL from `site/index.html`.
 * `timingRelFromEngine` resolves relative to `engine/player.html` (e.g. `../assets/<slug>-timing.json`).
 *
 * @param {{ slug?: string, timingRelFromEngine?: string|null }} ep
 * @returns {string|null}
 */
export function buildPlayerHref(ep) {
  const slug = typeof ep?.slug === 'string' ? ep.slug.trim() : '';
  if (!slug || !SLUG_RE.test(slug)) return null;

  const timingRaw = typeof ep?.timingRelFromEngine === 'string' ? ep.timingRelFromEngine.trim() : '';
  const timingSafe = timingRaw && RELATIVE_TIMING_RE.test(timingRaw) ? timingRaw : '';
  return `./engine/player.html?episode=${encodeURIComponent(slug)}${timingSafe ? `&timing=${encodeURIComponent(timingSafe)}` : ''}`;
}

/**
 * Formats caption and hashtags for 1-tap clipboard sharing.
 * @param {{ caption?: string, hashtags?: string[] }|null|undefined} shortCopy
 * @param {string} [fallbackTitle='']
 * @returns {string}
 */
export function formatCaptionAndHashtags(shortCopy, fallbackTitle = '') {
  const caption = typeof shortCopy?.caption === 'string' ? shortCopy.caption.trim() : '';
  const tags = Array.isArray(shortCopy?.hashtags)
    ? shortCopy.hashtags
        .filter((t) => typeof t === 'string' && t.trim())
        .map((t) => t.trim())
    : [];

  const parts = [];
  if (caption) {
    parts.push(caption);
  } else if (fallbackTitle) {
    parts.push(String(fallbackTitle).trim());
  }
  if (tags.length > 0) {
    parts.push(tags.join(' '));
  }
  return parts.join('\n\n');
}

/**
 * Formats file size in human-readable units.
 * @param {number|null|undefined} bytes
 * @returns {string}
 */
export function formatFileSize(bytes) {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/**
 * Formats an ISO timestamp or YYYY-MM-DD date string to YYYY-MM-DD.
 * @param {string|null|undefined} value
 * @returns {string}
 */
export function formatShortDate(value) {
  if (typeof value !== 'string' || !value.trim()) return '';
  const trimmed = value.trim();
  const dateMatch = trimmed.match(/^(\d{4}-\d{2}-\d{2})/);
  return dateMatch ? dateMatch[1] : trimmed;
}

/**
 * Filters episodes by HUD filter key (`all`, `vi`, `en`, `released`).
 * @param {object[]} episodes
 * @param {string} filterKey
 * @returns {object[]}
 */
export function filterEpisodes(episodes, filterKey = 'all') {
  if (!Array.isArray(episodes)) return [];
  if (filterKey === 'vi' || filterKey === 'en') {
    return episodes.filter((ep) => String(ep?.lang ?? '').toLowerCase() === filterKey);
  }
  if (filterKey === 'released') {
    return episodes.filter((ep) => Boolean(sanitizeExternalUrl(ep?.mp4Url)));
  }
  return episodes;
}

/**
 * Copies text to clipboard using Clipboard API with a `<textarea>` fallback for mobile browsers.
 * @param {string} text
 * @param {{ nav?: Navigator, doc?: Document }} [env]
 * @returns {Promise<boolean>}
 */
export async function copyTextToClipboard(
  text,
  {
    nav = typeof navigator !== 'undefined' ? navigator : undefined,
    doc = typeof document !== 'undefined' ? document : undefined,
  } = {},
) {
  if (nav?.clipboard && typeof nav.clipboard.writeText === 'function') {
    try {
      await nav.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to legacy textarea copy fallback
    }
  }

  if (doc && typeof doc.createElement === 'function' && doc.body && typeof doc.execCommand === 'function') {
    const ta = doc.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    ta.style.top = '0';
    doc.body.appendChild(ta);
    ta.select();
    try {
      const ok = doc.execCommand('copy');
      return Boolean(ok);
    } finally {
      ta.remove();
    }
  }

  return false;
}

function createThumbPlaceholder(doc, released) {
  const box = doc.createElement('div');
  box.className = 'ep-thumb-placeholder';

  const icon = doc.createElement('span');
  icon.className = 'ep-thumb-placeholder-icon';
  icon.setAttribute('aria-hidden', 'true');
  icon.textContent = released ? '▶' : '★';

  const label = doc.createElement('span');
  label.textContent = released ? '16-BIT SHORT' : 'INTERACTIVE READY';

  box.appendChild(icon);
  box.appendChild(label);
  return box;
}

/**
 * Renders a single 16-bit RPG episode card DOM element with:
 * - Thumbnail (with fallback placeholder)
 * - Language, TTS, and Release status badges
 * - 3 explicit mobile actions: Tải MP4 trực tiếp, Xem tương tác ngay, Copy Caption & Hashtags
 * - Expandable `<video playsinline controls preload="none">` with `onerror` iOS Safari fallback
 *
 * @param {object} ep
 * @param {{
 *   doc?: Document,
 *   copyText?: (text: string) => Promise<boolean>,
 *   onToast?: (msg: string) => void,
 * }} [options]
 */
export function createEpisodeCard(
  ep,
  {
    doc = typeof document !== 'undefined' ? document : undefined,
    copyText = copyTextToClipboard,
    onToast = () => {},
    copyResetMs = 2200,
  } = {},
) {
  if (!doc) {
    throw new Error('createEpisodeCard requires a DOM document');
  }

  const slug = typeof ep?.slug === 'string' && SLUG_RE.test(ep.slug.trim()) ? ep.slug.trim() : 'episode';
  const title = typeof ep?.title === 'string' && ep.title.trim() ? ep.title.trim() : slug;
  const lang = typeof ep?.lang === 'string' && ep.lang.trim() ? ep.lang.trim().toUpperCase() : 'VI';
  const safeMp4Url = sanitizeExternalUrl(ep?.mp4Url);
  const safeThumbRel = sanitizeRelativeThumb(ep?.thumbRel);
  const playerHref = buildPlayerHref({ slug, timingRelFromEngine: ep?.timingRelFromEngine });
  const isReleased = Boolean(safeMp4Url);
  const copyPayload = formatCaptionAndHashtags(ep?.shortCopy, title);

  const card = doc.createElement('article');
  card.className = 'rpg-panel episode-card';
  card.setAttribute('data-slug', slug);
  card.setAttribute('data-lang', lang.toLowerCase());

  // --- Header: 9:16 pixel thumbnail + metadata & badges ---
  const head = doc.createElement('div');
  head.className = 'ep-head';

  const thumbFrame = doc.createElement('div');
  thumbFrame.className = 'ep-thumb-frame';
  if (safeThumbRel) {
    const img = doc.createElement('img');
    img.className = 'ep-thumb';
    img.setAttribute('src', safeThumbRel);
    img.setAttribute('alt', `Thumbnail: ${title}`);
    img.setAttribute('loading', 'lazy');
    img.setAttribute('decoding', 'async');
    img.onerror = () => {
      thumbFrame.textContent = '';
      thumbFrame.appendChild(createThumbPlaceholder(doc, isReleased));
    };
    thumbFrame.appendChild(img);
  } else {
    thumbFrame.appendChild(createThumbPlaceholder(doc, isReleased));
  }
  head.appendChild(thumbFrame);

  const metaCol = doc.createElement('div');
  metaCol.className = 'ep-meta';

  const badges = doc.createElement('div');
  badges.className = 'ep-badges';

  const langBadge = doc.createElement('span');
  langBadge.className = 'badge badge-lang';
  langBadge.textContent = lang;
  badges.appendChild(langBadge);

  const ttsBadge = doc.createElement('span');
  if (ep?.tts?.enabled) {
    ttsBadge.className = 'badge badge-tts';
    ttsBadge.textContent = ep.tts.voice ? `TTS: ${ep.tts.voice}` : 'TTS: ON';
  } else {
    ttsBadge.className = 'badge badge-sfx';
    ttsBadge.textContent = '16-BIT SFX';
  }
  badges.appendChild(ttsBadge);

  const statusBadge = doc.createElement('span');
  statusBadge.className = isReleased ? 'badge badge-released' : 'badge badge-draft';
  statusBadge.textContent = isReleased ? 'MP4 READY' : 'INTERACTIVE ONLY';
  badges.appendChild(statusBadge);

  metaCol.appendChild(badges);

  const titleEl = doc.createElement('h2');
  titleEl.className = 'ep-title';
  titleEl.textContent = title;
  metaCol.appendChild(titleEl);

  const subline = doc.createElement('p');
  subline.className = 'ep-subline';
  const metaParts = [];
  const dateLabel = formatShortDate(ep?.publishedAt || ep?.createdAt);
  if (dateLabel) metaParts.push(dateLabel);
  const sizeLabel = formatFileSize(ep?.mp4Size);
  if (sizeLabel) metaParts.push(sizeLabel);
  if (ep?.fps) metaParts.push(`${ep.fps}FPS`);
  subline.textContent = metaParts.join(' • ') || slug;
  metaCol.appendChild(subline);

  head.appendChild(metaCol);
  card.appendChild(head);

  // --- Caption & Hashtags Preview Box ---
  const captionText = typeof ep?.shortCopy?.caption === 'string' ? ep.shortCopy.caption.trim() : '';
  const hashtags = Array.isArray(ep?.shortCopy?.hashtags)
    ? ep.shortCopy.hashtags.filter((t) => typeof t === 'string' && t.trim()).map((t) => t.trim())
    : [];

  if (captionText || hashtags.length > 0) {
    const copyBox = doc.createElement('div');
    copyBox.className = 'ep-copy-box';

    if (captionText) {
      const capEl = doc.createElement('p');
      capEl.className = 'ep-caption';
      capEl.textContent = captionText;
      copyBox.appendChild(capEl);
    }

    if (hashtags.length > 0) {
      const tagsEl = doc.createElement('div');
      tagsEl.className = 'ep-hashtags';
      for (const tag of hashtags) {
        const chip = doc.createElement('span');
        chip.className = 'hashtag-chip';
        chip.textContent = tag;
        tagsEl.appendChild(chip);
      }
      copyBox.appendChild(tagsEl);
    }

    card.appendChild(copyBox);
  }

  // --- 3 Explicit One-Handed Mobile Actions ---
  const actions = doc.createElement('div');
  actions.className = 'ep-actions';

  // Action 1: Tải MP4 trực tiếp
  if (safeMp4Url) {
    const dlLink = doc.createElement('a');
    dlLink.className = 'btn btn-primary';
    dlLink.setAttribute('href', safeMp4Url);
    dlLink.setAttribute('download', `${slug}.mp4`);
    dlLink.setAttribute('rel', 'noopener noreferrer');
    dlLink.textContent = '▼ Tải MP4 trực tiếp';
    actions.appendChild(dlLink);
  } else {
    const dlDisabled = doc.createElement('button');
    dlDisabled.className = 'btn btn-primary is-disabled';
    dlDisabled.setAttribute('type', 'button');
    dlDisabled.setAttribute('disabled', '');
    dlDisabled.setAttribute('aria-disabled', 'true');
    dlDisabled.textContent = 'Tải MP4 trực tiếp (Chưa render)';
    actions.appendChild(dlDisabled);
  }

  // Action 2: Xem tương tác ngay (same-origin player.html)
  if (playerHref) {
    const playLink = doc.createElement('a');
    playLink.className = 'btn btn-interactive';
    playLink.setAttribute('href', playerHref);
    playLink.textContent = '▶ Xem tương tác ngay';
    actions.appendChild(playLink);
  }

  // Action 3: Copy Caption & Hashtags
  const copyBtn = doc.createElement('button');
  copyBtn.className = 'btn btn-copy';
  copyBtn.setAttribute('type', 'button');
  const defaultCopyLabel = '+ Copy Caption & Hashtags';
  copyBtn.textContent = defaultCopyLabel;

  let resetTimer = null;
  copyBtn.addEventListener('click', async () => {
    const ok = await copyText(copyPayload);
    if (ok) {
      copyBtn.classList.add('is-copied');
      copyBtn.textContent = 'OK! Đã copy Caption & Hashtags';
      onToast(`Đã copy Caption & Hashtags (${slug})`);
    } else {
      copyBtn.textContent = 'Không thể tự copy — giữ để chọn thủ công';
      onToast('Trình duyệt chặn Clipboard — hãy copy thủ công.');
    }
    if (copyResetMs > 0 && typeof setTimeout === 'function') {
      if (resetTimer) clearTimeout(resetTimer);
      resetTimer = setTimeout(() => {
        copyBtn.classList.remove('is-copied');
        copyBtn.textContent = defaultCopyLabel;
      }, copyResetMs);
      resetTimer?.unref?.();
    }
  });
  actions.appendChild(copyBtn);

  card.appendChild(actions);

  // --- Expandable Inline <video> Preview with Explicit iOS Safari Fallback ---
  if (safeMp4Url) {
    const disclosure = doc.createElement('details');
    disclosure.className = 'video-disclosure';

    const summary = doc.createElement('summary');
    summary.className = 'video-toggle';
    summary.textContent = '▶ Xem nhanh MP4 trực tiếp (Preview)';
    disclosure.appendChild(summary);

    const videoBody = doc.createElement('div');
    videoBody.className = 'video-body';

    const video = doc.createElement('video');
    video.className = 'ep-video';
    video.setAttribute('playsinline', '');
    video.setAttribute('webkit-playsinline', '');
    video.setAttribute('controls', '');
    video.setAttribute('preload', 'none');
    video.playsInline = true;
    video.controls = true;
    video.preload = 'none';
    if (safeThumbRel) {
      video.setAttribute('poster', safeThumbRel);
    }
    video.setAttribute('src', safeMp4Url);

    const fallback = doc.createElement('p');
    fallback.className = 'video-fallback';
    fallback.textContent = IOS_VIDEO_HINT_DEFAULT;

    const activateFallbackError = () => {
      fallback.setAttribute('role', 'alert');
      fallback.classList.add('is-error');
      fallback.hidden = false;
      fallback.textContent = IOS_VIDEO_HINT_ERROR;
    };

    video.onerror = activateFallbackError;

    videoBody.appendChild(video);
    videoBody.appendChild(fallback);
    disclosure.appendChild(videoBody);
    card.appendChild(disclosure);
  }

  return card;
}

/**
 * Renders a list of episodes into a container element.
 * @param {HTMLElement} container
 * @param {object[]} episodes
 * @param {object} [options]
 */
export function renderEpisodeList(container, episodes, options = {}) {
  const doc = options.doc ?? (typeof document !== 'undefined' ? document : undefined);
  if (!container || !doc) return;

  container.textContent = '';
  const frag = doc.createDocumentFragment();
  for (const ep of episodes) {
    frag.appendChild(createEpisodeCard(ep, { ...options, doc }));
  }
  container.appendChild(frag);
}

/**
 * Browser runtime bootstrapper: fetches `./episodes.json`, populates HUD metrics,
 * wires filter controls, and renders episode cards.
 */
export async function bootstrapGallery() {
  const listEl = document.getElementById('episode-list');
  const statusEl = document.getElementById('gallery-status');
  const emptyEl = document.getElementById('empty-state');
  const hudCountEl = document.getElementById('hud-count');
  const hudReleasedEl = document.getElementById('hud-released');
  const filterBarEl = document.getElementById('filter-bar');
  const repoLinkEl = document.getElementById('repo-link');
  const toastEl = document.getElementById('copy-toast');

  if (!listEl) return;

  let toastTimer = null;
  function showToast(message) {
    if (!toastEl) return;
    toastEl.textContent = message;
    toastEl.hidden = false;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.hidden = true;
    }, 2400);
  }

  function showStatus(message, { isError = false } = {}) {
    if (!statusEl) return;
    statusEl.textContent = message;
    statusEl.classList.toggle('is-error', isError);
    statusEl.hidden = !message;
  }

  showStatus('Đang tải danh sách tập 16-bit...');

  let allEpisodes = [];
  let activeFilter = 'all';

  try {
    const resp = await fetch('./episodes.json', { cache: 'no-cache' });
    if (!resp.ok) {
      throw new Error(`HTTP ${resp.status} khi tải ./episodes.json`);
    }
    const payload = await resp.json();
    allEpisodes = Array.isArray(payload) ? payload : Array.isArray(payload?.episodes) ? payload.episodes : [];

    const repoSlug = typeof payload?.repoSlug === 'string' ? payload.repoSlug.trim() : '';
    if (repoLinkEl && REPO_SLUG_RE.test(repoSlug)) {
      repoLinkEl.setAttribute('href', `https://github.com/${repoSlug}`);
    }

    showStatus('');
  } catch (err) {
    showStatus(`Không thể tải danh sách tập phim: ${err?.message ?? err}`, { isError: true });
    allEpisodes = [];
  }

  const releasedTotal = allEpisodes.filter((ep) => Boolean(sanitizeExternalUrl(ep?.mp4Url))).length;
  if (hudCountEl) {
    hudCountEl.textContent = `TẬP: ${allEpisodes.length}`;
  }
  if (hudReleasedEl) {
    hudReleasedEl.textContent = `MP4: ${releasedTotal}`;
  }

  function applyFilter(nextFilter) {
    activeFilter = nextFilter;
    const filtered = filterEpisodes(allEpisodes, activeFilter);
    renderEpisodeList(listEl, filtered, {
      doc: document,
      copyText: copyTextToClipboard,
      onToast: showToast,
    });
    if (emptyEl) {
      emptyEl.hidden = filtered.length > 0;
    }
    if (filterBarEl) {
      for (const btn of filterBarEl.querySelectorAll('.filter-btn')) {
        const isCurrent = btn.getAttribute('data-filter') === activeFilter;
        btn.classList.toggle('is-active', isCurrent);
        btn.setAttribute('aria-pressed', String(isCurrent));
      }
    }
  }

  if (filterBarEl) {
    filterBarEl.addEventListener('click', (ev) => {
      const target = ev.target?.closest?.('.filter-btn');
      if (!target) return;
      const nextFilter = target.getAttribute('data-filter') || 'all';
      applyFilter(nextFilter);
    });
  }

  applyFilter('all');
}

if (
  typeof window !== 'undefined' &&
  typeof document !== 'undefined' &&
  typeof document.getElementById === 'function' &&
  document.getElementById('episode-list')
) {
  bootstrapGallery();
}
