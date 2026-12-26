/**
 * Episode (Vietnamese): "Cứu Lệ Phi Vũ, giết Dư Tử Đồng: Hàn Lập là người thế nào?"
 * Thesis: Hàn Lập is neither kind nor cruel; he helps the one he can trust and leaves no one who will come back to harm him.
 *
 * Hook candidates: (1) Hàn Lập's hand closing on Dư Tử Đồng's soul right after it confessed, chosen: a life ends now,
 * readable on mute, and it is the episode's question; (2) Lệ Phi Vũ writhing in secret: needs the drug explained first;
 * (3) Mặc đại phu's body-seizing strike: already opened an earlier episode.
 *
 * Story facts used, with sources (see the skill's story-bible.md): Hàn Lập saved his senior Lệ Phi Vũ and they became
 * close friends; he silenced Dư Tử Đồng after hearing the truth from him (Wikipedia zh). Lệ Phi Vũ rose fast on
 * 抽髓丸, which costs lifespan and brings great pain; Hàn Lập came upon it, did not pry, eased it with medicine, and
 * left a note and pills when he went away (fanrenwiki.com). Dư Tử Đồng had lost his body, lived as a soul inside Mặc
 * đại phu and taught him to seize a body (fanrenwiki.com); he called himself a victim forced into it (novel, chapter
 * 58); Hàn Lập worked out by himself that he feared light and used it (163.com comparison of novel and TV series).
 * Channel's own reading: the thesis, "did not use the weakness", the two ways of paying a price, and the farewell.
 * Not shown: how the soul dies in detail; the hand and the light are our staging.
 * Period and clothes: everything happens at Thất Huyền Môn, so Hàn Lập wears the poor apprentice's cloth (mon_do).
 * One third-person narrator, so the characters never move their lips.
 * Pure stateless seek(t): no Math.random(), no cross-frame state.
 */

import { clamp, easeOutCubic, lerp } from '../../engine/core/easing.mjs';
import { seededValue } from '../../engine/core/random.mjs';
import { createXianxiaKit } from '../../engine/gfx/xianxia/index.mjs';

const POOR = 'mon_do';
const JADE = '#a4f5bc';
const GOLD = '#ffd268';
const ROSE = '#f77ea3';
const SOUL = '#6cf5a0';

const seg = (time, from, seconds) => clamp((time - from) / seconds, 0, 1);

/** One spoken beat; the box shows the same sentence in capitals. */
const beat = (id, line, extra = {}) => ({ id, dialogue: line.toLocaleUpperCase('vi'), ttsText: line, minDuration: 2, meters: [], sfxCues: [], ...extra });

const scene = (id, label, draw, beats, transitionIn = 'hard_cut') => ({
  id,
  transitionIn,
  draw,
  beats: beats.map((b) => ({ hudTime: { icon: 'play', label }, ...b })),
});

/** Morning comes into the cave (`dong_phu`): the round window turns to day and a shaft falls to the lower left. */
function drawDaylight(buf, t, strength) {
  if (strength <= 0) return;
  for (let dy = -30; dy <= 30; dy += 1) {
    const half = Math.floor(Math.sqrt(900 - dy * dy));
    for (let dx = -half; dx <= half; dx += 1) {
      const k = (dy + 30) / 60 + ((dx + dy) % 2 ? 0.08 : -0.08);
      buf.blendPixel(126 + dx, 130 + dy, k < 0.3 ? '#ffd58a' : k < 0.62 ? '#ffe9b0' : '#fff8dc', strength);
    }
  }
  for (let row = 122; row < 222; row += 1) {
    const k = (row - 122) / 100;
    const mid = lerp(118, 90, k);
    const half = lerp(17, 27, k);
    for (let col = Math.round(mid - half); col <= mid + half; col += 1) {
      const edge = 1 - Math.abs(col - mid) / half;
      if (edge > 0.3 || (col + row) % 2 === 0) buf.blendPixel(col, row, '#ffe08a', strength * (0.2 + 0.32 * edge));
    }
  }
  for (let i = 0; i < 16; i += 1) {
    const k = (seededValue('dust', i) + t * 0.05) % 1;
    const at = lerp(118, 90, k) + (seededValue('side', i) - 0.5) * 34;
    buf.fillRect(Math.round(at + Math.sin(t + i) * 2), Math.round(126 + k * 92), 1, 1, '#ffffff', strength * 0.9);
  }
}

/** Cold open: the soul that has just confessed is caught, and the light closes in. */
function drawCaught(buf, state) {
  const { t, sceneTime, beatId } = state;
  const kit = createXianxiaKit(state);
  // The closing rewind reuses this scene and must land on frame 0, so there the grip stays at its start
  const grip = beatId === 'kill' || beatId === 'save' ? easeOutCubic(seg(sceneTime, 0, 3.4)) : 0;
  const save = beatId === 'save';
  kit.backdrop('dong_phu');
  kit.vignette();
  const shake = Math.sin(t * 34) * 1.4 * (0.4 + grip);
  const [x, y] = [128 + (save ? 0 : shake), 140];
  if (save) {
    kit.prop('bat_thuoc', { x: 130, y: 146 + Math.sin(t * 2) * 1.5, scale: 1.15 });
  } else {
    // Rays of force squeeze the soul from all sides
    for (let i = 0; i < 12; i += 1) {
      const a = (i / 12) * Math.PI * 2 + 0.13;
      const far = lerp(44, 31, grip) + ((i * 7 + Math.floor(t * 12)) % 4);
      const near = lerp(33, 21, grip);
      buf.drawLine(x + Math.cos(a) * far, y + Math.sin(a) * far, x + Math.cos(a) * near, y + Math.sin(a) * near, i % 3 ? GOLD : '#ffffff', 2, 0.55 + 0.45 * grip);
    }
    kit.prop('nguyen_than', { x, y, scale: lerp(1.75, 1.45, grip), look: -1 });
  }
  kit.portrait('han_lap', { outfit: POOR, x: 58, eyes: save ? 'think' : 'angry', mouth: 'neutral', glow: { color: save ? GOLD : SOUL, strength: 0.35 } });
}

/** The question: the man between the two of them. */
function drawWho(buf, state) {
  const { t, beatId } = state;
  const kit = createXianxiaKit(state);
  kit.backdrop('bien_may');
  kit.vignette();
  kit.sprite('le_phi_vu', { x: 38 });
  kit.sprite('han_lap', { outfit: POOR, x: 81, y: 211 });
  kit.prop('nguyen_than', { x: 126, y: 182 + Math.sin(t * 2) * 2, scale: 0.95, look: -1 });
  if (beatId === 'two') {
    state.ui.callout({ label: 'CỨU', targetX: 38, targetY: 158, labelX: 26, labelY: 116, color: JADE });
    state.ui.callout({ label: 'GIẾT', targetX: 126, targetY: 160, labelX: 112, labelY: 116, color: ROSE });
  }
}

/** Lệ Phi Vũ training at Thất Huyền Môn, too fast to be natural. */
function drawRise(buf, state) {
  const { t, beatId, beatTime } = state;
  const kit = createXianxiaKit(state);
  kit.backdrop('san_tong_mon');
  if (beatId === 'senior') {
    kit.sprite('le_phi_vu', { x: lerp(10, 58, easeOutCubic(seg(beatTime, 0, 1.8))), pose: beatTime < 1.8 ? 'walk' : 'stand' });
    kit.sprite('han_lap', { outfit: POOR, x: 116, flip: true });
    return;
  }
  const swing = (t * 0.8) % 1;
  kit.effect('kiem_quang', { x: 96, y: 178, radius: 34, progress: swing });
  kit.sprite('le_phi_vu', { x: 58, pose: swing < 0.75 ? 'strike' : 'charge', progress: swing < 0.75 ? swing : 0.9, glow: { color: GOLD, strength: 0.4 } });
  kit.sprite('han_lap', { outfit: POOR, x: 134, flip: true });
}

/** The price of the pills, then the night Hàn Lập came upon him. */
function drawSecret(buf, state) {
  const { t, beatId, beatTime } = state;
  const kit = createXianxiaKit(state);
  kit.backdrop('truc_lam');
  kit.vignette();
  if (beatId === 'pill') {
    kit.prop('dan_duoc', { x: 114, y: 130 + Math.sin(t * 2) * 2, scale: 1.7, count: 1, grade: 'huyet' });
    kit.sprite('le_phi_vu', { x: 50, glow: { color: ROSE, strength: 0.3 } });
    state.ui.callout({ label: 'TRỪU TỦY HOÀN', targetX: 114, targetY: 108, labelX: 84, labelY: 80, color: ROSE });
    return;
  }
  const throb = 0.5 + 0.5 * Math.sin(t * 6);
  kit.sprite('le_phi_vu', { x: 52 + Math.sin(t * 30) * 0.8, pose: 'recoil', glow: { color: ROSE, strength: 0.35 + 0.4 * throb } });
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2;
    const d = 30 + 5 * throb;
    buf.drawLine(52 + Math.cos(a) * d, 186 + Math.sin(a) * d * 0.9, 52 + Math.cos(a) * (d + 5), 186 + Math.sin(a) * (d + 5) * 0.9, ROSE, 1, 0.8 * throb);
  }
  const come = easeOutCubic(seg(beatTime, 0.5, 1.6));
  kit.sprite('han_lap', { outfit: POOR, x: lerp(172, 126, come), flip: true, pose: come > 0 && come < 1 ? 'walk' : 'stand' });
}

/** He asks nothing and brings medicine; the pain drains away. */
function drawHelp(buf, state) {
  const { t, beatId, beatProgress: p, beatTime } = state;
  const kit = createXianxiaKit(state);
  kit.backdrop(beatId === 'friend' ? 'san_tong_mon' : 'truc_lam');
  if (beatId === 'friend') {
    kit.sprite('le_phi_vu', { x: 60 });
    kit.sprite('han_lap', { outfit: POOR, x: 104, flip: true, pose: beatTime > 0.6 && beatTime < 1.6 ? 'talk' : 'stand' });
    return;
  }
  kit.vignette();
  const give = easeOutCubic(seg(beatTime, 0.8, 1.8));
  const ease = beatId === 'medicine' ? p : 0;
  kit.sprite('le_phi_vu', { x: 48, pose: ease > 0.6 ? 'stand' : 'recoil', glow: { color: ease > 0.6 ? JADE : ROSE, strength: 0.4 } });
  kit.sprite('han_lap', { outfit: POOR, x: beatId === 'medicine' ? 104 : 116, flip: true, pose: beatId === 'medicine' ? 'charge' : 'stand', progress: 0.45 });
  if (beatId === 'medicine') kit.prop('bat_thuoc', { x: lerp(90, 72, give), y: 176 + Math.sin(t * 2), scale: 0.5 });
}

/** Close on Hàn Lập: he saw a weakness and let it be. */
function drawRestraint(buf, state) {
  const kit = createXianxiaKit(state);
  kit.backdrop('truc_lam');
  kit.vignette();
  kit.portrait('han_lap', { outfit: POOR, x: 64, expression: state.beatId === 'weak' ? 'think' : 'closed', glow: { color: GOLD, strength: 0.25 } });
  kit.prop('bat_thuoc', { x: 133, y: 150, scale: 1 });
}

/** The other one: a soul hiding inside the teacher, whispering the body-seizing art. */
function drawParasite(buf, state) {
  const { t, beatId, beatProgress: p } = state;
  const kit = createXianxiaKit(state);
  kit.backdrop('bi_canh');
  kit.vignette();
  if (beatId !== 'teach') {
    kit.portrait('mac_dai_phu', { x: 56, eyes: 'closed', mouth: 'neutral', glow: { color: SOUL, strength: 0.45 } });
    kit.prop('nguyen_than', { x: 130, y: beatId === 'host' ? 138 : lerp(168, 138, easeOutCubic(seg(state.beatTime, 0.3, 1.6))) + Math.sin(t * 2) * 2, scale: 1.45, look: -1 });
    state.ui.callout({ label: 'NGUYÊN THẦN: HỒN KHÔNG XÁC', targetX: 130, targetY: 116, labelX: 72, labelY: 62, color: SOUL });
    return;
  }
  const reach = easeOutCubic(p);
  kit.prop('nguyen_than', { x: 28, y: 144 + Math.sin(t * 2.4) * 2, scale: 0.8 });
  kit.sprite('mac_dai_phu', { x: 48, pose: 'strike', glow: { color: '#c46bff', strength: 0.5 } });
  for (let i = 0; i < 46; i += 1) {
    const k = (i / 46 + t * 0.8) % 1;
    if (k < reach) buf.fillRect(Math.round(lerp(66, 114, k)), Math.round(180 + Math.sin(k * 11 + t * 5 + (i % 3) * 2) * 5), 3, 2, i % 3 ? '#c46bff' : '#f0d4ff', 0.9);
  }
  kit.sprite('han_lap', { outfit: POOR, x: 122, flip: true, pose: reach > 0.7 ? 'recoil' : 'stand', glow: { color: '#c46bff', strength: 0.6 * reach } });
}

/** The teacher is down; the soul pleads, and Hàn Lập listens for the lie. */
function drawConfession(buf, state) {
  const { t, beatId } = state;
  const kit = createXianxiaKit(state);
  kit.backdrop('dong_phu');
  kit.vignette();
  if (beatId === 'sift') {
    kit.portrait('han_lap', { outfit: POOR, x: 60, expression: 'think', glow: { color: SOUL, strength: 0.3 } });
    kit.prop('nguyen_than', { x: 131, y: 146 + Math.sin(t * 2) * 2, scale: 1.15, look: -1 });
    return;
  }
  const light = beatId === 'light' ? easeOutCubic(seg(state.beatTime, 0.5, 1.2)) : 0;
  drawDaylight(buf, t, light);
  kit.prop('nguyen_than', { x: lerp(108, 136, light) + Math.sin(t * (light ? 26 : 2)) * (light ? 1 : 2), y: lerp(176, 188, light), scale: lerp(0.95, 0.8, light), look: -1 });
  kit.sprite('han_lap', { outfit: POOR, x: 48, pose: 'stand' });
  if (beatId === 'light') state.ui.callout({ label: 'SỢ ÁNH SÁNG', targetX: 136, targetY: 172, labelX: 92, labelY: 88, color: GOLD });
}

/** Back to the opening moment, now with its outcome. */
function drawEnd(buf, state) {
  const { t, beatTime } = state;
  const kit = createXianxiaKit(state);
  const go = seg(beatTime, 0.35, 0.15);
  const shatter = easeOutCubic(seg(beatTime, 0.6, 1.5));
  kit.backdrop('dong_phu');
  drawDaylight(buf, t, 1);
  kit.vignette();
  if (shatter < 1) kit.prop('nguyen_than', { x: 104, y: 178, scale: 1.05, look: -1, shatter });
  kit.sprite('han_lap', { outfit: POOR, x: lerp(56, 66, go), pose: go > 0 ? 'strike' : 'charge', progress: go > 0 ? clamp(0.1 + beatTime * 0.18, 0, 1) : 1, glow: { color: GOLD, strength: 0.5 * (1 - shatter) } });
}

/** Two ways of paying a price, one after the other. */
function drawContrast(buf, state) {
  const { t, beatId } = state;
  const kit = createXianxiaKit(state);
  const self = beatId === 'self';
  kit.backdrop(self ? 'truc_lam' : 'bi_canh');
  kit.vignette();
  if (self) {
    kit.sprite('le_phi_vu', { x: 80, pose: 'charge', progress: 1, glow: { color: ROSE, strength: 0.5 + 0.2 * Math.sin(t * 5) } });
    state.ui.callout({ label: 'TỰ TRẢ GIÁ', targetX: 84, targetY: 164, labelX: 56, labelY: 112, color: JADE });
    return;
  }
  kit.prop('nguyen_than', { x: 50, y: 170 + Math.sin(t * 2) * 2, scale: 1.25 });
  kit.sprite('han_lap', { outfit: POOR, x: 122, flip: true, pose: 'recoil', glow: { color: SOUL, strength: 0.5 } });
  state.ui.callout({ label: 'BẮT NGƯỜI KHÁC TRẢ', targetX: 122, targetY: 160, labelX: 62, labelY: 112, color: ROSE });
}

function drawThesis(buf, state) {
  const { beatId } = state;
  const kit = createXianxiaKit(state);
  kit.backdrop('bien_may');
  if (beatId === 'trust') kit.effect('ho_thuan', { x: 60, y: 184, radius: 48, color: '#6fd8b0', core: '#eafff4' });
  kit.vignette();
  if (beatId === 'neither') {
    kit.portrait('han_lap', { outfit: POOR, expression: 'neutral' });
    return;
  }
  const guard = beatId === 'threat';
  kit.sprite('le_phi_vu', { x: 38 });
  kit.sprite('han_lap', { outfit: POOR, x: guard ? 84 : 76, flip: !guard, pose: guard ? 'strike' : 'stand', progress: 0.5 });
  if (guard) kit.prop('nguyen_than', { x: 128, y: 178, scale: 0.9, look: -1, shatter: easeOutCubic(seg(state.beatTime, 0.8, 2)) });
}

/** What he left behind for his friend. */
function drawFarewell(buf, state) {
  const { t, beatId, beatProgress: p } = state;
  const kit = createXianxiaKit(state);
  kit.backdrop('son_mon');
  kit.vignette();
  if (beatId === 'leave') {
    kit.sprite('le_phi_vu', { x: 38 });
    kit.sprite('han_lap', { outfit: POOR, x: lerp(66, 136, p), pose: 'walk' });
    return;
  }
  if (beatId === 'letter') {
    kit.prop('la_thu', { x: 74, y: 118, scale: 1.4 });
    kit.prop('dan_duoc', { x: 118, y: 128 + Math.sin(t * 2) * 1.5, scale: 1.2, count: 3, grade: 'luc' });
    kit.sprite('le_phi_vu', { x: 81 });
    return;
  }
  kit.prop('la_thu', { x: 70, y: 176, scale: 0.55 });
  kit.sprite('le_phi_vu', { x: 44 });
}

function drawQuestion(buf, state) {
  const { t, beatId } = state;
  const kit = createXianxiaKit(state);
  kit.backdrop('truc_lam');
  kit.vignette();
  const follow = beatId === 'follow';
  kit.portrait('tan_tu', { x: follow ? 81.5 : 62, expression: follow ? 'neutral' : 'think', talking: state.isSpeaking });
  if (!follow) kit.prop('nguyen_than', { x: 134, y: 142 + Math.sin(t * 2) * 2, scale: 1.2, look: -1 });
}

const cue = (name, at = 0.03) => ({ sfxCues: [{ at, name }] });

export const episode = {
  scenes: [
    scene('hook', 'PHÀM NHÂN TU TIÊN', drawCaught, [
      beat('kill', 'Dư Tử Đồng vừa khai xong, Hàn Lập liền giết hắn.', cue('alert', 0.02)),
      beat('save', 'Cũng bàn tay ấy, trước đó đã cứu một người.', cue('ding')),
    ], 'none'),
    scene('who', 'HÀN LẬP', drawWho, [
      beat('two', 'Cứu một người, giết một người.'),
      beat('ask', 'Vậy Hàn Lập là người thế nào?', { minDuration: 2.6 }),
    ]),
    scene('rise', 'THẤT HUYỀN MÔN', drawRise, [
      beat('senior', 'Người được cứu là Lệ Phi Vũ, sư huynh ở Thất Huyền Môn.'),
      beat('fast', 'Võ công của hắn tiến rất nhanh, nhanh đến khác thường.', cue('spark')),
    ]),
    scene('secret', 'BÍ MẬT', drawSecret, [
      beat('pill', 'Hắn lén dùng Trừu Tủy Hoàn, thứ thuốc đổi tuổi thọ lấy võ công.', { ...cue('pulse'), meters: [{ label: 'TUỔI THỌ', from: 0.9, to: 0.35, color: ROSE }] }),
      beat('pain', 'Một lần thuốc hành, Hàn Lập tình cờ thấy hắn quằn quại vì đau.', { ...cue('alert'), meters: [{ label: 'ĐAU ĐỚN', from: 0.5, to: 1, color: ROSE }] }),
    ]),
    scene('help', 'HÀN LẬP', drawHelp, [
      beat('silent', 'Hàn Lập không gặng hỏi.', { minDuration: 2.4, meters: [{ label: 'ĐAU ĐỚN', from: 1, to: 1, color: ROSE }] }),
      beat('medicine', 'Hắn lặng lẽ pha thuốc, giúp người ấy bớt đau.', { ...cue('spark', 0.3), meters: [{ label: 'ĐAU ĐỚN', from: 1, to: 0.25, color: ROSE }] }),
      beat('friend', 'Từ đó, hai người thành tri kỷ.'),
    ]),
    scene('restraint', 'HÀN LẬP', drawRestraint, [
      beat('weak', 'Một người đã để lộ điểm yếu.'),
      beat('unused', 'Người kia biết, mà không lợi dụng.', { minDuration: 2.6 }),
    ]),
    scene('parasite', 'DƯ TỬ ĐỒNG', drawParasite, [
      beat('soul', 'Dư Tử Đồng thì khác. Hắn đã mất thân xác, chỉ còn nguyên thần,', cue('zoom_whoosh', 0.02)),
      beat('host', 'ẩn trong người Mặc đại phu.'),
      beat('teach', 'Chính hắn dạy lão thuật đoạt xá, để cướp thân xác Hàn Lập.', cue('pulse')),
    ]),
    scene('confession', 'LỜI THÚ NHẬN', drawConfession, [
      beat('victim', 'Mưu ấy thất bại. Hắn khai hết, rồi tự nhận mình cũng là nạn nhân.'),
      beat('sift', 'Hàn Lập ngồi nghe, và lặng lẽ nhặt ra từng chỗ dối trá.'),
      beat('light', 'Hắn còn nhận ra kẻ này sợ ánh sáng.', cue('ding', 0.2)),
    ]),
    scene('end', 'HÀN LẬP', drawEnd, [
      beat('gone', 'Không có cơ hội thứ hai.', { ...cue('crack', 0.2), minDuration: 3 }),
    ]),
    scene('contrast', 'HAI CON NGƯỜI', drawContrast, [
      beat('self', 'Lệ Phi Vũ muốn mạnh lên, và tự mình trả giá.'),
      beat('others', 'Dư Tử Đồng muốn sống lại, và bắt người khác trả thay.', cue('pulse')),
    ]),
    scene('thesis', 'LỜI ĐÁP', drawThesis, [
      beat('neither', 'Hàn Lập không hiền, cũng không ác.', { minDuration: 2.6 }),
      beat('trust', 'Hắn giữ lại người mà hắn có thể tin,', cue('spark')),
      beat('threat', 'và không để lại kẻ sẽ quay về hại mình.', cue('pulse')),
    ]),
    scene('farewell', 'NGÀY RỜI ĐI', drawFarewell, [
      beat('leave', 'Ngày Hàn Lập rời quê đi cầu đạo,'),
      beat('letter', 'hắn để lại cho Lệ Phi Vũ một lá thư, và ít đan dược.'),
      beat('heart', 'Kẻ vô tình sẽ không làm điều đó.', { minDuration: 2.8 }),
    ]),
    scene('question', 'CÒN BẠN?', drawQuestion, [
      beat('spare', 'Nếu là bạn, bạn có tha cho Dư Tử Đồng không?', { minDuration: 3 }),
      beat('follow', 'Theo dõi kênh TikTok Thế Giới Donghua, để cùng suy ngẫm ở những tập sau.', { ttsText: 'Theo dõi kênh tích tóc Thế Giới Đông Hoa, để cùng suy ngẫm ở những tập sau.', hudTime: { icon: 'play', label: 'THẾ GIỚI DONGHUA' } }),
    ]),
    {
      id: 'rewind-loop',
      transitionIn: 'glitch_rewind',
      hudTime: { icon: 'rewind', label: 'TUA LẠI' },
      meters: [],
      dialogue: '',
      minDuration: 1.4,
      sfxCues: [{ at: 0.1, name: 'glitch_rewind' }],
      draw: drawCaught,
    },
  ],
};
