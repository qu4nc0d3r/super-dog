# super-dog

Xưởng làm video Shorts dọc (1080×1920, 30 fps) phong cách game 16-bit. Mỗi tập là vài file văn bản; GitHub Actions tổng hợp giọng đọc, render MP4 và đăng lên trang web.

**Xem các tập:** https://tonny-yah.github.io/super-dog/

## Bắt đầu

Cần Node.js 22.12 trở lên. Không phải cài thêm gói npm nào.

```bash
npm test
npm run validate -- episodes/tattoo-ink-skin
npm run preview -- episodes/tattoo-ink-skin --out tmp/preview --count 6 --safe-zone
```

`preview` cần Chrome hoặc Chromium; đặt `CHROME_BIN` nếu máy không tự tìm thấy. Test Python chỉ dùng thư viện chuẩn:

```bash
python3 -m unittest discover -s test -p "test_*.py"
```

Render MP4 đầy đủ chỉ chạy trên GitHub Actions.

## Dùng với Claude Code

```
claude plugin marketplace add tonny-yah/super-dog
claude plugin install video16bit@super-dog --scope user
```

Chạy hai lệnh trên trong terminal. Plugin được cài cho mọi thư mục trên máy. Gọi `/video16bit:video16bit <chủ đề>` ở bất kỳ đâu: nếu không đứng trong repo này, plugin dùng `~/super-dog` và tự clone về nếu chưa có.

Với truyện Phàm Nhân Tu Tiên (kênh donghua), gọi `/video16bit:pham-nhan-tu-tien <chủ đề>`, hoặc `/video16bit:pham-nhan-tu-tien gợi ý` để nhận ý tưởng tập. Skill này giữ sẵn dàn nhân vật, giọng kể và dữ kiện truyện.

Cập nhật lên bản mới nhất:

```
claude plugin marketplace update super-dog
claude plugin update video16bit@super-dog
```

## Thêm một tập

1. Tạo `episodes/<slug>/meta.json` và `episodes/<slug>/scenes.mjs`. `slug` phải trùng tên thư mục.
2. Chọn ảnh bìa bằng mục `thumbnail` trong `meta.json`, ví dụ `{ "scene": "<id cảnh>", "at": 0.95 }`. Nếu bỏ trống, ảnh bìa lấy ở 25% video.
3. Chạy `validate` và `preview`.
4. Mở pull request. Khi merge vào `main`, tập được render, đăng vào Release `ep-<slug>` và trang web được cập nhật.

Quy tắc vẽ, vùng an toàn và lời thoại nằm trong [AGENTS.md](AGENTS.md). Hướng dẫn chi tiết nằm trong [SKILL.md](.agents/plugins/video16bit/skills/video16bit/SKILL.md).

## Render lại thủ công

Trong tab Actions, chạy **Render 16-bit Episode & Deploy Pages**:

| Tùy chọn | Ý nghĩa |
|---|---|
| `episode_slug` | Một hoặc nhiều slug cách nhau bằng dấu phẩy, `all`, hoặc để trống để chỉ build lại trang web |
| `tts_override` | Bật hoặc tắt giọng đọc cho lần render này |
| `voice_override` | Đổi giọng đọc, cùng ngôn ngữ với tập |

Chạy từ nhánh khác `main` là chạy thử: có render nhưng không phát hành.

## Cấu trúc

| Thư mục | Nội dung |
|---|---|
| `engine/` | Engine đồ họa và trình phát trong trình duyệt |
| `episodes/` | Nội dung từng tập |
| `audio/` | Giọng đọc (VieNeu cho tiếng Việt, Kokoro cho tiếng Anh), nhạc và hiệu ứng âm thanh |
| `renderer/` | Kiểm tra, xem trước và render |
| `site/` | Trang web |

## Giấy phép

Giữ toàn bộ bản quyền, xem [LICENSE](LICENSE). Font trong `engine/fonts/` theo SIL Open Font License 1.1.
