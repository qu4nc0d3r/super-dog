/**
 * Episode (Vietnamese): "Mặc đại phu dạy thật, sao vẫn là kẻ thù?"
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

/** Opening: the kind teacher, with his soul-claw shadow already reaching for the student. */
function drawHook(buf, state) {
  const kit = createXianxiaKit(state);
  kit.backdrop('dong_phu');
  kit.effect('linh_khi', { x: 122, y: 176, radius: 56, count: 70, color: SOUL, core: SOUL_CORE });
  kit.person('mac_dai_phu', { x: 46, y: 212, view: 'right', pose: 'cast', expression: 'happy' });
  kit.person('han_lap', { x: 122, y: 212, view: 'left', pose: 'idle', expression: 'shock' });
  kit.vignette();
}

/** The lesson: Hàn Lập meditates and gains spirit energy while the teacher watches. */
function drawLesson(buf, state) {
  const kit = createXianxiaKit(state);
  kit.backdrop('truc_lam');
  kit.effect('linh_khi', { x: 112, y: 182, radius: 58 });
  kit.prop('ngoc_gian', { x: 74, y: 128 + Math.sin(state.t * 2.2) * 2, scale: 0.8, active: 1 });
  kit.person('han_lap', { x: 112, y: 213, pose: 'meditate', expression: 'neutral' });
  kit.person('mac_dai_phu', { x: 42, y: 213, view: 'right', pose: 'think', expression: 'happy', talking: state.isSpeaking });
  kit.vignette();
  state.ui.callout({ label: 'TRƯỜNG XUÂN CÔNG', targetX: 74, targetY: 110, labelX: 40, labelY: 82, color: '#a4f5bc' });
}

/** Why the teaching is real: the better he cultivates, the riper the body. */
function drawHarvest(buf, state) {
  const p = state.beatProgress;
  const kit = createXianxiaKit(state);
  kit.backdrop('dong_phu');
  kit.effect('dot_pha', { x: 112, y: 210, progress: clamp(p * 1.4, 0, 1), height: 130, color: '#a4f5bc', core: '#f4fff0' });
  kit.person('han_lap', { x: 112, y: 213, pose: 'meditate', expression: p < 0.5 ? 'neutral' : 'think', talking: state.isSpeaking });
  kit.person('mac_dai_phu', { x: 40, y: 213, view: 'right', pose: p < 0.5 ? 'think' : 'cast', expression: p < 0.5 ? 'happy' : 'disgust' });
  kit.vignette();
  if (p < 0.5) state.ui.callout({ label: 'LUYỆN CÓ THÀNH TỰU', targetX: 112, targetY: 128, labelX: 48, labelY: 84, color: '#a4f5bc' });
  else state.ui.callout({ label: 'ĐOẠT XÁ: CƯỚP THÂN XÁC', targetX: 112, targetY: 128, labelX: 40, labelY: 84, color: '#f77ea3' });
}

/** The attempt: a soul stream flies from the teacher and breaks on the student. */
function drawAttempt(buf, state) {
  const { t, beatProgress: p } = state;
  const kit = createXianxiaKit(state);
  const failed = state.beatIndex === 1;
  const reach = easeOutCubic(clamp((p - 0.25) / 0.45, 0, 1));
  kit.backdrop('dong_phu');
  kit.person('mac_dai_phu', { x: 40, y: 213, view: 'right', pose: failed ? 'shock' : 'cast', expression: failed ? 'shock' : 'disgust', talking: !failed && state.isSpeaking });
  kit.person('han_lap', { x: 114, y: 213, view: 'left', pose: failed ? 'cast' : 'shock', expression: failed ? 'neutral' : 'pain' });
  if (!failed) {
    // The stream leaves his hand once he has begun to speak
    for (let i = 0; i < 70; i += 1) {
      const k = i / 70;
      if (k >= reach) break;
      const wave = Math.sin(k * 11 - t * 12) * 9 * Math.sin(k * Math.PI);
      const size = 7 - Math.round(3 * Math.abs(Math.sin(k * 9 - t * 8)));
      const px = Math.round(lerp(56, 102, k));
      buf.fillCircle(px, Math.round(176 + wave), size, SOUL, 0.35);
      buf.fillRect(px, Math.round(176 + wave), 2, 2, SOUL_CORE, 0.95);
    }
  } else {
    const k = p;
    kit.effect('ho_thuan', { x: 114, y: 180, radius: 38, hit: k });
    for (const s of state.gfx.particleBurst({ seed: `${state.seed}:burst`, t: k * 1.3, originX: 78, originY: 176, count: 34, speed: 62, gravity: 12, life: 1.4, spread: Math.PI * 2, baseAngle: 0 })) {
      buf.fillRect(Math.round(s.x), Math.round(s.y), 3, 3, SOUL, s.alpha);
    }
    state.ui.callout({ label: 'ĐOẠT XÁ THẤT BẠI', targetX: 78, targetY: 160, labelX: 50, labelY: 92, color: '#ffd268' });
  }
  kit.vignette();
}

/** The hidden poison, and where the antidote is. */
function drawPoison(buf, state) {
  const { t, beatProgress: p } = state;
  const kit = createXianxiaKit(state);
  kit.backdrop('son_mon');
  kit.person('han_lap', { x: 44, y: 213, pose: 'think', expression: p < 0.5 ? 'pain' : 'think', talking: state.isSpeaking });
  // Poison haze clings to him, then thins once the antidote is named
  for (let i = 0; i < 6; i += 1) {
    state.gfx.gasCloud({ x: 22 + i * 9 + Math.sin(t * 0.9 + i * 2) * 4, y: 204 - (i % 2) * 7, radius: 11, t, phase: i, tone: { shadow: '#2c5a1c', mid: '#6bb030', highlight: '#c8f070' }, density: p < 0.5 ? 0.75 : 0.35 });
  }
  kit.prop('dan_duoc', { x: 122, y: 160 + Math.sin(t * 2.4) * 2, scale: 1.3, count: 1, grade: p < 0.5 ? 'huyet' : 'luc' });
  kit.vignette();
  state.ui.callout(p < 0.5
    ? { label: 'ĐỘC NGẦM', targetX: 122, targetY: 146, labelX: 98, labelY: 100, color: '#f77ea3' }
    : { label: 'THUỐC GIẢI: NHÀ HỌ MẶC', targetX: 122, targetY: 146, labelX: 60, labelY: 100, color: '#a4f5bc' });
}

/** Closing question: the lesson on one side, the poison on the other. */
function drawQuestion(buf, state) {
  const { t } = state;
  const kit = createXianxiaKit(state);
  const tilt = Math.sin(t * 1.8) * 6;
  kit.backdrop('bien_may');
  kit.prop('ngoc_gian', { x: 36, y: 132 + tilt, scale: 1.2, active: 1 });
  kit.prop('dan_duoc', { x: 126, y: 132 - tilt, scale: 1.2, count: 1, grade: 'huyet' });
  kit.person('mac_dai_phu', { x: 81, y: 213, pose: 'idle', expression: state.beatProgress < 0.5 ? 'happy' : 'neutral' });
  kit.vignette();
  state.ui.callout({ label: 'ƠN', targetX: 36, targetY: 116 + tilt, labelX: 26, labelY: 84, color: '#a4f5bc' });
  state.ui.callout({ label: 'OÁN', targetX: 126, targetY: 116 - tilt, labelX: 114, labelY: 84, color: '#f77ea3' });
}

export const episode = {
  scenes: [
    {
      id: 'hook',
      transitionIn: 'none',
      hudTime: { icon: 'play', label: 'PHÀM NHÂN TU TIÊN' },
      meters: [],
      dialogue: 'DẠY KHÔNG CÔNG, SAO LẠI ĐÒI TRẢ BẰNG THÂN XÁC?!',
      ttsText: 'Dạy không công, sao lại đòi trả bằng thân xác?',
      minDuration: 2.8,
      sfxCues: [{ at: 0.1, name: 'pulse' }, { at: 0.6, name: 'alert' }],
      draw: drawHook,
    },
    line('ask', 'tan_tu', 'smile', 'phuong_thi', 'DẠY KHÔNG LẤY TIỀN? CHO TA XIN MỘT SUẤT!', 'Dạy không lấy tiền? Cho ta xin một suất!'),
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
      id: 'attempt',
      transitionIn: 'hard_cut',
      beats: [
        {
          id: 'strike',
          hudTime: { icon: 'play', label: 'MẶC ĐẠI PHU' },
          meters: [],
          dialogue: 'BÁO ĐÁP SƯ ÂN ĐI! THÂN XÁC NÀY, LÃO PHU XIN NHẬN!',
          ttsText: 'Báo đáp sư ân đi! Thân xác này, lão phu xin nhận!',
          minDuration: 3,
          sfxCues: [{ at: 0.25, name: 'pulse' }],
        },
        {
          id: 'fail',
          hudTime: { icon: 'play', label: 'TÁN TU' },
          meters: [],
          dialogue: 'BẤT THÀNH! HEO... À NHẦM, ĐỒ ĐỆ THOÁT NẠN!',
          ttsText: 'Bất thành! Heo, à nhầm, đồ đệ thoát nạn!',
          minDuration: 2.8,
          sfxCues: [{ at: 0.03, name: 'crack' }],
        },
      ],
      draw: drawAttempt,
    },
    {
      id: 'poison',
      transitionIn: 'hard_cut',
      hudTime: { icon: 'play', label: 'HÀN LẬP' },
      meters: [],
      dialogue: 'LÃO CÒN HẠ ĐỘC. THUỐC GIẢI Ở TẬN NHÀ LÃO.',
      ttsText: 'Lão còn hạ độc. Thuốc giải ở tận nhà lão.',
      minDuration: 3.2,
      sfxCues: [{ at: 0.08, name: 'jab' }, { at: 0.5, name: 'ding' }],
      draw: drawPoison,
    },
    line('layers', 'tan_tu', 'think', 'phuong_thi', 'MƯU HAI LỚP! CƯỚP XÁC HỎNG, CÒN ĐỘC GIỮ CHÂN.', 'Mưu hai lớp! Cướp xác hỏng, còn độc giữ chân.'),
    line('quit', 'tan_tu', 'closed', 'phuong_thi', 'THÔI, SUẤT KIA... TA XIN TRẢ LẠI!', 'Thôi, suất kia, ta xin trả lại!', { minDuration: 2.6 }),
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
    {
      id: 'rewind-loop',
      transitionIn: 'glitch_rewind',
      hudTime: { icon: 'rewind', label: 'TUA LẠI' },
      meters: [],
      dialogue: '',
      minDuration: 1.4,
      sfxCues: [{ at: 0.1, name: 'glitch_rewind' }],
      draw: drawHook,
    },
  ],
};
