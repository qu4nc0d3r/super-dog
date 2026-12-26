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
| Có chủ đề | Viết tập mới theo các mục dưới, bỏ qua bước duyệt của `video16bit` mục 5, làm tới video hoàn chỉnh rồi gửi video cho người dùng. Chỉ đăng TikTok khi người dùng bảo |
| Không có chủ đề, hoặc "gợi ý" | Đưa 5 câu hỏi "vì sao" chưa có trong `episodes/`, mỗi câu kèm khoảnh khắc kịch tính nhất làm cú mở đầu và một dòng đáp án. Chờ chọn |
| "sửa tập `<slug>`" | Sửa đúng phần được yêu cầu, giữ nguyên slug |
| Hỏi hoặc sửa cách gọi tên, thuật ngữ | Tra và sửa [`references/thuat-ngu.md`](./references/thuat-ngu.md), rồi soát các tập đã có |
| Kịch bản có nhân vật mới | Có sẵn trong dàn nhân vật thì dùng lại; chưa có thì tự tả, tự vẽ và lưu lại, không hỏi duyệt: [`references/new-portrait.md`](./references/new-portrait.md) |

Tập `pham-nhan-tu-tien` thuộc trang "Giải Mã Quanh Ta". Muốn làm lại đề tài đó cho kênh donghua thì tạo slug mới, bắt đầu bằng `pntt-`.

## Dàn nhân vật

| Nhân vật | Vai trong video | Giọng | Hình |
| --- | --- | --- | --- |
| **Tán tu** (nhân vật riêng của kênh, không có trong truyện) | Người dẫn chuyện, hỏi thay người xem | Trầm, từng trải, xưng "ta" | `kit.portrait('tan_tu')`: nón lá, áo choàng nâu, mắt xanh |
| **Hàn Lập** | Người trả lời, luôn tính đường lui | Ít lời, tỉnh khô, thực dụng, xưng "ta" | `kit.portrait('han_lap')`: áo lam nhiều lớp, viền vàng, búi tóc trâm gỗ |
| **Mặc đại phu** | Sư phụ, kẻ mưu đoạt xá | Trang trọng, đậm Hán Việt, xưng "lão phu" | `kit.portrait('mac_dai_phu')`: tóc búi bạc, râu dê, áo than chì, cổ đỏ thẫm, viền đồng |
| Nam Cung Uyển, trưởng lão, đệ tử, ma tu | Vai phụ | Giọng cổ trang, trang trọng; một câu là đủ | `kit.sprite` với `nam_cung_uyen`, `truong_lao`, `de_tu`, `ma_tu`. Chưa có chân dung |
| Người khác trong kịch bản | Tùy truyện | Hợp thân phận | Tìm trong dàn nhân vật trước; chưa có thì thêm vào `sprites/cast.mjs`, để tập sau dùng lại đúng người đó |

**Một nét vẽ cho cả tập:** cảnh hành động, kể chuyện vẽ **cả người** bằng `kit.sprite` (nhân vật game nhỏ, mặt chỉ có mắt và mày, kiểu đã duyệt ngày 26/12/2026); cảnh đối thoại vẽ **nửa người** bằng `kit.portrait`. Người đã xuất hiện ở tập trước phải giữ nguyên hình; người chưa có thì tả, vẽ và lưu ngay theo [new-portrait.md](references/new-portrait.md). Bối cảnh, đạo cụ, hiệu ứng mới cũng vậy: thêm vào `engine/gfx/xianxia/` với id riêng, không sửa cái cũ, không hỏi duyệt. Không trộn `kit.sprite` với `kit.figure` trong một tập. Không dùng `kit.person` hay `kit.flying` (người nhỏ đầu to), vì đặt cạnh chân dung sẽ lệch hẳn phong cách. `npm test` kiểm tra điều này.

**Trang phục theo giai đoạn và hoàn cảnh:** xác định cảnh diễn ra lúc nào, người đó đang giàu hay nghèo, học trò hay tu sĩ, rồi mới chọn `outfit`. Ghi lựa chọn vào dòng `Period and clothes:` ở đầu `scenes.mjs`. Trong một giai đoạn, mọi cảnh (cả người lẫn nửa người) mặc cùng một bộ; nhảy giai đoạn thì đổi bộ.

| `outfit` của Hàn Lập | Giai đoạn | Trông thế nào |
| --- | --- | --- |
| `mon_do` | Thất Huyền Môn, học trò Mặc đại phu, nhặt được bình | Áo vải nâu, lót xám, không thêu, không viền vàng |
| `hoang_phong` | Đệ tử Hoàng Phong Cốc, trông vườn thuốc, cấm địa | Áo vàng nhạt, lót vàng đất, đai sẫm |
| `tu_si` (mặc định) | Về sau, đã là tu sĩ có vị thế; hoặc tập nói chung không gắn giai đoạn | Áo lam, lót xanh ngọc, viền vàng |

Mặc đại phu chỉ có một bộ (áo than chì, cổ đỏ; không truyền `outfit`, riêng `kit.figure` gọi là `thay_thuoc`), hợp thân phận thầy thuốc bề trên. Tán tu luôn mặc đồ lãng khách. Giai đoạn hoặc cảnh ngộ chưa có bộ phù hợp (bị thương, cải trang, dự lễ) thì thêm một bảng màu vào `outfits` theo [new-portrait.md](references/new-portrait.md), đừng mặc tạm bộ sai.

Tán tu hỏi, Hàn Lập đáp: mỗi nhịp một chân dung, đổi người thì đổi cảnh bằng `hard_cut`. `hudTime.label` ghi tên người đang nói, vì khung thoại không hiện tên. Mỗi tập chỉ có một giọng đọc (`tts.voice`), nên câu chữ phải đủ khác để nghe ra ai đang nói.

## Giọng kênh: nghiêm túc, trầm lắng

Mặc định cho mọi tập mới. Giọng đọc là giọng clone riêng của kênh (`refAudio` trong mục `meta.json`); cách lưu mẫu giọng nằm ở `audio/voices/README.md`. Mục này thắng mọi chỗ khác trong skill và sổ thuật ngữ còn nói tới giọng hài.

- **Một người kể, ngôi thứ ba.** Kể chậm, điềm tĩnh, như đang ngẫm lại chuyện cũ. Không đùa, không tiếng lóng, không ví von hài, không dấu chấm than. Tán tu nếu xuất hiện cũng nói trầm.
- **Một luận điểm cho cả tập**, viết ra thành một câu trước khi viết lời. Mỗi đoạn thêm một chi tiết có thật trong truyện, rồi nói chi tiết đó có ý nghĩa gì. Bỏ câu nào đứng một mình nghe cũng đúng với mọi truyện tu tiên.
- **Độ dài 1–2 phút**, khoảng 250–330 tiếng. Chia khoảng 12 đoạn, để một nhịp lặng ngắn giữa các đoạn.
- **Kết bằng một câu hỏi đáng suy nghĩ**, rồi mời theo dõi bằng giọng nhẹ: "để cùng suy ngẫm ở những tập sau".

## Khung một tập (60–120 giây, 10–16 nhịp)

1. **Mở, 0–3 giây:** khoảnh khắc kịch tính nhất của tập, kéo lên đầu (xem "Chọn cú mở đầu"). Dựng bằng hai chân dung đối mặt cộng hiệu ứng, hoặc chân dung với đạo cụ; không mở bằng một người đứng nói. Cảnh cuối tua ngược về đây.
2. **Hỏi:** Tán tu nói câu người xem đang nghĩ.
3. **Đáp:** hai hoặc ba lý do, mỗi lý do một chi tiết có thật trong truyện và một hình ảnh (đạo cụ, cảnh giới, hiệu ứng).
4. **Lật:** cái giá phải trả, hoặc điều đa số hiểu sai.
5. **Chốt:** Hàn Lập nói một câu nhớ được.
6. **Câu hỏi cho người xem**, trả lời được bằng một hai chữ.
7. **Mời theo dõi:** câu thoại cuối cùng của tập, Tán tu nói, rồi `glitch_rewind`.

### Chọn cú mở đầu

Viết phần thân trước, chọn cú mở đầu sau cùng:

1. **Liệt kê ba khoảnh khắc ứng viên** trong phần thân: lúc ra tay, lúc lộ bí mật, lúc phải trả giá.
2. **Chấm từng khoảnh khắc**, mỗi câu "có" được một điểm:
   - Có người sắp mất mạng, mất thân xác hoặc mất báu vật ngay lúc này?
   - Người chưa đọc truyện, tắt tiếng, nhìn 2 giây vẫn hiểu là nguy?
   - Xem xong bật ra câu "rồi sao nữa?" hoặc "vì sao?"
   - Khoảnh khắc đó dính thẳng tới câu hỏi của tập?
3. **Lấy khoảnh khắc điểm cao nhất.** Bằng điểm thì lấy cái có hành động nhìn thấy được.
4. **Cắt ở đỉnh, trước kết quả.** Khung hình đầu tiên đã đang diễn ra: đòn đã tung, mặt đã hoảng. Kết quả để dành tới giữa tập.
5. **Một câu thoại, tối đa 12 âm tiết,** là lời của người trong cuộc ở đúng lúc đó, không phải lời giới thiệu.
6. **Phần thân không chiếu lại y nguyên.** Khi câu chuyện quay về khoảnh khắc này, vào thẳng kết quả.

| Tập Mặc đại phu: ứng viên | Điểm | Quyết định |
| --- | --- | --- |
| Lão tung đòn đoạt xá: "Đồ đệ ngoan! Thân xác này, lão phu xin nhận!" | 4 | Chọn: cắt lúc luồng hồn chạm vào Hàn Lập, chưa cho biết ai sống |
| Hàn Lập phát hiện mình trúng độc | 3 | Để ở phần lật: cần giải thích mới hiểu |
| Câu hỏi "Dạy không công, sao đòi trả bằng thân xác?" | 2 | Chuyển vào thân: gợi tò mò nhưng không có hành động |

Cú mở đầu phải có thật trong tập và đúng với truyện. Ghi ba ứng viên và lý do chọn vào chú thích đầu `scenes.mjs`, để sau này xem lại được.

### Câu mời theo dõi

Mỗi tập có một nhịp như sau, đặt ngay trước cảnh tua lại:

- `dialogue` có đủ **TIKTOK** và **THẾ GIỚI DONGHUA**. Mẫu: "THEO DÕI KÊNH TIKTOK THẾ GIỚI DONGHUA, ĐỂ CÙNG SUY NGẪM Ở TẬP SAU." Vế sau nên đổi theo chủ đề của tập.
- `ttsText` viết theo cách đọc: "Theo dõi kênh tích tóc Thế Giới Đông Hoa, kẻo lỡ tập sau!"
- Đây là nhịp duy nhất được dùng từ hiện đại. Chỉ mời theo dõi, không hứa ngày ra tập hay quà tặng.

**Dữ kiện:** chỉ dùng điều có trong `story-bible.md` ở mức "chắc". Điều khác phải tra được ở một nguồn rồi mới viết, và ghi nguồn vào chú thích đầu `scenes.mjs`. Không tra được thì đổi câu hoặc hỏi người dùng. Lời của Hàn Lập trong video là lời diễn lại: không ghi là trích nguyên văn truyện.

**Tiết lộ trước nội dung:** mặc định dừng ở Hoàng Phong Cốc. Tập nói tới đoạn sau thì caption mở đầu bằng "Có tiết lộ nội dung truyện".

## Hình ảnh có sẵn

Xem chuyển động trong `engine/xianxia-gallery.html`; tham số nằm ở mục "Xianxia Kit" của [`art-and-audio-guide.md`](../video16bit/references/art-and-audio-guide.md).

| Hàm | Có sẵn | Dùng khi |
| --- | --- | --- |
| `kit.portrait` | `tan_tu`, `han_lap`, `mac_dai_phu` | Cảnh đối thoại: nửa người, nhìn rõ nét mặt |
| `kit.sprite` | `han_lap`, `tan_tu`, `mac_dai_phu`, `le_phi_vu`, `nam_cung_uyen`, `truong_lao`, `de_tu`, `ma_tu`, `duoc_dong`, `kiem_khach`, `nu_kiem_khach`, `dao_khach`, `vo_tang`, `ao_choang` | Cảnh hành động: cả người, nhỏ, kiểu game. Dùng trước tiên |
| `kit.figure` | `han_lap`, `mac_dai_phu` | Cả người cao lớn, kiểu cũ: chỉ dùng cho tập đã làm trước đây |
| `kit.person` | `han_lap`, `nam_cung_uyen`, `mac_dai_phu`, `truong_lao`, `de_tu`, `ma_tu` | Không dùng cho kênh này (chỉ dùng cho tập cũ của trang khác) |
| `kit.backdrop` | `son_mon`, `dong_phu`, `truc_lam`, `phuong_thi`, `bien_may`, `bi_canh`, `san_tong_mon` | Môn phái, tu luyện, đêm trăng, mua bán, bay, cấm địa, sân tông môn ban ngày |
| `kit.prop` | `binh_nho`, `lo_dan`, `dan_duoc`, `phi_kiem`, `tui_tru_vat`, `phu_luc`, `linh_thach`, `ngoc_gian`, `nguyen_than` (hồn không xác, dùng cho Dư Tử Đồng), `bat_thuoc`, `la_thu` | Vật chứng cho từng lý do |
| `kit.effect` | `linh_khi`, `dot_pha`, `loi_kiep`, `kiem_quang`, `ho_thuan` | Tu luyện, lên cảnh giới, giao chiến |

- Nét mặt đổi theo câu: `neutral`, `talk`, `open`, `closed`, `smile`, `shock`, `angry`, `think`. Hai nhịp liền nhau của một người dùng hai nét khác nhau.
- **Trang phục của `kit.sprite`:** chỉ `han_lap` có nhiều bộ; người khác không truyền `outfit`.
- **Dáng của `kit.sprite`:** `'stand'`, `'walk'` (đổi `x` theo thời gian để đi), `'charge'` (vận công), `'strike'` (ra chiêu), `'recoil'` (trúng đòn), `'talk'` (đứng nói). `charge`, `strike`, `recoil` chạy theo `progress` 0..1; `flash` 0..1 làm người trắng lóa lúc trúng đòn. Chân ở `y: 211`; hai người đứng `x` khoảng 45 và 118, người bên phải thêm `flip: true`. Đạo cụ đặt cạnh hình nhỏ thì dùng `scale` 0.4 đến 0.6.
- **Đối đầu hai người bằng `kit.figure`:** `kit.figure('mac_dai_phu', { x: 44 })` và `kit.figure('han_lap', { x: 118, flip: true })`. `flip` quay mặt sang trái; người vẽ sau đứng phía trước.
- **Dáng của `kit.figure`:** `'stand'`, `'strike'` (vươn tay ra chiêu) và `'recoil'` (lùi lại đỡ), cả hai người đều có đủ. Mọi dáng cùng chiều cao, cùng tâm, cùng vạch đất nên đổi dáng không bị lệch. Người ra chiêu đặt `x` khoảng 46 hoặc 119, người đỡ đặt `x` khoảng 40 hoặc 121. Nhấc bổng một người: giảm `y`, giữ `ground: 213` để bóng ở lại mặt đất. Tập mới dùng `kit.sprite`.
- **Chất game:** mỗi cảnh hành động có một thanh trong `meters` chạy theo diễn biến, ví dụ `{ label: 'HỒN HÀN LẬP', from: 1, to: 0.2, color: '#c46bff' }`. Tên thanh tối đa khoảng 16 ký tự; chú thích đặt từ `labelX: 88` trở đi để không đè lên thanh.
- **Ánh sáng lên người:** `glow: { color, strength }` hắt màu của chiêu thức, độc, linh khí lên mặt và áo.
- **Cướp hồn, đoạt xá:** `kit.soulStream({ x, y, x2, y2, reach })` vẽ đè lên người; thêm `shatter` 0..1 khi bị phá. Nối từ bàn tay người ra đòn tới cổ người kia, đừng che mắt.
- **Người và đạo cụ:** dời chân dung sang `x: 62`, đặt đạo cụ và chú thích ở `x` 130 trở lên. Chân dung cao tới khoảng `y` 80, chú thích đặt trên đó.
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
  "tts": { "enabled": true, "voice": "Giọng kênh Donghua", "speed": 0.94, "refAudio": "audio/voices/private/donghua.ogg" },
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

Chạy được ngay. Giữ cấu trúc, thay nội dung và thêm nhịp cho đủ 60–120 giây.

```js
/**
 * Episode (Vietnamese): vì sao Hàn Lập giấu kín chiếc bình?
 * Hook candidates: (1) someone nearly sees the bottle, chosen: danger right now, readable on mute;
 * (2) the herbs ripen overnight; (3) Tán tu brags at the market.
 * Period and clothes: Thất Huyền Môn, a poor apprentice in plain brown cloth (mon_do).
 * Story facts used: he found a bottle that ripens spirit herbs; he keeps a low profile.
 * Lines are our own retelling, not quotes. Costumes and props are original designs.
 */
import { createXianxiaKit, realmMeter } from '../../engine/gfx/xianxia/index.mjs';

const HAN_LAP_OUTFIT = 'mon_do';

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
    kit.portrait(who, { expression, talking: state.isSpeaking, ...(who === 'han_lap' && { outfit: HAN_LAP_OUTFIT }) });
  },
});

/** Opening shot: person and evidence in one frame; the rewind at the end returns here. */
function drawBottleNight(buf, state) {
  const kit = createXianxiaKit(state);
  kit.backdrop('truc_lam');
  kit.effect('linh_khi', { x: 118, y: 150, radius: 30 });
  kit.prop('binh_nho', { x: 118, y: 150 + Math.sin(state.t * 2.4) * 2, scale: 0.6 });
  kit.vignette();
  kit.sprite('han_lap', { outfit: HAN_LAP_OUTFIT, x: 60, pose: 'recoil', glow: { color: '#a4f5bc', strength: 0.3 } });
}

export const episode = {
  scenes: [
    {
      id: 'hook',
      transitionIn: 'none',
      hudTime: { icon: 'play', label: 'PHÀM NHÂN TU TIÊN' },
      meters: [],
      dialogue: 'CÓ NGƯỜI TỚI! BÌNH NÀY MÀ LỘ, TA MẤT MẠNG!',
      ttsText: 'Có người tới! Bình này mà lộ, ta mất mạng!',
      minDuration: 3.2,
      sfxCues: [{ at: 0.1, name: 'pulse' }],
      draw: drawBottleNight,
    },
    line('ask', 'tan_tu', 'shock', 'phuong_thi', 'PHẢI TA LÀ TA KHOE KHẮP PHƯỜNG THỊ RỒI!', 'Phải ta là ta khoe khắp phường thị rồi!'),
    line('answer', 'han_lap', 'think', 'dong_phu', 'KHOE HÔM TRƯỚC, HÔM SAU MẤT MẠNG.', 'Khoe hôm trước, hôm sau mất mạng.', {
      meters: [realmMeter('luyen_khi')],
    }),
    line('follow', 'tan_tu', 'smile', 'phuong_thi', 'THEO DÕI KÊNH TIKTOK THẾ GIỚI DONGHUA, KẺO LỠ TẬP SAU!', 'Theo dõi kênh tích tóc Thế Giới Đông Hoa, kẻo lỡ tập sau!'),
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

## Kiểm tra thêm trước khi dựng video

Ngoài 5 điểm của `video16bit`:

- [ ] Mỗi lý do chỉ ra được dòng tương ứng trong `story-bible.md` hoặc nguồn đã ghi.
- [ ] Mọi tên và thuật ngữ viết đúng `thuat-ngu.md`; từ mới đã thêm vào sổ; thuật ngữ lần đầu có giải nghĩa. `npm test` bắt các cách viết trong cột "Tránh viết".
- [ ] Tắt tiếng vẫn hiểu ai đang nói (nhãn HUD) và câu trả lời là gì.
- [ ] Cú mở đầu là khoảnh khắc điểm cao nhất, đang diễn ra ngay khung đầu, chưa lộ kết quả; ba ứng viên đã ghi lại.
- [ ] Câu thoại cuối cùng mời theo dõi kênh TikTok Thế Giới Donghua (`npm test` kiểm tra).
- [ ] Trang phục đúng giai đoạn và hoàn cảnh, giống nhau giữa cảnh cả người và nửa người.
- [ ] Cảnh hành động có cả người (`kit.sprite`), cảnh đối thoại nửa người (`kit.portrait`), không có người nhỏ `kit.person`; ảnh bìa có nét mặt mạnh.
- [ ] `channel` là `donghua`; dấu bản quyền hiện "THẾ GIỚI DONGHUA".
- [ ] Người đã có ở tập trước giữ nguyên hình; người, bối cảnh, đạo cụ mới đã lưu vào kit.
- [ ] Lời gửi kèm video nói rõ phần nào là dữ kiện truyện, phần nào là nhận định của kênh.
