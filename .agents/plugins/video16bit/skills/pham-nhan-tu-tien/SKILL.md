---
name: pham-nhan-tu-tien
description: "Use when the user wants a video, script, episode idea or character about Phàm Nhân Tu Tiên (A Record of a Mortal's Journey to Immortality, 凡人修仙传), Hàn Lập, Tán tu, tu tiên or tiên hiệp stories, or anything for the donghua channel in the super-dog repository, including editing such an episode."
---

# `/pham-nhan-tu-tien`: Phàm Nhân Tu Tiên cho kênh donghua

Tập ngắn 9:16 **phân tích và giải thích** truyện: mỗi tập trả lời một câu hỏi "vì sao". Skill này giữ phần riêng của truyện: dàn nhân vật, giọng kể, dữ kiện, hình ảnh. Cách dựng, kiểm tra và đăng lấy từ skill `video16bit`.

**Bắt buộc đọc trước khi viết:** [`../video16bit/SKILL.md`](../video16bit/SKILL.md) (mục 0 tìm repo, mục 2 đến 6), [`references/story-bible.md`](./references/story-bible.md) (dữ kiện truyện) và [`references/thuat-ngu.md`](./references/thuat-ngu.md) (cách viết tên, thuật ngữ, xưng hô, văn phong). Khi hai skill khác nhau, skill này thắng về nội dung và hình ảnh; `AGENTS.md` của repo luôn thắng.

## Người dùng gọi gì, làm gì

| Yêu cầu | Việc cần làm |
| --- | --- |
| Có chủ đề | Viết tập mới theo các mục dưới, rồi dừng ở bước duyệt của `video16bit` mục 5 |
| Không có chủ đề, hoặc "gợi ý" | Đưa 5 câu hỏi "vì sao" chưa có trong `episodes/`, mỗi câu kèm cú mở đầu và một dòng đáp án. Chờ chọn |
| "sửa tập `<slug>`" | Sửa đúng phần được yêu cầu, giữ nguyên slug |
| Hỏi hoặc sửa cách gọi tên, thuật ngữ | Tra và sửa [`references/thuat-ngu.md`](./references/thuat-ngu.md), rồi soát các tập đã có |
| Thêm nhân vật hoặc biểu cảm | Làm theo [`references/new-portrait.md`](./references/new-portrait.md) |

Tập `pham-nhan-tu-tien` thuộc trang "Giải Mã Quanh Ta". Muốn làm lại đề tài đó cho kênh donghua thì tạo slug mới, bắt đầu bằng `pntt-`.

## Dàn nhân vật

| Nhân vật | Vai trong video | Giọng | Hình |
| --- | --- | --- | --- |
| **Tán tu** (nhân vật riêng của kênh, không có trong truyện) | Người dẫn chuyện, hỏi thay người xem | Hài và đời: ví von chuyện thường ngày, nhắc lại câu đùa ở cuối tập, hay giật mình, xưng "ta" | `kit.portrait('tan_tu')`: nón lá, áo choàng nâu, mắt xanh |
| **Hàn Lập** | Người trả lời, luôn tính đường lui | Ít lời, tỉnh khô, thực dụng, xưng "ta" | `kit.portrait('han_lap')`: áo lam nhiều lớp, viền vàng, búi tóc trâm gỗ |
| Nam Cung Uyển, Mặc đại phu, trưởng lão, đệ tử, ma tu | Vai phụ trong cảnh toàn | Giọng cổ trang, trang trọng; một câu là đủ | Chỉ có dáng người nhỏ: `kit.person(...)` |

Tán tu hỏi, Hàn Lập đáp. Hai người không đứng chung khung cận cảnh: mỗi nhịp một chân dung, đổi người thì đổi cảnh bằng `hard_cut`. `hudTime.label` ghi tên người đang nói, vì khung thoại không hiện tên. Mỗi tập chỉ có một giọng đọc (`tts.voice`), nên câu chữ phải đủ khác để nghe ra ai đang nói.

## Khung một tập (30–45 giây, 6–8 nhịp)

1. **Mở, 0–3 giây:** cảnh toàn, một nghịch lý. Không mở bằng chân dung, vì cảnh cuối tua ngược về đây.
2. **Hỏi:** Tán tu nói câu người xem đang nghĩ.
3. **Đáp:** hai hoặc ba lý do, mỗi lý do một chi tiết có thật trong truyện và một hình ảnh (đạo cụ, cảnh giới, hiệu ứng).
4. **Lật:** cái giá phải trả, hoặc điều đa số hiểu sai.
5. **Chốt:** Hàn Lập nói một câu nhớ được.
6. **Câu hỏi cho người xem**, trả lời được bằng một hai chữ, rồi `glitch_rewind`.

**Dữ kiện:** chỉ dùng điều có trong `story-bible.md` ở mức "chắc". Điều khác phải tra được ở một nguồn rồi mới viết, và ghi nguồn vào chú thích đầu `scenes.mjs`. Không tra được thì đổi câu hoặc hỏi người dùng. Lời của Hàn Lập trong video là lời diễn lại: không ghi là trích nguyên văn truyện.

**Tiết lộ trước nội dung:** mặc định dừng ở Hoàng Phong Cốc. Tập nói tới đoạn sau thì caption mở đầu bằng "Có tiết lộ nội dung truyện".

## Hình ảnh có sẵn

Xem chuyển động trong `engine/xianxia-gallery.html`; tham số nằm ở mục "Xianxia Kit" của [`art-and-audio-guide.md`](../video16bit/references/art-and-audio-guide.md).

| Hàm | Có sẵn | Dùng khi |
| --- | --- | --- |
| `kit.portrait` | `tan_tu`, `han_lap` | Nhịp có lời thoại: đối đáp, phản ứng |
| `kit.person` | `han_lap`, `nam_cung_uyen`, `mac_dai_phu`, `truong_lao`, `de_tu`, `ma_tu` | Cảnh toàn, hành động, vai phụ |
| `kit.backdrop` | `son_mon`, `dong_phu`, `truc_lam`, `phuong_thi`, `bien_may`, `bi_canh` | Môn phái, tu luyện, đêm trăng, mua bán, bay, cấm địa |
| `kit.prop` | `binh_nho`, `lo_dan`, `dan_duoc`, `phi_kiem`, `tui_tru_vat`, `phu_luc`, `linh_thach`, `ngoc_gian` | Vật chứng cho từng lý do |
| `kit.effect` | `linh_khi`, `dot_pha`, `loi_kiep`, `kiem_quang`, `ho_thuan` | Tu luyện, lên cảnh giới, giao chiến |

- Nét mặt đổi theo câu: `neutral`, `talk`, `open`, `closed`, `smile`, `shock`, `angry`, `think`. Hai nhịp liền nhau của một người dùng hai nét khác nhau.
- Chân dung che gần hết khung hình: đặt đạo cụ và chú thích ở cảnh toàn.
- Nói về cảnh giới thì dùng `realmMeter('luyen_khi', 'truc_co')`.
- **Phong cách đã chốt:** pixel 16-bit, mặt có khối sáng tối. Không đề xuất lại 3D, thủy mặc, anime mịn hay dáng cao.
- **Trang phục** gần bản donghua về màu và số lớp áo. Hoa văn, gương mặt, kiểu tóc là thiết kế riêng. Không chép khung hình, họa tiết hay logo của phim.

## `meta.json`

```json
{
  "slug": "pntt-<chu-de>",
  "title": "<câu hỏi vì sao>",
  "topic": "<one line in English>",
  "lang": "vi",
  "fps": 30,
  "channel": "donghua",
  "palette": "xianxia_jade",
  "musicMood": "cosmic_wonder",
  "tts": { "enabled": true, "voice": "Hải Đăng", "speed": 1.0, "refAudio": null },
  "shortCopy": {
    "caption": "<1–2 câu, kết bằng câu hỏi cho người xem>",
    "hashtags": ["#phamnhantutien", "#hanlap", "#tutien", "#donghua", "#16bit"]
  },
  "thumbnail": { "scene": "<cảnh có nét mặt mạnh nhất>", "at": 0.95 },
  "createdAt": "YYYY-MM-DD"
}
```

`musicMood`: `cosmic_wonder` cho tu luyện và cơ duyên, `retro_action` cho giao chiến, `tense_medical` cho âm mưu.

**Tên kênh:** Thế Giới Donghua (TikTok). Engine tự in tên này lên mọi khung hình khi `channel` là `donghua`; tên nằm ở `engine/ui/watermark.mjs`.

## `scenes.mjs` mẫu

Chạy được ngay. Giữ cấu trúc, thay nội dung và thêm nhịp cho đủ 30–45 giây.

```js
/**
 * Episode (Vietnamese): vì sao Hàn Lập giấu kín chiếc bình?
 * Story facts used: he found a bottle that ripens spirit herbs; he keeps a low profile.
 * Lines are our own retelling, not quotes. Costumes and props are original designs.
 */
import { createXianxiaKit, realmMeter } from '../../engine/gfx/xianxia/index.mjs';

/** One close-up line. The HUD label names the speaker. */
const line = (id, who, expression, backdrop, dialogue, ttsText, extra = {}) => ({
  id,
  transitionIn: 'hard_cut',
  hudTime: { icon: 'play', label: who === 'han_lap' ? 'HÀN LẬP' : 'TÁN TU' },
  meters: [],
  dialogue,
  ttsText,
  minDuration: 3,
  sfxCues: [],
  ...extra,
  draw(buf, state) {
    const kit = createXianxiaKit(state);
    kit.backdrop(backdrop);
    kit.portrait(who, { expression, talking: state.isSpeaking });
  },
});

/** Wide opening shot; the rewind at the end returns here. */
function drawBottleNight(buf, state) {
  const kit = createXianxiaKit(state);
  kit.backdrop('truc_lam');
  kit.effect('linh_khi', { x: 114, y: 150 });
  kit.person('han_lap', { x: 50, y: 212, pose: 'point', talking: state.isSpeaking });
  kit.prop('binh_nho', { x: 114, y: 150 + Math.sin(state.t * 2.4) * 2, scale: 1.4 });
  kit.vignette();
}

export const episode = {
  scenes: [
    {
      id: 'hook',
      transitionIn: 'none',
      hudTime: { icon: 'play', label: 'PHÀM NHÂN TU TIÊN' },
      meters: [],
      dialogue: 'CÓ BÁU VẬT NGHỊCH THIÊN, SAO HÀN LẬP CÂM NHƯ HẾN?',
      ttsText: 'Có báu vật nghịch thiên, sao Hàn Lập câm như hến?',
      minDuration: 3.2,
      sfxCues: [{ at: 0.1, name: 'pulse' }],
      draw: drawBottleNight,
    },
    line('ask', 'tan_tu', 'shock', 'phuong_thi', 'PHẢI TA LÀ TA KHOE KHẮP PHƯỜNG THỊ RỒI!', 'Phải ta là ta khoe khắp phường thị rồi!'),
    line('answer', 'han_lap', 'think', 'dong_phu', 'KHOE HÔM TRƯỚC, HÔM SAU MẤT MẠNG.', 'Khoe hôm trước, hôm sau mất mạng.', {
      meters: [realmMeter('luyen_khi')],
    }),
    {
      id: 'rewind-loop',
      transitionIn: 'glitch_rewind',
      hudTime: { icon: 'rewind', label: 'TUA LẠI' },
      meters: [],
      dialogue: '',
      minDuration: 1.4,
      sfxCues: [{ at: 0.1, name: 'glitch_rewind' }],
      draw: drawBottleNight,
    },
  ],
};
```

## Kiểm tra thêm trước khi đưa duyệt

Ngoài 5 điểm của `video16bit`:

- [ ] Mỗi lý do chỉ ra được dòng tương ứng trong `story-bible.md` hoặc nguồn đã ghi.
- [ ] Mọi tên và thuật ngữ viết đúng `thuat-ngu.md`; từ mới đã thêm vào sổ; thuật ngữ lần đầu có giải nghĩa. `npm test` bắt các cách viết trong cột "Tránh viết".
- [ ] Tắt tiếng vẫn hiểu ai đang nói (nhãn HUD) và câu trả lời là gì.
- [ ] Khung đầu tiên không phải chân dung; ảnh bìa có nét mặt mạnh.
- [ ] `channel` là `donghua`; dấu bản quyền hiện "THẾ GIỚI DONGHUA".
- [ ] Bản đưa duyệt nói rõ phần nào là dữ kiện truyện, phần nào là nhận định của kênh.
