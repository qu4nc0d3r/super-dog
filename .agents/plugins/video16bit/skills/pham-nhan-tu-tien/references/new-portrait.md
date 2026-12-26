# Thêm nhân vật mới

Kịch bản có người mới: vẽ ngay hình nhỏ từ lời tả, xem [Hình nhỏ cho cảnh hành động](#hình-nhỏ-cho-cảnh-hành-động-kitsprite). Chân dung cận cảnh dưới đây chỉ làm khi người dùng muốn nhân vật đó nói nhiều và có nét mặt.

## Chân dung cận cảnh (`kit.portrait`)

Kết quả cần có: `engine/gfx/xianxia/portraits/<id>.mjs`, cùng định dạng với `tan-tu.mjs`, `han-lap.mjs` và `mac-dai-phu.mjs`, để `kit.portrait('<id>', ...)` chạy như hai người kia. Chỉ commit tranh dạng chữ, không commit ảnh.

1. **Bản tĩnh.** Vẽ bằng công cụ tạo ảnh, đưa chân dung Tán tu đã duyệt làm ảnh mẫu phong cách. Tả rõ: pixel 16-bit, mặt có khối sáng tối, viền tối, nền phẳng một màu không trùng áo và tóc, bán thân quay ba phần tư. Người dùng duyệt bản tĩnh rồi mới làm tiếp. Báo giá trước mỗi lần tạo ảnh tốn tiền.
2. **Bảng biểu cảm.** Đưa bản tĩnh làm ảnh mẫu, xin một ảnh 16:9 chia lưới 4×2 trên nền phẳng, cùng một bán thân ở mọi ô, chỉ mắt, mày và miệng thay đổi. Hàng trên: `neutral`, `talk`, `open`, `closed`. Hàng dưới: `smile`, `shock`, `angry`, `think`.
   Không có bảng biểu cảm thì sửa tay từ bản tĩnh, như đã làm với Mặc đại phu: hạ hàm cho `talk` và `open`, kéo mí cho `closed` và `smile`, thu tròng mắt cho `shock`, hạ mày cho `angry`, dời tròng cho `think`.
3. **Cắt thành tranh chữ.** Thu mỗi ô về lưới pixel thật (rộng khoảng 240), xóa nền, căn thẳng các ô theo ô `neutral`. Rút còn dưới 95 màu. Giữ chỗ riêng trong bảng màu cho tròng mắt, đỏ trong miệng và màu cổ áo, vì đó là những màu hay bị mất khi rút.
4. **Tách phần.** `base` là ô `neutral`. `parts.eyes` và `parts.mouth` chỉ chứa những pixel khác `base` trong khung mắt và khung miệng, để mắt nào cũng ghép được với miệng nào. `neckY` là hàng cổ, nơi nhịp thở tách đầu khỏi thân.
5. **Đăng ký** trong `PORTRAITS` ở `engine/gfx/xianxia/portraits.mjs`. Thêm id vào bảng của `SKILL.md` và vào `art-and-audio-guide.md`.
6. **Kiểm tra.** `npm test` thử mọi cặp mắt và miệng, vùng an toàn và tính tất định. Rồi mở `engine/xianxia-gallery.html`, xem đủ 8 nét mặt trên nền tối và nền sáng: tìm viền nền còn sót, tóc rời, mắt mất màu.

Trang phục: lấy màu và số lớp áo từ bản donghua, tự vẽ hoa văn, tự thiết kế mặt và tóc.

## Hình nhỏ cho cảnh hành động (`kit.sprite`)

**Nhân vật mới trong kịch bản: tự tả, tự vẽ, không cần tranh gốc, không tốn tiền.** Đưa cho `kit.sprite` một lời tả thay cho id; `engine/gfx/xianxia/sprite-maker.mjs` vẽ người đó cùng cỡ, cùng nét, đủ mọi dáng như Hàn Lập và Tán tu. Đừng tạo ảnh AI, đừng chờ người dùng đưa hình mẫu, đừng bỏ nhân vật vì chưa có hình.

```js
const LAO_TO = { build: 'gia', hair: 'quan', hairColor: 'bac', beard: 'dai', color: 'tim', panel: 'trang', trim: 'vang_kim', item: 'gay', itemColor: 'ngoc' };
kit.sprite(LAO_TO, { x: 118, flip: true, pose: 'charge', progress });
```

1. **Đọc kịch bản, ghi ra:** tuổi và vóc người, thân phận, giàu hay nghèo lúc đó, phe nào, một vật gắn với người đó. Nhân vật có trong truyện thì tra màu áo và kiểu tóc của bản donghua, chỉ lấy na ná.
2. **Đổi thành lời tả.** Khai mỗi thứ khác mặc định, phần còn lại máy tự điền:

| Khóa | Chọn |
| --- | --- |
| `build` | `nam`, `nu`, `gia`, `to` (to khỏe), `tre` (trẻ con) |
| `hair` | `bui`, `quan` (kim quan), `xoa`, `duoi_ngua`, `ngan`, `bui_nu`, `hai_bui`, `troc`, `non` (nón lá, màu ở `hat`), `mu_trum` (mũ trùm, cần `cloak`) |
| `hairColor`, `skin`, `beard`, `eyes` | `den`, `muc`, `bac`, `xam`, `nau`, `do`; `sang`, `ram`; `de`, `dai`; mã màu mắt như `'#e02838'` |
| `robe`, `sleeve` | `dai`, `ngan` (lộ quần); `rong`, `gon` (tay bó) |
| `color`, `panel`, `inner`, `trim`, `belt`, `pants`, `shoes` | áo ngoài, vạt trước, lót, viền, đai, quần, giày: `lam`, `ngoc`, `luc`, `do`, `tim`, `hong`, `vang`, `nau`, `cam`, `trang`, `xam`, `den`, `than`, `vang_kim`, hoặc 4 mã màu từ sáng tới tối |
| `cloak`, `scarf`, `sash`, `vest`, `boots` | màu áo choàng, màu khăn; `true` để có dải lụa, áo gi-lê, ủng cao |
| `item`, `itemColor` | `kiem`, `dao`, `gay`, `quat` (cầm tay); `kiem_lung`, `gui`, `ho_lo`, `tui` (mang theo người) |
| `outfits` | trang phục theo giai đoạn: `{ ngheo: {}, giau: { color: 'tim', trim: 'vang_kim' } }` |

3. **Hai người trong một cảnh phải phân biệt được khi nhìn trên điện thoại:** khác ít nhất kiểu tóc và màu áo. Áo không chìm vào màu nền.
4. **Thân phận đọc được qua đồ mặc:** nghèo thì `robe: 'ngan'`, `sleeve: 'gon'`, vải nâu hoặc xám, không `trim`; có vị thế mới dùng `trim: 'vang_kim'`; tà phái dùng `den`, `do`, `tim`.
5. **Xem thật:** chạy `npm run preview`, phóng to hình, kiểm tra tay, tà áo, vật cầm. Viết sai khóa hay sai màu thì máy báo ngay những chọn lựa đúng.
6. **Dùng lại:** để lời tả thành hằng số ở đầu `scenes.mjs`. Nhân vật trở lại ở tập khác thì chuyển thành `describe({ label, ... })` trong `SPRITES` ở `sprites.mjs`, như `mac_dai_phu`, để mọi tập dùng cùng một hình.

Kịch bản cần kiểu tóc, vũ khí hay đồ mặc chưa có trong bảng thì vẽ thêm vào `sprite-maker.mjs`: tóc và mũ là hàng chữ chấm tay trong `HEADS` (13 cột), đồ vật và áo là hình khối trong `layersOf`. Thêm lựa chọn vào `LOOKS`; `npm test` tự thử mọi lựa chọn ở mọi dáng.

Người mới nói trong cảnh đối thoại mà chưa có chân dung thì dùng `kit.sprite(..., { pose: 'talk' })`, để Tán tu hoặc Hàn Lập làm cận cảnh.

Hàn Lập và Tán tu là hai hình vẽ tay riêng (`sprites/han-lap.mjs`, `sprites/tan-tu.mjs`), là chuẩn để so nét. Chỉ sửa hai tệp đó khi người dùng yêu cầu.

## Dáng cả người cao lớn (`kit.figure`, kiểu cũ)

Kết quả: `engine/gfx/xianxia/figures/<id>-<dáng>.mjs`, cùng định dạng, đăng ký trong `FIGURES` ở `portraits.mjs`.

1. Vẽ đầu riêng cho hình toàn thân, đừng thu nhỏ đầu của chân dung. Đầu chỉ na ná: giữ vài dấu hiệu nhận ra người (búi tóc, trâm, râu, màu tóc), nét và mảng màu đơn giản như thân áo. Mặt cao khoảng 45 hàng trên thân 298 hàng, cổ ngắn. Đủ 8 nét mặt, chỉ đổi mày, mắt, miệng.
2. Vẽ thân bằng mảng màu sạch: áo ngoài, áo trong, cổ áo, viền, đai. Mỗi mảng 3 đến 4 sắc độ, vài nếp gấp, viền tối 1 pixel. Không vẽ hoa văn li ti: thu nhỏ sẽ thành rối. Chỉ cần na ná bản donghua về màu và lớp áo.
3. Mọi dáng dùng chung một khung 200×298, tâm người ở cột 100, đế giày ở hàng cuối. Làm đủ ba dáng `stand`, `strike`, `recoil` cho mỗi người.
4. Dưới 95 màu, xuất ra tranh chữ. Không commit ảnh tham khảo.
5. Kiểm tra trong cảnh thật: tay nối liền tay áo, cổ áo ôm cổ, hai người không đè mặt nhau, chân cùng vạch đất, nằm trong vùng an toàn.

## Thêm trang phục cho một giai đoạn

Trang phục chỉ là đổi màu, nên không bao giờ lệch nét. Trong mỗi tệp tranh chữ của nhân vật, `outfits.from` là vị trí bắt đầu các màu vải trong `colors`; mỗi bộ là một danh sách màu thay thế, đúng số lượng và thứ tự đó. Thêm bộ mới với cùng một tên vào chân dung và mọi dáng cả người, rồi thêm một dòng vào bảng trang phục trong `SKILL.md`. Chọn màu theo thân phận lúc đó: nghèo thì vải trơn tối màu, có vị thế mới có viền vàng.
