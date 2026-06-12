# Popup Redesign — Design System + UI/UX Spec

**Ngày:** 2026-06-13
**Phạm vi:** Spec đầu tiên trong loạt redesign UI/UX toàn hệ thống. Thiết lập design system dùng chung (`shared/theme.css`, `shared/icons.js`) và áp dụng cho popup chính (`pages/popup/`). Các trang khác (settings, flashcards, history, study) và floating UI trong `content.js` sẽ kế thừa design system này ở các spec sau.

## 1. Bối cảnh & động lực

Redesign nhằm giải quyết các vấn đề usability hiện tại:
- Popup chính quá chật, mọi chức năng (API key, upload ảnh, dịch, ngữ pháp) dồn cục trong 1 popup phải scroll nhiều.
- Điều hướng giữa các trang (popup/settings/flashcards/history/study) không nhất quán (vị trí icon, bộ icon khác nhau giữa các trang).
- Luồng thao tác (dịch → lưu flashcard → ôn tập, OCR → dịch) chưa mượt.

Phong cách mới: **thân thiện, sinh động** (lấy cảm hứng Duolingo/Memrise) nhưng gọn gàng/chuyên nghiệp — không phải app trẻ em. Theme mặc định chuyển từ **Dark → Light** (vẫn hỗ trợ Dark qua toggle).

Thiết kế chi tiết (high-fidelity) đã được tạo qua một bản handoff (`design_handoff_translator_popup` — `popup.jsx`, `icons.jsx`, README) theo đúng các token đã thống nhất. Spec này hệ thống hóa lại bản handoff đó thành kế hoạch áp dụng vào codebase vanilla JS hiện có, cộng với các quyết định bổ sung đã chốt trong buổi brainstorm.

## 2. Phạm vi

### Trong phạm vi
- **Mới**: `shared/theme.css` — design tokens (màu light/dark, typography, spacing, radius, shadow).
- **Mới**: `shared/icons.js` — bộ icon line-style (vanilla JS, không dùng React/lucide-react).
- **Viết lại**: `pages/popup/popup.html`, `pages/popup/popup.css`, `pages/popup/popup.js`.
- **Bổ sung nhỏ**: `src/background.js` — thêm detect ngôn ngữ nguồn vào `translateTextWithGemini()`.

### Ngoài phạm vi (để spec sau, kế thừa `shared/theme.css` + `shared/icons.js`)
- `pages/settings/`, `pages/flashcards/` (+ `study`), `pages/history/`.
- `src/content.js` — floating icon, popup dịch nhanh, hover tooltip trên web page.
- `landing/`.
- File icon extension (`assets/icons/*.png`) — giữ nguyên.
- `manifest.json` field `name` — giữ nguyên `"AI Translator & Grammar Check"` (không ảnh hưởng tên hiển thị trên Chrome Web Store/toolbar). Tên **"Lingo"** chỉ xuất hiện trong UI popup (header).

## 3. Design System Foundation (`shared/theme.css`)

### 3.1 Color tokens — Light (mặc định, `:root`)

| Token | Value |
|---|---|
| `--color-bg` | `#F5F7FE` |
| `--color-surface` | `#FFFFFF` |
| `--color-surface-alt` | `#EEF1FC` |
| `--color-border` | `#E2E6F5` |
| `--color-text-primary` | `#1E2138` |
| `--color-text-secondary` | `#6B7280` |
| `--color-primary` | `#4F6EF7` |
| `--color-secondary` | `#8B5CF6` |
| `--color-success` | `#22C55E` |
| `--color-error` | `#F43F5E` |
| `--color-warning` | `#F59E0B` |
| `--gradient-primary` | `linear-gradient(135deg,#4F6EF7,#8B5CF6)` |
| `--shadow-primary` | `0 6px 16px rgba(79,110,247,.28)` |
| `--shadow-card` | `0 1px 2px rgba(30,33,56,.04), 0 4px 14px rgba(30,33,56,.05)` |
| `--add-bg` | `rgba(34,197,94,.14)` |
| `--del-bg` | `rgba(244,63,94,.12)` |

### 3.2 Color tokens — Dark (`:root[data-theme="dark"]`)

| Token | Value |
|---|---|
| `--color-bg` | `#14162B` |
| `--color-surface` | `#1E2140` |
| `--color-surface-alt` | `#262A4D` |
| `--color-border` | `rgba(255,255,255,0.08)` |
| `--color-text-primary` | `#F1F3FF` |
| `--color-text-secondary` | `#9CA3C7` |
| `--color-primary` | `#7C8CFF` |
| `--color-secondary` | `#A78BFA` |
| `--color-success` | `#3DD66F` |
| `--color-error` | `#FB5C76` |
| `--color-warning` | `#FBB033` |
| `--gradient-primary` | `linear-gradient(135deg,#6C7FFF,#A78BFA)` |
| `--shadow-primary` | `0 6px 18px rgba(108,127,255,.40)` |
| `--shadow-card` | `0 1px 2px rgba(0,0,0,.25), 0 6px 18px rgba(0,0,0,.28)` |
| `--add-bg` | `rgba(61,214,111,.18)` |
| `--del-bg` | `rgba(251,92,118,.16)` |

> **Quy ước theme**: Light là mặc định (`:root`, không cần attribute). Dark dùng `:root[data-theme="dark"]`. Đây ngược với quy ước hiện tại của `popup.css` (dark mặc định, light cần `data-theme="light"`) — nhưng vì `shared/theme.css` là file mới chỉ `popup.html` include ở spec này, không xung đột với các trang khác cho tới khi chúng được migrate ở spec sau.

### 3.3 Typography
- Font: **Outfit** (Google Fonts, giữ nguyên `@import` hiện có).
- Weights dùng: 400 / 500 / 600 / 700 / 800. Heading 700–800, body 400–500.
- Font-size scale dùng trong UI: 10.5 / 11 / 11.5 / 12 / 12.5 / 13.5 / 14 / 14.5 / 15.5 / 16px.

### 3.4 Spacing scale
4 / 8 / 12 / 16 / 20 / 24 / 32 px.

### 3.5 Radius scale
- Input / button thường: **14px**
- Card (source, result, OCR): **20px**
- Popup ngoài: **26px**
- Nút chính & tabs: **pill (999px)**
- Icon button: **10–11px**
- Badge: **999px**

### 3.6 Icon system

Bộ icon line-style (stroke `currentColor`, `stroke-width="2"`, `stroke-linecap/linejoin="round"`, `viewBox="0 0 24 24"`), implement trong `shared/icons.js` dưới dạng các hàm trả về chuỗi SVG (vd. `icon('sun', {size: 16})` → trả `<svg>...</svg>`).

| Tên | Dùng cho | Nội dung SVG (path/shape) |
|---|---|---|
| `sun` | theme toggle (dark mode) | `<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>` |
| `moon` | theme toggle (light mode) | `<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>` |
| `alert-triangle` | banner thiếu API key | `<path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><path d="M12 9v4"/><path d="M12 17h.01"/>` |
| `volume` | Nghe (TTS) | `<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07M19.07 4.93a10 10 0 0 1 0 14.14"/>` |
| `trash` | Xóa text | `<polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><path d="M10 11v6M14 11v6"/>` |
| `image` | OCR | `<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.6"/><polyline points="21 15 16 10 5 21"/>` |
| `copy` | Copy kết quả | `<rect x="9" y="9" width="13" height="13" rx="2.5"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>` |
| `check` | "Đã copy", badge "Đã trích xuất" | `<polyline points="20 6 9 17 4 12"/>` |
| `star` | Lưu Flashcard (outline/filled qua `fill="currentColor"` hoặc `"none"`) | `<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>` |
| `settings` | Footer nav | `<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>` |
| `layers` | Footer nav (Flashcards) | `<polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/>` |
| `clock` | Footer nav (History) | `<circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15 14"/>` |
| `zap` | Model badge (filled) | `<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>` |
| `chevron-down` | Language select | `<polyline points="6 9 12 15 18 9"/>` |
| `loader` | Loading spinner (class quay `lp-spin`, 0.8s linear infinite) | `<path d="M21 12a9 9 0 1 1-6.22-8.56"/>` |
| `arrow-right` | Nút "Điền vào ô văn bản" (OCR) | `<line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/>` |
| `upload` | OCR dropzone | `<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>` |
| `globe` | Language select | `<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3a14 14 0 0 1 3.6 9A14 14 0 0 1 12 21a14 14 0 0 1-3.6-9A14 14 0 0 1 12 3z"/>` |
| `languages` | Logo + tab "Dịch" | `<path d="M4 5h7M9 3v2c0 4-2 7-5 8"/><path d="M5 9c0 2.5 3 4.5 6 5"/><path d="m13 21 4-9 4 9M14.5 17h5"/>` |
| `sparkle` | Badge "AI" | `<path d="M12 3l1.6 4.8L18 9l-4.4 1.2L12 15l-1.6-4.8L6 9l4.4-1.2L12 3z"/>` |
| `key-round` | Nút "Mở Settings" trong banner | `<circle cx="7.5" cy="15.5" r="4.5"/><path d="M10.5 12.5 20 3M16 7l2 2M13 10l2 2"/>` |

## 4. Layout tổng thể popup

- Surface: **width 400px** (380–420 chấp nhận), **height 600px**, `border-radius: 26px`, `overflow: hidden`.
- Cấu trúc flex dọc 3 phần: **Header** (cố định) · **Body** (`flex:1`, scroll dọc) · **Footer** (cố định).
- Nền popup: `--color-bg`. Header/Footer: nền `--color-surface`, border `--color-border` (tương ứng top/bottom).
- Body: `padding: 16px; display:flex; flex-direction:column; gap:14px`.

## 5. Components

### 5.1 Header
- Trái: logo mark 36×36px, `border-radius: 11px`, nền `--gradient-primary`, icon `languages` trắng 18px, shadow `--shadow-primary`. Cạnh đó: **"Lingo"** (16px/700) + subtitle **"AI Translator"** (11.5px/500, `--color-text-secondary`).
- Phải: nút toggle theme 34×34px, radius 11px, nền `--color-surface-alt`, viền `--color-border`; icon `moon` (ở light) / `sun` (ở dark) 16px. Hover → màu + viền `--color-primary`.

### 5.2 Banner thiếu API key
- Hiện khi `chrome.storage.local.get('apiKey')` rỗng/không tồn tại (check lúc mở popup + lắng nghe `chrome.storage.onChanged`).
- Nền `color-mix(in srgb, var(--color-warning) 12%, var(--color-surface))`, viền `color-mix(... 38%)`, radius 16px, padding `12px 13px`, flex ngang gap 11px.
- Icon `alert-triangle` 18px màu warning · text **"Chưa có API key"** (13.5px/600) + **"Thêm key để bật dịch & kiểm tra bằng AI."** (12px, secondary) · nút **"Mở Settings"** (icon `key-round` 14px, viền warning, nền surface, 12.5px/600 màu warning, radius 10px).
- Click "Mở Settings" → gửi action `openSettings` (đã có) để mở `settings.html` trong tab mới.

### 5.3 Source card (luôn hiển thị, không đổi khi chuyển tab)
- Card: nền `--color-surface`, viền `--color-border`, radius 20px, padding 14px, shadow `--shadow-card`.
- `<textarea>` trong suốt, không viền, 14.5px/line-height 1.55, 3 dòng, placeholder **"Dán hoặc gõ văn bản cần dịch…"**.
- Thanh dưới (border-top 1px, `margin-top:10px; padding-top:11px`):
  - Trái: bộ đếm `"<n> ký tự"` / `"Trống"` (11.5px/500, secondary).
  - Phải: 3 IconBtn (34×34, radius 10px, icon 18px): **Nghe** (`volume`) · **Xóa** (`trash`) · **Ảnh/OCR** (`image`, toggle inline panel — active state: nền `color-mix(primary 14%)`, màu primary).
  - IconBtn hover: nền `--color-surface-alt`, màu `--color-primary`.

### 5.4 OCR inline panel (hiện khi bấm icon Ảnh)
3 phase: **idle → loading → done**.
- **idle**: dropzone — nền surface, viền 2px dashed border, radius 18px, padding `22px 18px` (inline), cột giữa. Icon box 46×46 radius 14 nền surface-alt màu primary chứa `upload` 22px; title **"Kéo thả ảnh vào đây"** (14px/600); sub **"hoặc bấm để chọn / dán (Ctrl+V) — PNG, JPG"** (11.5px). Hover → viền primary, nền surface-alt.
- **loading**: viền solid primary; icon `loader` quay 26px; title **"Đang trích xuất văn bản…"** + tên file.
- **done**: card kết quả — badge **"✓ Đã trích xuất"** (success, icon `check`) + nút ghost nhỏ "Chọn ảnh khác"; ô text trích xuất (13.5px, nền surface-alt, radius 12px, padding `11px 13px`); nút primary-sm **"Điền vào ô văn bản"** + icon `arrow-right` → đổ text vào textarea source card & đóng panel.
- Animation entrance: `lp-rise 0.24s ease` (opacity + translateY 8px → 0).

### 5.5 Tabs (segmented pill) — "Dịch | Ngữ pháp"
- Container: nền `--color-surface-alt`, radius 999px, padding 5px, `display:grid; grid-template-columns: repeat(2,1fr); gap:4px`.
- Tab: 13.5px/600, padding `9px 6px`, radius 999px, icon 16px (`languages` / `check`) + label, màu secondary.
- **Active**: nền `--gradient-primary`, chữ trắng, shadow `--shadow-primary`. Hover (không active): màu text-primary.

### 5.6 Language select (tab Dịch)
- Flex, nền surface, viền border, radius 14px, padding ngang 12px, shadow `--shadow-card`. Icon `globe` 16px (secondary) bên trái; `<select>` 14px/600 (text-primary), `appearance: none`; icon `chevron-down` 15px tuyệt đối bên phải.
- **Options**: giữ nguyên 13 ngôn ngữ hiện có trong `popup.html` (en, vi, es, fr, de, it, pt, ru, ja, ko, zh, ar, hi) — chỉ áp style mới, không đổi danh sách.

### 5.7 Primary button (Dịch / Kiểm tra ngữ pháp)
- Nền `--gradient-primary`, chữ trắng 14.5px/700, padding `13px 22px`, radius pill, shadow `--shadow-primary`, gap 8px (icon + label).
- Hover (không disabled): `translateY(-1px)` + `filter: saturate(1.05)`. Active: về 0.
- **Disabled** (textarea trống): `opacity .5`, bỏ shadow, `cursor:not-allowed`.
- **Loading**: icon `loader` quay (`animation: rotate .8s linear infinite`) + label đổi thành "Đang dịch…" / "Đang kiểm tra…"; nút disabled trong lúc loading.
- Trong hàng có select (tab Dịch), nút `flex-shrink:0`. Biến thể nhỏ `lp-primary-sm` (padding `11px 18px`, 13.5px) dùng cho nút "Điền vào ô văn bản".

### 5.8 TranslateResult (chỉ render khi có kết quả)
- Card: surface, viền border, radius 20px, padding 15px, shadow `--shadow-card`. Entrance: `lp-rise 0.28s ease`.
- Header (flex space-between, margin-bottom 12px):
  - **Badge nguồn dịch** (radius 999px, 11.5px/700, padding `5px 10px`):
    - `ai` → nền `--gradient-primary`, chữ trắng, icon `sparkle` 12px, text "AI".
    - `mymemory` → nền `color-mix(secondary 14%)`, chữ secondary, text "MyMemory".
    - `google_dict` → nền surface-alt, chữ secondary, text "Google".
  - **Actions**: IconBtn **Nghe** (`volume`, TTS ngôn ngữ đích) · **Copy** (`copy`→`check` khi xong, đổi lại sau 1.4s) · **Lưu Flashcard**: nút 34×34 radius 10px viền border, icon `star` (outline→filled khi saved). Saved: màu warning, nền `color-mix(warning 14%)`, viền trong suốt.
- Body: text dịch 16px/500, line-height 1.6.
- Footer (border-top, margin-top 12px, padding-top 11px): trái `"{ngôn ngữ nguồn detect} → {ngôn ngữ đích}"` (11.5px/600 secondary); khi đã lưu hiện thêm `"✓ Đã lưu Flashcard"` (success) bên phải.

### 5.9 GrammarResult (diff, chỉ render khi có kết quả)
- Card giống TranslateResult. Header: badge **"{n} chỗ cần sửa"** (nền `color-mix(warning 16%)`, chữ warning) + nút ghost **"Copy bản đã sửa"** (`copy`→`check`, viền border, 12.5px/600).
- **Diff** (15.5px, line-height 1.7), render theo token từ kết quả grammar check hiện có:
  - phần đúng: text thường.
  - phần xóa/sai (`.lp-del`): màu `--color-error`, `text-decoration: line-through` (1.5px), opacity .8.
  - phần sửa/thêm (`.lp-add`): màu `--color-success`, nền `--add-bg`, radius 5px, padding `1px 4px`, weight 600.

### 5.10 Footer
- Trái: nav 3 mục **Settings / Flashcards / History** — icon (`settings`/`layers`/`clock`, 20px) trên, label 10.5px/600 dưới, padding `6px 11px`, radius 12px. Hover: nền `--color-surface-alt`. Click → giữ hành vi hiện tại (`openSettingsBtn`/`openFlashcardsBtn`/`openHistoryBtn`).
- Phải: badge model — icon `zap` (filled, 12px) + tên model dễ đọc (vd "Gemini 2.5 Flash"), màu secondary, nền `color-mix(secondary 12%)`, radius 999px, padding `6px 10px`. Click → giữ hành vi hiện tại (mở Settings để đổi model).

## 6. Information Architecture / Luồng sử dụng

Thứ tự các khối trong Body (từ trên xuống), tất cả trong vùng scroll:

1. **Banner thiếu API key** *(điều kiện)*
2. **Source card** *(luôn hiện)*
3. **OCR inline panel** *(điều kiện — mở khi bấm icon Ảnh, tự đóng sau khi điền text)*
4. **Tabs "Dịch | Ngữ pháp"**
5. **Action area** theo tab:
   - Tab Dịch: `[Language select] [nút Dịch]` → TranslateResult *(điều kiện)*
   - Tab Ngữ pháp: nút "Kiểm tra ngữ pháp" full-width → GrammarResult *(điều kiện)*

**Nguyên tắc cốt lõi**: Source card **không đổi** khi chuyển tab — 2 tab chỉ quyết định hành động + vùng kết quả bên dưới. Đổi tab giữ nguyên nội dung textarea.

## 7. Hành vi & tích hợp với code hiện có

| Khu vực mới | Tích hợp với code hiện có |
|---|---|
| Theme toggle | `globalTheme` trong `chrome.storage.local`; mặc định **`'light'`** nếu chưa có giá trị (thay vì `'dark'`). Dark mode → set `data-theme="dark"` trên root popup; Light → không set attribute. |
| Banner API key | Đọc `chrome.storage.local.get('apiKey')`; ẩn/hiện banner; nút "Mở Settings" dùng action `openSettings` có sẵn. |
| Source card — Nghe | Giữ `speechSynthesis`/`SpeechSynthesisUtterance` hiện có; `lang` theo ngôn ngữ nguồn detect (fallback `en-US`). |
| Source card — Xóa | Clear textarea + ẩn TranslateResult/GrammarResult hiện tại + reset `saved` state. |
| Source card — OCR | Toggle hiển thị OCR inline panel; logic upload/paste/drag-drop ảnh + `extractImageWithGemini` **giữ nguyên**, chỉ đổi UI/markup theo 5.4. |
| Tabs Dịch/Ngữ pháp | State `tab: 'translate' | 'grammar'`. Source text giữ nguyên khi đổi tab (không reset). |
| Translate flow | Giữ `callTranslateAPI` (cascading fallback MyMemory → Google Dict → Gemini). Mapping `source` response → badge: `mymemory`→`lp-badge-mymemory`, `google_dict`→`lp-badge-google`, `ai`→`lp-badge-ai`. |
| Lưu Flashcard *(mới)* | Click star → gửi action `saveFlashcard` (đã có trong `background.js`) với payload `{word: sourceText, translation: resultText, context: 'popup', example: sourceText, dictionary: []}`. Toggle icon outline/filled + hiện "✓ Đã lưu Flashcard" ở footer kết quả. |
| Grammar flow | Giữ `callGrammarCheckAPI` + logic build diff hiện có, render qua `.lp-del`/`.lp-add` theo 5.9. |
| Detect ngôn ngữ nguồn *(mới)* | `translateTextWithGemini()` trong `background.js`: thêm yêu cầu Gemini trả thêm trường `detectedLanguage` (tên ngôn ngữ nguồn, ví dụ "English") cùng lúc với bản dịch — không tốn thêm request. Với fallback MyMemory/Google Dict (không detect được) → hiển thị **"Tự động → {targetLang}"**. |
| Model badge | Hàm format tên model dễ đọc từ `geminiModel` (vd `gemini-2.5-flash` → "Gemini 2.5 Flash"). Giữ hành vi click hiện tại (mở Settings để đổi model). |
| Footer nav | Giữ hành vi `openSettingsBtn`/`openFlashcardsBtn`/`openHistoryBtn` hiện có, chỉ đổi markup/style theo 5.10. |

## 8. Edge cases & Error handling

1. **Kích thước popup**: 400px width (380–420 chấp nhận), height 600px, radius 26px — thay cho 450px / 500–600px hiện tại.
2. **Loading states**: nút primary (Dịch / Kiểm tra ngữ pháp) hiện icon `loader` quay + đổi label "Đang dịch…" / "Đang kiểm tra…", disabled trong lúc loading.
3. **Trạng thái rỗng**: chưa có kết quả → **ẩn hoàn toàn** TranslateResult/GrammarResult (không còn placeholder "Translation will appear here...").
4. **Lỗi API** (network, rate limit, key sai...): hiển thị **trong card kết quả** (thay vì alert/status riêng) — text màu `--color-error`, icon `alert-triangle` + message ngắn.
5. **Lỗi OCR**: panel quay về "idle", hiện thông báo lỗi ngắn trong dropzone.
6. **Bỏ `#status`**: khu vực status header hiện tại bị loại bỏ — mọi kết quả/lỗi phản ánh qua card kết quả.
7. **Khôi phục trạng thái khi mở lại popup**: giữ hành vi hiện tại — `savedSourceText`/`savedTranslation`/`savedTargetLang` trong `chrome.storage.local`, khôi phục textarea + kết quả khi mở popup lại (nếu có).
8. **Layout scroll**: Header & Footer `flex-shrink:0`; Body (`flex:1; overflow-y:auto`) chứa banner + source card + OCR panel + tabs + action/result.

## 9. Tóm tắt các quyết định đã chốt

- **Phương án bố cục**: Phương án 2 (2 tab "Dịch | Ngữ pháp" + OCR inline trong source card), theo đề xuất/recommendation trong bản handoff.
- **Branding**: tên **"Lingo"** + subtitle "AI Translator" hiển thị trong header popup; `manifest.json` giữ nguyên tên cũ.
- **Theme**: mặc định **Light**, vẫn hỗ trợ Dark qua toggle.
- **API key**: chuyển hẳn vào Settings; popup chỉ hiện banner cảnh báo khi thiếu key.
- **Ngôn ngữ**: giữ nguyên 13 ngôn ngữ hiện có trong dropdown, chỉ áp style mới.
- **Tính năng mới #1**: nút "Lưu Flashcard" trong TranslateResult của popup chính (trước đây chỉ có ở floating popup trong `content.js`).
- **Tính năng mới #2**: detect ngôn ngữ nguồn khi dịch bằng Gemini, hiển thị "{nguồn} → {đích}" ở footer kết quả.
- **Icon/logo extension**: không đổi (`assets/icons/*.png` giữ nguyên).
- **Icon trong UI**: chuyển từ emoji sang bộ icon line-style (Feather/Lucide-style) qua `shared/icons.js`.

## 10. Ngoài phạm vi / Future specs

- Áp dụng `shared/theme.css` + `shared/icons.js` cho: `settings.html`, `flashcards.html` + `study.html`, `history.html` — kèm chuẩn hóa nav bar nhất quán giữa các trang.
- Redesign floating UI trong `content.js` (icon nổi, popup dịch nhanh, hover tooltip) theo cùng design system.
- Redesign `landing/`.
- Khi các trang khác migrate sang `shared/theme.css`, cần thống nhất lại quy ước `:root` (light mặc định) trên toàn bộ extension — hiện tại có 2 quy ước song song (popup mới: light mặc định; các trang cũ: dark mặc định) do `shared/theme.css` chỉ được `popup.html` include ở spec này.
