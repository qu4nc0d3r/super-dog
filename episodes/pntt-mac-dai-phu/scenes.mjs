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
 * Lines are our own retelling, not quotes. Costumes and props are original designs.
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
  kit.effect('linh_khi', { x: 132, y: 128, radius: 40, count: 44 });
  kit.prop('ngoc_gian', { x: 132, y: 128 + Math.sin(state.t * 2.2) * 2, active: 1 });
  kit.vignette();
  kit.portrait('mac_dai_phu', { x: 62, expression: 'smile', talking: state.isSpeaking });
  state.ui.callout({ label: 'TRƯỚC ĐÓ: TRƯỜNG XUÂN CÔNG', targetX: 132, targetY: 108, labelX: 44, labelY: 70, color: '#a4f5bc' });
}

/** Why the teaching is real: the better he cultivates, the riper the body. */
function drawHarvest(buf, state) {
  const p = state.beatProgress;
  const kit = createXianxiaKit(state);
  kit.backdrop('dong_phu');
  kit.effect('dot_pha', { x: 126, y: 214, progress: clamp(p * 1.4, 0, 1), height: 170, color: '#a4f5bc', core: '#f4fff0' });
  kit.vignette();
  kit.portrait('mac_dai_phu', { x: 40, eyes: p < 0.5 ? 'think' : 'angry', mouth: 'smile' });
  kit.portrait('han_lap', { x: 126, flip: true, eyes: p < 0.5 ? 'closed' : 'think', mouth: 'neutral', talking: state.isSpeaking, glow: { color: '#a4f5bc', strength: 0.35 * clamp(p * 2, 0, 1) } });
  state.ui.callout(p < 0.5
    ? { label: 'LUYỆN CÓ THÀNH TỰU', targetX: 126, targetY: 84, labelX: 40, labelY: 62, color: '#a4f5bc' }
    : { label: 'ĐOẠT XÁ: CƯỚP THÂN XÁC', targetX: 126, targetY: 84, labelX: 36, labelY: 62, color: '#f77ea3' });
}

/** Cold open: the soul stream has already left the old man and is closing on the student. */
function drawStrike(buf, state) {
  const { beatProgress: p } = state;
  const kit = createXianxiaKit(state);
  const reach = lerp(0.55, 1, easeOutCubic(clamp(p / 0.4, 0, 1)));
  const taken = clamp((reach - 0.8) / 0.2, 0, 1);
  kit.backdrop('dong_phu');
  kit.effect('linh_khi', { x: 88, y: 130, radius: 90, count: 90, color: SOUL, core: SOUL_CORE });
  kit.vignette();
  kit.portrait('han_lap', { x: 126, flip: true, expression: 'shock', glow: { color: SOUL, strength: 0.25 + 0.35 * taken } });
  kit.portrait('mac_dai_phu', { x: 34, eyes: 'angry', mouth: 'angry', talking: state.isSpeaking, glow: { color: SOUL, strength: 0.3 } });
  kit.soulStream({ x: 68, y: 174, x2: 104, y2: 166, reach });
}

/** The outcome: the stream shatters and the student stares back. */
function drawFail(buf, state) {
  const p = state.beatProgress;
  const kit = createXianxiaKit(state);
  kit.backdrop('dong_phu');
  kit.effect('ho_thuan', { x: 126, y: 150, radius: 62, hit: p });
  kit.vignette();
  kit.portrait('mac_dai_phu', { x: 34, expression: 'shock' });
  kit.portrait('han_lap', { x: 126, flip: true, expression: 'angry', glow: { color: '#8ce8ff', strength: 0.4 * (1 - p) } });
  kit.soulStream({ x: 68, y: 174, x2: 104, y2: 166, shatter: clamp(p * 1.3, 0.01, 1) });
  state.ui.callout({ label: 'ĐOẠT XÁ THẤT BẠI', targetX: 88, targetY: 120, labelX: 56, labelY: 62, color: '#ffd268' });
}

/** The hidden poison, and where the antidote is. */
function drawPoison(buf, state) {
  const { t, beatProgress: p } = state;
  const kit = createXianxiaKit(state);
  const sick = p < 0.5;
  kit.backdrop('son_mon');
  for (let i = 0; i < 7; i += 1) {
    state.gfx.gasCloud({ x: 10 + i * 20 + Math.sin(t * 0.9 + i * 2) * 5, y: 196 - (i % 3) * 16, radius: 18, t, phase: i, tone: { shadow: '#2c5a1c', mid: '#6bb030', highlight: '#c8f070' }, density: sick ? 0.75 : 0.35 });
  }
  kit.prop('dan_duoc', { x: 134, y: 116 + Math.sin(t * 2.4) * 2, scale: 1.2, count: 1, grade: sick ? 'huyet' : 'luc' });
  kit.vignette();
  kit.portrait('han_lap', { x: 64, eyes: sick ? 'closed' : 'think', mouth: 'neutral', talking: state.isSpeaking, glow: { color: '#8fdc3c', strength: sick ? 0.45 : 0.15 } });
  state.ui.callout(sick
    ? { label: 'ĐỘC NGẦM', targetX: 134, targetY: 102, labelX: 104, labelY: 70, color: '#f77ea3' }
    : { label: 'THUỐC GIẢI: NHÀ HỌ MẶC', targetX: 134, targetY: 102, labelX: 56, labelY: 70, color: '#a4f5bc' });
}

/** Closing question: the lesson on one side, the poison on the other. */
function drawQuestion(buf, state) {
  const { t } = state;
  const kit = createXianxiaKit(state);
  const tilt = Math.sin(t * 1.8) * 5;
  kit.backdrop('bien_may');
  kit.prop('ngoc_gian', { x: 26, y: 104 + tilt, active: 1 });
  kit.prop('dan_duoc', { x: 138, y: 104 - tilt, count: 1, grade: 'huyet' });
  kit.vignette();
  kit.portrait('mac_dai_phu', { x: 80, expression: state.beatProgress < 0.5 ? 'smile' : 'angry', mouth: state.beatProgress < 0.5 ? 'smile' : 'neutral' });
  state.ui.callout({ label: 'ƠN', targetX: 26, targetY: 86 + tilt, labelX: 18, labelY: 62, color: '#a4f5bc' });
  state.ui.callout({ label: 'OÁN', targetX: 138, targetY: 92 - tilt, labelX: 124, labelY: 62, color: '#f77ea3' });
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
