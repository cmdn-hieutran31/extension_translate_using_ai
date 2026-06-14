# Settings Redesign — Design System + UI/UX Spec

**Ngày:** 2026-06-13
**Phạm vi:** Spec thứ hai trong loạt redesign UI/UX, kế thừa `shared/theme.css` + `shared/icons.js` đã thiết lập ở spec popup (`docs/superpowers/specs/2026-06-13-popup-redesign-design.md`). Áp dụng cho trang `pages/settings/` và đặt nền tảng "page shell" (header + nav cross-page) dùng chung cho `flashcards.html`/`history.html` ở các spec sau.

## 1. Bối cảnh & động lực

Sau khi popup được redesign theo design system mới (light mặc định, `shared/theme.css` + `shared/icons.js`), trang Settings hiện tại lộ ra các vấn đề:

- **Theme khác biệt hoàn toàn**: `settings.css` dùng theme "Aurora" riêng — dark mặc định, glass-morphism với 3 quầng sáng animation (`body::before/after`, `.container::before`), accent màu hồng/cyan/tím (`--accent-1/2/3`). Không liên quan tới `shared/theme.css`.
- **Icon là emoji**: 🔑⚙️📊⌨️ℹ️👁️🙈💾⭐️🕐 — không đồng bộ với bộ icon line-style mới của popup.
- **Header dạng "hero"**: logo 48px + `<h1>` lớn căn giữa, không có thanh điều hướng nhất quán với popup (popup có header gọn + footer nav 3 mục Settings/Flashcards/History).
- **Điều hướng rời rạc**: nút mở Flashcards/History là 2 icon-button tròn ở góc phải header, không có cách quay lại "trang chủ" (popup) hay biết đang ở trang nào.

Spec này:
1. Migrate `pages/settings/` sang `shared/theme.css` + `shared/icons.js`, light mặc định (giải quyết xung đột quy ước theme nêu ở popup spec §10).
2. Thiết kế lại 5 card hiện có (API Config, Features, Usage Statistics, Keyboard Shortcuts, About) theo design system mới.
3. Định nghĩa **page shell dùng chung** (`shared/page.css`): header full-width + nav cross-page (Settings/Flashcards/History) + toast — để `flashcards.html`/`history.html` tái dùng ở spec sau, giải quyết yêu cầu "chuẩn hóa nav bar nhất quán giữa các trang" (popup spec §10).

## 2. Phạm vi

### Trong phạm vi
- **Mới**: `shared/page.css` — page shell dùng chung cho các trang full-page (settings/flashcards/history): `.lp-page`, `.lp-page-header`, `.lp-page-nav`, `.lp-toast`.
- **Bổ sung**: `shared/icons.js` — thêm 8 icon mới (xem §3.6).
- **Viết lại**: `pages/settings/settings.html`, `pages/settings/settings.css`.
- **Sửa**: `pages/settings/settings.js` — chỉ phần render icon, theme toggle (đổi chiều default), không đổi logic nghiệp vụ (load/save settings, usage stats, OS shortcuts, toast).

### Ngoài phạm vi
- `pages/flashcards/` (+ `study.html`), `pages/history/` — sẽ tái dùng `shared/page.css` ở spec riêng.
- `src/content.js`, `landing/` — như popup spec §10.
- Logic nghiệp vụ: tính usage quota, danh sách ngôn ngữ/model, phát hiện OS cho shortcuts — giữ nguyên 100%.

## 3. Design System Foundation

### 3.1 Token màu, typography, spacing, radius

Kế thừa **toàn bộ** từ `shared/theme.css` (đã định nghĩa ở popup spec §3.1–§3.5) — không định nghĩa token mới. Settings.html sẽ `<link>` `shared/theme.css` **trước** `settings.css`, giống popup.

### 3.2 Resolve quy ước theme (popup spec §10)

`settings.css` hiện có bộ token riêng (`--bg-dark`, `--glass-*`, `--accent-1/2/3`, `--input-bg`) với **dark mặc định** (`:root[data-theme="light"]` mới là light). Spec này:

- **Xoá toàn bộ** token riêng + animation quầng sáng (`floatOrb`, `body::before/after`, `.container::before/after`) trong `settings.css`.
- Settings chuyển sang **light mặc định** giống popup: `:root` = light, `:root[data-theme="dark"]` = dark, dùng chung biến `globalTheme` trong `chrome.storage.local`.
- Từ đây, **toàn bộ extension đã thống nhất 1 quy ước** `:root` = light — không còn 2 quy ước song song.

### 3.3 Page shell mới (`shared/page.css`)

Popup là cửa sổ cố định 400×600px nên dùng cấu trúc 3 phần Header/Body/Footer trong `.lp-app`. Settings là **trang đầy đủ** mở trong tab riêng — cần "page shell" tương đương nhưng rộng hơn:

- `.lp-page` — `body`: `background: var(--color-bg); color: var(--color-text-primary); min-height: 100vh;`.
- `.lp-page-container` — `max-width: 840px; margin: 0 auto; padding: 0 var(--space-6) var(--space-7);`.
- `.lp-page-header` — thanh ngang full-width, sticky top, nền `--color-surface`, border-bottom `--color-border`, padding `14px var(--space-6)`, chứa:
  - **Trái**: logo mark 36×36 (giống popup §5.1: `--gradient-primary`, icon `languages` trắng) + tên **"Lingo"** (16px/700) + **tên trang hiện tại** thay cho subtitle cố định "AI Translator" (ví dụ "Cài đặt" cho settings, "Flashcards"/"Lịch sử" cho các trang sau).
  - **Phải**: `.lp-page-nav` (xem dưới) + nút theme toggle (34×34, giống `.lp-theme-toggle` của popup).
- `.lp-page-nav` — nhóm 3 nút điều hướng cross-page **Settings / Flashcards / History** (icon `settings`/`layers`/`clock` + label), dạng pill ngang:
  - Mỗi nút: `display:flex; align-items:center; gap:6px; padding:8px 14px; border-radius:var(--radius-pill); font-size:13px; font-weight:600; color:var(--color-text-secondary);`
  - **Trang hiện tại** (`.active`): nền `--gradient-primary`, chữ trắng, shadow `--shadow-primary`, không có con trỏ pointer (hoặc `cursor:default`), không gắn click handler.
  - Trang khác: hover → nền `--color-surface-alt`, màu `--color-text-primary`.
- `.lp-toast` — thay cho `.toast` cũ, giữ nguyên hành vi `showToast()` nhưng style theo token: nền `--color-surface`, border `--color-border`, `box-shadow: var(--shadow-card)`, viền trái 4px `--color-success` / `--color-error` theo loại.

> File này dùng chung cho settings/flashcards/history → đặt trong `shared/` (không phải `pages/settings/`) để các spec sau include lại, tránh trùng lặp CSS.

### 3.4 Bố cục card

Giữ pattern `.lp-card` từ popup (`--color-surface`, viền `--color-border`, `border-radius: var(--radius-card)`, `box-shadow: var(--shadow-card)`), **bỏ hiệu ứng hover translateY** của card cũ (không có trong popup, giữ đồng bộ). Mỗi card gồm:
- `.lp-card-header`: icon (20px, màu `--color-primary`) + tiêu đề (16px/700), `display:flex; align-items:center; gap:10px;`, `padding-bottom: var(--space-4); margin-bottom: var(--space-4); border-bottom: 1px solid var(--color-border);`.
- `.lp-card-body`: nội dung card, `padding: var(--space-6)` (cả header nằm trong cùng padding card, không tách `card-header`/`card-body` riêng như cũ).

### 3.5 Form controls dùng chung

- `<input>`/`<select>` dùng style giống `.lp-lang-select` của popup nhưng full-width: nền `--color-surface`, viền `--color-border`, `border-radius: var(--radius-input)`, padding `12px 14px`, `box-shadow: var(--shadow-card)`. Focus: viền `--color-primary` + `box-shadow: 0 0 0 3px color-mix(in srgb, var(--color-primary) 16%, transparent)`.
- `<select>` thêm icon `chevron-down` (15px, absolute, phải) giống popup §5.6; `<select>` ngôn ngữ đích thêm icon `globe` trái giống popup.
- Toggle switch (`.lp-toggle`): track `--color-surface-alt` → khi checked nền `--gradient-primary` + `box-shadow: var(--shadow-primary)`; thumb trắng tròn.

### 3.6 Icon mới cần bổ sung vào `shared/icons.js`

| Tên | Dùng cho | Nội dung SVG (path/shape) |
|---|---|---|
| `eye` | Hiện API key | `<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>` |
| `eye-off` | Ẩn API key | `<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/>` |
| `save` | Nút "Lưu cài đặt" | `<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/>` |
| `sliders` | Header card "Tính năng" | `<line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/>` |
| `bar-chart` | Header card "Thống kê sử dụng" | `<line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/>` |
| `keyboard` | Header card "Phím tắt" | `<rect x="2" y="4" width="20" height="16" rx="2" ry="2"/><line x1="6" y1="8" x2="6" y2="8"/><line x1="10" y1="8" x2="10" y2="8"/><line x1="14" y1="8" x2="14" y2="8"/><line x1="18" y1="8" x2="18" y2="8"/><line x1="6" y1="12" x2="6" y2="12"/><line x1="10" y1="12" x2="10" y2="12"/><line x1="14" y1="12" x2="14" y2="12"/><line x1="18" y1="12" x2="18" y2="12"/><line x1="7" y1="16" x2="17" y2="16"/>` |
| `info` | Header card "Giới thiệu" | `<circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/>` |
| `external-link` | Link ngoài trong "Giới thiệu" | `<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/>` |

**Icon tái dùng từ bộ hiện có**: `languages` (logo), `sun`/`moon` (theme toggle), `settings`/`layers`/`clock` (page nav), `key-round` (header card "API Configuration"), `chevron-down`/`globe` (select), `check` (toggle "đã lưu"/badge).

## 4. Layout tổng thể

- `.lp-page` (body): nền `--color-bg`, full width, `font-family: var(--font-family)`.
- `.lp-page-header`: sticky `top: 0`, full-width, nền `--color-surface`, `z-index: 10`.
- `.lp-page-container`: max-width 840px, căn giữa, chứa 5 card xếp dọc, `display:flex; flex-direction:column; gap: var(--space-6); padding-top: var(--space-6);`.
- `.lp-toast`: `position: fixed; bottom: 32px; left: 50%; transform: translateX(-50%);`, ẩn/hiện qua class `.show` (giữ animation hiện tại, chỉ đổi token màu).

## 5. Components

### 5.1 Page header
- Trái: logo mark 36×36 (`--gradient-primary`, icon `languages` 18px trắng) + cụm text: **"Lingo"** (16px/700) trên, **"Cài đặt"** (11.5px/500, `--color-text-secondary`) dưới.
- Phải: `.lp-page-nav` 3 nút **Settings** (active) / **Flashcards** / **History** → nút theme toggle (34×34, icon `moon`/`sun`, giống popup §5.1).
- Responsive: nếu width hẹp, `.lp-page-nav` label ẩn, chỉ giữ icon (giống footer nav popup khi cần).

### 5.2 Card "Cấu hình API" (icon `key-round`)
- Form-group **API Key**: label "API Key" (14px/600, `--color-text-secondary`) + `.lp-input-group` (flex gap 10px):
  - `<input id="apiKey" type="password">` style theo §3.5.
  - Nút icon `#toggleApiKey` (40×40, viền `--color-border`, radius `--radius-input`): icon `eye` (đang ẩn) / `eye-off` (đang hiện) — đổi qua `setIcon()`.
  - Help-text: "Lấy API key tại [Google AI Studio](https://aistudio.google.com/app/apikey)" — link màu `--color-primary`, gạch chân khi hover.
- Form-group **Ngôn ngữ đích**: `<select id="targetLang">` style `.lp-lang-select` (icon `globe` trái + `chevron-down` phải), giữ nguyên 13 ngôn ngữ.
- Form-group **Model Gemini**: `<select id="geminiModel">` cùng style, giữ nguyên `<optgroup>` Gemini 3.1 / Gemini 2.5. Help-text: "Flash nhanh hơn, Pro chính xác hơn."
- Nút **`#saveApiKey`**: `.lp-btn-primary.lp-btn-full`, icon `save` + label "Lưu cài đặt".

### 5.3 Card "Tính năng" (icon `sliders`)
- 3× `.lp-feature-item` (flex space-between, padding `var(--space-4) 0`, border-bottom `--color-border`, item cuối bỏ border):
  - Trái: tiêu đề (15px/600) + mô tả (13px, `--color-text-secondary`).
  - Phải: `.lp-toggle` (switch 48×26, theo §3.5).
- Giữ nguyên 3 mục: Grammar Check (`#grammarCheckEnabled`), Inline Translation (`#inlineTranslationEnabled`), Hover Translation (`#hoverTranslationEnabled`).

### 5.4 Card "Thống kê sử dụng" (icon `bar-chart`)
- `.lp-stats-grid`: `display:grid; grid-template-columns: repeat(3, 1fr); gap: var(--space-4);` — mỗi `.lp-stat-item`:
  - Nền `--color-surface-alt`, radius `var(--radius-input)`, padding `var(--space-4)`, text-align center.
  - Label (12px/600, `--color-text-secondary`), value (24px/700, `background: var(--gradient-primary)` + `-webkit-background-clip:text` giống `.stat-value` cũ).
  - `#myMemoryUsage` có thêm `.lp-stat-progress` (bar 6px, radius pill, nền `--color-border`, fill `--gradient-primary`; class `.warning`/`.danger` → fill `--color-warning`/`--color-error` ở 70%/90% — giữ nguyên ngưỡng).
  - `#grammarUsage` giữ chú thích "(Limit: 20/min)" nhỏ (11px, `--color-text-secondary`).
  - `#aiTranslateUsage` dạng "x / 20".
- `.lp-quota-info`: nền `color-mix(in srgb, var(--color-warning) 10%, var(--color-surface))`, viền `color-mix(... 30%)`, radius `var(--radius-input)`, padding `var(--space-3)`, text màu `--color-warning`, chứa text tĩnh "Quota reset vào lúc nửa đêm" + `#resetTime`.

### 5.5 Card "Phím tắt" (icon `keyboard`)
- `#osTabs`: 3 tab **mac/win/linux** dùng style `.lp-tabs`/`.lp-tab` (segmented pill, giống popup §5.5) nhưng `grid-template-columns: repeat(3, 1fr)`. Class/id giữ nguyên (`.os-tab`, `data-os`) để không phải sửa `settings.js`, chỉ áp style mới.
- `#shortcutList`: mỗi `.shortcut-item` = `<kbd>` (nền `--color-surface-alt`, radius 8px, font monospace) + mô tả (14px). `kbd.kbd-unset` (dòng "History" chưa gán phím) → màu `--color-warning`, viền `color-mix(in srgb, var(--color-warning) 30%, transparent)`, kèm `.shortcut-note` (12px, `--color-text-secondary`).

### 5.6 Card "Giới thiệu" (icon `info`)
- Đoạn văn: Author, Version, Description, Privacy note — 14px, `--color-text-secondary`, `line-height: 1.6`.
- `.lp-links`: `display:flex; flex-wrap:wrap; gap: var(--space-3);` — mỗi link: `.lp-btn-ghost` (giống popup, viền `--color-border`, nền `--color-surface`) + icon `external-link` 14px bên phải label. 3 link giữ nguyên: Gemini API Docs, LanguageTool, MyMemory API.

## 6. Information Architecture / Luồng sử dụng

Thứ tự nội dung trong `.lp-page-container` (từ trên xuống), tất cả luôn hiển thị (không có "tab"):

1. **Page header** (sticky) — luôn hiện, chứa branding + nav cross-page + theme toggle.
2. **Card "Cấu hình API"** — API key, ngôn ngữ đích, model, nút Lưu.
3. **Card "Tính năng"** — 3 toggle.
4. **Card "Thống kê sử dụng"** — 3 stat + quota info.
5. **Card "Phím tắt"** — OS tabs + danh sách shortcut.
6. **Card "Giới thiệu"** — thông tin app + link ngoài.
7. **Toast** *(điều kiện, fixed bottom)* — phản hồi khi lưu/đổi setting.

**Nguyên tắc cốt lõi**: Page header (branding + nav) tách biệt khỏi nội dung cuộn — chỉ `.lp-page-container` cuộn theo trang (page header `sticky`).

## 7. Hành vi & tích hợp với code hiện có

| Khu vực mới | Tích hợp với code hiện có |
|---|---|
| Theme toggle | Đổi default + chiều `data-theme` giống popup spec §7: mặc định **`'light'`** nếu `globalTheme` chưa có giá trị; dark → set `data-theme="dark"`, light → bỏ attribute. Cập nhật `updateThemeUI()` trong `settings.js` để gọi `setIcon(themeIcon, 'moon'|'sun', {size:16})` thay cho gán `innerHTML` path thủ công. Logic `chrome.storage.onChanged` cho `globalTheme` giữ nguyên. |
| API key visibility | `toggleApiKeyBtn` giữ handler đổi `apiKeyInput.type`; đổi `textContent = '🙈'/'👁️'` thành `setIcon(toggleApiKeyBtn, apiKeyVisible ? 'eye-off' : 'eye', {size:18})`. |
| Lưu cài đặt | `saveApiKeyBtn` giữ nguyên handler (`chrome.storage.local.set({apiKey, savedTargetLang, geminiModel})` + thông báo `settingsUpdated` tới các tab + `showToast`). Chỉ đổi markup nút theo §5.2. |
| Target language / Gemini model select | Giữ nguyên `<option>`/`<optgroup>` và 2 listener `change` (lưu `savedTargetLang`/`geminiModel` + toast). Chỉ áp style `.lp-lang-select`/`.lp-select` + icon `globe`/`chevron-down`. |
| 3 toggle Features | Giữ nguyên 3 listener `change` (lưu `grammarCheckEnabled`/`inlineTranslationEnabled`/`hoverTranslationEnabled` + notify tabs + toast). Đổi `.toggle`/`.slider` → `.lp-toggle`/`.lp-toggle-slider` theo token màu §3.5. |
| Usage Statistics | Giữ nguyên `loadUsageStats()`, `updateMyMemoryDisplay()`, `updateResetTime()`, `setInterval` 60s, listener `updateUsageStats`. Chỉ đổi class `.stat-*` → `.lp-stat-*`, progress bar dùng token `--gradient-primary`/`--color-warning`/`--color-error`. |
| OS tabs & shortcuts | Giữ nguyên IIFE `renderShortcuts()` (detect OS qua `navigator.platform`, `buildShortcuts()`, `render()`, toggle `.active` trên `.os-tab`). Chỉ restyle `.os-tabs`/`.os-tab` theo `.lp-tabs`/`.lp-tab` (3 cột) + `kbd`/`kbd-unset` theo token. |
| Cross-page nav (Flashcards/History) | Giữ nguyên `openHistoryBtn`/`openFlashcardsBtn` (`chrome.tabs.create(...)`). Di chuyển vào `.lp-page-nav`; thêm nút **Settings** ở trạng thái `.active` (current page, không gắn handler hoặc handler no-op). |
| Toast | Giữ nguyên `showToast()` (set `textContent`, toggle class, `setTimeout` 3000ms) và listener `reloadSettings`/`updateUsageStats`. Chỉ restyle `.toast` → `.lp-toast` theo token (`--color-surface`, `--color-success`, `--color-error`, `--shadow-card`). |
| Icon rendering | Thêm `<script src="../../shared/icons.js"></script>` trước `settings.js`; gọi `renderIcons()` trong `DOMContentLoaded` (giống popup) để render mọi `[data-icon]` — bao gồm 8 icon mới ở §3.6. |
| Logo/branding | Header dùng icon `languages` + gradient mark như popup (thay `<img src="../../assets/icons/icon48.png">`). File icon extension giữ nguyên, không đổi `manifest.json`. |

## 8. Edge cases & Error handling

1. **API key trống khi lưu**: `showToast('Please enter your API key', 'error')` — giữ nguyên, hiển thị qua `.lp-toast.error` (viền trái `--color-error`).
2. **Usage stat progress bar**: ngưỡng 70%/90% giữ nguyên, đổi màu sang `--color-warning`/`--color-error` (thay `#f59e0b`/`#ef4444` hard-code).
3. **Shortcut "History" chưa gán phím**: `<kbd class="kbd-unset">Not set</kbd>` + `.shortcut-note` — giữ nguyên nội dung, restyle theo `--color-warning`.
4. **Theme đồng bộ đa tab**: `chrome.storage.onChanged` cho `globalTheme` — giữ nguyên, đảm bảo settings/flashcards/history/popup luôn cùng theme.
5. **Responsive**: `.lp-page-container` max-width 840px nhưng co giãn 100% khi viewport < 840px; `.lp-stats-grid` → `repeat(2,1fr)` dưới breakpoint nhỏ (vd. 600px) để tránh stat-item quá hẹp.
6. **Page nav "Settings" active**: không gắn `chrome.tabs.create` (đang ở trang này) — tránh mở tab Settings trùng lặp.
7. **Toast nhiều lần liên tiếp**: giữ hành vi hiện tại (mỗi `showToast` reset `setTimeout`, có thể bị chồng nếu gọi liên tục — không thay đổi so với hiện trạng).

## 9. Tóm tắt các quyết định đã chốt

- **Theme**: Settings chuyển sang **light mặc định** (`:root`), dark qua `[data-theme="dark"]` — đồng bộ hoàn toàn với popup, dùng chung `globalTheme`. Xoá token/animation riêng của `settings.css` cũ.
- **Page shell dùng chung**: tạo `shared/page.css` (`.lp-page`, `.lp-page-header`, `.lp-page-nav`, `.lp-toast`) để flashcards/history tái dùng — giải quyết yêu cầu "nav bar nhất quán" ở popup spec §10.
- **Nav cross-page**: thanh nav 3 nút Settings/Flashcards/History trong page header, trang hiện tại hiển thị active (gradient), thay cho 2 icon-button rời rạc cũ.
- **Branding**: header dùng logo mark "Lingo" (icon `languages` + gradient) giống popup, thay icon PNG 48px + `<h1>` lớn. Subtitle đổi theo tên trang ("Cài đặt").
- **Icon**: chuyển toàn bộ emoji (🔑⚙️📊⌨️ℹ️👁️🙈💾⭐️🕐) sang `shared/icons.js`; bổ sung 8 icon mới (`eye`, `eye-off`, `save`, `sliders`, `bar-chart`, `keyboard`, `info`, `external-link`).
- **Logic nghiệp vụ**: giữ nguyên 100% — load/save settings, usage stats, OS shortcut detection, toast, notify tabs qua `settingsUpdated`/`updateUsageStats`/`reloadSettings`.
- **Card hover**: bỏ hiệu ứng `translateY` hover của card cũ, dùng `.lp-card` tĩnh như popup.

## 10. Ngoài phạm vi / Future specs

- Áp dụng `shared/page.css` (page header + nav cross-page + toast) cho `flashcards.html` + `study.html`, `history.html` — mỗi trang chỉ đổi subtitle ("Flashcards"/"Lịch sử") và `.active` trong `.lp-page-nav`.
- Redesign nội dung riêng của `flashcards.html` (grid 3D flip card, drawer dictionary) và `history.html` theo design system — chưa thuộc spec này.
- Redesign floating UI trong `content.js` và `landing/` — như popup spec §10.
