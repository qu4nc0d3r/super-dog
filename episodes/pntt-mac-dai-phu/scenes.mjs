/**
 * Episode (Vietnamese): "Mặc đại phu dạy thật, sao vẫn là kẻ thù?"
 *
 * Hook candidates: (1) the body-seizing strike, chosen: danger right now, readable on mute, and it is the
 * episode's question; (2) Hàn Lập finds he is poisoned: needs explaining first; (3) the plain question
 * "free lessons, so why take his body?": no action. The outcome of the strike waits until mid-episode.
 *
 * Story facts used (Wikipedia zh/en, see the skill's story-bible.md): Mặc đại phu took Hàn Lập in and
 * taught him Trường Xuân Công, planning to take over his body; the attempt failed; he had also
 * secretly poisoned Hàn Lập, and the antidote was with the Mặc family.
 * He made his move only once Hàn Lập had progressed in Trường Xuân Công.
 * Channel's own reading: why the teaching had to be real, the poison as a second layer of the scheme,
 * and weighing the real teaching against the real harm.
 * Lines are our own retelling, not quotes. Costumes take colours and layers from the show, with our own motifs.
 * Pure stateless seek(t): no Math.random(), no cross-frame state.
 */

import { clamp, easeOutCubic, lerp } from '../../engine/core/easing.mjs';
import { createXianxiaKit } from '../../engine/gfx/xianxia/index.mjs';

const SOUL = '#c46bff';
const SOUL_CORE = '#f6e4ff';

/** One close-up line. The HUD label names the speaker. */
const line = (id, who, expression, backdrop, dialogue, ttsText, extra = {}) => ({
  id,
  transitionIn: 'hard_cut',
  hudTime: { icon: 'play', label: who === 'han_lap' ? 'HÀN LẬP' : 'TÁN TU' },
  meters: [],
  dialogue,
  ttsText,
  minDuration: 2.4,
  sfxCues: [],
  ...extra,
  draw(buf, state) {
    const kit = createXianxiaKit(state);
    kit.backdrop(backdrop);
    kit.portrait(who, { expression, talking: state.isSpeaking });
  },
});

/** The lesson: a kind face, a real scroll. */
function drawLesson(buf, state) {
  const kit = createXianxiaKit(state);
  kit.backdrop('truc_lam');
  kit.effect('linh_khi', { x: 118, y: 140, radius: 52 });
  kit.vignette();
  kit.figure('mac_dai_phu', { x: 44, expression: 'smile', talking: state.isSpeaking });
  kit.figure('han_lap', { x: 118, flip: true, eyes: 'closed', glow: { color: '#a4f5bc', strength: 0.3 } });
  kit.prop('ngoc_gian', { x: 84, y: 92 + Math.sin(state.t * 2.2) * 2, scale: 0.8, active: 1 });
  state.ui.callout({ label: 'TRƯỚC ĐÓ: TRƯỜNG XUÂN CÔNG', targetX: 84, targetY: 76, labelX: 24, labelY: 50, color: '#a4f5bc' });
}

/** Why the teaching is real: the better he cultivates, the riper the body. */
function drawHarvest(buf, state) {
  const p = state.beatProgress;
  const kit = createXianxiaKit(state);
  kit.backdrop('dong_phu');
  kit.effect('dot_pha', { x: 116, y: 214, progress: clamp(p * 1.4, 0, 1), height: 170, color: '#a4f5bc', core: '#f4fff0' });
  kit.vignette();
  kit.figure('mac_dai_phu', { x: 42, eyes: p < 0.5 ? 'think' : 'angry', mouth: 'smile' });
  kit.figure('han_lap', { x: 116, flip: true, y: 213 - 8 * clamp(p * 2, 0, 1), ground: 213, eyes: p < 0.5 ? 'closed' : 'think', mouth: 'neutral', talking: state.isSpeaking, glow: { color: '#a4f5bc', strength: 0.4 * clamp(p * 2, 0, 1) } });
  state.ui.callout(p < 0.5
    ? { label: 'LUYỆN CÓ THÀNH TỰU', targetX: 116, targetY: 62, labelX: 36, labelY: 46, color: '#a4f5bc' }
    : { label: 'ĐOẠT XÁ: CƯỚP THÂN XÁC', targetX: 116, targetY: 58, labelX: 28, labelY: 46, color: '#f77ea3' });
}

/** Cold open: the soul stream has already left the old man and is closing on the student. */
function drawStrike(buf, state) {
  const { t, beatProgress: p } = state;
  const kit = createXianxiaKit(state);
  const reach = lerp(0.6, 1, easeOutCubic(clamp(p / 0.35, 0, 1)));
  const taken = clamp((reach - 0.8) / 0.2, 0, 1);
  // Once caught he is lifted off the ground and trembles
  const lift = 10 * easeOutCubic(clamp((p - 0.2) / 0.4, 0, 1));
  kit.backdrop('dong_phu');
  kit.effect('linh_khi', { x: 122, y: 130, radius: 78, count: 90, color: SOUL, core: SOUL_CORE });
  kit.vignette();
  kit.figure('han_lap', { x: 124 + Math.sin(t * 38) * 0.8 * taken, y: 213 - lift, ground: 213, flip: true, pose: 'recoil', glow: { color: SOUL, strength: 0.2 + 0.45 * taken } });
  kit.figure('mac_dai_phu', { x: 49, pose: 'strike', eyes: 'angry', mouth: 'angry', talking: state.isSpeaking, glow: { color: SOUL, strength: 0.25 } });
  kit.soulStream({ x: 92, y: 84, x2: 119, y2: 92 - lift, reach });
}

/** The outcome: the stream shatters and the student stares back. */
function drawFail(buf, state) {
  const p = state.beatProgress;
  const kit = createXianxiaKit(state);
  const back = 6 * easeOutCubic(clamp(p / 0.3, 0, 1));
  kit.backdrop('dong_phu');
  kit.effect('ho_thuan', { x: 116, y: 140, radius: 60, hit: p });
  kit.vignette();
  kit.figure('mac_dai_phu', { x: 46 - back, expression: 'shock' });
  kit.figure('han_lap', { x: 116, flip: true, expression: 'angry', glow: { color: '#8ce8ff', strength: 0.45 * (1 - p) } });
  kit.soulStream({ x: 70, y: 110, x2: 98, y2: 110, shatter: clamp(p * 1.3, 0.01, 1) });
  state.ui.callout({ label: 'ĐOẠT XÁ THẤT BẠI', targetX: 84, targetY: 104, labelX: 48, labelY: 46, color: '#ffd268' });
}

/** The hidden poison, and where the antidote is. */
function drawPoison(buf, state) {
  const { t, beatProgress: p } = state;
  const kit = createXianxiaKit(state);
  const sick = p < 0.5;
  kit.backdrop('son_mon');
  for (let i = 0; i < 7; i += 1) {
    state.gfx.gasCloud({ x: 6 + i * 15 + Math.sin(t * 0.9 + i * 2) * 5, y: 204 - (i % 3) * 14, radius: 17, t, phase: i, tone: { shadow: '#2c5a1c', mid: '#6bb030', highlight: '#c8f070' }, density: sick ? 0.75 : 0.35 });
  }
  kit.prop('dan_duoc', { x: 122, y: 122 + Math.sin(t * 2.4) * 2, scale: 1.3, count: 1, grade: sick ? 'huyet' : 'luc' });
  kit.vignette();
  kit.figure('han_lap', { x: 52, eyes: sick ? 'closed' : 'think', mouth: 'neutral', talking: state.isSpeaking, glow: { color: '#8fdc3c', strength: sick ? 0.5 : 0.15 } });
  state.ui.callout(sick
    ? { label: 'ĐỘC NGẦM', targetX: 122, targetY: 106, labelX: 96, labelY: 72, color: '#f77ea3' }
    : { label: 'THUỐC GIẢI: NHÀ HỌ MẶC', targetX: 122, targetY: 106, labelX: 62, labelY: 48, color: '#a4f5bc' });
}

/** Closing question: the lesson on one side, the poison on the other. */
function drawQuestion(buf, state) {
  const { t } = state;
  const kit = createXianxiaKit(state);
  const tilt = Math.sin(t * 1.8) * 6;
  kit.backdrop('bien_may');
  kit.prop('ngoc_gian', { x: 26, y: 122 + tilt, active: 1 });
  kit.prop('dan_duoc', { x: 136, y: 122 - tilt, scale: 1.1, count: 1, grade: 'huyet' });
  kit.vignette();
  kit.figure('mac_dai_phu', { x: 80, expression: state.beatProgress < 0.5 ? 'smile' : 'angry', mouth: state.beatProgress < 0.5 ? 'smile' : 'neutral' });
  state.ui.callout({ label: 'ƠN', targetX: 26, targetY: 104 + tilt, labelX: 18, labelY: 72, color: '#a4f5bc' });
  state.ui.callout({ label: 'OÁN', targetX: 136, targetY: 108 - tilt, labelX: 122, labelY: 72, color: '#f77ea3' });
}

export const episode = {
  scenes: [
    {
      id: 'hook',
      transitionIn: 'none',
      hudTime: { icon: 'play', label: 'PHÀM NHÂN TU TIÊN' },
      meters: [],
      dialogue: 'ĐỒ ĐỆ NGOAN! THÂN XÁC NÀY, LÃO PHU XIN NHẬN!',
      ttsText: 'Đồ đệ ngoan! Thân xác này, lão phu xin nhận!',
      minDuration: 2.8,
      sfxCues: [{ at: 0.02, name: 'alert' }, { at: 0.3, name: 'pulse' }],
      draw: drawStrike,
    },
    {
      id: 'lesson',
      transitionIn: 'zoom_dive',
      hudTime: { icon: 'play', label: 'MẶC ĐẠI PHU' },
      meters: [],
      dialogue: 'LÃO PHU HAO TÂM TỔN SỨC, NGƯƠI MAU LUYỆN THÀNH!',
      ttsText: 'Lão phu hao tâm tổn sức, ngươi mau luyện thành!',
      minDuration: 3,
      sfxCues: [{ at: 0.05, name: 'zoom_whoosh' }, { at: 0.4, name: 'spark' }],
      draw: drawLesson,
    },
    line('ask', 'tan_tu', 'smile', 'phuong_thi', 'DẠY KHÔNG LẤY TIỀN? CHO TA XIN MỘT SUẤT!', 'Dạy không lấy tiền? Cho ta xin một suất!'),
    line('real', 'han_lap', 'think', 'truc_lam', 'PHẢI DẠY THẬT, THÂN XÁC NÀY MỚI DÙNG ĐƯỢC.', 'Phải dạy thật, thân xác này mới dùng được.'),
    {
      id: 'harvest',
      transitionIn: 'hard_cut',
      hudTime: { icon: 'play', label: 'HÀN LẬP' },
      meters: [],
      dialogue: 'TA LUYỆN THÀNH, LÃO MỚI RA TAY ĐOẠT XÁ.',
      ttsText: 'Ta luyện thành, lão mới ra tay đoạt xá.',
      minDuration: 3,
      sfxCues: [{ at: 0.05, name: 'pulse' }, { at: 0.5, name: 'jab' }],
      draw: drawHarvest,
    },
    line('reveal', 'tan_tu', 'shock', 'bi_canh', 'KHOAN! THẾ KHÁC GÌ NUÔI HEO CHỜ TẾT?!', 'Khoan! Thế khác gì nuôi heo chờ Tết?', {
      sfxCues: [{ at: 0.03, name: 'alert' }],
    }),
    {
      id: 'fail',
      transitionIn: 'hard_cut',
      hudTime: { icon: 'play', label: 'TÁN TU' },
      meters: [],
      dialogue: 'BẤT THÀNH! HEO... À NHẦM, ĐỒ ĐỆ THOÁT NẠN!',
      ttsText: 'Bất thành! Heo, à nhầm, đồ đệ thoát nạn!',
      minDuration: 3,
      sfxCues: [{ at: 0.03, name: 'crack' }],
      draw: drawFail,
    },
    {
      id: 'poison',
      transitionIn: 'hard_cut',
      hudTime: { icon: 'play', label: 'HÀN LẬP' },
      meters: [],
      dialogue: 'CƯỚP XÁC HỎNG, CÒN ĐỘC. THUỐC GIẢI Ở NHÀ LÃO.',
      ttsText: 'Cướp xác hỏng, còn độc. Thuốc giải ở nhà lão.',
      minDuration: 3.2,
      sfxCues: [{ at: 0.08, name: 'jab' }, { at: 0.5, name: 'ding' }],
      draw: drawPoison,
    },
    line('quit', 'tan_tu', 'think', 'phuong_thi', 'MƯU HAI LỚP! THÔI, SUẤT KIA TA XIN TRẢ LẠI!', 'Mưu hai lớp! Thôi, suất kia ta xin trả lại!'),
    line('verdict', 'han_lap', 'neutral', 'truc_lam', 'ƠN DẠY LÀ THẬT. MƯU HẠI CŨNG LÀ THẬT.', 'Ơn dạy là thật. Mưu hại cũng là thật.'),
    {
      id: 'question',
      transitionIn: 'hard_cut',
      hudTime: { icon: 'pause', label: 'CÒN BẠN?' },
      meters: [],
      dialogue: 'LÀ HÀN LẬP, BẠN TÍNH ƠN HAY TÍNH OÁN?',
      ttsText: 'Là Hàn Lập, bạn tính ơn hay tính oán?',
      minDuration: 2.8,
      sfxCues: [{ at: 0.4, name: 'spark' }],
      draw: drawQuestion,
    },
    line('follow', 'tan_tu', 'smile', 'phuong_thi', 'THEO DÕI KÊNH TIKTOK THẾ GIỚI DONGHUA, KẺO LỠ TẬP SAU!', 'Theo dõi kênh tích tóc Thế Giới Đông Hoa, kẻo lỡ tập sau!'),
    {
      id: 'rewind-loop',
      transitionIn: 'glitch_rewind',
      hudTime: { icon: 'rewind', label: 'TUA LẠI' },
      meters: [],
      dialogue: '',
      minDuration: 1.4,
      sfxCues: [{ at: 0.1, name: 'glitch_rewind' }],
      draw: drawStrike,
    },
  ],
};
