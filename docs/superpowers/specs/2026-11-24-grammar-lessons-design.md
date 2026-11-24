# Trang Ngữ pháp (học lý thuyết) — Design Spec

> Trang mới `pages/grammar/`. Dùng shell trang chung (`app-nav`, `.page`, tokens/components) như
> các trang khác — xem `2026-06-13-settings-redesign-design.md` cho page shell, style hiện tại là
> Cyber-Editorial (commit `a3d5e34`).

## 1. Ý định và lý do

Người dùng **tự học, muốn ôn lại cho chắc** ngữ pháp tiếng Anh đã từng học — không học từ đầu.
Extension đã có dịch, kiểm tra ngữ pháp, thẻ từ + ôn FSRS; còn thiếu chỗ ôn **lý thuyết**.
Bắt đầu với **12 thì**.

Vì là ôn lại, thứ khó không phải nhớ công thức mà là **phân biệt các thì** trong một câu cụ thể.
Mọi quyết định bên dưới ưu tiên điều đó.

## 2. Mục tiêu / Không làm / Thất bại nếu

**Mục tiêu**
- Trang riêng "Ngữ pháp": danh sách 12 thì → mở một thì xem cheat sheet → làm bài tập.
- Bài tập luyện phân biệt, mỗi câu có giải thích **vì sao**.
- Câu làm sai được ôn lại theo lịch FSRS; có "Ôn trộn" rút câu từ nhiều thì.
- Nội dung soạn sẵn, nằm trong extension, chạy offline, không gọi AI khi học.

**Không làm (bản này)**
- Không gọi Gemini/AI lúc học hay để tạo bài tập thêm.
- Chỉ tiếng Anh; không giao diện chọn ngôn ngữ.
- Chưa nối lỗi từ tab "Ngữ pháp" (kiểm tra) của popup sang bài học — để sau. Nhưng chừa đường: mở
  được một bài bằng URL (`grammar.html#<lessonId>`).
- Chưa có chủ đề ngoài 12 thì (bị động, điều kiện…) — nhưng schema không được khoá cứng vào "thì".
- Không đồng bộ giữa máy, không thống kê/biểu đồ.

**Thất bại nếu** (dù chạy được)
- Nội dung sai ngữ pháp hoặc giải thích sai → người học nhớ sai. Đây là rủi ro lớn nhất.
- Câu bài tập lẫn vào thẻ từ (màn Học, badge "đến hạn", export thẻ…).
- Bài học dài kiểu giáo trình — người ôn lại sẽ không đọc.
- Chấm đúng/sai quá khắt khe (sai vì viết hoa, dấu chấm, `’` vs `'`) làm người học bực.

## 3. Ràng buộc

- MV3, vanilla JS, không build, không dependency mới. Trang thêm = `.html/.js/.css` cùng tên.
- Theo design system hiện có (`shared/tokens.css`, `shared/components.css`, icons qua `data-icon`,
  animation tự động qua `shared/motion-fx.js` — class danh sách mới cần thêm vào `LP_ENTER`).
- Light/dark theo `globalTheme` như các trang khác.
- Mọi text nội dung đi qua `renderMarkdown` (đã escape) hoặc `textContent` — không `innerHTML` chuỗi thô.
- `node scripts/check.js` phải pass (kể cả phần kiểm tra dữ liệu bài học mới — §6).

## 4. Các cách đã cân nhắc

| | Cách | Đánh đổi |
|---|---|---|
| **A (chọn)** | Bài học là file dữ liệu JS trong `pages/grammar/lessons/`; trang tự xếp lịch bằng `shared/fsrs.js`, tiến độ trong `chrome.storage.local` | Tách hẳn khỏi thẻ từ, không đụng background/IndexedDB, mỗi thì một file dễ duyệt. Đổi lại: bài tập là dữ liệu JS, không phải văn bản trơn → bù bằng validate trong `check.js`. |
| B | Câu bài tập lưu như thẻ trong IndexedDB, dùng `getDueCards`/`reviewCard` | Phải nâng DB v4; câu ngữ pháp khác hẳn shape thẻ từ → mọi chỗ đọc thẻ phải lọc; dễ trộn — trái mục tiêu tách riêng. |
| C | Mỗi bài là `.md` thuần với cú pháp bài tập riêng | Dễ duyệt nhất, nhưng phải viết + bảo trì parser; gõ sai định dạng là hỏng âm thầm. |

Người dùng chọn **A**.

## 5. Những gì người dùng đã quyết

- Nội dung **soạn sẵn**: AI viết nháp → người dùng duyệt → lưu trong extension.
- **Trang riêng**, không phải tab trong trang Thẻ từ.
- **Chỉ tiếng Anh.**
- Bài học dạng **cheat sheet**: công thức 3 dạng câu (khẳng định / phủ định / nghi vấn), 2–4 cách
  dùng chính mỗi cách một ví dụ có dịch, dấu hiệu nhận biết, và mục **"Dễ nhầm với"**.
- 3 dạng bài tập, ~8–10 câu mỗi thì: **chia động từ** (gõ), **chọn thì đúng**, **tìm và sửa lỗi**;
  mỗi câu có giải thích vì sao.
- Câu sai vào lịch ôn FSRS riêng; nút **"Ôn trộn"** rút câu từ các thì.

Giao diện danh sách (đã thống nhất):

```
┌ Ngữ pháp ───────────────────────────── [Ôn hôm nay: 6] ┐
│ HIỆN TẠI          QUÁ KHỨ            TƯƠNG LAI          │
│ ▸ Đơn       ✓     ▸ Đơn       ✓      ▸ Đơn              │
│ ▸ Tiếp diễn       ▸ Tiếp diễn        ▸ Tiếp diễn        │
│ ▸ Hoàn thành ●    ▸ Hoàn thành       ▸ Hoàn thành       │
│ ▸ HT tiếp diễn    ▸ HT tiếp diễn     ▸ HT tiếp diễn     │
└─────────────────────────────────────────────────────────┘
  ✓ đã làm bài tập   ● có câu cần ôn
```

## 6. Thiết kế

### 6.1 File

```
pages/grammar/grammar.html   — shell trang + 3 view (danh sách / bài học / phiên làm bài)
pages/grammar/grammar.js     — render, chấm bài, FSRS, lưu tiến độ
pages/grammar/grammar.css
pages/grammar/lessons/<id>.js — mỗi bài một file, 12 file (present-simple.js, …)
```

`grammar.html` nạp: `shared/fsrs.js`, `pages/notes/markdown.js` (dùng `renderMarkdown`), 12 file
bài học, rồi `grammar.js`. Mỗi file bài học chỉ làm `(globalThis.GRAMMAR_LESSONS ||= []).push({...})`.
Thứ tự hiển thị lấy từ `group` + `order`, không phụ thuộc thứ tự nạp.

*(Quyết định của mình: mỗi bài một file để duyệt/sửa từng bài độc lập; dùng `push` vào mảng global
vì trang không có module bundler và file vẫn chạy được trong `node` cho `check.js`.)*

### 6.2 Schema bài học

```js
{
  id: 'present-perfect',            // ổn định, dùng trong URL và khoá tiến độ — không đổi sau khi phát hành
  title: 'Present Perfect',
  viTitle: 'Hiện tại hoàn thành',
  group: 'present',                 // 'present' | 'past' | 'future' — cột trên trang danh sách
  groupLabel: 'Hiện tại',
  order: 3,                         // thứ tự trong cột
  reviewed: false,                  // true khi người dùng đã duyệt nội dung (xem 6.7)
  md: `…`,                          // cheat sheet, Markdown (bảng GFM cho công thức)
  exercises: [ /* 8–10 câu, xem dưới */ ],
}
```

`group`/`groupLabel` là chuỗi tự do (không enum cứng trong code render) để sau thêm chủ đề khác
(vd `group: 'passive'`) mà không phải sửa trang.

**Cheat sheet (`md`)** theo khung cố định, ngắn — mục tiêu đọc trong ~1 phút:
1. `## Công thức` — bảng 3 dòng: Khẳng định / Phủ định / Nghi vấn, kèm ví dụ ngắn.
2. `## Khi nào dùng` — 2–4 gạch đầu dòng, mỗi dòng một ví dụ tiếng Anh + dịch.
3. `## Dấu hiệu nhận biết` — từ/cụm thường đi kèm.
4. `## Dễ nhầm với` — so với 1–2 thì gần nhất, mỗi cặp một cặp câu đối chiếu.

Giải thích bằng tiếng Việt, ví dụ bằng tiếng Anh.

**Bài tập** — 3 dạng, `id` ổn định dạng `<lessonId>:<số>`:

```js
// Chia động từ — gõ đáp án vào chỗ trống ___
{ id: 'present-perfect:1', type: 'conjugate',
  sentence: 'I ___ (live) here since 2015.',
  answers: ['have lived', "'ve lived"],          // mọi dạng chấp nhận được, gồm dạng viết tắt
  explain: '"since 2015" → hành động bắt đầu trong quá khứ và còn tiếp diễn → hiện tại hoàn thành.' }

// Chọn thì đúng
{ id: 'present-perfect:2', type: 'choose',
  sentence: 'She ___ to Japan three times.',
  options: ['went', 'has been', 'is going'],
  answer: 1,                                     // index trong options
  explain: '…' }

// Tìm và sửa lỗi — gõ lại cả câu đã sửa
{ id: 'present-perfect:3', type: 'fix',
  sentence: 'I have seen him yesterday.',
  answers: ['I saw him yesterday.'],
  explain: '"yesterday" là thời điểm xác định trong quá khứ → quá khứ đơn, không dùng hiện tại hoàn thành.' }
```

Mỗi bài nên có đủ cả 3 dạng. Ít nhất một nửa số câu nên là câu **đối chiếu** với thì dễ nhầm
(đúng tinh thần "phân biệt").

### 6.3 Chấm bài

So khớp `conjugate` / `fix` sau khi chuẩn hoá cả hai phía:
- trim, gộp nhiều khoảng trắng thành một, so không phân biệt hoa/thường;
- `’` `‘` → `'`;
- bỏ dấu câu cuối (`.` `!` `?`) và khoảng trắng trước nó.

Không tự suy ra dạng viết tắt — dạng nào chấp nhận thì liệt kê trong `answers`. Sai → hiện đáp án
đúng (phần tử đầu của `answers`) + `explain`. Đúng → vẫn hiện `explain` (ôn lại lý do cũng có ích).

`choose`: bấm một lựa chọn là chấm luôn.

*(Quyết định của mình: không chấm "gần đúng"/fuzzy — với ngữ pháp, sai một chữ thường chính là lỗi.)*

### 6.4 Tiến độ và lịch ôn

Một khoá `chrome.storage.local`:

```js
grammarProgress = {
  lessons: { [lessonId]: { doneAt: ISO, correct: n, total: n } },   // lần làm gần nhất
  items:   { [exerciseId]: { stability, difficulty, state, lapses, interval,
                             repetitions, lastReviewedAt, nextReviewAt } },
}
```

- Chấm bằng `FSRS.review(itemState, rating)`, rating như màn Học thẻ từ: **sai → Again, đúng → Good**.
- Một câu **chỉ vào `items` khi lần đầu bị làm sai** (câu luôn đúng không cần ôn). Đã vào rồi thì mọi
  lần làm sau (trong bài, ôn, ôn trộn) đều cập nhật lịch của nó.
- "Ôn hôm nay" = các `items` có `nextReviewAt <= now`, sắp theo hạn sớm nhất.
- `exerciseId` không còn trong nội dung (bài bị sửa/xoá câu) → bỏ qua khi đọc, không lỗi.
- Ghi `grammarProgress` sau mỗi câu trả lời (không đợi hết phiên) để đóng tab giữa chừng không mất.

### 6.5 Các view

Một trang, 3 view; URL hash quyết định view đầu: `#` trống → danh sách, `#<lessonId>` → bài học.
Nút Back của trình duyệt quay về danh sách.

1. **Danh sách** — 3 cột theo `group` (xếp chồng 1 cột ở màn hẹp). Mỗi dòng: tên Việt (+ tên Anh nhỏ),
   dấu ✓ nếu đã có `lessons[id].doneAt`, chấm ● nếu có câu đến hạn thuộc bài đó.
   Đầu trang: nút **"Ôn hôm nay (n)"** (ẩn/disabled khi n = 0) và **"Ôn trộn"**.
2. **Bài học** — tiêu đề, nhãn "Bản nháp" nếu `reviewed: false`, cheat sheet (`renderMarkdown`),
   nút **"Làm bài tập (n câu)"** cuối trang.
3. **Phiên làm bài** — dùng chung cho 3 nguồn câu: bài tập của một bài (theo thứ tự), "Ôn hôm nay",
   "Ôn trộn". Một câu mỗi lần: câu hỏi → trả lời → kết quả + giải thích → "Tiếp". Thanh tiến độ
   `3/10`. Hết phiên: tổng kết đúng/tổng, danh sách câu sai (câu + đáp án đúng), nút về danh sách /
   làm lại. Trong ôn, mỗi câu hiện tên thì nó thuộc về (để nhớ lại bối cảnh) — **trừ "Ôn trộn"**, vì
   tự nhận ra thì nào chính là bài luyện.

**Ôn trộn**: 10 câu ngẫu nhiên từ các bài đã có `doneAt`; nếu < 2 bài đã làm thì lấy từ tất cả bài.
Ưu tiên không lấy 2 câu liền nhau cùng một bài.

Phím tắt trong phiên: `Enter` = kiểm tra / tiếp; `1`–`3` chọn đáp án dạng `choose`.

### 6.6 Điều hướng

- Thêm mục **"Ngữ pháp"** (icon `graduation-cap`, đã có trong `shared/icons.js`) vào `app-nav` và
  `app-tabbar` của mọi trang có nav (flashcards, notes, history, settings) và trang mới. `study.html`
  không có `app-nav` (chỉ header `st-top` riêng) → không đụng.
- Popup: thêm vào thanh điều hướng chân popup. Popup chỉ rộng 360px, chữ mono — **phải kiểm tra
  5 mục vừa một hàng**; nếu không vừa, rút nhãn hoặc bỏ chữ giữ icon cho cả hàng (quyết định khi làm,
  ưu tiên giữ chữ).
- `manifest.json`: không cần thêm (trang mở bằng link trong extension). Không thêm phím tắt.

*(Quyết định của mình: nhãn nav là "Ngữ pháp" dù tab kiểm tra trong popup cũng tên "Ngữ pháp" — hai
chỗ ở hai nơi khác nhau, ngữ cảnh đủ rõ.)*

### 6.7 Nội dung và quy trình duyệt

- Builder (AI) viết nháp đủ 12 bài theo khung 6.2, tất cả `reviewed: false`.
- Trang hiện nhãn **"Bản nháp"** trên bài chưa duyệt — người dùng vẫn học được, và thấy ngay bài nào
  chưa kiểm.
- Người dùng đọc từng file `lessons/<id>.js`, sửa trực tiếp, đổi `reviewed: true`. Không có giao diện
  chỉnh sửa trong trang.

### 6.8 Kiểm tra dữ liệu (`scripts/check.js`)

Nạp các file `pages/grammar/lessons/*.js` trong `node` và báo lỗi nếu:
- `id` bài trùng, hoặc thiếu `title` / `viTitle` / `group` / `md`;
- `id` câu trùng hoặc không bắt đầu bằng `<lessonId>:`;
- thiếu `explain`;
- `conjugate`: `sentence` không chứa đúng một `___`, hoặc `answers` rỗng;
- `choose`: `< 2` options, hoặc `answer` không phải index hợp lệ;
- `fix`: `answers` rỗng, hoặc đáp án đầu (đã chuẩn hoá như 6.3) trùng với `sentence` đã chuẩn hoá
  (câu "sai" mà thật ra đúng).

Hàm chuẩn hoá đáp án dùng chung giữa `grammar.js` và `check.js` (đặt trong một file nhỏ cả hai nạp được,
hoặc export qua `globalThis` từ `grammar.js` — builder chọn).

### 6.9 Tài liệu

Cập nhật `.claude/CLAUDE.md`: mô tả trang Ngữ pháp, schema bài học, khoá `grammarProgress`, phần
check mới.

## 7. Để builder quyết

- Bố cục/CSS chi tiết trong khung Cyber-Editorial (class prefix `gr-`), animation (nhớ thêm class
  danh sách vào `LP_ENTER`). Class nào chỉ là hook JS, không có CSS, phải thêm vào `HOOKS` của
  `scripts/check.js`.
- Cách tổ chức code trong `grammar.js`, tên hàm.
- Số câu chính xác mỗi bài (8–10) và phân bổ giữa 3 dạng.
- Cách hiển thị chỗ trống `___` (ô input nằm trong câu hay ô riêng bên dưới).
