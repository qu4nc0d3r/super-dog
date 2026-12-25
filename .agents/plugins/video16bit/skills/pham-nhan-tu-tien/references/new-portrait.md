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
