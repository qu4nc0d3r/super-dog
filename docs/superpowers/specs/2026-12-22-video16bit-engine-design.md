# Thiết kế hệ thống tạo video đồ hoạ 16-bit RPG chạy hoàn toàn trên GitHub (`video16bit`)

- **Ngày:** 2026-12-22
- **Trạng thái:** Hoàn thiện sau Builder Check — Chờ người dùng phê duyệt
- **Kho mã nguồn:** `qu4nc0d3r/super-dog` (chuyển sang **Public**)

---

## 1. Bối cảnh & Mục đích (Intent & Why)

Xây dựng một công cụ **End-to-End (E2E)** tạo video ngắn khung dọc `9:16` (30–45 giây) để đăng hằng ngày lên các nền tảng Short (TikTok, Facebook Reels, YouTube Shorts), mô phỏng phong cách đồ hoạ **pixel-art 16-bit RPG giáo dục** lấy cảm hứng từ kênh *Lifeinbits* (`#16bit #lifein16bits`).

Video mẫu có hai lớp rõ rệt:
1. **Khung trình diễn RPG chuẩn hoá:** góc trên trái hiển thị mốc thời gian tiến triển (`HOUR 1 → DAY 7 → YEARS LATER → REWIND`) và thanh chỉ số trạng thái (`SWELL`); phần dưới là hộp thoại JRPG viền pixel kép chạy chữ từng ký tự kèm mũi tên `▼`; các nhãn chú thích nối đường chỉ tới chi tiết minh hoạ; chuyển cảnh zoom tốc độ (radial speed-lines) và hiệu ứng glitch tua ngược tạo vòng lặp mượt.
2. **Đồ hoạ minh hoạ pixel-art riêng cho từng chủ đề:** mỗi chủ đề có bối cảnh, mặt cắt, chuyển động vật thể và hệ hạt riêng biệt.

Bài toán cốt lõi là giải đồng thời ba ràng buộc khó: **chủ đề thay đổi tự do mỗi ngày (không bị gói gọn trong một bộ assets có sẵn)**, **tạo ra file `.mp4` hoàn chỉnh E2E**, và **chi phí vận hành 0đ**.

Mô hình phân vai được chốt để giải quyết triệt để bài toán này:
- **Antigravity Agent** (khi người dùng mở repo từ xa và gọi lệnh `/video16bit <chủ đề> [tuỳ chọn]`): đóng vai trò nhà nghiên cứu, biên kịch và hoạ sĩ lập trình — tìm hiểu kiến thức, thiết kế kịch bản, viết mã vẽ cảnh Canvas pixel-art riêng cho từng tập dựa trên bộ công cụ 16-bit dùng chung, và chạy bước kiểm tra trực quan nhẹ (validate + chụp 4–6 khung hình mẫu) trước khi đẩy lên GitHub.
- **GitHub (Public Repo + Actions + Releases + Pages):** đóng vai trò dây chuyền sản xuất tự động 0đ — chạy TTS (nếu bật), tổng hợp âm thanh 16-bit, đồng bộ thời lượng cảnh, render toàn bộ khung hình thành video sắc nét bằng `seek2mp4` + FFmpeg, phát hành file `.mp4` trực tiếp trên GitHub Releases và cập nhật trang thư viện tĩnh trên GitHub Pages để tải về điện thoại đăng Short.

---

## 2. Mục tiêu, Phi mục tiêu & Tiêu chuẩn thất bại

### Mục tiêu (Goals)
- **Trải nghiệm 1 lệnh dạng Skill/Plugin:** Gọi `/video16bit <chủ đề> [tuỳ chọn]` ngay trong Antigravity khi mở repo (ví dụ: `/video16bit cách caffeine đánh lừa não bộ, tiếng việt, có giọng đọc`).
- **Chủ đề vô hạn, không phụ thuộc kho assets cố định:** Mọi hình ảnh minh hoạ của từng tập được tạo hoàn toàn bằng code HTML5 Canvas 2D trên nền bộ công cụ vẽ 16-bit dùng chung.
- **Đầu ra `.mp4` hoàn chỉnh chuẩn Short:** Khung dọc `1080×1920` (9:16), H.264/AAC tương thích mọi điện thoại và nền tảng Short, bố cục tuân thủ vùng an toàn (safe zone) để không bị nút tương tác hay tên kênh che HUD/hộp thoại.
- **Song ngữ Việt – Anh chất lượng cao:** Hiển thị font pixel sắc nét đầy đủ dấu tiếng Việt và tiếng Anh.
- **Âm thanh 16-bit + TTS tuỳ chọn đa ngôn ngữ:** Mặc định có nhạc nền chiptune nhẹ, tiếng bíp đánh máy và SFX hành động 16-bit tổng hợp bằng code; tích hợp sẵn **combo TTS ONNX CPU 0đ**:
  - Tiếng Việt (và tiếng Việt pha thuật ngữ Anh): **`pnnbao97/VieNeu-TTS` (v3 Turbo CPU/ONNX)**
  - Thuần tiếng Anh: **`Kokoro-82M` (`kokoro-onnx` CPU/ONNX)**
  - Khi bật TTS, thời lượng từng cảnh tự co giãn khớp chính xác với độ dài câu thoại.
- **Kiểm soát chất lượng 1 nhịp & nhận file tiện trên điện thoại:** Mặc định có 1 bước duyệt nhanh kịch bản + 4–6 ảnh khung hình mẫu trước khi đẩy lên GitHub Actions render (kèm tuỳ chọn `auto` chạy thẳng không hỏi). File `.mp4` đầu ra phát trực tiếp và tải thẳng (không nén `.zip`) từ **GitHub Releases** và trang thư viện **GitHub Pages** trên repo **Public**.

### Phi mục tiêu (Non-Goals)
- Không tích hợp API tự động đăng bài (auto-publish) lên TikTok, Facebook Reels hay YouTube Shorts.
- Không xây trình biên tập video kéo-thả trên web (việc tạo/chỉnh sửa diễn ra qua hội thoại với Antigravity Agent và code trong repo).
- Không gọi API AI tạo ảnh/video hay LLM trả phí bên trong GitHub Actions.
- Không dựng đồ hoạ 3D chân thực hay minh hoạ vẽ tay chi tiết như phim hoạt hình truyền thống.
- Không yêu cầu chạy full TTS/FFmpeg/`seek2mp4` trên máy cục bộ Windows/macOS hay trên Antigravity devbox — dây chuyền render chính chỉ cần bảo đảm chạy chuẩn trên GitHub Actions `ubuntu-24.04`.

### Tiêu chuẩn thất bại (Anti-Goals)
Hệ thống bị coi là **thất bại** (dù chạy không báo lỗi) nếu rơi vào bất kỳ trạng thái nào sau đây:
- Phát sinh chi phí vận hành (> 0đ) cho server, GPU hay API ngoài.
- Video đầu ra bị mờ, nhòe nét (do lọc tuyến tính/anti-aliasing sai) thay vì ô vuông pixel 16-bit sắc nét, hoặc cảnh vẽ chỉ là vài hình học đơn điệu thiếu chiều sâu minh hoạ.
- Chữ tiếng Việt bị lỗi dấu, nhảy sang font hệ thống khác kiểu, tràn ra ngoài hộp thoại hoặc bị che bởi giao diện TikTok/Reels/Shorts.
- Khi bật TTS: giọng đọc bị cắt giữa câu, đọc đè sang cảnh tiếp theo, số/đơn vị tiếng Anh bị đọc nhầm sang tiếng Việt, hoặc chữ trong hộp thoại chạy lệch hoàn toàn so với lời nói.
- Kho Git bị phình dung lượng do commit file `.mp4`, file `.wav` lớn hoặc model weights AI trực tiếp vào Git.
- Rò rỉ dữ liệu riêng tư (như mẫu giọng cá nhân không có chủ đích công khai) lên repo Public.

---

## 3. Ràng buộc kỹ thuật & Vận hành (Constraints)

1. **Chi phí 0đ tuyệt đối trên repo Public:**
   - Repo `qu4nc0d3r/super-dog` được chuyển sang **Public** để dùng miễn phí GitHub Actions (không giới hạn phút chạy trên runner 4 vCPU `ubuntu-24.04`), GitHub Releases và GitHub Pages (`https://qu4nc0d3r.github.io/super-dog/`).
   - Toàn bộ thư viện, font chữ và mô hình TTS sử dụng giấy phép mã nguồn mở (Apache-2.0 / MIT / SIL OFL).
   - Quy tắc vệ sinh repo Public: không commit clip mẫu giọng cá nhân hay bí mật vào repo.
2. **Phân tách rõ Cục bộ nhẹ vs GitHub Actions nặng:**
   - **Trên Antigravity devbox (cục bộ):** chỉ chạy kiểm tra tĩnh (`validate-episode.mjs`) và chụp 4–6 khung hình tĩnh (`preview-keyframes.mjs`) bằng Chrome hệ thống sẵn có — không tải Electron của `seek2mp4`, không cài FFmpeg hay tải hàng trăm MB trọng số TTS trên mỗi phiên làm việc từ xa.
   - **Trên GitHub Actions (`ubuntu-24.04`, CPU-only, không màn hình):** chịu trách nhiệm toàn bộ bước TTS, tổng hợp âm thanh, `seek2mp4`, FFmpeg, phát hành Release và deploy Pages. Tận dụng `actions/cache` cho npm, Electron runtime, Python venv và trọng số model (chỉ cài/tải đúng engine TTS tương ứng với ngôn ngữ của tập nếu `tts.enabled === true`).
3. **Tính thuần hàm theo thời gian (`window.seek(t)`):**
   - `seek2mp4` cắt video thành nhiều đoạn và render song song trên nhiều worker; mọi lệnh gọi `window.seek(t)` ở bất kỳ mốc giây `t` nào theo thứ tự bất kỳ phải cho ra khung hình giống hệt nhau.
   - Toàn bộ hoạt ảnh, hệ hạt, nhiễu dither và chuyển động trong engine **không được dùng trạng thái cộng dồn theo khung hình trước** (`x += vx * dt`), mà phải tính trực tiếp theo hàm đóng của `(t, seed)`.
4. **Tính ổn định của TTS trên CPU CI:**
   - `VieNeu-TTS v3 Turbo` (`pip install vieneu`) chạy ONNX Runtime thuần CPU (không cài PyTorch), mặc định `precision="fp32"` để tránh rủi ro méo tiếng của `int8` trên CPU không có VNNI.
   - `Kokoro-82M` (`kokoro-onnx`) chạy ONNX Runtime thuần CPU, xuất 24 kHz và được resample sạch lên 48 kHz khi trộn cùng nhạc nền/SFX 16-bit.
5. **Tách biệt âm thanh khỏi `seek2mp4`:**
   - `seek2mp4` không ghi âm từ `AudioContext` (Web Audio) trong trang HTML. Toàn bộ âm thanh (TTS + nhạc nền 16-bit + SFX) được tổng hợp thành file `soundtrack.m4a` riêng ở bước trước, sau đó ghép vào video bằng FFmpeg (`-c:v copy -c:a aac`).
6. **Không phụ thuộc mạng khi render khung hình:**
   - Font pixel hỗ trợ đầy đủ tiếng Việt & tiếng Anh được đóng gói cục bộ trong `engine/fonts/` để tránh lỗi tải mạng và đảm bảo `document.fonts.ready` hoàn tất tức thì.

---

## 4. Các phương án đã cân nhắc & Lý do lựa chọn (Approaches)

Trong quá trình thiết kế, 4 phương án render hình ảnh Canvas sang MP4 trên GitHub Actions CPU đã được đánh giá:

| Phương án | Cơ chế chính | Ưu điểm | Đánh đổi / Lý do loại hoặc chọn |
|---|---|---|---|
| **A. `seek2mp4` + HTML5 Canvas `window.seek(t)` + Audio Pipeline tách biệt *(Đã chọn)*** | Dùng trực tiếp thư viện mã nguồn mở `TongDucThanhNam/seek2mp4` (Apache-2.0, Electron headless + đọc shared memory Linux x64 + WASM SIMD YUV + đa luồng segment) để render trang HTML5 Canvas, ghép audio sinh riêng qua FFmpeg. | Tốc độ CPU rất nhanh (~15–25s cho tập 35–45s @ 30fps trên 4 vCPU); hiển thị font pixel tiếng Việt & hiệu ứng web/CRT chuẩn trình duyệt; cùng 1 trang HTML vừa render MP4 vừa chạy xem thử tương tác trên GitHub Pages; tích hợp sẵn chống lỗi đứng hình (`STATIC_OUTPUT`). | Workflow Actions cần cài thêm 6 gói thư viện Linux cho Electron (~15–20s) và cache Electron runtime. |
| **B. Node.js Canvas thuần (`@napi-rs/canvas`) + FFmpeg** | Vẽ khung hình trên Node.js rồi pipe raw RGBA sang FFmpeg phóng nearest-neighbor. | Tối giản dependency trên Actions nhất (không cần Electron). | Không có sẵn bộ dàn trang chữ/hiệu ứng trình duyệt, trang preview tương tác trên web không chia sẻ 100% môi trường với bản render. |
| **C. Playwright/Chromium chụp ảnh từng frame + FFmpeg *(Đã loại)*** | Mở Chromium headless, bước từng frame và chụp PNG rồi nối lại bằng FFmpeg. | Dễ hiểu, tận dụng trình duyệt. | Chậm gấp ~2–3× và tốn tài nguyên hơn hẳn `seek2mp4` do phải nén/giải mã ảnh mỗi khung hình. |
| **D. Remotion + Canvas *(Đã loại)*** | Dùng framework React/Remotion quản lý timeline và render trên Actions. | Hệ sinh thái timeline hoàn chỉnh. | Nặng nhất (React + Remotion + Chromium), dư thừa cho đồ hoạ Canvas 16-bit thuần, và giấy phép có giới hạn thương mại cho nhóm >3 người. |

**Lý do chốt Phương án A:** Người dùng chủ động đề xuất kiểm tra `seek2mp4`; sau khi đối chiếu kiến trúc CPU backend và CI trên `ubuntu-24.04` của `seek2mp4`, Phương án A đạt sự cân bằng vượt trội nhất giữa tốc độ 0đ trên GitHub Actions, độ chuẩn xác của chữ tiếng Việt, và khả năng xem trước tương tác trên GitHub Pages.

Ngoài ra, cho phần TTS song ngữ, 2 hướng đã được cân nhắc:
- **Chỉ dùng `VieNeu-TTS` cho cả Việt & Anh:** gọn 1 engine nhưng `VieNeu-TTS` khoá cứng chuẩn hoá số/đơn vị tiếng Việt và chưa có giọng preset tiếng Anh bản xứ.
- **Combo `VieNeu-TTS v3 Turbo` (Việt) + `Kokoro-82M` (Anh) *(Đã chọn)*:** cả hai đều chạy ONNX CPU 0đ, đạt chất lượng tự nhiên chuẩn bản xứ cho cả hai ngôn ngữ, và GitHub Actions chỉ tải/cache đúng engine ứng với ngôn ngữ của tập cần render.

---

## 5. Kiến trúc hệ thống & Thiết kế chi tiết

### 5.1. Luồng vận hành End-to-End

```mermaid
flowchart TD
    U["Người dùng gọi /video16bit <chủ đề> [tuỳ chọn]"] --> A1["Antigravity Agent: Tìm hiểu chủ đề & viết meta.json + scenes.mjs"]
    A1 --> A2["Cục bộ nhẹ: validate-episode.mjs + preview-keyframes.mjs (Chrome hệ thống, 4-6 ảnh kèm safe zone)"]
    A2 --> G{"Bật cờ auto?"}
    G -- "Không (mặc định)" --> R["Trình bày kịch bản tóm tắt + ảnh khung hình mẫu cho người dùng duyệt 1 nhịp"]
    R -- "Cần chỉnh" --> A1
    R -- "Duyệt" --> P["Agent commit & push episodes/<slug>/ lên GitHub (Public)"]
    G -- "Có" --> P
    P --> CI1["GitHub Actions (ubuntu-24.04, 4 vCPU): Bước 1 - Nếu bật TTS, chạy audio/tts.py (vi->VieNeu-TTS, en->Kokoro-82M) sinh WAV & timing.json"]
    CI1 --> CI2["Bước 2 - Node synth16bit.mjs sinh nhạc nền + SFX 16-bit & mix cùng giọng đọc -> soundtrack.m4a"]
    CI2 --> CI3["Bước 3 - seek2mp4 render player.html?episode=<slug>&render=1 -> video.mp4 (1080x1920, 30fps)"]
    CI3 --> CI4["Bước 4 - FFmpeg ghép soundtrack.m4a + xuất thumbnail PNG"]
    CI4 --> PUB1["Tạo/cập nhật GitHub Release (ep-<slug>) đính kèm <slug>.mp4, thumb.png & timing.json"]
    PUB1 --> PUB2["Đóng gói site/ + engine/ + episodes/ + episodes.json dưới /super-dog/ & deploy GitHub Pages"]
```

### 5.2. Cấu trúc kho mã nguồn

```text
super-dog/
├── .agents/
│   └── plugins/
│       └── video16bit/
│           ├── plugin.json                # Khai báo Antigravity plugin
│           ├── rules/AGENTS.md            # Quy chuẩn 16-bit, pure seek(t), safe zone
│           └── skills/
│               └── video16bit/
│                   ├── SKILL.md           # Quy trình lệnh /video16bit cho Agent
│                   └── references/        # Hướng dẫn bố cục, palette, mẫu cảnh, SFX cues
├── engine/
│   ├── fonts/                             # Font pixel SIL OFL bundle cục bộ (Fusion Pixel 12px + VT323)
│   ├── core/                              # Pixel surface (180x320 -> 1080x1920), seeded PRNG, easing, timing
│   ├── gfx/                               # Dithering, pixel sprites, procedural textures, particles, camera, transitions
│   ├── ui/                                # RPG HUD (timeline + meters), JRPG dialogue box, callout labels, safe-zone overlay
│   └── player.html                        # Player dùng chung: window.__fx / window.seek(t) & interactive web player
├── audio/
│   ├── tts.py                             # CLI điều phối TTS: lang=vi -> VieNeu-TTS v3 Turbo; lang=en -> Kokoro-82M
│   ├── requirements-vi.txt                # Dependency tách riêng cho VieNeu-TTS (CPU ONNX)
│   ├── requirements-en.txt                # Dependency tách riêng cho Kokoro-82M (kokoro-onnx)
│   ├── voices/                            # (Tuỳ chọn) Chỉ chứa mẫu giọng công khai/CC0 nếu dùng voice cloning
│   └── synth16bit.mjs                     # Bộ tổng hợp nhạc nền chiptune, tiếng bíp gõ chữ, thư viện SFX 16-bit & FFmpeg mix
├── renderer/
│   ├── render-episode.mjs                 # Điều phối CI E2E: timing/TTS -> audio mix -> seek2mp4 -> FFmpeg mux -> thumbnail
│   ├── preview-keyframes.mjs              # Chụp 4-6 ảnh PNG khung hình mẫu trên devbox bằng Chrome hệ thống (không cần Electron/FFmpeg)
│   └── validate-episode.mjs               # Kiểm tra schema meta.json, pure-function seek(t), tràn chữ & safe-zone bounds
├── episodes/
│   └── <slug>/                            # Mỗi tập video là 1 thư mục độc lập
│       ├── meta.json                      # Siêu dữ liệu, ngôn ngữ, cấu hình TTS, caption/hashtags đăng Short
│       └── scenes.mjs                     # Code Canvas 2D thuần hàm cho các cảnh của chủ đề
├── site/                                  # Trang thư viện tĩnh 16-bit deploy lên GitHub Pages (/super-dog/)
│   ├── index.html
│   └── app.js
├── .github/
│   └── workflows/
│       └── render-episode.yml             # CI/CD render MP4 + Release + build & deploy GitHub Pages
├── docs/superpowers/specs/                # Tài liệu thiết kế
└── package.json
```

### 5.3. Đặc tả Engine đồ hoạ 16-bit (`engine/`)

- **Độ phân giải & độ sắc nét pixel *(quyết định đề xuất của tôi)*:**
  - Khung đầu ra chuẩn Short: **`1080×1920` (9:16), `30 fps`**.
  - Lưới pixel đồ hoạ gốc (offscreen pixel canvas): **`180×320`**, phóng đúng hệ số nguyên **`6×`** lên `1080×1920` bằng `imageSmoothingEnabled = false` / `image-rendering: pixelated`. Hệ số nguyên 6× đảm bảo mọi ô vuông pixel sắc lẹm tuyệt đối.
  - Lớp văn bản có dấu tiếng Việt (hộp thoại RPG, nhãn callout, HUD): vẽ trên lớp độ phân giải **`360×640` phóng nguyên `3×`** lên `1080×1920` theo đúng bội số nguyên của kích thước pixel bitmap font — nhờ vậy các dấu kép tiếng Việt (`ữ, ệ, ắ, ồ, ợ, ử`) sắc nét tuyệt đối, không bị bết hay rơi sang font hệ thống.
- **Font pixel tiếng Việt bundle cục bộ *(quyết định đề xuất của tôi — đã cập nhật sau Builder Check)*:**
  - Đóng gói cục bộ trong `engine/fonts/` cặp font mã nguồn mở **SIL OFL 1.1** có hỗ trợ đầy đủ bảng mã tiếng Việt:
    - **Hộp thoại JRPG & tiêu đề:** **`Fusion Pixel 12px Proportional`** (`TakWolf/fusion-pixel-font`, SIL OFL 1.1 — phủ 100% `Basic Latin`, `Latin-1`, `Latin Extended-A`, `Latin Extended Additional` và `Geometric Shapes` gồm `▶ ◀ ▼`). *(Builder cần kiểm thử thực tế 100% bộ ký tự tiếng Việt kể cả `Ơ/ơ, Ư/ư` trong lúc cài đặt; nếu phát hiện bất kỳ glyph nào thiếu, tự chọn phương án bổ sung/thay bằng font bitmap SIL OFL có đủ glyph trước khi khoá metric hộp thoại.)*
    - **HUD mốc thời gian, thanh chỉ số & nhãn phụ:** **`VT323`** (SIL OFL 1.1, hỗ trợ đầy đủ tiếng Việt).
- **Vùng an toàn cho Short (`Safe Zone`) *(quyết định đề xuất của tôi)*:**
  - Trên khung `1080×1920`, vùng chứa mọi HUD, hộp thoại và nhãn callout được khóa gọn trong:
    - Cách mép trên tối thiểu **`180px`** (tránh tên kênh/thanh tìm kiếm).
    - Cách mép dưới tối thiểu **`360px`** (tránh caption, tên nhạc, thanh tiến trình của TikTok/Reels/Shorts).
    - Cách mép phải tối thiểu **`160px`** (tránh cột nút Like/Comment/Share).
    - Cách mép trái tối thiểu **`48px`**.
  - `preview-keyframes.mjs` hỗ trợ cờ `--safe-zone` vẽ khung tham chiếu mờ để Agent và người dùng nhìn thấy ngay mọi rủi ro bị giao diện Short che khuất.
- **Các thành phần 16-bit RPG dùng chung:**
  - **Top-Left HUD:** nhãn mốc thời gian có biểu tượng pixel (`▶`, `▶▶`, `◀◀`) và 1–2 thanh chỉ số có thể thay đổi mượt theo tiến trình cảnh (ví dụ `SWELL`, `TEMP`, `ENERGY`, `PRESSURE` tuỳ chủ đề).
  - **JRPG Dialogue Box:** khung nền gradient xanh đậm/chàm, viền pixel kép trắng–cyan, chữ sắc nét có bóng đổ pixel, hiệu ứng đánh máy từng ký tự theo tiến trình cảnh và tam giác vàng `▼` nhấp nháy góc phải dưới. Tự động ngắt dòng an toàn và báo lỗi ở bước `validate-episode.mjs` nếu câu thoại vượt quá số dòng tối đa của hộp.
  - **Callout Labels:** nhãn chú thích viền đen + đường dẫn pixel mảnh kết thúc bằng chấm tròn trỏ đúng toạ độ chi tiết trên cảnh.
  - **Bộ nguyên liệu vẽ procedural & chuyển cảnh:** bảng màu 16-bit, dithering Bayer 4×4, hàm vẽ sprite từ ma trận ký tự ASCII, nền hạt/kết cấu hữu cơ, hệ hạt deterministic (`particleBurst`, `flowAlongPath`, `floatingFlakes`), vòng radar/pulse, hiệu ứng camera (`zoom`, `pan`, `shake`), chuyển cảnh **zoom tốc độ (radial speed-lines)** và **glitch tua ngược (`REWIND`)** khép kín về khung 0 tạo vòng lặp mượt.
- **Hợp đồng với `seek2mp4` & GitHub Pages:**
  - `player.html` nạp tập theo query `?episode=<slug>&timing=<url>&render=1` (dùng đường dẫn tương đối để chạy mượt cả ở local lẫn dưới base path `/super-dog/` trên GitHub Pages).
  - Khi `render=1`: ẩn toàn bộ UI điều khiển web, chỉ hiển thị sân khấu `1080×1920` toàn màn hình.
  - Công bố `window.ready` (chờ nạp module `scenes.mjs`, `meta.json`, `timing.json` và `document.fonts.ready`) và `window.seek(t)` / `window.__fx` theo chuẩn `seek2mp4`, đảm bảo thuần hàm theo `t`.

### 5.4. Đặc tả Pipeline Âm thanh & Combo TTS ONNX (`audio/`)

- **Cơ chế đồng bộ thời lượng (`timing.json`) — cốt lõi để không bao giờ lệch tiếng:**
  - Mỗi tập định nghĩa danh sách các cảnh `scenes[]`, mỗi cảnh có `id`, `defaultDuration`, `dialogue` (văn bản hiển thị & đọc), `ttsText` (tuỳ chọn nếu cần phiên âm/cách đọc riêng cho TTS khác với chữ hiển thị), `sfxCues[]`.
  - **Khi TTS tắt (`tts.enabled = false`):** `timing.json` lấy trực tiếp `defaultDuration` từng cảnh (kèm kiểm tra tốc độ gõ chữ đảm bảo người xem đủ thời gian đọc).
  - **Khi TTS bật (`tts.enabled = true`):**
    1. `audio/tts.py` kiểm tra `meta.lang` để định tuyến đúng engine:
       - **`lang === "vi"`:** dùng **`pnnbao97/VieNeu-TTS` v3 Turbo** (`Vieneu(mode="v3turbo", precision="fp32")`, ONNX CPU, 48 kHz, 25 giọng preset Bắc–Trung–Nam, mặc định `Hải Đăng`; hỗ trợ `tts.refAudio` nếu người dùng chỉ định clip công khai/CC0 trong `audio/voices/`).
       - **`lang === "en"`:** dùng **`Kokoro-82M`** (`kokoro-onnx`, Apache-2.0, ONNX CPU, 24 kHz → resample lên 48 kHz khi lưu WAV; mặc định giọng Mỹ rõ ràng ví dụ `af_heart` hoặc `am_michael`, hỗ trợ chọn bất kỳ voice ID nào của Kokoro).
    2. Sinh từng file `.wav` (48 kHz) cho mỗi cảnh có lời thoại (bỏ qua các cảnh chuyển tiếp thuần hình ảnh như cảnh zoom dive 1,5–2s).
    3. Đo chính xác thời lượng thật của từng file `.wav` và tính thời lượng cảnh = `max(defaultDuration, wavDuration + padBefore + padAfter)` *(mặc định `padBefore = 0.25s`, `padAfter = 0.45s` — quyết định của tôi)*, rồi ghi toàn bộ mốc `start`, `end`, `speechStart`, `speechEnd` ra `timing.json`.
    4. Cả bộ tổng hợp nhạc/SFX lẫn `seek2mp4` đều đọc chung `timing.json` này → hiệu ứng gõ chữ trong hộp thoại khớp theo `speechStart..speechEnd`, và giọng đọc không bao giờ bị cắt cụt hay đè sang cảnh kế tiếp.
- **Tổng hợp nhạc nền & SFX 16-bit (`synth16bit.mjs`):**
  - Sinh thẳng tín hiệu PCM 48 kHz bằng code Node.js (sóng vuông/pulse, tam giác, nhiễu trắng kiểu chip âm thanh SNES/GBA), không phụ thuộc file mẫu bản quyền hay Web Audio trình duyệt.
  - Gồm: (1) vòng nhạc nền chiptune nhẹ theo mood chủ đề (tự tính độ dài khớp tổng thời lượng `timing.json`), (2) tiếng bíp đánh máy nhẹ cho từng ký tự (tự tắt hoặc giảm rất nhỏ khi bật TTS để không tranh giọng đọc), và (3) bộ SFX 16-bit gọi theo tên sự kiện trong cảnh (`jab`, `spark`, `pulse`, `zoom_whoosh`, `pop`, `crack`, `glitch_rewind`, `alert`).
  - Dùng FFmpeg trộn nhạc nền + SFX + các đoạn giọng đọc đúng mốc `speechStart`, tự động giảm nhạc nền khi có lời thoại (volume/sidechain ducking) và chuẩn hoá âm lượng (`loudnorm`) ra `soundtrack.m4a`.

### 5.5. Đặc tả Skill/Plugin Antigravity (`/video16bit`)

- **Vị trí:** Đóng gói thành workspace plugin trong `.agents/plugins/video16bit/` (chứa `plugin.json`, `rules/AGENTS.md`, và `skills/video16bit/SKILL.md` cùng thư mục `references/`), để Antigravity tự động nhận diện ngay khi mở repo.
- **Cú pháp & tuỳ chọn người dùng có thể gõ tự nhiên:**
  - Ví dụ: `/video16bit mực xăm tồn tại trong da thế nào`
  - Ví dụ có tuỳ chọn: `/video16bit cách lò vi sóng làm nóng thức ăn, tiếng việt, có giọng đọc Mai Anh, 40s, auto`
  - Ví dụ tiếng Anh: `/video16bit how black holes evaporate, english, tts on`
  - Các tham số được hiểu từ câu lệnh tự nhiên *(giá trị mặc định là đề xuất của tôi)*:
    - `topic`: chủ đề video (bắt buộc).
    - `lang`: `vi` hoặc `en` (mặc định suy theo ngôn ngữ câu lệnh).
    - `tts`: bật/tắt (mặc định **tắt** — thuần 16-bit RPG giống mẫu; bật khi người dùng nhắc tới "giọng đọc" / "TTS" / "thuyết minh").
    - `voice`: tên preset của `VieNeu-TTS` (khi `vi`, mặc định `Hải Đăng`) hoặc voice ID của `Kokoro-82M` (khi `en`, mặc định `af_heart`).
    - `duration`: mục tiêu tổng thời lượng (mặc định ~35–45s).
    - `auto`: bỏ qua bước dừng duyệt nhanh và đẩy thẳng lên GitHub Actions (mặc định **tắt** — dừng duyệt 1 nhịp).
- **Quy trình thực thi của Agent trong `SKILL.md`:**
  1. **Nghiên cứu chủ đề:** tra cứu nhanh (nếu cần) để đảm bảo kiến thức khoa học/thực tế chính xác, chắt lọc 1 câu hook mạnh trong 3 giây đầu và 5–7 ý cốt lõi ngắn gọn dễ hình dung bằng thị giác.
  2. **Thiết kế kịch bản & viết tập `episodes/<slug>/`:** tạo `meta.json` (kèm caption & hashtags gợi ý đăng Short) và `scenes.mjs` sử dụng bộ công cụ `engine/`, đảm bảo mỗi cảnh có hình minh hoạ đặc trưng cho chủ đề (không lạm dụng hình khối vô nghĩa), HUD mốc thời gian/chỉ số có ý nghĩa và kết thúc bằng vòng lặp `REWIND`.
  3. **Kiểm tra cục bộ siêu nhẹ (vài giây, không cần cài TTS/FFmpeg/Electron):** chạy `validate-episode.mjs` (kiểm tra schema, cấu hình TTS, ước lượng nhịp chữ, pure `seek(t)`) và `preview-keyframes.mjs` (dùng Chrome hệ thống chụp 4–6 khung hình mẫu kèm lớp Safe Zone), tự xem lại hình ảnh bằng mắt (`view_file`) và tự sửa ngay nếu phát hiện chữ che, lỗi dấu, hình xấu hoặc tràn hộp thoại.
  4. **Nhịp duyệt nhanh 1 lần *(khi không có cờ `auto`)*:** trình bày ngắn gọn bảng kịch bản từng cảnh (mốc HUD + câu thoại) kèm 4–6 ảnh khung hình mẫu để người dùng gật đầu hoặc yêu cầu sửa 1 lượt.
  5. **Đẩy sang GitHub sản xuất E2E:** commit `episodes/<slug>/`, push lên `main` để kích hoạt GitHub Actions, và gửi người dùng link theo dõi run + link GitHub Release & GitHub Pages dự kiến.

### 5.6. Đặc tả GitHub Actions, Releases & GitHub Pages (Repo Public)

- **Workflow `.github/workflows/render-episode.yml`:**
  - **Kích hoạt:**
    - Tự động khi `push` lên `main` có thay đổi trong `episodes/**` (tự phát hiện danh sách `<slug>` vừa thêm/sửa để chỉ render tập đó).
    - Chạy thủ công `workflow_dispatch` với input `episode_slug` (để render lại bất kỳ tập nào khi cần, ví dụ sau khi nâng cấp engine).
  - **Cài đặt & Caching (tối ưu tốc độ trên `ubuntu-24.04` 4 vCPU):**
    - `actions/setup-node` (Node 22, bật `cache: npm`).
    - Cài gói Linux cho `seek2mp4` + `ffmpeg` (`libnss3 libgtk-3-0t64 libgbm1 libasound2t64 libxkbcommon0 libdrm2 ffmpeg`).
    - Cache Electron runtime của `seek2mp4`.
    - **Cài và cache TTS theo nhu cầu thực tế của tập:**
      - Nếu `tts.enabled === false`: bỏ qua hoàn toàn bước cài Python/TTS.
      - Nếu `tts.enabled === true && lang === "vi"`: cài `audio/requirements-vi.txt` (`vieneu`) + cache venv & `~/.cache/huggingface`.
      - Nếu `tts.enabled === true && lang === "en"`: cài `audio/requirements-en.txt` (`kokoro-onnx`) + cache venv & thư mục model Kokoro.
  - **Phát hành file `.mp4` (không làm phình repo Git):**
    - Tạo hoặc cập nhật GitHub Release với tag `ep-<slug>` (bằng `gh release`), đính kèm trực tiếp `<slug>.mp4`, `<slug>-thumb.png`, và `<slug>-timing.json`, đồng thời ghi caption/hashtags gợi ý vào phần mô tả Release.
    - Không commit `.mp4` hay `.wav` vào Git.
  - **Trang thư viện GitHub Pages (`site/` tại `/super-dog/`):**
    - Workflow gom `site/`, `engine/`, `episodes/` (và các `timing.json` tương ứng từ các Release hiện có) vào thư mục xuất bản tĩnh `_site/`, sinh `episodes.json` liên kết trực tiếp tới URL `.mp4` và thumbnail trên GitHub Releases, rồi deploy bằng `actions/upload-pages-artifact` + `actions/deploy-pages` (không tạo commit ngược vào lịch sử Git).
    - Giao diện tối ưu cho **màn hình điện thoại**: thẻ từng tập có thumbnail, tiêu đề, badge ngôn ngữ/TTS, trình phát `<video>` xem ngay từ GitHub Release (nhờ repo Public), nút **Tải MP4 trực tiếp**, nút **Copy Caption/Hashtags**, và nút **Xem tương tác** mở `engine/player.html?episode=<slug>` chạy bằng code ngay trên trình duyệt.

### 5.7. Tập mẫu kiểm chứng E2E

Giai đoạn xây dựng hệ thống sẽ kèm **1 tập mẫu hoàn chỉnh** (phong cách giải thích khoa học 16-bit tương đương độ phức tạp video mẫu) cùng **2 cấu hình kiểm thử ngắn** (hoặc chạy `workflow_dispatch` trên cả 3 chế độ) để xác minh trọn vẹn:
- **Cục bộ (Antigravity devbox):** chạy `validate-episode.mjs` và `preview-keyframes.mjs`, mở ảnh kiểm tra trực quan độ sắc nét pixel 6×, dấu tiếng Việt đầy đủ và vùng an toàn Safe Zone.
- **Trên GitHub Actions thật (sau khi chuyển repo sang Public và bật Pages):** xác nhận 3 đường chạy thực tế — (1) thuần 16-bit không TTS, (2) tiếng Việt có `VieNeu-TTS v3 Turbo` CPU `fp32`, và (3) tiếng Anh có `Kokoro-82M` ONNX CPU — kiểm tra `seek2mp4` không báo `STATIC_OUTPUT`, âm thanh khớp nhịp hộp thoại, GitHub Release có `.mp4` phát mượt và trang GitHub Pages hiển thị/chạy tương tác đúng dưới `/super-dog/`.

---

## 6. Tóm tắt các quyết định tôi đã tự chốt để tiện triển khai

Những chi tiết dưới đây không được nêu cụ thể trong trao đổi nên tôi đã chốt sẵn theo lựa chọn tốt nhất — bạn kiểm tra lại khi đọc và báo nếu muốn đổi bất kỳ điểm nào:

1. **Thông số khung hình:** `1080×1920`, `30 fps`, vẽ đồ hoạ pixel-art gốc trên lưới `180×320` phóng nguyên khối `6×`; lớp chữ có dấu vẽ trên lưới `360×640` phóng nguyên `3×` để dấu tiếng Việt sắc nét không bị bết.
2. **Font pixel tiếng Việt bundle cục bộ *(đã sửa sau Builder Check)*:** Thay ý tưởng ban đầu (`Pixelify Sans` — kiểm tra thực tế không hỗ trợ dấu tiếng Việt) bằng cặp font **SIL OFL 1.1** bundle cục bộ **`Fusion Pixel 12px Proportional`** (hộp thoại/tiêu đề) + **`VT323`** (HUD/nhãn).
3. **Vùng an toàn Short (Safe Zone):** Chừa lề trên `180px`, dưới `360px`, phải `160px`, trái `48px` cho mọi HUD, hộp thoại và nhãn callout.
4. **Mặc định lệnh `/video16bit`:** TTS mặc định **tắt** (chỉ bật khi câu lệnh yêu cầu giọng đọc), ngôn ngữ tự suy theo prompt, giọng mặc định `Hải Đăng` (tiếng Việt) / `af_heart` (tiếng Anh), mặc định **dừng duyệt 1 nhịp** gồm kịch bản tóm tắt + 4–6 ảnh khung hình mẫu (trừ khi gõ thêm `auto`).
5. **Cách đồng bộ khi bật TTS:** Thời lượng từng cảnh tự giãn bằng `max(defaultDuration, wavDuration + 0.7s đệm)` (`0.25s` trước + `0.45s` sau) để câu thoại không bao giờ bị cắt cụt hay đè cảnh.
6. **Phân vai chạy cục bộ vs CI *(đã làm rõ sau Builder Check)*:** Trên Antigravity devbox chỉ chạy kiểm tra tĩnh + chụp 4–6 khung hình mẫu bằng Chrome hệ thống (nhanh trong vài giây, không tải model TTS hay Electron); toàn bộ khâu TTS, `seek2mp4`, FFmpeg và xuất `.mp4` chỉ cần bảo đảm chạy chuẩn trên GitHub Actions `ubuntu-24.04`.
7. **Phát hành GitHub Pages không làm bẩn Git:** Dùng `actions/deploy-pages` từ thư mục build tĩnh (đính kèm `.mp4` trên GitHub Releases) thay vì commit `.mp4` hay branch `gh-pages` vào repo.

---

## 7. Những phần để lại cho người thực thi (What's Left to the Builder)

- Chi tiết thiết kế API nội bộ cho các hàm vẽ pixel-art, bảng màu, thuật toán dithering, thư viện sprite mẫu và bộ tổng hợp sóng âm 16-bit (ADSR, trình tự hợp âm chiptune, cân bằng dB giữa nhạc nền/SFX/TTS).
- Kiểm chứng thực tế 100% ký tự tiếng Việt (bao gồm `Ơ/ơ, Ư/ư`) của `Fusion Pixel 12px Proportional` khi tải file font và tự xử lý nếu cần biến thể/font bitmap SIL OFL bổ sung.
- Chi tiết cài đặt `preview-keyframes.mjs` bằng Chrome hệ thống (headless CLI / CDP nhẹ) để chụp ảnh cục bộ không cần Electron.
- Chi tiết cấu hình cache key của GitHub Actions, xử lý retry khi tải model Hugging Face/Kokoro, và bộ test tự động cho engine, validator và audio mixer.
- Chi tiết thiết kế giao diện CSS của trang thư viện `site/index.html` miễn tối ưu thao tác xem, tải `.mp4` và copy caption trên điện thoại.
