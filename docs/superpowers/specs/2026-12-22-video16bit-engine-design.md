# Thiết kế hệ thống tạo video đồ hoạ 16-bit RPG chạy hoàn toàn trên GitHub (`video16bit`)

- **Ngày:** 2026-12-22
- **Trạng thái:** Bản v2 (đã bổ sung đầy đủ hợp đồng kỹ thuật, chuẩn mỹ thuật/âm thanh và cơ chế CI thực chiến) — Chờ người dùng phê duyệt
- **Kho mã nguồn:** `qu4nc0d3r/super-dog` (chuyển sang **Public**)

---

## 1. Bối cảnh & Mục đích (Intent & Why)

Xây dựng một công cụ **End-to-End (E2E)** tạo video ngắn khung dọc `9:16` (30–45 giây) để đăng hằng ngày lên các nền tảng Short (TikTok, Facebook Reels, YouTube Shorts), mô phỏng phong cách đồ hoạ **pixel-art 16-bit RPG giáo dục** lấy cảm hứng từ kênh *Lifeinbits* (`#16bit #lifein16bits`).

Video mẫu có hai lớp rõ rệt:
1. **Khung trình diễn RPG chuẩn hoá:** góc trên trái hiển thị mốc thời gian tiến triển (`HOUR 1 → DAY 7 → YEARS LATER → REWIND`) và thanh chỉ số trạng thái (`SWELL`); phần dưới là hộp thoại JRPG viền pixel kép chạy chữ từng ký tự kèm mũi tên `▼`; các nhãn chú thích nối đường chỉ tới chi tiết minh hoạ; chuyển cảnh zoom tốc độ (radial speed-lines) và hiệu ứng glitch tua ngược tạo vòng lặp mượt.
2. **Đồ hoạ minh hoạ pixel-art riêng cho từng chủ đề:** mỗi chủ đề có bối cảnh, mặt cắt, chuyển động vật thể và hệ hạt riêng biệt.

Bài toán cốt lõi là giải đồng thời ba ràng buộc khó: **chủ đề thay đổi tự do mỗi ngày (không bị gói gọn trong một bộ assets có sẵn)**, **tạo ra file `.mp4` hoàn chỉnh E2E**, và **chi phí vận hành 0đ**.

Mô hình phân vai được chốt để giải quyết triệt để bài toán này:
- **Antigravity Agent** (khi người dùng mở repo từ xa và gọi lệnh `/video16bit <chủ đề> [tuỳ chọn]` hoặc chỉnh sửa tập đã có): đóng vai trò nhà nghiên cứu, biên kịch và hoạ sĩ lập trình — tìm hiểu kiến thức, thiết kế kịch bản, viết mã vẽ cảnh Canvas pixel-art riêng cho từng tập theo chuẩn mỹ thuật 16-bit của repo, và chạy bước kiểm tra trực quan nhẹ (validate + chụp 4–6 khung hình mẫu) trước khi đẩy lên GitHub.
- **GitHub (Public Repo + Actions + Releases + Pages):** đóng vai trò dây chuyền sản xuất tự động 0đ — chạy TTS (nếu bật), tổng hợp âm thanh 16-bit, đồng bộ thời lượng cảnh/beat, render toàn bộ khung hình thành video sắc nét bằng `seek2mp4` + FFmpeg, hậu kiểm `ffprobe`, phát hành file `.mp4` trực tiếp trên GitHub Releases và cập nhật trang thư viện tĩnh trên GitHub Pages để tải về điện thoại đăng Short.

---

## 2. Mục tiêu, Phi mục tiêu & Tiêu chuẩn thất bại

### Mục tiêu (Goals)
- **Trải nghiệm 1 lệnh dạng Skill/Plugin:** Gọi `/video16bit <chủ đề> [tuỳ chọn]` để tạo tập mới hoặc `/video16bit sửa tập <slug> ...` để chỉnh sửa & render lại tập đã có ngay trong Antigravity.
- **Chủ đề vô hạn, không phụ thuộc kho assets cố định:** Mọi hình ảnh minh hoạ của từng tập được tạo hoàn toàn bằng code HTML5 Canvas 2D trên nền bộ công cụ dựng pixel-art 16-bit nhiều lớp dùng chung.
- **Đầu ra `.mp4` hoàn chỉnh chuẩn Short:** Khung dọc `1080×1920` (9:16), `30 fps`, H.264/AAC (`-14 LUFS`), bố cục tuân thủ vùng an toàn (safe zone) để không bị nút tương tác hay tên kênh che HUD/hộp thoại.
- **Song ngữ Việt – Anh chất lượng cao:** Hiển thị font pixel sắc nét đầy đủ dấu tiếng Việt và tiếng Anh.
- **Âm thanh 16-bit êm tai + TTS tuỳ chọn đa ngôn ngữ:** Mặc định có nhạc nền chiptune 3 kênh đã lọc êm tai, tiếng bíp đánh máy dịu và SFX hành động 16-bit tổng hợp bằng code; tích hợp sẵn **combo TTS ONNX CPU 0đ**:
  - Tiếng Việt (và tiếng Việt pha thuật ngữ Anh): **`pnnbao97/VieNeu-TTS` (v3 Turbo CPU/ONNX)**
  - Thuần tiếng Anh: **`Kokoro-82M` (`kokoro-onnx` CPU/ONNX)**
  - Khi bật TTS, thời lượng từng nhịp (beat) trong cảnh tự co giãn khớp chính xác với độ dài câu thoại.
- **Kiểm soát chất lượng 1 nhịp & nhận file tiện trên điện thoại:** Mặc định có 1 bước duyệt nhanh kịch bản + `ttsText` + thời lượng ước tính + 4–6 ảnh khung hình mẫu trước khi đẩy lên GitHub Actions render (kèm tuỳ chọn `auto` chạy thẳng không hỏi). File `.mp4` đầu ra tải trực tiếp (không nén `.zip`) từ **GitHub Releases** và xem/tải qua trang thư viện **GitHub Pages** trên repo **Public**.

### Phi mục tiêu (Non-Goals)
- Không tích hợp API tự động đăng bài (auto-publish) lên TikTok, Facebook Reels hay YouTube Shorts.
- Không xây trình biên tập video kéo-thả trên web (việc tạo/chỉnh sửa diễn ra qua hội thoại với Antigravity Agent và code trong repo).
- Không gọi API AI tạo ảnh/video hay LLM trả phí bên trong GitHub Actions.
- Không dựng đồ hoạ 3D chân thực hay minh hoạ vẽ tay chi tiết như phim hoạt hình truyền thống.
- Không yêu cầu chạy full TTS/FFmpeg/`seek2mp4` trên máy cục bộ Windows/macOS hay trên Antigravity devbox — dây chuyền render chính chỉ cần bảo đảm chạy chuẩn trên GitHub Actions `ubuntu-24.04`.

### Tiêu chuẩn thất bại (Anti-Goals)
Hệ thống bị coi là **thất bại** (dù chạy không báo lỗi) nếu rơi vào bất kỳ trạng thái nào sau đây:
- Phát sinh chi phí vận hành (> 0đ) cho server, GPU hay API ngoài.
- Video đầu ra bị mờ, nhòe nét thay vì ô vuông pixel 16-bit sắc nét, hoặc cảnh vẽ rơi vào kiểu "đồ hoạ lập trình viên" sơ sài (các mảng phẳng đơn sắc không đổ bóng/viền/kết cấu).
- Nhạc nền/SFX chiptune bị chói, rè kiểu còi báo thức hoặc lấn át giọng đọc TTS.
- Chữ tiếng Việt bị lỗi dấu, nhảy sang font hệ thống khác kiểu, tràn ra ngoài hộp thoại hoặc bị che bởi giao diện TikTok/Reels/Shorts.
- Khi bật TTS: giọng đọc bị cắt giữa câu, đọc đè sang nhịp tiếp theo, số/đơn vị tiếng Anh bị đọc nhầm sang tiếng Việt, hoặc chữ trong hộp thoại chạy lệch so với lời nói.
- Xuất lên Release một file `.mp4` hỏng (đứng hình, mất tiếng, sai độ phân giải).
- Kho Git bị phình dung lượng do commit file `.mp4`, file `.wav` lớn hoặc model weights AI trực tiếp vào Git, hoặc rò rỉ mẫu giọng cá nhân nhạy cảm lên repo Public.

---

## 3. Ràng buộc kỹ thuật & Vận hành (Constraints)

1. **Chi phí 0đ tuyệt đối trên repo Public:**
   - Repo `qu4nc0d3r/super-dog` được chuyển sang **Public** để dùng miễn phí GitHub Actions (không giới hạn phút chạy trên runner 4 vCPU `ubuntu-24.04`), GitHub Releases và GitHub Pages (`https://qu4nc0d3r.github.io/super-dog/`).
   - Toàn bộ thư viện, font chữ và mô hình TTS sử dụng giấy phép mã nguồn mở (Apache-2.0 / MIT / SIL OFL).
   - Quy tắc vệ sinh repo Public: không commit clip mẫu giọng cá nhân hay bí mật vào repo.
2. **Phân tách rõ Cục bộ nhẹ vs GitHub Actions nặng:**
   - **Trên Antigravity devbox (cục bộ):** chỉ chạy kiểm tra tĩnh (`validate-episode.mjs`) và chụp 4–6 khung hình tĩnh (`preview-keyframes.mjs`) bằng Chrome/Chromium hệ thống (tự dò theo thứ tự `CHROME_BIN` → `/usr/bin/google-chrome` → `/usr/bin/chromium` → `/usr/bin/chromium-browser`) — không tải Electron của `seek2mp4`, không cài FFmpeg hay tải hàng trăm MB trọng số TTS trên mỗi phiên làm việc từ xa.
   - **Trên GitHub Actions (`ubuntu-24.04`, CPU-only, không màn hình):** chịu trách nhiệm toàn bộ bước TTS, tổng hợp âm thanh, `seek2mp4`, FFmpeg, hậu kiểm `ffprobe`, phát hành Release và deploy Pages.
3. **Bắt buộc dùng HTTP server cục bộ tạm khi mở `player.html`:**
   - Vì `player.html` nạp ES Modules (`scenes.mjs`) và `fetch('meta.json' / 'timing.json')`, Chromium sẽ chặn CORS nếu mở trực tiếp qua `file://`.
   - Do đó, cả `render-episode.mjs` (khi gọi `seek2mp4`) lẫn `preview-keyframes.mjs` (khi gọi Chrome hệ thống) **phải tự mở một HTTP server tĩnh cục bộ tạm (`http://127.0.0.1:0`, tự chọn cổng trống)** phục vụ thư mục repo + thư mục tạm chứa `timing.json`, truyền URL HTTP vào trình render và tự tắt server trong khối `finally`.
4. **Tính thuần hàm theo thời gian (`window.seek(t)`):**
   - `seek2mp4` cắt video thành nhiều đoạn và render song song trên nhiều worker; mọi lệnh gọi `window.seek(t)` ở bất kỳ mốc giây `t` nào theo thứ tự bất kỳ phải cho ra khung hình giống hệt nhau.
   - Toàn bộ hoạt ảnh, hệ hạt, nhiễu dither và chuyển động trong engine **không được dùng trạng thái cộng dồn theo khung hình trước** (`x += vx * dt`), mà phải tính trực tiếp theo hàm đóng của `(t, seed)`.
5. **Pin phiên bản phụ thuộc & Quản lý cache dưới trần 10 GB của GitHub Actions:**
   - Pin version cố định trong `package.json`/`package-lock.json` (gồm `seek2mp4`), `audio/requirements-vi.txt` (`vieneu`, `onnxruntime`), `audio/requirements-en.txt` (`kokoro-onnx`, `soundfile`, `soxr`/`scipy`), và pin URL + kiểm tra SHA-256 cho hai file model `kokoro-v1.0.onnx` (~300 MB) & `voices-v1.0.bin` tải từ GitHub Releases của `thewh1teagle/kokoro-onnx` (vì `pip install kokoro-onnx` không tự tải model).
   - Đặt cache key theo hash file lock / tag phiên bản cố định (không chứa run ID hay ngày tháng) để tổng dung lượng cache luôn giữ ổn định dưới ~1,5–2 GB, xa trần 10 GB/repo của GitHub Actions.
6. **Tính ổn định của TTS trên CPU CI & tách biệt âm thanh khỏi `seek2mp4`:**
   - `VieNeu-TTS v3 Turbo` chạy ONNX Runtime thuần CPU, mặc định `precision="fp32"` để tránh rủi ro méo tiếng của `int8` trên CPU không có VNNI.
   - `Kokoro-82M` (`kokoro-onnx`) chạy ONNX Runtime thuần CPU, xuất 24 kHz và được resample sạch lên 48 kHz khi lưu WAV.
   - `seek2mp4` không ghi âm từ `AudioContext`, nên toàn bộ âm thanh được tổng hợp riêng ra `soundtrack.m4a` trước rồi ghép bằng FFmpeg (`-c:v copy -c:a aac`).
7. **Không phụ thuộc mạng khi render khung hình:**
   - Font pixel SIL OFL hỗ trợ đầy đủ tiếng Việt & tiếng Anh được đóng gói cục bộ trong `engine/fonts/`.

---

## 4. Các phương án đã cân nhắc & Lý do lựa chọn (Approaches)

Trong quá trình thiết kế, 4 phương án render hình ảnh Canvas sang MP4 trên GitHub Actions CPU đã được đánh giá:

| Phương án | Cơ chế chính | Ưu điểm | Đánh đổi / Lý do loại hoặc chọn |
|---|---|---|---|
| **A. `seek2mp4` + HTML5 Canvas `window.seek(t)` + Audio Pipeline tách biệt *(Đã chọn)*** | Dùng trực tiếp thư viện mã nguồn mở `TongDucThanhNam/seek2mp4` (Apache-2.0, Electron headless + đọc shared memory Linux x64 + WASM SIMD YUV + đa luồng segment) để render trang HTML5 Canvas phục vụ qua HTTP cục bộ, ghép audio sinh riêng qua FFmpeg. | Tốc độ CPU rất nhanh (~15–25s cho tập 35–45s @ 30fps trên 4 vCPU); hiển thị font pixel tiếng Việt & hiệu ứng web/CRT chuẩn trình duyệt; cùng 1 trang HTML vừa render MP4 vừa chạy xem thử tương tác trên GitHub Pages; tích hợp sẵn chống lỗi đứng hình (`STATIC_OUTPUT`). | Workflow Actions cần cài thêm 6 gói thư viện Linux cho Electron (~15–20s) và cache Electron runtime. |
| **B. Node.js Canvas thuần (`@napi-rs/canvas`) + FFmpeg** | Vẽ khung hình trên Node.js rồi pipe raw RGBA sang FFmpeg phóng nearest-neighbor. | Tối giản dependency trên Actions nhất (không cần Electron). | Không có sẵn bộ dàn trang chữ/hiệu ứng trình duyệt, trang preview tương tác trên web không chia sẻ 100% môi trường với bản render. |
| **C. Playwright/Chromium chụp ảnh từng frame + FFmpeg *(Đã loại)*** | Mở Chromium headless, bước từng frame và chụp PNG rồi nối lại bằng FFmpeg. | Dễ hiểu, tận dụng trình duyệt. | Chậm gấp ~2–3× và tốn tài nguyên hơn hẳn `seek2mp4` do phải nén/giải mã ảnh mỗi khung hình. |
| **D. Remotion + Canvas *(Đã loại)*** | Dùng framework React/Remotion quản lý timeline và render trên Actions. | Hệ sinh thái timeline hoàn chỉnh. | Nặng nhất (React + Remotion + Chromium), dư thừa cho đồ hoạ Canvas 16-bit thuần, và giấy phép có giới hạn thương mại cho nhóm >3 người. |

**Lý do chốt Phương án A:** Người dùng chủ động đề xuất kiểm tra `seek2mp4`; sau khi đối chiếu kiến trúc CPU backend và CI trên `ubuntu-24.04` của `seek2mp4`, Phương án A đạt sự cân bằng vượt trội nhất giữa tốc độ 0đ trên GitHub Actions, độ chuẩn xác của chữ tiếng Việt, và khả năng xem trước tương tác trên GitHub Pages.

**Lý do chốt Combo TTS (`VieNeu-TTS v3 Turbo` cho VI + `Kokoro-82M` cho EN):**
- Giữ duy nhất `VieNeu-TTS` cho cả hai ngôn ngữ gặp hạn chế là bộ chuẩn hoá bên trong `VieNeu-TTS` khoá cứng tiếng Việt (đọc số/đơn vị tiếng Anh thành tiếng Việt) và 25 giọng preset đều là giọng Việt song ngữ.
- Dùng `VieNeu-TTS v3 Turbo` (48 kHz, 25 giọng 3 miền) cho tiếng Việt và `Kokoro-82M` (`kokoro-onnx`, giọng Anh/Mỹ chuẩn bản xứ) cho thuần tiếng Anh giúp cả hai ngôn ngữ đều đạt chất lượng tự nhiên nhất ở chi phí 0đ, đồng thời Actions chỉ tải/cache đúng engine ứng với ngôn ngữ của tập đang render.

---

## 5. Kiến trúc hệ thống & Thiết kế chi tiết

### 5.1. Luồng vận hành End-to-End

```mermaid
flowchart TD
    U["Người dùng gọi /video16bit <chủ đề> [tuỳ chọn] hoặc sửa tập <slug>"] --> A1["Antigravity Agent: Tìm hiểu chủ đề & viết/sửa meta.json + scenes.mjs"]
    A1 --> A2["Cục bộ nhẹ (HTTP tạm): validate-episode.mjs + preview-keyframes.mjs (Chrome hệ thống, 4-6 ảnh + safe zone)"]
    A2 --> A3["Agent tự chấm 5 tiêu chí mỹ thuật/chữ bằng view_file & sửa nếu chưa đạt"]
    A3 --> G{"Bật cờ auto?"}
    G -- "Không (mặc định)" --> R["Gửi bảng kịch bản + ttsText + thời lượng ước tính + 4-6 ảnh mẫu duyệt 1 nhịp"]
    R -- "Cần chỉnh" --> A1
    R -- "Duyệt" --> P["Agent commit & push episodes/<slug>/ lên GitHub (Public)"]
    G -- "Có" --> P
    P --> CI1["GitHub Actions (ubuntu-24.04, 4 vCPU): Bước 1 - Nếu bật TTS, audio/tts.py (vi->VieNeu-TTS, en->Kokoro-82M) sinh WAV & timing.json; nếu tắt, compute-timing.mjs sinh timing.json"]
    CI1 --> CI2["Bước 2 - Node synth16bit.mjs sinh nhạc nền 3 kênh + SFX 16-bit & FFmpeg mix ducking -> soundtrack.m4a (-14 LUFS)"]
    CI2 --> CI3["Bước 3 - HTTP server tạm + seek2mp4 render player.html?episode=<slug>&render=1 -> video.mp4 (1080x1920, 30fps)"]
    CI3 --> CI4["Bước 4 - FFmpeg mux soundtrack.m4a + xuất thumbnail PNG + verify-mp4.mjs (ffprobe & volumedetect)"]
    CI4 --> PUB1["Tạo/cập nhật GitHub Release (ep-<slug>) đính kèm <slug>.mp4, thumb.png & timing.json"]
    PUB1 --> PUB2["Build _site/ (site/ + engine/ + episodes/ + episodes.json từ Releases) & deploy GitHub Pages (/super-dog/)"]
```

### 5.2. Cấu trúc kho mã nguồn

```text
super-dog/
├── .agents/
│   └── plugins/
│       └── video16bit/
│           ├── plugin.json                # Khai báo Antigravity plugin
│           ├── rules/AGENTS.md            # Quy chuẩn 16-bit, 3-tone/outline, pure seek(t), safe zone
│           └── skills/
│               └── video16bit/
│                   ├── SKILL.md           # Quy trình lệnh /video16bit (tạo mới & sửa tập cũ)
│                   └── references/        # Bảng màu, mẫu sprite, kỹ thuật pixel-art, SFX cues, checklist tự chấm
├── engine/
│   ├── fonts/                             # Font pixel SIL OFL bundle cục bộ (Fusion Pixel 12px + VT323)
│   ├── core/                              # Pixel surface (180x320 -> 1080x1920), text layer (360x640 -> 1080x1920), PRNG, easing, timing
│   ├── gfx/                               # Palettes, 3-tone shading & auto-outline, Bayer dithering, sprite-grid, SVG-to-pixel rasterizer, organic textures, deterministic particles, camera, transitions
│   ├── ui/                                # RPG HUD (timeline + animated meters), JRPG dialogue box, callout labels, safe-zone overlay
│   └── player.html                        # Player dùng chung: window.__fx / window.seek(t) & interactive web player
├── audio/
│   ├── tts.py                             # CLI điều phối TTS: lang=vi -> VieNeu-TTS v3 Turbo; lang=en -> Kokoro-82M
│   ├── download_kokoro_models.py          # Tải & kiểm tra SHA-256 cho kokoro-v1.0.onnx và voices-v1.0.bin
│   ├── requirements-vi.txt                # Pin version VieNeu-TTS (ONNX CPU)
│   ├── requirements-en.txt                # Pin version kokoro-onnx + soundfile + resample
│   ├── voices/                            # (Tuỳ chọn) Chỉ chứa mẫu giọng công khai/CC0 nếu dùng voice cloning
│   └── synth16bit.mjs                     # Nhạc nền 3 kênh (lọc êm), tiếng bíp dịu, thư viện SFX 16-bit & FFmpeg ducking mix
├── renderer/
│   ├── compute-timing.mjs                 # Tính timing.json mặc định (khi tắt TTS) & ước lượng thời lượng TTS cục bộ
│   ├── http-server.mjs                    # HTTP server tĩnh cục bộ tạm (127.0.0.1:0) tránh lỗi CORS file://
│   ├── render-episode.mjs                 # Điều phối CI E2E: timing/TTS -> audio mix -> HTTP + seek2mp4 -> FFmpeg mux -> verify -> thumbnail
│   ├── verify-mp4.mjs                     # Hậu kiểm ffprobe + volumedetect trước khi phát hành Release
│   ├── preview-keyframes.mjs              # HTTP tạm + Chrome hệ thống chụp 4-6 ảnh PNG mẫu (có cờ --safe-zone)
│   └── validate-episode.mjs               # Kiểm tra schema meta.json, beats, tràn chữ, pure seek(t), safe-zone bounds
├── episodes/
│   └── <slug>/                            # Mỗi tập video là 1 thư mục độc lập
│       ├── meta.json                      # Siêu dữ liệu, ngôn ngữ, cấu hình TTS, palette, mood nhạc, caption/hashtags
│       └── scenes.mjs                     # Code Canvas 2D thuần hàm cho các cảnh & beats của chủ đề
├── site/                                  # Trang thư viện tĩnh 16-bit deploy lên GitHub Pages (/super-dog/)
│   ├── index.html
│   ├── app.js
│   └── build-site.mjs                     # Gom site/, engine/, episodes/ & metadata từ Releases vào _site/
├── .github/
│   └── workflows/
│       └── render-episode.yml             # CI/CD matrix render MP4 + verify + Release + deploy GitHub Pages
├── docs/superpowers/specs/                # Tài liệu thiết kế
└── package.json
```

### 5.3. Hợp đồng dữ liệu tối thiểu (Data Contracts)

Để `engine`, `audio`, `renderer`, `site` và `SKILL.md` khớp nhau tuyệt đối không cần đoán:

#### a) `episodes/<slug>/meta.json`
```json
{
  "slug": "tattoo-ink-skin",
  "title": "Mực xăm tồn tại trong da thế nào?",
  "topic": "how tattoo ink stays in your skin",
  "lang": "vi",
  "fps": 30,
  "palette": "medical_anatomy",
  "musicMood": "curious_science",
  "tts": {
    "enabled": false,
    "voice": "Hải Đăng",
    "speed": 1.0,
    "refAudio": null
  },
  "shortCopy": {
    "caption": "Vì sao hình xăm tồn tại cả đời dù da bạn thay mới liên tục?",
    "hashtags": ["#16bit", "#khoahoc", "#giaithich", "#pixelart"]
  },
  "createdAt": "2026-12-22"
}
```

#### b) `episodes/<slug>/scenes.mjs` (hỗ trợ Multi-Beat trong 1 cảnh)
Mỗi tập export `episode` gồm mảng `scenes[]`. Một cảnh có thể chứa **1 hoặc nhiều `beats[]`** (để biểu diễn các cảnh nhiều mốc chuyển biến như `HOUR 2 → HOUR 6`, `SWELL 50% → 90%`, hoặc nhiều câu thoại nối tiếp trên cùng 1 khung cảnh mà không phải cắt cảnh đột ngột):
```js
export const episode = {
  scenes: [
    {
      id: "immune-response",
      transitionIn: "hard_cut", // "none" | "hard_cut" | "zoom_dive" | "glitch_rewind"
      beats: [
        {
          id: "hour-2",
          hudTime: { icon: "play", label: "GIỜ 2" },
          meters: [{ label: "SƯNG", from: 0.2, to: 0.55, color: "#e63946" }],
          dialogue: "CƠ THỂ COI MỰC XĂM LÀ KẺ XÂM NHẬP.",
          ttsText: "Cơ thể coi mực xăm là kẻ xâm nhập.", // tuỳ chọn; mặc định dùng dialogue
          minDuration: 3.5,
          sfxCues: [{ at: 0.15, name: "pulse" }, { at: 0.6, name: "alert" }]
        },
        {
          id: "hour-6",
          hudTime: { icon: "ff", label: "GIỜ 6" },
          meters: [{ label: "SƯNG", from: 0.55, to: 0.92, color: "#e63946" }],
          dialogue: "TẾ BÀO DỌN DẸP ĂN MỰC NHƯNG KHÔNG PHÁ ĐƯỢC.",
          minDuration: 4.0,
          sfxCues: [{ at: 0.25, name: "pop" }]
        }
      ],
      /**
       * Hàm vẽ thuần (stateless): cùng state phải cho cùng khung hình ở mọi thứ tự gọi.
       * @param {CanvasRenderingContext2D} ctx - Canvas pixel gốc 180x320
       * @param {Object} state - {
       *   t, totalDuration, sceneIndex, sceneTime, sceneDuration, sceneProgress,
       *   beatIndex, beatTime, beatDuration, beatProgress,
       *   speechProgress, isSpeaking, hud, meters, palette, seed, gfx, ui
       * }
       */
      draw(ctx, state) { /* vẽ nền, vật thể 3 tông + viền, hạt deterministic, callouts */ }
    }
  ]
};
```
*(Ghi chú tiện dụng: nếu một cảnh chỉ có 1 beat, engine cho phép viết tắt phẳng các trường `hudTime`, `dialogue`, `minDuration` ngay ở cấp scene và tự chuẩn hoá thành `beats: [singleBeat]`.)*

#### c) `timing.json` (Single Source of Truth giữa Audio và Video)
```json
{
  "episodeSlug": "tattoo-ink-skin",
  "fps": 30,
  "ttsEnabled": true,
  "totalDuration": 36.4,
  "scenes": [
    {
      "id": "immune-response",
      "start": 8.5,
      "end": 16.8,
      "beats": [
        {
          "id": "hour-2",
          "start": 8.5,
          "end": 12.4,
          "speechStart": 8.75,
          "speechEnd": 11.95,
          "wavFile": "immune-response__hour-2.wav"
        }
      ]
    }
  ]
}
```
Khi TTS kéo giãn một beat từ `3.5s` lên `5.2s`, `beatProgress` vẫn chạy mượt từ `0 → 1` trên toàn độ dài mới, `speechProgress` chạy từ `0 → 1` trong `[speechStart, speechEnd]` để gõ chữ đồng bộ lời đọc, và `sfxCues` gắn theo `at: 0..1` tự căn đúng nhịp mà không bị trượt.

---

### 5.4. Đặc tả Engine đồ hoạ 16-bit & Hệ thống chuẩn mỹ thuật (`engine/`)

- **Độ phân giải & độ sắc nét pixel *(quyết định đề xuất của tôi)*:**
  - Đầu ra chuẩn Short: **`1080×1920` (9:16), `30 fps`**.
  - Lưới pixel đồ hoạ gốc (offscreen pixel canvas): **`180×320`**, phóng nguyên khối **`6×`** lên `1080×1920` với `imageSmoothingEnabled = false`.
  - Lớp văn bản có dấu tiếng Việt (hộp thoại JRPG, HUD, callout): vẽ trên lưới **`360×640` phóng nguyên `3×`** lên `1080×1920` theo đúng bội số nguyên của kích thước pixel bitmap font — đảm bảo mọi dấu kép tiếng Việt (`ữ, ệ, ắ, ồ, ợ, ử`) sắc nét, không bị bết pixel.
- **Font pixel tiếng Việt bundle cục bộ (`engine/fonts/`) *(đã xác minh glyph thực tế)*:**
  - **Hộp thoại JRPG & tiêu đề:** **`Fusion Pixel 12px Proportional`** (`TakWolf/fusion-pixel-font`, SIL OFL 1.1 — đã kiểm chứng có đầy đủ `Latin Extended Additional` 256/256, `Ơ/ơ, Ư/ư` và ký hiệu hình học `▶ ◀ ▼`).
  - **HUD mốc thời gian, thanh chỉ số & nhãn phụ:** **`VT323`** (SIL OFL 1.1, hỗ trợ đầy đủ tiếng Việt).
- **Hệ thống chuẩn mỹ thuật chống "đồ hoạ lập trình viên" (`engine/gfx/`):**
  1. **Khóa bảng màu 16-bit SNES/GBA (`palettes.mjs`):** 5 bộ bảng màu cân chỉnh tương phản sẵn (`medical_anatomy`, `cosmic_space`, `tech_circuit`, `chemistry_heat`, `nature_earth`), mỗi bảng màu định nghĩa rõ các nhóm màu 3 sắc độ (`shadow`, `mid`, `highlight`, `outline`, `accent`).
  2. **Chuẩn tô 3 sắc độ + viền pixel tối (`pixelPass`):** Mọi đối tượng tiền cảnh dựng qua helper đều có thể áp **auto-outline 1px màu tối theo tông** và **Bayer 4×4 dithering** để chuyển sắc mềm theo phong cách 16-bit thay vì mảng màu phẳng.
  3. **3 công cụ dựng vật thể phức tạp:**
     - *Organic Procedural Surfaces:* tế bào xếp lớp, sợi collagen gợn sóng, mạch máu nhịp đập, lưới lỗ chân lông, mô kim loại/bảng mạch, bầu trời sao dither.
     - *Multi-Frame Pixel Sprite Grid:* dựng nhân vật/biểu tượng (`16×16` → `48×48`) từ ma trận ký tự ASCII ánh xạ trực tiếp vào palette, hỗ trợ nhiều frame hoạt ảnh lặp theo `t`.
     - *SVG-Path-to-Pixel Rasterizer:* cho phép Agent mô tả đường nét hữu cơ phức tạp (bàn tay cầm dụng cụ, hình dáng cơ quan, con vật, thiết bị) bằng đường path/đa giác vẽ lên buffer `180×320`, sau đó chạy bộ lượng tử hoá alpha cứng (hard-threshold, không anti-aliasing) + tự sinh viền pixel 1px + lớp đổ bóng/highlight theo hướng ánh sáng trên-trái.
  4. **Hệ hạt & chuyển động thuần hàm:** `seededRandom(seed)`, `particleBurst`, `flowAlongPath`, `floatingFlakes`, `radarPulse`, camera (`zoom`, `pan`, `shake`), chuyển cảnh **zoom tốc độ (radial speed-lines)** và **glitch tua ngược (`REWIND`)** khép kín về khung 0 tạo vòng lặp mượt.
- **Vùng an toàn cho Short (`Safe Zone`) *(quyết định đề xuất của tôi)*:**
  - Mọi HUD, hộp thoại và nhãn callout nằm gọn trong: trên `≥ 180px`, dưới `≥ 360px`, phải `≥ 160px`, trái `≥ 48px` (trên khung `1080×1920`).
  - `preview-keyframes.mjs --safe-zone` vẽ lớp khung mờ đối chiếu trực tiếp.
- **Hợp đồng `player.html`:**
  - Dùng đường dẫn tương đối để chạy giống hệt nhau trên cả HTTP server cục bộ tạm (`127.0.0.1:<port>`) lẫn GitHub Pages (`/super-dog/`).
  - Query `?episode=<slug>&timing=<url>&render=1`: khi `render=1` ẩn toàn bộ thanh điều khiển web; công bố `window.ready` và `window.seek(t)` / `window.__fx` theo chuẩn `seek2mp4`.

---

### 5.5. Đặc tả Pipeline Âm thanh & Combo TTS ONNX (`audio/`)

- **Điều phối TTS (`audio/tts.py`) & tính `timing.json`:**
  - Khi `tts.enabled === false`: `renderer/compute-timing.mjs` sinh `timing.json` trực tiếp từ `beat.minDuration` (và tự nới nhẹ nếu tốc độ đọc chữ > 18 ký tự/giây để người xem kịp đọc).
  - Khi `tts.enabled === true`:
    - `lang === "vi"` → **`pnnbao97/VieNeu-TTS` v3 Turbo** (`Vieneu(mode="v3turbo", precision="fp32")`, 48 kHz, 25 giọng preset, mặc định `Hải Đăng`; hỗ trợ `tts.refAudio` công khai/CC0).
    - `lang === "en"` → **`Kokoro-82M`** (`kokoro-onnx` dùng model `kokoro-v1.0.onnx` + `voices-v1.0.bin` đã tải & kiểm tra SHA-256 bởi `download_kokoro_models.py`, 24 kHz resample lên 48 kHz; mặc định `af_heart`).
    - Sinh từng file `.wav` (48 kHz) cho mỗi beat có nội dung đọc (`ttsText || dialogue`), đo độ dài thật và đặt `beatDuration = max(beat.minDuration, wavDuration + 0.25 + 0.45)` → ghi đầy đủ mốc `start`, `end`, `speechStart`, `speechEnd` ra `timing.json`.
- **Tổng hợp nhạc nền 3 kênh & SFX 16-bit êm tai (`audio/synth16bit.mjs`):**
  - Sinh PCM 48 kHz thuần Node.js theo 4 mood preset (`curious_science`, `tense_medical`, `cosmic_wonder`, `retro_action`), tránh âm chói kiểu báo thức nhờ cấu trúc 3 lớp có lọc thông thấp (low-pass filter):
    1. **Bass ấm:** sóng tam giác lọc thông thấp ~600 Hz đi vòng hợp âm 4–8 ô nhịp.
    2. **Pad / Arpeggio êm:** sóng pulse 25% với envelope ADSR mềm, lọc thông thấp ~2,5–3 kHz (chừa khoảng không tần số cho giọng nói).
    3. **Nhịp gõ nhẹ:** kick trầm ngắn + hi-hat nhiễu nhẹ kiểu SNES Lo-Fi.
  - **Tiếng bíp đánh máy & SFX:** tiếng bíp nhẹ mỗi 2–3 ký tự (tự tắt hoàn toàn khi `tts.enabled === true`); thư viện SFX chuẩn (`jab`, `spark`, `pulse`, `zoom_whoosh`, `pop`, `crack`, `glitch_rewind`, `alert`, `ding`) đặt chính xác theo `beat.start + cue.at * beatDuration`.
- **Cân bằng & Mix bằng FFmpeg:**
  - Chuẩn hoá đầu ra **`-14 LUFS`**, true peak **`-1.0 dBTP`** (`loudnorm`) ra `soundtrack.m4a` (AAC 192 kbps, 48 kHz).
  - Khi tắt TTS: nhạc nền ~`-18 dBFS`, SFX ~`-10 dBFS`, bíp đánh máy ~`-16 dBFS`.
  - Khi bật TTS: giọng đọc làm trung tâm, nhạc nền tự động hạ thêm `8–10 dB` (volume ducking envelope khớp chính xác các đoạn `[speechStart, speechEnd]` trong `timing.json`) để giọng đọc luôn trong và rõ.

---

### 5.6. Đặc tả Skill/Plugin Antigravity (`/video16bit`)

- **Vị trí:** Workspace plugin `.agents/plugins/video16bit/` (`plugin.json`, `rules/AGENTS.md`, `skills/video16bit/SKILL.md`, `references/`).
- **2 chế độ lệnh tự nhiên:**
  1. **Tạo tập mới:** `/video16bit <chủ đề> [ngôn ngữ, giọng đọc/TTS, tên giọng, thời lượng, mood, auto]`
     - Ví dụ: `/video16bit cách lò vi sóng làm nóng thức ăn, tiếng việt, có giọng đọc Mai Anh, 40s`
     - Ví dụ chạy thẳng: `/video16bit how black holes evaporate, english, tts on, auto`
  2. **Sửa & render lại tập cũ:** `/video16bit sửa tập <slug>: <yêu cầu chỉnh sửa>` (ví dụ đổi giọng TTS, sửa thoại cảnh 3, tăng chi tiết hình ảnh cảnh 1)
     - Agent chỉnh trực tiếp trong `episodes/<slug>/` (giữ nguyên `<slug>`), chạy lại kiểm tra + duyệt nhanh (trừ khi có `auto`), push lên `main` để GitHub Actions render lại và **cập nhật đè đúng Release `ep-<slug>`**.
- **Quy trình thực thi của Agent trong `SKILL.md`:**
  1. **Nghiên cứu & lên cấu trúc:** tra cứu kiến thức chuẩn xác; chắt lọc Hook 3 giây đầu + 5–7 cảnh (hỗ trợ multi-beat) + vòng lặp `REWIND`; soạn riêng `ttsText` (nếu bật TTS) đã kiểm tra cách đọc viết tắt/số/thuật ngữ.
  2. **Viết mã `episodes/<slug>/`:** áp dụng bắt buộc hệ thống bảng màu 16-bit, đổ bóng 3 tông + viền tối, dùng sprite-grid / SVG-to-pixel cho đối tượng phức tạp và công cụ hạt thuần hàm.
  3. **Kiểm tra cục bộ siêu nhẹ (vài giây):** chạy `validate-episode.mjs` và `preview-keyframes.mjs --safe-zone` (HTTP server tạm + Chrome hệ thống). Agent mở 4–6 ảnh PNG bằng `view_file` và **tự chấm 5 tiêu chí bắt buộc**: (1) tách tiền cảnh/hậu cảnh rõ, (2) không có mảng phẳng lớn thiếu texture/dither, (3) có chi tiết chuyển động chính + hạt phụ, (4) tiếng Việt đủ dấu không tràn hộp, (5) HUD & callout nằm trọn trong Safe Zone. Chưa đạt thì tự sửa ngay trước khi trình người dùng.
  4. **Nhịp duyệt nhanh 1 lần *(khi không có cờ `auto`)*:** trình bày bảng kịch bản từng cảnh/beat (mốc HUD, câu hiển thị, `ttsText` nếu bật TTS, thời lượng ước tính theo tốc độ nói ~180 âm tiết/phút VI hoặc ~150 từ/phút EN) kèm 4–6 ảnh mẫu để người dùng chốt hoặc chỉnh 1 lượt.
  5. **Đẩy sang GitHub sản xuất E2E:** commit `episodes/<slug>/`, push lên `main`, gửi link GitHub Actions run + link Release & GitHub Pages dự kiến.

---

### 5.7. Đặc tả GitHub Actions, Hậu kiểm, Releases & GitHub Pages (Repo Public)

- **Workflow `.github/workflows/render-episode.yml`:**
  - **Kích hoạt:**
    - `push` lên `main`:
      - Nếu có thay đổi trong `episodes/<slug>/**` → phát hiện danh sách `<slug>` bị chạm để render (tối đa chạy song song `max-parallel: 2`, `fail-fast: false` để 1 tập lỗi không chặn các tập khác).
      - Nếu chỉ sửa `site/**` hoặc `engine/**` (không chạm `episodes/**`) → **không render lại hàng loạt tập cũ**, chỉ chạy job build & deploy lại GitHub Pages.
    - `workflow_dispatch`: nhập `episode_slug` (1 slug hoặc danh sách cách nhau bằng dấu phẩy, ví dụ để render lại sau khi nâng cấp engine).
  - **Concurrency chống đụng độ:**
    - Job deploy GitHub Pages dùng `concurrency: { group: pages-deploy, cancel-in-progress: false }`.
    - Mỗi bước cập nhật Release dùng tag riêng `ep-<slug>` (cập nhật nguyên tử qua `gh release`).
  - **Cài đặt & Caching (dưới trần 10 GB, ổn định 0đ):**
    - Node 22 + `cache: npm` theo `package-lock.json`.
    - Cài 6 gói Linux cho Electron + `ffmpeg` (`libnss3 libgtk-3-0t64 libgbm1 libasound2t64 libxkbcommon0 libdrm2 ffmpeg`).
    - Cache Electron runtime của `seek2mp4` theo phiên bản `seek2mp4` đã pin.
    - **Cài và cache TTS theo nhu cầu từng tập:**
      - `tts.enabled === false`: bỏ qua hoàn toàn Python/TTS.
      - `tts.enabled === true && lang === "vi"`: cài `audio/requirements-vi.txt` + cache venv & `~/.cache/huggingface` theo hash `requirements-vi.txt`.
      - `tts.enabled === true && lang === "en"`: cài `audio/requirements-en.txt` + chạy `download_kokoro_models.py` + cache venv & thư mục model Kokoro theo hash `requirements-en.txt` + tag model.
  - **Hậu kiểm bắt buộc trước khi phát hành (`renderer/verify-mp4.mjs`):**
    - Kiểm tra bằng `ffprobe` & `ffmpeg volumedetect`:
      - Có đủ 1 stream video (`h264`, đúng `1080×1920`, `30 fps`) và 1 stream audio (`aac`, `48000 Hz`).
      - Thời lượng lệch `timing.json` không quá `±0.25s`.
      - Dung lượng file `> 100 KB` và mức âm lượng trung bình `mean_volume > -60 dB` (chống xuất video mất tiếng).
    - Nếu fail bất kỳ kiểm tra nào → dừng job ngay, không đăng lên Release.
  - **Phát hành Release & Build GitHub Pages (`site/build-site.mjs`):**
    - Tạo/cập nhật GitHub Release tag `ep-<slug>`, đính kèm `<slug>.mp4`, `<slug>-thumb.png`, và `<slug>-timing.json` + caption/hashtags vào mô tả Release.
    - Job `deploy-pages` chạy `site/build-site.mjs`: đọc toàn bộ `episodes/*/meta.json` và truy vấn GitHub Releases API lấy thông tin Release hiện có của mọi tập đã xuất bản (kể cả tải `timing.json` & thumbnail về thư mục tĩnh `_site/assets/`), gom `site/`, `engine/`, `episodes/` và `_site/episodes.json` dưới base path `/super-dog/`, rồi deploy bằng `actions/upload-pages-artifact` + `actions/deploy-pages`.
  - **Trải nghiệm di động (xử lý rủi ro iOS Safari với `Content-Disposition: attachment`):**
    - Mỗi thẻ tập trên `site/index.html` có rõ 3 hành động cho điện thoại:
      1. **Tải MP4 trực tiếp** (nút chính, tải thẳng `<slug>.mp4` từ GitHub Release về máy để đăng Short).
      2. **Xem tương tác ngay** (mở `engine/player.html?episode=<slug>&timing=...` chạy same-origin trên GitHub Pages — luôn mượt 100% trên cả iOS Safari lẫn Android Chrome).
      3. **Copy Caption & Hashtags** (1 chạm sao chép).
    - Thẻ `<video>` xem nhanh dùng URL Release có kèm fallback thông báo chuyển sang nút *Xem tương tác* hoặc *Tải MP4* nếu trình duyệt di động chặn phát inline.

### 5.8. Tập mẫu kiểm chứng E2E

Giai đoạn xây dựng hệ thống sẽ kèm **1 tập mẫu hoàn chỉnh** (chủ đề giải thích khoa học 16-bit tương đương độ phức tạp video mẫu, có multi-beat, sprite hữu cơ, dithering, callouts và vòng lặp `REWIND`) để xác minh trọn vẹn:
- **Cục bộ (Antigravity devbox):** chạy `validate-episode.mjs` và `preview-keyframes.mjs --safe-zone`, mở ảnh xác nhận pixel 6× sắc nét, dấu tiếng Việt đầy đủ (`Fusion Pixel 12px` + `VT323`), chuẩn 3 tông/viền tối và nằm trọn Safe Zone.
- **Trên GitHub Actions thật (sau khi chuyển repo sang Public và bật Pages):** chạy kiểm chứng đủ **3 đường chạy** qua push/`workflow_dispatch`:
  1. Thuần 16-bit không TTS.
  2. Tiếng Việt có `VieNeu-TTS v3 Turbo` (ONNX CPU `fp32`).
  3. Tiếng Anh có `Kokoro-82M` (`kokoro-onnx` CPU).
- Kiểm tra `verify-mp4.mjs` pass cả 3, Release chứa đủ `.mp4`/thumbnail/`timing.json`, và trang GitHub Pages `/super-dog/` hiển thị & chạy tương tác đúng.

---

## 6. Tóm tắt các quyết định tôi đã tự chốt để tiện triển khai

Những chi tiết dưới đây được chốt sẵn theo lựa chọn tối ưu — bạn có thể đổi bất kỳ điểm nào trước khi sang bước lập kế hoạch:

1. **Thông số khung hình & font tiếng Việt:** `1080×1920 @ 30fps`, pixel-art vẽ ở `180×320` phóng nguyên `6×`, chữ tiếng Việt vẽ ở `360×640` phóng nguyên `3×` bằng cặp font SIL OFL bundle cục bộ **`Fusion Pixel 12px Proportional`** (đã xác minh đủ dấu tiếng Việt gồm `Ơ/ơ, Ư/ư` và `▶ ◀ ▼`) + **`VT323`**.
2. **Vùng an toàn Short (Safe Zone):** Trên `180px`, dưới `360px`, phải `160px`, trái `48px`.
3. **Chuẩn mỹ thuật & âm thanh:** Bắt buộc bảng màu 16-bit theo preset, đổ bóng 3 tông + viền tối + dither/texture (hỗ trợ sprite-grid và SVG-to-pixel rasterizer); nhạc nền chiptune 3 kênh có lọc thông thấp, chuẩn hoá `-14 LUFS`, tự hạ nhạc `8–10 dB` khi có giọng TTS.
4. **Cấu trúc Multi-Beat & đồng bộ TTS:** Mỗi cảnh hỗ trợ nhiều `beats[]` để giữ các mốc HUD/meter chuyển tiếp mượt; mỗi beat có TTS tự giãn theo `max(minDuration, wavDuration + 0.7s đệm)`; SFX gắn theo tiến trình tương đối `0..1`.
5. **Mặc định lệnh `/video16bit` & luồng sửa tập cũ:** TTS mặc định tắt, giọng mặc định `Hải Đăng` (`vi`) / `af_heart` (`en`), dừng duyệt 1 nhịp kèm bảng `ttsText` + thời lượng ước tính + 4–6 ảnh mẫu (trừ khi gõ `auto`); hỗ trợ lệnh sửa tập cũ cập nhật đè đúng Release `ep-<slug>`.
6. **Chống lỗi kỹ thuật thực chiến:** HTTP server cục bộ tạm tránh CORS `file://`, pin version dependency + tải/verify SHA-256 model Kokoro, hậu kiểm `ffprobe` + `volumedetect` trước khi tạo Release, và nút *Xem tương tác* same-origin trên GitHub Pages song song nút *Tải MP4*.

---

## 7. Những phần để lại cho người thực thi (What's Left to the Builder)

- Chi tiết thiết kế thuật toán vẽ nội bộ trong `engine/gfx/` (toán tử Bayer 4×4, auto-outline 1px, thuật toán rasterize path không anti-alias) và các hàm sóng/hòa âm cụ thể cho 4 mood nhạc trong `audio/synth16bit.mjs`.
- Chi tiết cài đặt điều khiển Chrome headless trong `preview-keyframes.mjs` (CDP hoặc `--screenshot` + script chờ `window.ready` / `window.seek(t)`).
- Bộ test tự động (unit test cho timing, validator, PRNG thuần hàm, synth PCM, SVG-to-pixel; và integration test trên GitHub Actions).
- Giao diện CSS cụ thể của `site/index.html` miễn tối ưu thao tác 1 tay trên điện thoại.
