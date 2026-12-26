# Thêm chân dung cận cảnh cho một nhân vật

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

Kết quả: `engine/gfx/xianxia/sprites/<id>.mjs`, cùng định dạng và đủ tên khung hình như `han-lap.mjs` và `tan-tu.mjs`, đăng ký trong `SPRITES` ở `sprites.mjs`.

1. Lấy một hình toàn thân do công cụ tạo ảnh vẽ: quay ba phần tư, nền trong suốt, không cầm đồ che thân. Xem lại các hình đã trả tiền trước khi tạo hình mới; báo giá trước nếu tốn tiền.
2. Ở cỡ lớn, đổi màu theo trang phục rồi tách phần: đầu, thân, hai tay áo, tà áo, hai giày. Vẽ bù chỗ bị che. Xoay và uốn từng phần để ra dáng, rồi mới thu nhỏ từng khung.
3. Thu về khoảng 48 pixel chiều cao. Mỗi pixel chọn một chất liệu chiếm nhiều nhất (áo, viền, da, tóc) rồi mới lấy màu trong bảng của chất liệu đó. Lấy trung bình mọi màu sẽ làm viền vàng ngả hồng và áo bị đục.
4. Đầu chấm tay từng điểm, khoảng 13×15 pixel, dùng chung cho mọi khung: hai mắt, hai mày, không miệng. Thu nhỏ đầu tự động thì mặt dính vào tóc.
5. Viền 1 pixel, phía đón sáng nhạt hơn. Khoảng 27 màu; màu vải nằm riêng để đổi `outfits`, viền tóc có màu riêng nên không đổi theo áo.
6. Áo choàng hay khăn màu nâu sát cằm dễ trông như râu: kẻ một hàng tối dưới cằm. Tay đẩy chưởng vẽ bàn tay thành khối phẳng, kẻo giống giơ ngón cái.
7. Xem trong cảnh thật và ở cỡ điện thoại: đàn ông phải ra đàn ông (tóc gọn, vai rộng, tà hẹp), tay nối liền áo, chân cùng vạch đất.

## Dáng cả người cao lớn (`kit.figure`, kiểu cũ)

Kết quả: `engine/gfx/xianxia/figures/<id>-<dáng>.mjs`, cùng định dạng, đăng ký trong `FIGURES` ở `portraits.mjs`.

1. Vẽ đầu riêng cho hình toàn thân, đừng thu nhỏ đầu của chân dung. Đầu chỉ na ná: giữ vài dấu hiệu nhận ra người (búi tóc, trâm, râu, màu tóc), nét và mảng màu đơn giản như thân áo. Mặt cao khoảng 45 hàng trên thân 298 hàng, cổ ngắn. Đủ 8 nét mặt, chỉ đổi mày, mắt, miệng.
2. Vẽ thân bằng mảng màu sạch: áo ngoài, áo trong, cổ áo, viền, đai. Mỗi mảng 3 đến 4 sắc độ, vài nếp gấp, viền tối 1 pixel. Không vẽ hoa văn li ti: thu nhỏ sẽ thành rối. Chỉ cần na ná bản donghua về màu và lớp áo.
3. Mọi dáng dùng chung một khung 200×298, tâm người ở cột 100, đế giày ở hàng cuối. Làm đủ ba dáng `stand`, `strike`, `recoil` cho mỗi người.
4. Dưới 95 màu, xuất ra tranh chữ. Không commit ảnh tham khảo.
5. Kiểm tra trong cảnh thật: tay nối liền tay áo, cổ áo ôm cổ, hai người không đè mặt nhau, chân cùng vạch đất, nằm trong vùng an toàn.

## Thêm trang phục cho một giai đoạn

Trang phục chỉ là đổi màu, nên không bao giờ lệch nét. Trong mỗi tệp tranh chữ của nhân vật, `outfits.from` là vị trí bắt đầu các màu vải trong `colors`; mỗi bộ là một danh sách màu thay thế, đúng số lượng và thứ tự đó. Thêm bộ mới với cùng một tên vào chân dung và mọi dáng cả người, rồi thêm một dòng vào bảng trang phục trong `SKILL.md`. Chọn màu theo thân phận lúc đó: nghèo thì vải trơn tối màu, có vị thế mới có viền vàng.
