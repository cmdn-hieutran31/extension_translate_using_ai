# Brief cho Claude Design — Redesign toàn bộ UI "Lingo" (Chrome extension dịch & học từ vựng)

> Dán toàn bộ file này vào Claude Design. Khi xong, export handoff (HTML/CSS hoặc JSX + README tokens) vào thư mục `design_handoff/` của repo để triển khai.

## Sản phẩm
Lingo là Chrome extension giúp người Việt đọc web tiếng nước ngoài: dịch đoạn chọn, dịch khi rê chuột, kiểm tra ngữ pháp khi gõ, OCR ảnh, lưu từ thành flashcard và ôn tập theo lịch lặp lại ngắt quãng (FSRS). Người dùng mở nó hàng chục lần mỗi ngày → UI phải nhanh, gọn, dễ đọc, không màu mè.

## Định hướng thị giác (đã chốt)
- Phong cách: **tối giản, chuyên nghiệp** (tham khảo Linear, Notion, Raycast bản sáng). Không gradient, không nút hình viên thuốc tràn lan, không bóng đổ nặng.
- Màu nhấn duy nhất: **Indigo** — light `#4F46E5`, dark `#6366F1`. Còn lại là thang xám trung tính (zinc). Màu trạng thái: đúng (xanh lá), sai (đỏ), cảnh báo (hổ phách) chỉ dùng cho trạng thái.
- Font: **font hệ thống** (`-apple-system, "Segoe UI", system-ui`) — không tải web font.
- Bo góc nhỏ (6–10px), viền 1px mảnh, khoảng trắng rõ ràng, phân cấp chữ rõ.
- Có **cả Light và Dark** cho mọi màn hình (Light là mặc định trên trang extension).
- Toàn bộ chữ giao diện bằng **tiếng Việt**.

## Ràng buộc kỹ thuật
- Triển khai bằng HTML/CSS/JS thuần (không React, không build). Thiết kế nên diễn đạt được bằng CSS custom properties (tokens) + class đơn giản.
- Popup toolbar rộng **360px**, cao tối đa ~600px. Side Panel dùng **cùng màn hình popup** nhưng giãn theo chiều rộng 320–600px và full chiều cao.
- UI trên trang web nằm trong Shadow DOM, phải nổi bật trên mọi loại trang (nền trắng, nền tối, trang nhiều màu).
- Icon: bộ line icon kiểu Lucide (stroke 1.75–2px).

## Danh sách màn hình cần thiết kế (mỗi màn hình: Light + Dark)

### 1. Popup / Side Panel (màn hình quan trọng nhất)
- Header: logo + "Lingo", nút mở Side Panel (ẩn khi đang ở Side Panel), nút đổi giao diện sáng/tối.
- 3 tab: **Dịch | Ngữ pháp | Ảnh (OCR)**.
- Tab Dịch: chọn ngôn ngữ ("Tự nhận diện → Tiếng Việt", 13 ngôn ngữ đích), ô nhập (đếm ký tự, nghe, xoá), khung kết quả gồm: bản dịch, nhãn nguồn (Google / Chrome trên máy / MyMemory / Gemini AI), với từ đơn thì có nghĩa theo từ loại (Danh từ, Động từ…); hành động: nghe, copy, "Dịch lại bằng AI", "Lưu thẻ". Một nút chính "Dịch" (phím tắt ⌘/Ctrl+Enter).
- Tab Ngữ pháp: ô nhập + kết quả dạng diff (từ bị xoá gạch đỏ, từ thêm nền xanh) + copy bản sửa + "Kiểm tra sâu bằng AI".
- Tab Ảnh: vùng kéo-thả/dán/chọn ảnh, xem trước, văn bản trích xuất, nút "Dịch văn bản này".
- Banner khi chưa có Gemini API key (dẫn tới Cài đặt).
- Thanh dưới: Thẻ từ (badge số thẻ đến hạn) | Lịch sử | Cài đặt; hiển thị nhỏ tên model Gemini đang dùng.
- Trạng thái: rỗng, đang dịch (skeleton), lỗi (có nút thử lại), kết quả.

### 2. UI trên trang web (content script)
- Nút nhỏ xuất hiện cạnh vùng chọn.
- Popup dịch nhanh (~340px): tiêu đề hướng dịch + nhãn nguồn + đóng; bản dịch (hoặc nghĩa theo từ loại); thanh hành động: nghe, copy, "AI", "Lưu thẻ", đổi giao diện. Trạng thái đang dịch / lỗi.
- Tooltip dịch khi rê chuột lên câu (nhỏ, không che nội dung).
- Chấm báo ngữ pháp ở góc ô nhập đang gõ.
- Hộp thoại sửa ngữ pháp (diff, "Sao chép bản sửa", "Kiểm tra sâu (AI)").
- Toast thông báo (đã lưu thẻ, lỗi…).

### 3. Thanh điều hướng chung cho trang extension
Dùng chung cho Thẻ từ, Lịch sử, Cài đặt: logo + mục **Thẻ từ | Lịch sử | Cài đặt** + nút sáng/tối.

### 4. Thẻ từ (Flashcards)
- Thanh công cụ: tìm kiếm, số thẻ, Nhập/Xuất JSON, nút chính "Học ngay (N thẻ đến hạn)".
- Lưới thẻ: mặt trước = từ + câu ví dụ (từ được tô), mặt sau = nghĩa + từ loại; nút nghe; lật thẻ; sửa câu ví dụ; xoá. Hiển thị trạng thái ôn (mới / đang học / đến hạn sau X ngày).
- Ngăn chi tiết từ điển (drawer bên phải).
- Trạng thái rỗng (chưa có thẻ, có nút "Nhập từ file").
- Phân trang.

### 5. Học (Study session)
- Thanh trên: quay lại, tiến độ (3/12), sáng/tối.
- 8 dạng bài: chọn nghĩa đúng (4 lựa chọn), chọn từ đúng (ngược), gõ nghĩa, điền vào chỗ trống trong câu, nghe chọn từ, xếp chữ, nghe chép chính tả, nối từ–nghĩa.
- Phản hồi đúng/sai rõ ràng + nút "Tiếp tục (Enter)".
- Màn hình kết thúc: thống kê đúng/sai, danh sách từ sai, "Học tiếp" / "Về Thẻ từ".
- Gợi ý phím tắt (1–4 để chọn, Enter để tiếp).

### 6. Lịch sử
- Tìm kiếm, lọc theo nguồn (Tất cả / AI / Chrome / MyMemory / Google), Nhập / Xuất, Xoá tất cả.
- Danh sách nhóm theo ngày (Hôm nay, Hôm qua…): văn bản gốc, bản dịch, nhãn nguồn, tên miền trang web, thời gian; hành động copy / xoá / lưu thẻ.
- Trạng thái rỗng, phân trang.

### 7. Cài đặt
Bố cục 2 cột: menu mục bên trái, nội dung bên phải. Thay đổi **tự lưu** (có toast nhỏ), không cần nút "Lưu" chung.
- **API & Model**: danh sách Gemini API key (che bớt, xoá từng key, thêm key; giải thích xoay vòng key), chọn model (nhóm Flash Lite / Flash / Pro).
- **Dịch**: ngôn ngữ đích mặc định, engine dịch (Tự động / Gemini / Google / MyMemory / Chrome trên máy).
- **AI trên máy**: trạng thái 3 thành phần (nhận diện ngôn ngữ, dịch, ngữ pháp: sẵn sàng / chưa tải / không hỗ trợ), nút "Tải model", ghi chú yêu cầu phần cứng.
- **Tính năng**: bật/tắt kiểm tra ngữ pháp tự động, dịch khi chọn chữ, dịch khi rê chuột, nhắc ôn tập, mở Side Panel khi bấm icon.
- **Thống kê sử dụng**: số lượt AI dịch, kiểm tra ngữ pháp, MyMemory (thanh tiến độ theo giới hạn ngày), giờ reset.
- **Phím tắt**: danh sách phím tắt + link đổi phím tắt của Chrome.
- **Giới thiệu**: phiên bản, link tài liệu.

## Yêu cầu handoff
- Bảng design tokens (màu light/dark, chữ, khoảng cách, bo góc, bóng) dạng CSS custom properties.
- Các component dùng chung: nút (primary/secondary/ghost/icon), input, select, segmented tabs, toggle, badge nguồn, card, toast, empty state, skeleton.
- Mỗi màn hình ở trên, Light + Dark, kèm trạng thái chính.
