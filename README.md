# Hệ thống học tập trực tuyến tích hợp RAG

Website hỗ trợ học theo khóa học, làm bài kiểm tra, theo dõi kết quả và hỏi đáp dựa trên tài liệu. Hệ thống có ba vai trò: học viên, giảng viên và quản trị viên.

## Công nghệ

- Giao diện: HTML, CSS, JavaScript.
- Máy chủ: Node.js, Express.
- Cơ sở dữ liệu: MySQL 8.
- Hỏi đáp: truy xuất tài liệu theo chủ đề, sử dụng Gemini Embedding và Gemini Flash qua API.

## Chuẩn bị

Cần cài Node.js 18 trở lên, MySQL 8 và có kết nối Internet để sử dụng Gemini.

Tại thư mục dự án, cài các thư viện:

```powershell
npm install
```

Nếu chưa có tệp `.env`, sao chép tệp cấu hình mẫu và điền thông tin MySQL, mô hình embedding và mô hình trả lời:

```powershell
Copy-Item .env.example .env
```

Không đưa `.env` chứa mật khẩu hoặc khóa truy cập lên GitHub.

## Khởi tạo dữ liệu lần đầu

Trong MySQL Command Line Client, chạy các tệp sau bằng tài khoản có quyền tạo cơ sở dữ liệu:

```sql
SOURCE E:/datn/database/schema.sql;
SOURCE E:/datn/database/seed.sql;
```

Điều chỉnh đường dẫn nếu thư mục dự án không nằm tại `E:/datn`. Với cơ sở dữ liệu đã có từ phiên bản trước, chạy thêm `database/practice-migration.sql` nếu chưa có bảng lưu kết quả luyện tập và `database/chat-migration.sql` để tạo bảng lịch sử trợ lý. Xem `database/README.md` để tạo tài khoản kết nối cho ứng dụng.

Để bật chức năng quên mật khẩu trên cơ sở dữ liệu cũ, chạy thêm `SOURCE E:/datn/database/password-reset-migration.sql;` bằng tài khoản MySQL có quyền tạo bảng. Sau đó cấu hình `APP_BASE_URL` và các biến `SMTP_*` trong `.env` theo `.env.example`; chạy `npm run check:mail` để xác thực SMTP mà không gửi thư. Mã liên kết có hiệu lực 15 phút và chỉ dùng một lần. `APP_BASE_URL=http://127.0.0.1:3000` chỉ dùng được khi mở liên kết trên chính máy chạy website; khi triển khai trực tuyến cần dùng địa chỉ HTTPS thực tế.

Đối với cơ sở dữ liệu cũ, chạy thêm `SOURCE E:/datn/database/lesson-notes-migration.sql;` để bật ghi chú cá nhân và bài học yêu thích. Học viên chỉ xem được ghi chú của chính mình trong các khóa vẫn đang tham gia.

Để bật lịch sử thực hành JavaScript trên cơ sở dữ liệu cũ, chạy `SOURCE E:/datn/database/javascript-practice-migration.sql;` bằng tài khoản có quyền tạo bảng. Cài và mở Docker Desktop, sau đó tải image một lần bằng `docker pull node:22-alpine`. Mỗi lần chạy sử dụng container không có mạng, không gắn thư mục của máy, chạy bằng tài khoản không đặc quyền và có giới hạn thời gian, CPU, bộ nhớ và số tiến trình. Ba bài tập mẫu chỉ phục vụ luyện tập, kết quả không thay thế bài kiểm tra chính thức. Khi Docker hoặc image chưa sẵn sàng, website sẽ thông báo lỗi; đóng container không ảnh hưởng dữ liệu bài làm đã lưu.

Sau khi cấu hình `.env`, có thể khởi tạo dữ liệu mẫu JavaScript bằng `npm run seed:demo`. Lệnh này thiết lập lại một số thông tin tài khoản và tiến độ mẫu; không cần chạy lại mỗi lần mở website.

Khóa HTML, CSS, tài liệu tải lên, chỉ mục và dữ liệu được tạo trên website hiện nằm trong cơ sở dữ liệu hoặc thư mục dữ liệu của máy đang chạy. Các tệp seed hiện tại không tự tái tạo toàn bộ các nội dung này; cần sao lưu cơ sở dữ liệu và tài liệu tải lên khi chuyển máy.

## Chạy website

```powershell
npm run dev
```

Mở `http://127.0.0.1:3000`. Với dữ liệu mẫu đã khởi tạo, có thể đăng nhập bằng `hocvien@example.com`, `giangvien@example.com` hoặc `quantri@example.com`. Đây là các địa chỉ dùng để đăng nhập trên ứng dụng, không phải hộp thư thật.

Trong mục Ôn tập, hệ thống gợi ý thời điểm ôn dựa trên lần trả lời gần nhất và điểm nắm vững hiện tại: dưới 50% sau 1 ngày; từ 50% sau 3 ngày; từ 70% sau 7 ngày; từ 85% sau 14 ngày. Chủ đề chưa có kết quả được đánh dấu riêng. Đây là quy tắc gợi ý của hệ thống, không phải lịch đã được kiểm chứng qua thực nghiệm người học. Bài luyện tập ưu tiên câu dễ, trung bình hoặc khó theo điểm và dùng các mức khác nếu cần.

Mục Tiến độ hiển thị biểu đồ 20 lượt kiểm tra đã chấm gần nhất của học viên theo tỷ lệ điểm. Biểu đồ này thể hiện kết quả từng lượt, không phải lịch sử điểm nắm vững.

Trợ lý lưu hội thoại theo tài khoản. Khi hỏi tiếp trong cùng chủ đề, hệ thống dùng tối đa hai lượt hỏi–đáp gần nhất để hiểu ngữ cảnh; câu trả lời vẫn cần đối chiếu với học liệu và nguồn hiển thị. Học viên có thể tạo lại câu trả lời hoặc đánh giá mức hữu ích.

Giảng viên có thể vào Ngân hàng câu hỏi, chọn khóa học, chủ đề và độ khó, rồi chọn **Tạo câu hỏi nháp bằng AI**. Tài liệu của chủ đề cần được lập chỉ mục trước. Câu hỏi sinh ra gắn với một tài liệu nguồn và luôn ở trạng thái nháp; giảng viên phải đối chiếu nội dung, đáp án và lời giải trước khi duyệt. Thống kê trong ngân hàng câu hỏi dùng các lượt bài kiểm tra đã chấm và không bao gồm luyện tập.

Giảng viên có thể tải học liệu PDF, TXT, Markdown, Word (.docx) hoặc PowerPoint (.pptx), tối đa 5 MB, và gắn với chủ đề để lập chỉ mục. Với Word và PowerPoint, hệ thống trích xuất văn bản, giữ nguyên tệp gốc; ảnh, biểu đồ và bố cục không được đưa vào phần văn bản. PDF dạng ảnh chưa hỗ trợ nhận dạng chữ và cần chuyển thành văn bản trước.

Quản trị viên có thể xem trạng thái cấu hình Gemini, chỉ mục và thống kê tổng hợp RAG trên trang tổng quan. Số token chỉ cộng các phản hồi sinh câu trả lời mà Gemini có trả số liệu trong tối đa 5.000 lượt gần nhất; không gồm embedding, tạo câu hỏi hoặc lượt thiếu số liệu, không thể dùng làm tổng token hay chi phí thực tế. Nhật ký có thể bao gồm lượt kiểm thử và bảng điều khiển không tự kiểm tra kết nối Gemini. Mặc định nhật ký mới chỉ lưu số liệu tổng hợp, không lưu nội dung hỏi đáp hay danh tính. Nhật ký tạo trước bản cập nhật hoặc khi chủ động đặt `RAG_LOG_CONTENT=true` vẫn có thể chứa nội dung nhạy cảm; không đưa thư mục `data/rag-logs` lên GitHub hay chia sẻ công khai.

Các lệnh liên quan đến RAG:

```powershell
npm run check:models
npm run index
npm run eval:retrieval
```

Việc tạo lại chỉ mục cần cấu hình mô hình embedding phù hợp. `npm run eval:retrieval` dùng bộ kiểm thử có sẵn, không thay thế đánh giá với người học thực tế.

Để so sánh Gemini không dùng tài liệu và Gemini có RAG trên khóa JavaScript, chạy `npm run eval:generation -- --dataset test --scope course-topic --course-code JS_BASIC`. Kết quả và phiếu chấm thủ công được lưu trong `data/evaluation/runs`. Khi hạn mức Gemini không đủ cho cả bộ, có thể chia lượt bằng `--offset 0 --limit 10`, tiếp theo `--offset 10 --limit 10`. Nếu lượt bị gián đoạn, xem `evaluated_count` trong `results.json` rồi bắt đầu lượt sau tại `dataset_offset + evaluated_count`. Mỗi lượt được lưu riêng; chỉ kết luận cho toàn bộ bộ test khi đã tổng hợp đủ các câu, đối chiếu cấu hình và chấm thủ công. Các điểm trùng từ tự động không phải tỷ lệ trả lời đúng.

## Cấu trúc dự án

```text
database/             Cấu trúc cơ sở dữ liệu và dữ liệu khởi tạo
data/seed/            Dữ liệu nguồn để tạo bộ câu hỏi
data/generated/       Chủ đề, câu hỏi và bộ kiểm thử
documents/            Tài liệu học tập
public/               Giao diện website
  css/                Kiểu trình bày
  js/                 Mã giao diện theo nhóm chức năng
src/routes/           Các API của hệ thống
src/services/         Xử lý RAG, embedding và tính kết quả học tập
src/scripts/          Các lệnh tạo dữ liệu và đánh giá
tests/                Kiểm tra tự động
server.js             Khởi động máy chủ Express
```

Trong `public/js`, `core.js` chứa trạng thái và các hàm dùng chung; các tệp `dashboard.js`, `courses.js`, `users.js`, `rag.js`, `management.js`, `quiz.js` và `review.js` xử lý từng nhóm màn hình. `app.js` kết nối các sự kiện và khởi động giao diện.
# Cấu hình Gemini cho hỏi đáp RAG

Tạo API key tại Google AI Studio, kiểm tra dự án đang sử dụng Free tier, sau đó đặt các biến trong `.env` theo `.env.example`. Không đưa key lên GitHub. Gemini nhận các đoạn học liệu và câu hỏi cần thiết để trả lời; không tải lên nội dung nhạy cảm khi chưa được phép. Hạn mức và chính sách dữ liệu phụ thuộc Google và tài khoản sử dụng.

Sau khi cấu hình, dừng máy chủ và sao lưu cơ sở dữ liệu cùng thư mục `data/vector-store`. Chạy `npm run check:models` để kiểm tra quyền sử dụng hai mô hình; sau đó chạy `npm run index` để lập chỉ mục lại toàn bộ học liệu. Khi chỉ mục mới đã tạo thành công, chạy `npm start`. Chỉ mục BGE-M3 cũ không tương thích với Gemini; chương trình giữ một bản `.bak` khi thay chỉ mục. Không tải tài liệu hoặc chạy lập chỉ mục đồng thời trong khi chuyển đổi. Nếu thất bại, giữ cấu hình cũ và khôi phục chỉ mục cũ từ bản sao lưu.

Google Free tier có giới hạn và có thể thay đổi. Tham khảo [giá và hạn mức Gemini](https://ai.google.dev/gemini-api/docs/pricing). Chương trình không tự chuyển sang mô hình hoặc gói tính phí.

