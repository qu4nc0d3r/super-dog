/**
 * Episode (Vietnamese): "Giữ báu vật trong tay, vì sao Hàn Lập vẫn sống?"
 * Thesis: the bottle gave Hàn Lập a chance; caution kept him alive long enough to use it.
 *
 * Hook candidates: (1) swords closing in on a weak boy holding a treasure, chosen: danger right now, readable on
 * mute, and it is the episode's question; (2) Mặc đại phu's body-seizing strike: already opened the last episode;
 * (3) stepping into Huyết Sắc Cấm Địa: needs explaining first. The swords are a metaphor, not a scene from the story.
 *
 * Story facts used (Wikipedia zh/en, see the skill's story-bible.md): poor village family; false spirit root with
 * four elements, metal missing; the small bottle ripens spirit herbs quickly and never runs out; Mặc đại phu taught
 * him in order to take over his body; he tended the herb garden at Hoàng Phong Cốc and entered Huyết Sắc Cấm Địa
 * for Trúc Cơ Đan; he keeps a low profile and does not care about saving face.
 * Channel's own reading: the thesis, kindness as a trap, what others would do with the bottle, and the title.
 * Period and clothes: plain cloth (mon_do) up to the bottle; the sect's pale yellow (hoang_phong) for the garden and
 * the forbidden land; blue robe (tu_si) for the closing reflection.
 * One third-person narrator, so Hàn Lập and Mặc đại phu never move their lips.
 * Pure stateless seek(t): no Math.random(), no cross-frame state.
 */

import { clamp, easeOutCubic, lerp } from '../../engine/core/easing.mjs';
import { smoothClosedPath } from '../../engine/gfx/shading.mjs';
import { XIANXIA_TONES as T, createXianxiaKit } from '../../engine/gfx/xianxia/index.mjs';

const POOR = 'mon_do';
const SECT = 'hoang_phong';
const JADE = '#a4f5bc';
const GOLD = '#ffd268';
const ROSE = '#f77ea3';

/** 0..1 over the first `seconds` of the beat. */
const ease = (state, seconds) => easeOutCubic(clamp(state.beatTime / seconds, 0, 1));

/** One spoken beat; `id` is what the draw functions switch on. */
const beat = (id, dialogue, ttsText, extra = {}) => ({ id, dialogue, ttsText, minDuration: 2, meters: [], sfxCues: [], ...extra });

const scene = (id, label, draw, beats, transitionIn = 'hard_cut') => ({
  id,
  transitionIn,
  draw,
  beats: beats.map((b) => ({ hudTime: { icon: 'play', label }, ...b })),
});

/** A spirit herb standing on `y`; `grow` 0..1 takes it from sprout to flower. */
function drawHerb(state, x, y, grow, phase = 0) {
  const { gfx, palette, t } = state;
  const h = lerp(7, 34, grow);
  const sway = Math.sin(t * 1.5 + phase) * 1.6 * grow;
  const top = [x + sway, y - h];
  const opts = { outlineHex: palette.outline, roundness: 3 };
  gfx.solid([[[x - 1.2, y], [x + 1.2, y], [top[0] + 1, top[1]], [top[0] - 1, top[1]]]], T.leaf, opts);
  const leaf = (at, dir, size) => {
    const [lx, ly] = [x + sway * at, y - h * at];
    gfx.solid([smoothClosedPath([[lx, ly], [lx + dir * size * 0.6, ly - size * 0.55], [lx + dir * size * 1.25, ly - size * 0.35], [lx + dir * size * 0.7, ly + size * 0.15]], 5)], T.leaf, opts);
  };
  const size = lerp(5, 11, grow);
  leaf(0.3, -1, size);
  leaf(0.45, 1, size);
  if (grow > 0.4) leaf(0.7, -1, size * 0.8);
  const bloom = clamp((grow - 0.6) / 0.4, 0, 1);
  if (bloom > 0) {
    const r = 5.5 * bloom;
    const petals = Array.from({ length: 10 }, (_, i) => {
      const a = (i / 10) * Math.PI * 2;
      const k = i % 2 ? r * 0.55 : r;
      return [top[0] + Math.cos(a) * k, top[1] + Math.sin(a) * k];
    });
    gfx.solid([petals], T.lilac, opts);
    gfx.solid([[[top[0] - 1, top[1] - 1], [top[0] + 1, top[1] - 1], [top[0] + 1, top[1] + 1], [top[0] - 1, top[1] + 1]]], T.gold);
  }
}

/** Cold open: a weak boy, a glowing treasure, and blades already closing in from every side. */
function drawHunted(buf, state) {
  const { t, sceneTime, beatId } = state;
  const kit = createXianxiaKit(state);
  // The closing rewind reuses this scene and must land on frame 0, so there the blades stay at their start
  const close = beatId === 'treasure' || beatId === 'why' ? easeOutCubic(clamp(sceneTime / 5, 0, 1)) : 0;
  kit.backdrop('truc_lam');
  kit.vignette();
  const cx = 80;
  const cy = 138;
  for (const [i, deg] of [-158, -122, -58, -22].entries()) {
    const a = (deg * Math.PI) / 180;
    const d = lerp(76, 64, close) + Math.sin(t * 5 + i * 2) * 1.2;
    kit.prop('phi_kiem', { x: cx + Math.cos(a) * d, y: cy + Math.sin(a) * d * 0.95, angle: a + Math.PI, scale: 0.62 });
  }
  kit.figure('han_lap', { outfit: POOR, x: cx, pose: 'recoil', expression: 'shock', glow: { color: JADE, strength: 0.25 } });
  kit.prop('binh_nho', { x: 126, y: 172 + Math.sin(t * 2) * 1.5, scale: 1.05 });
}

/** The usual answer, and what is wrong with it. */
function drawAnswer(buf, state) {
  const kit = createXianxiaKit(state);
  const doubt = state.beatId === 'doubt';
  kit.backdrop(doubt ? 'bi_canh' : 'truc_lam');
  kit.vignette();
  kit.prop('binh_nho', { x: 134, y: 142 + Math.sin(state.t * 2) * 2, scale: 1.25 });
  kit.portrait('han_lap', { outfit: POOR, x: 64, expression: doubt ? 'think' : 'neutral', glow: { color: doubt ? ROSE : JADE, strength: 0.3 } });
  if (doubt) state.ui.callout({ label: 'ÁN TỬ', targetX: 134, targetY: 116, labelX: 112, labelY: 62, color: ROSE });
}

/** Nobody behind him, and four dim stones where one bright one should be. */
function drawPoor(buf, state) {
  const { t, beatId } = state;
  const kit = createXianxiaKit(state);
  kit.backdrop('truc_lam');
  kit.vignette();
  const root = beatId === 'root';
  if (root) {
    ['moc', 'thuy', 'hoa', 'tho'].forEach((kind, i) => {
      kit.prop('linh_thach', { kind, x: 96 + (i % 2) * 34, y: 118 + Math.floor(i / 2) * 44 + Math.sin(t * 1.8 + i) * 2, scale: 0.72 });
    });
    state.ui.callout({ label: 'BỐN HỆ, THIẾU HỆ KIM', targetX: 113, targetY: 100, labelX: 88, labelY: 68, color: GOLD });
  }
  kit.figure('han_lap', { outfit: POOR, x: root ? 46 : 80, expression: beatId === 'alone' ? 'closed' : 'neutral', eyes: root ? 'think' : undefined });
}

/** The kind teacher; on the last line his hand turns on the student. */
function drawTeacher(buf, state) {
  const { t, beatId } = state;
  const kit = createXianxiaKit(state);
  const seize = beatId === 'seize';
  kit.backdrop(seize ? 'dong_phu' : 'son_mon');
  if (!seize) kit.effect('linh_khi', { x: 118, y: 140, radius: 48 });
  kit.vignette();
  if (seize) {
    const reach = lerp(0.35, 1, ease(state, 1.1));
    kit.figure('han_lap', { outfit: POOR, x: 121, flip: true, pose: 'recoil', expression: 'shock', glow: { color: '#c46bff', strength: 0.5 * reach } });
    kit.figure('mac_dai_phu', { x: 46, pose: 'strike', eyes: 'angry', mouth: 'neutral', glow: { color: '#c46bff', strength: 0.25 } });
    kit.soulStream({ x: 88, y: 116, x2: 116, y2: 116, reach });
    return;
  }
  kit.figure('mac_dai_phu', { x: 42, expression: 'smile' });
  kit.figure('han_lap', { outfit: POOR, x: 118, flip: true, eyes: beatId === 'taught' ? 'closed' : 'neutral', glow: { color: JADE, strength: 0.25 } });
  if (beatId === 'taught') kit.prop('ngoc_gian', { x: 80, y: 100 + Math.sin(t * 2) * 2, scale: 0.8, active: 1 });
}

function drawTrap(buf, state) {
  const kit = createXianxiaKit(state);
  kit.backdrop('bi_canh');
  kit.vignette();
  kit.portrait('han_lap', { outfit: POOR, eyes: state.beatProgress < 0.55 ? 'closed' : 'think', mouth: 'neutral' });
}

/** Herbs ripen under the bottle; when he chooses silence the bottle goes dark. */
function drawBottle(buf, state) {
  const { t, beatId } = state;
  const kit = createXianxiaKit(state);
  const grow = beatId === 'ripen' ? clamp(state.beatProgress * 1.3, 0, 1) : 1;
  const hide = beatId === 'silent' ? ease(state, 1.3) : 0;
  kit.backdrop('dong_phu');
  if (beatId !== 'silent') kit.effect('linh_khi', { x: 114, y: 160, radius: 46 });
  [92, 114, 136].forEach((x, i) => drawHerb(state, x, 212 + (i % 2) * 3, clamp(grow * 1.25 - i * 0.12, 0, 1), i * 2));
  kit.vignette();
  if (hide < 1) kit.prop('binh_nho', { x: lerp(114, 60, hide), y: lerp(128, 158, hide) + Math.sin(t * 2) * 2, scale: lerp(1.2, 0.5, hide), opacity: 1 - hide });
  kit.figure('han_lap', { outfit: POOR, x: 46, expression: beatId === 'silent' ? 'closed' : 'neutral', eyes: beatId === 'fame' ? 'think' : undefined, glow: { color: JADE, strength: 0.3 * (1 - hide) } });
}

/** The herb garden: rows of plants, one quiet disciple. */
function drawGarden(buf, state) {
  const kit = createXianxiaKit(state);
  kit.backdrop('son_mon');
  for (const [i, x] of [16, 36, 122, 143].entries()) drawHerb(state, x, 196 - (i % 2) * 4, 0.85, i);
  kit.vignette();
  kit.figure('han_lap', { outfit: SECT, x: 80, eyes: state.beatId === 'quiet' ? 'closed' : 'neutral', mouth: 'neutral' });
  for (const [i, x] of [22, 46, 114, 138].entries()) drawHerb(state, x, 216, 1, i + 4);
}

/** Caution is not cowardice: he walks into the forbidden land. */
function drawForbidden(buf, state) {
  const { t, beatId, beatProgress: p } = state;
  const kit = createXianxiaKit(state);
  kit.backdrop('bi_canh');
  if (beatId === 'brave') {
    kit.effect('kiem_quang', { x: 104, y: 140, radius: 48, progress: lerp(0.15, 0.85, p) });
  } else if (beatId === 'enter') {
    kit.prop('dan_duoc', { x: 124, y: 122 + Math.sin(t * 2) * 2, scale: 1.3, count: 1, grade: 'kim' });
    state.ui.callout({ label: 'ĐAN GIÚP LÊN TRÚC CƠ', targetX: 124, targetY: 104, labelX: 88, labelY: 68, color: GOLD });
  } else {
    drawHerb(state, 126, 206, 1);
    for (const [i, dy] of [0, 26].entries()) kit.prop('phi_kiem', { x: 128 - 6 * Math.sin(t * 3 + i), y: 112 + dy, angle: Math.PI + 0.12 * (i ? 1 : -1), scale: 0.6 });
  }
  kit.vignette();
  kit.figure('han_lap', { outfit: SECT, x: beatId === 'price' ? 44 : 52, pose: beatId === 'brave' ? 'strike' : beatId === 'price' ? 'recoil' : 'stand', eyes: beatId === 'enter' ? 'think' : 'angry', mouth: 'neutral', glow: { color: ROSE, strength: 0.18 } });
}

function drawStakes(buf, state) {
  const kit = createXianxiaKit(state);
  kit.backdrop('bien_may');
  kit.vignette();
  kit.portrait('han_lap', { outfit: SECT, expression: state.beatId === 'path' ? 'neutral' : 'think' });
}

/** The thesis: the bottle on one side, a barrier around the man on the other. */
function drawThesis(buf, state) {
  const { t, beatId } = state;
  const kit = createXianxiaKit(state);
  const care = beatId === 'care';
  kit.backdrop('dong_phu');
  if (care) kit.effect('ho_thuan', { x: 54, y: 142, radius: lerp(20, 58, ease(state, 1)), color: '#6fd8b0', core: '#eafff4' });
  else kit.effect('linh_khi', { x: 126, y: 146, radius: 44 });
  kit.vignette();
  kit.prop('binh_nho', { x: 134, y: 150 + Math.sin(t * 2) * 2, scale: care ? 0.9 : 1.35 });
  kit.figure('han_lap', { outfit: 'tu_si', x: 54, eyes: care ? 'closed' : 'neutral', mouth: 'neutral', glow: { color: JADE, strength: 0.25 } });
  state.ui.callout(care
    ? { label: 'CẨN TRỌNG', targetX: 72, targetY: 92, labelX: 96, labelY: 72, color: JADE }
    : { label: 'CƠ HỘI', targetX: 134, targetY: 122, labelX: 108, labelY: 72, color: GOLD });
}

/** The title: an ordinary man above the clouds. */
function drawMortal(buf, state) {
  const { beatId } = state;
  const kit = createXianxiaKit(state);
  const ordinary = beatId === 'ordinary';
  kit.backdrop('bien_may');
  if (beatId === 'genius') kit.effect('dot_pha', { x: 80, y: 214, progress: clamp(1 - state.beatProgress, 0.05, 1), height: 170, color: GOLD, core: '#fffbe0' });
  kit.vignette();
  kit.figure('han_lap', { x: ordinary ? 60 : 80, outfit: ordinary ? POOR : 'tu_si', expression: beatId === 'title' ? 'closed' : 'neutral' });
  if (ordinary) state.ui.callout({ label: 'PHÀM NHÂN: NGƯỜI THƯỜNG', targetX: 78, targetY: 90, labelX: 84, labelY: 70, color: JADE });
}

function drawQuestion(buf, state) {
  const { t, beatId } = state;
  const kit = createXianxiaKit(state);
  kit.backdrop('truc_lam');
  kit.vignette();
  kit.portrait('tan_tu', { x: beatId === 'follow' ? 81.5 : 64, expression: beatId === 'keep' ? 'think' : 'neutral', talking: state.isSpeaking });
  if (beatId !== 'follow') kit.prop('binh_nho', { x: 135, y: 140 + Math.sin(t * 2) * 2, scale: 1.15 });
}

export const episode = {
  scenes: [
    scene('hook', 'PHÀM NHÂN TU TIÊN', drawHunted, [
      beat('treasure', 'MỘT KẺ TƯ CHẤT KÉM CỎI, GIỮ TRONG TAY BÁU VẬT MÀ AI CŨNG MUỐN CƯỚP.', 'Một kẻ tư chất kém cỏi, giữ trong tay báu vật mà ai cũng muốn cướp.', { sfxCues: [{ at: 0.02, name: 'pulse' }] }),
      beat('why', 'VÌ SAO HẮN VẪN SỐNG?', 'Vì sao hắn vẫn sống?'),
    ], 'none'),
    scene('answer', 'CHIẾC BÌNH NHỎ', drawAnswer, [
      beat('bottle', 'NGƯỜI TA THƯỜNG ĐÁP: VÌ HÀN LẬP CÓ CHIẾC BÌNH NHỎ.', 'Người ta thường đáp: vì Hàn Lập có chiếc bình nhỏ.'),
      beat('doubt', 'NHƯNG BÁU VẬT NHƯ THẾ, RƠI VÀO TAY KẺ YẾU, THƯỜNG LÀ ÁN TỬ.', 'Nhưng một báu vật như thế, rơi vào tay kẻ yếu, thường là án tử.', { sfxCues: [{ at: 0.02, name: 'pulse' }] }),
    ]),
    scene('origin', 'XUẤT THÂN', drawPoor, [
      beat('village', 'HÀN LẬP SINH RA TRONG MỘT GIA ĐÌNH NGHÈO Ở THÔN QUÊ.', 'Hàn Lập sinh ra trong một gia đình nghèo ở thôn quê.'),
      beat('root', 'HẮN MANG NGỤY LINH CĂN, TU LUYỆN CHẬM HƠN NGƯỜI KHÁC RẤT NHIỀU.', 'Hắn mang ngụy linh căn, tu luyện chậm hơn người khác rất nhiều.', { sfxCues: [{ at: 0.05, name: 'ding' }] }),
      beat('alone', 'KHÔNG GIA THẾ, KHÔNG CHỖ DỰA.', 'Không gia thế, không chỗ dựa.'),
    ]),
    scene('teacher', 'NGƯỜI THẦY', drawTeacher, [
      beat('lesson', 'BÀI HỌC ĐẦU TIÊN ĐẾN TỪ CHÍNH NGƯỜI THẦY CỦA HẮN.', 'Bài học đầu tiên đến từ chính người thầy của hắn.'),
      beat('taught', 'MẶC ĐẠI PHU NHẬN HẮN LÀM ĐỒ ĐỆ, DẠY HẮN CÔNG PHÁP.', 'Mặc đại phu nhận hắn làm đồ đệ, dạy hắn công pháp.', { sfxCues: [{ at: 0.1, name: 'spark' }] }),
      beat('seize', 'CHỈ ĐỂ MỘT NGÀY CƯỚP LẤY THÂN XÁC HẮN.', 'Chỉ để một ngày cướp lấy thân xác hắn.', { sfxCues: [{ at: 0.02, name: 'alert' }] }),
    ]),
    scene('trap', 'BÀI HỌC', drawTrap, [
      beat('kindness', 'TRÊN CON ĐƯỜNG TU TIÊN, LÒNG TỐT CŨNG CÓ THỂ LÀ MỘT CÁI BẪY.', 'Trên con đường tu tiên, lòng tốt cũng có thể là một cái bẫy.'),
    ]),
    scene('silence', 'BÍ MẬT', drawBottle, [
      beat('ripen', 'CHIẾC BÌNH THÚC LINH DƯỢC CHÍN NHANH, DÙNG MÃI KHÔNG HẾT.', 'Chiếc bình thúc linh dược chín nhanh, dùng mãi không hết.', { sfxCues: [{ at: 0.1, name: 'spark' }] }),
      beat('fame', 'NGƯỜI KHÁC CÓ LẼ SẼ KHOE, SẼ ĐỔI LẤY DANH VỌNG.', 'Người khác có lẽ sẽ khoe, sẽ đổi lấy danh vọng.'),
      beat('silent', 'HÀN LẬP CHỌN IM LẶNG.', 'Hàn Lập chọn im lặng.', { minDuration: 2.8 }),
    ]),
    scene('garden', 'HOÀNG PHONG CỐC', drawGarden, [
      beat('tend', 'VÀO HOÀNG PHONG CỐC, HẮN LẶNG LẼ TRÔNG COI MỘT VƯỜN THUỐC.', 'Vào Hoàng Phong Cốc, hắn lặng lẽ trông coi một vườn thuốc.'),
      beat('quiet', 'KHÔNG TRANH LỜI, KHÔNG TRANH DANH.', 'Không tranh lời, không tranh danh.'),
    ]),
    scene('forbidden', 'HUYẾT SẮC CẤM ĐỊA', drawForbidden, [
      beat('brave', 'NHƯNG CẨN TRỌNG KHÔNG PHẢI LÀ HÈN NHÁT.', 'Nhưng cẩn trọng không phải là hèn nhát.', { sfxCues: [{ at: 0.02, name: 'zoom_whoosh' }] }),
      beat('enter', 'KHI CẦN TRÚC CƠ ĐAN, HẮN VẪN BƯỚC VÀO HUYẾT SẮC CẤM ĐỊA,', 'Khi cần Trúc Cơ Đan, hắn vẫn bước vào Huyết Sắc Cấm Địa.'),
      beat('price', 'NƠI NGƯỜI TA ĐỔI MẠNG LẤY LINH DƯỢC.', 'Nơi người ta đổi mạng lấy linh dược.', { sfxCues: [{ at: 0.02, name: 'pulse' }] }),
    ]),
    scene('stakes', 'HÀN LẬP', drawStakes, [
      beat('path', 'HẮN DÁM LIỀU VÌ CON ĐƯỜNG CỦA MÌNH.', 'Hắn dám liều vì con đường của mình.'),
      beat('face', 'HẮN CHỈ KHÔNG LIỀU VÌ SĨ DIỆN.', 'Hắn chỉ không liều vì sĩ diện.'),
    ]),
    scene('thesis', 'LỜI ĐÁP', drawThesis, [
      beat('chance', 'CHIẾC BÌNH CHO HÀN LẬP CƠ HỘI.', 'Chiếc bình cho Hàn Lập cơ hội.', { sfxCues: [{ at: 0.05, name: 'ding' }] }),
      beat('care', 'SỰ CẨN TRỌNG GIỮ HẮN SỐNG ĐỦ LÂU ĐỂ DÙNG CƠ HỘI ẤY.', 'Sự cẩn trọng giữ hắn sống đủ lâu để dùng cơ hội ấy.', { sfxCues: [{ at: 0.05, name: 'spark' }] }),
    ]),
    scene('mortal', 'PHÀM NHÂN', drawMortal, [
      beat('title', 'CÓ LẼ VÌ THẾ, TRUYỆN MANG TÊN PHÀM NHÂN TU TIÊN.', 'Có lẽ vì thế, truyện mang tên Phàm Nhân Tu Tiên.'),
      beat('genius', 'KHÔNG PHẢI CHUYỆN CỦA MỘT THIÊN TÀI,', 'Không phải chuyện của một thiên tài.'),
      beat('ordinary', 'MÀ LÀ CHUYỆN CỦA MỘT NGƯỜI BÌNH THƯỜNG, HỌC CÁCH SỐNG SÓT.', 'Mà là chuyện của một người bình thường, học cách sống sót.'),
    ]),
    scene('question', 'CÒN BẠN?', drawQuestion, [
      beat('keep', 'NẾU LÀ BẠN, BẠN SẼ GIỮ KÍN CHIẾC BÌNH ẤY,', 'Nếu là bạn, bạn sẽ giữ kín chiếc bình ấy,'),
      beat('tell', 'HAY KỂ CHO MỘT NGƯỜI MÀ BẠN TIN?', 'hay kể cho một người mà bạn tin?', { minDuration: 2.8 }),
      beat('follow', 'THEO DÕI KÊNH TIKTOK THẾ GIỚI DONGHUA, ĐỂ CÙNG SUY NGẪM Ở NHỮNG TẬP SAU.', 'Theo dõi kênh tích tóc Thế Giới Đông Hoa, để cùng suy ngẫm ở những tập sau.', { hudTime: { icon: 'play', label: 'THẾ GIỚI DONGHUA' } }),
    ]),
    {
      id: 'rewind-loop',
      transitionIn: 'glitch_rewind',
      hudTime: { icon: 'rewind', label: 'TUA LẠI' },
      meters: [],
      dialogue: '',
      minDuration: 1.4,
      sfxCues: [{ at: 0.1, name: 'glitch_rewind' }],
      draw: drawHunted,
    },
  ],
};
