# Hệ thống học tập trực tuyến tích hợp RAG

Website hỗ trợ học theo khóa học, làm bài kiểm tra, theo dõi kết quả và hỏi đáp dựa trên tài liệu. Hệ thống có ba vai trò: học viên, giảng viên và quản trị viên.

Khách chưa đăng nhập có thể xem, tìm kiếm và xem thông tin cơ bản của các khóa đã công bố trên trang chủ. Nội dung bài học và tài liệu chỉ được mở sau khi đăng nhập và có quyền với khóa học.

Trang tổng quan học viên sử dụng dữ liệu MySQL để hiển thị bài đã hoàn thành, bài học mở gần nhất, kết quả kiểm tra và chủ đề cần ôn. Khóa được tính là học hết bài khi mọi bài đã công bố trong khóa đều được đánh dấu hoàn thành; đây không phải chứng chỉ hoàn thành khóa học.

Để dùng kiểm duyệt trên cơ sở dữ liệu cũ, chạy `SOURCE E:/datn/database/course-reviews-migration.sql;` và `SOURCE E:/datn/database/lesson-revisions-migration.sql;`. Giảng viên gửi khóa nháp có ít nhất một bài học đã công bố; quản trị viên xem bản nội dung đã gửi, duyệt và công bố hoặc từ chối kèm lý do. Nếu tên, mô tả hoặc bài học thay đổi sau khi gửi, yêu cầu cần được từ chối và gửi lại. Với bài trong khóa đã công bố, thay đổi bài đang hoặc sẽ công bố được gửi thành bản sửa để quản trị viên duyệt trước khi áp dụng. Kiểm duyệt tài liệu, câu hỏi và thay đổi thông tin khóa sau công bố chưa có phiên bản riêng.

Để thêm video YouTube vào bài học, chạy `SOURCE E:/datn/database/lesson-videos-migration.sql;` sau hai migration kiểm duyệt nêu trên. Giảng viên nhập liên kết YouTube HTTPS, xem trước và lưu; bản sửa trong khóa đang công bố phải được duyệt. Video được nhúng từ YouTube, không tự trở thành học liệu được lập chỉ mục RAG.

Để dùng trung tâm hỗ trợ, chạy `SOURCE E:/datn/database/support-tickets-migration.sql;`. Người dùng gửi yêu cầu và theo dõi phản hồi; quản trị viên xem, phân loại ưu tiên và cập nhật trạng thái. Hiện phần trao đổi nhận văn bản, chưa hỗ trợ tệp đính kèm hoặc gửi thông báo qua email.

Để dùng thông báo trong website, chạy `SOURCE E:/datn/database/announcements-migration.sql;`. Quản trị viên chọn gửi toàn hệ thống, theo vai trò, khóa học hoặc người dùng; giảng viên chỉ gửi thông báo trong khóa phụ trách. Có thể lưu nháp, công bố, lưu trữ và đánh dấu đã đọc; chưa có gửi email hoặc hẹn giờ tự động.

Để lưu bài học AI cá nhân, chạy `SOURCE E:/datn/database/personal-ai-lessons-migration.sql;`. Học viên chọn chủ đề thuộc khóa đã tham gia; Gemini nhận mục tiêu và các đoạn học liệu được truy xuất. Bài tạo ra được lưu riêng theo học viên, có nguồn, đánh dấu đã học và đánh giá hữu ích. Câu trả lời AI chỉ để tham khảo và không tự cập nhật điểm nắm vững.

Để dùng luyện tập AI, chạy `SOURCE E:/datn/database/ai-practice-migration.sql;`. Học viên tạo bộ 5, 10, 15 hoặc 20 câu trắc nghiệm từ học liệu chủ đề; câu trả lời và lời giải chỉ xuất hiện sau khi nộp. Câu AI cần đối chiếu học liệu, có thể sai và không được đưa vào điểm chính thức hoặc điểm nắm vững. Chức năng hiện chỉ hỗ trợ trắc nghiệm bốn lựa chọn.

Để xem nhật ký thao tác quản trị, chạy `SOURCE E:/datn/database/audit-logs-migration.sql;`. Nhật ký ghi một số thao tác tài khoản, khóa học, kiểm duyệt và thông báo từ thời điểm bật tính năng; không chứa nội dung biểu mẫu hay mật khẩu. Việc ghi được thực hiện sau phản hồi, phụ thuộc kết nối MySQL và chưa bao phủ thao tác sao lưu hoặc khôi phục chạy bằng dòng lệnh.

Để dùng danh mục khóa học, chạy `SOURCE E:/datn/database/course-categories-migration.sql;`. Quản trị viên tạo danh mục cha/con, bật hoặc ẩn và gắn từng khóa học; khách có thể lọc khóa đã công bố theo danh mục đang hiển thị. Không thể xóa danh mục còn khóa học hoặc danh mục con. Đường dẫn ảnh được lưu để quản trị, chưa hiển thị trên trang chủ.

Trong phần kết quả của khóa học, giảng viên phụ trách hoặc quản trị viên có thể tải báo cáo XLSX và PDF. Báo cáo gồm tiến độ học viên đang tham gia, các lượt kiểm tra, bài tập đã chấm và điểm nắm vững có dữ liệu. Khoảng ngày chỉ lọc kết quả kiểm tra và thời gian chấm bài tập; tiến độ và mức nắm vững là trạng thái hiện tại. Mỗi mục tối đa 5.000 dòng. PDF cần phông Arial trên Windows hoặc DejaVu Sans trên Linux hỗ trợ tiếng Việt.

Giảng viên có thể tạo, sửa và xóa lớp trong khóa phụ trách, thêm học viên đã đăng ký khóa, phân nhóm và xem tiến độ, kết quả của các thành viên. Thống kê tính theo hoạt động trong toàn khóa, không phân biệt thời điểm vào lớp. Xóa lớp hoặc đưa học viên ra khỏi lớp không xóa điểm và tiến độ. Đối với cơ sở dữ liệu đã có, chạy `SOURCE E:/datn/database/course-classes-migration.sql;` và sau đó `SOURCE E:/datn/database/class-groups-migration.sql;` bằng tài khoản MySQL có quyền tạo bảng.

Trong mục Yêu cầu duyệt bài, giảng viên có thể gửi duyệt khôi phục một bản sửa bài học đã được duyệt trước đó. Nội dung hiện tại chỉ thay đổi sau khi quản trị viên đồng ý. Các bản sửa chưa từng được lưu và phiên bản của tài liệu tải lên chưa được quản lý bằng chức năng này.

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

Nếu chưa có tệp `.env`, sao chép tệp cấu hình mẫu:

```powershell
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
```

Mở `.env` và điền:

- `AI_PROVIDER=gemini` và `GEMINI_API_KEY`: tạo khóa tại [Google AI Studio](https://aistudio.google.com/apikey). Mô hình và số chiều mặc định đã có trong tệp mẫu.
- `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`: thông tin kết nối MySQL trên máy của bạn. Sau khi tạo cơ sở dữ liệu, xem `database/README.md` để tạo tài khoản ứng dụng có quyền phù hợp.
- `JWT_ACCESS_SECRET`: chuỗi ngẫu nhiên dài ít nhất 32 ký tự, tự tạo riêng cho máy của bạn.
- `SMTP_*`: chỉ cần cấu hình nếu muốn dùng chức năng quên mật khẩu qua email.

Không đưa `.env` chứa mật khẩu hoặc khóa truy cập lên GitHub. Các chức năng AI của cấu hình này dùng Gemini API, không cần khởi động Ollama.

## Khởi tạo dữ liệu lần đầu

Trong MySQL Command Line Client, chạy các tệp sau bằng tài khoản có quyền tạo cơ sở dữ liệu:

```sql
SOURCE E:/datn/database/schema.sql;
SOURCE E:/datn/database/seed.sql;
```

Điều chỉnh đường dẫn nếu thư mục dự án không nằm tại `E:/datn`. Với cơ sở dữ liệu đã có từ phiên bản trước, chạy thêm `database/practice-migration.sql` nếu chưa có bảng lưu kết quả luyện tập và `database/chat-migration.sql` để tạo bảng lịch sử trợ lý. Xem `database/README.md` để tạo tài khoản kết nối cho ứng dụng.

Để bật chức năng quên mật khẩu trên cơ sở dữ liệu cũ, chạy thêm `SOURCE E:/datn/database/password-reset-migration.sql;` bằng tài khoản MySQL có quyền tạo bảng. Sau đó cấu hình `APP_BASE_URL` và các biến `SMTP_*` trong `.env` theo `.env.example`; chạy `npm run check:mail` để xác thực SMTP mà không gửi thư. Mã liên kết có hiệu lực 15 phút và chỉ dùng một lần. `APP_BASE_URL=http://127.0.0.1:3000` chỉ dùng được khi mở liên kết trên chính máy chạy website; khi triển khai trực tuyến cần dùng địa chỉ HTTPS thực tế.

Đối với cơ sở dữ liệu cũ, chạy thêm `SOURCE E:/datn/database/lesson-notes-migration.sql;` để bật ghi chú cá nhân và bài học yêu thích. Học viên chỉ xem được ghi chú của chính mình trong các khóa vẫn đang tham gia.

Để bật mục tiêu luyện tập hằng ngày trên cơ sở dữ liệu cũ, chạy `SOURCE E:/datn/database/study-goals-migration.sql;`. Trong mục Tiến độ, học viên tự đặt mục tiêu từ 1 đến 100 lượt trả lời mỗi ngày. Biểu đồ dựa trên lượt luyện tập và câu có đáp án trong bài kiểm tra đã chấm thuộc khóa đang tham gia, theo giờ Việt Nam; đây không phải thời gian học.

Để dùng lộ trình học trên cơ sở dữ liệu cũ, chạy `SOURCE E:/datn/database/learning-paths-migration.sql;`. Giảng viên tạo và sắp xếp lộ trình từ các khóa mình phụ trách. Học viên đăng ký lộ trình và chủ động tham gia từng khóa học. Trạng thái học hết một khóa dựa trên việc đánh dấu hoàn thành tất cả bài học đã công bố, không phải chứng chỉ.

Để dùng bài tập trên cơ sở dữ liệu cũ, chạy `SOURCE E:/datn/database/assignments-migration.sql;` và `SOURCE E:/datn/database/assignment-grading-history-migration.sql;`. Giảng viên tạo bài tập, thiết lập hạn nộp, xem các lần nộp và chấm bài; hệ thống lưu lịch sử các lần chấm kể từ khi bật tính năng này. Bài tập chỉ sửa được khi học viên chưa lưu hoặc nộp bài. Nút gợi ý AI gửi yêu cầu, tiêu chí và tối đa 1.400 ký tự bài làm tới Gemini qua RAG của chủ đề; nội dung cần được giảng viên kiểm tra và không tự cập nhật điểm. Nội dung bài nộp hiện nhận văn bản hoặc mã nguồn nhập trực tiếp; chưa hỗ trợ tải tệp hoặc chấm theo từng tiêu chí.

Để bật lịch sử thực hành JavaScript trên cơ sở dữ liệu cũ, chạy `SOURCE E:/datn/database/javascript-practice-migration.sql;` bằng tài khoản có quyền tạo bảng. Cài và mở Docker Desktop, sau đó tải image một lần bằng `docker pull node:22-alpine`. Mỗi lần chạy sử dụng container không có mạng, không gắn thư mục của máy, chạy bằng tài khoản không đặc quyền và có giới hạn thời gian, CPU, bộ nhớ và số tiến trình. Ba bài tập mẫu chỉ phục vụ luyện tập, kết quả không thay thế bài kiểm tra chính thức. Khi Docker hoặc image chưa sẵn sàng, website sẽ thông báo lỗi; đóng container không ảnh hưởng dữ liệu bài làm đã lưu. Nút **Nhờ AI gợi ý** gửi đề bài và đoạn code đến Gemini; gợi ý cần được đối chiếu với kết quả chạy.

Sau khi cấu hình `.env`, khởi tạo dữ liệu mẫu trên **cơ sở dữ liệu mới**:

```powershell
npm run seed:demo
npm run import:questions
npm run seed:html-css
npm run check:models
npm run index
```

`seed:demo` tạo tài khoản và dữ liệu JavaScript mẫu; lệnh này có thể đặt lại mật khẩu các tài khoản demo và tiến độ mẫu, nên không chạy tùy tiện trên cơ sở dữ liệu đang sử dụng. `import:questions` bổ sung các câu JavaScript còn thiếu ở trạng thái nháp để giảng viên kiểm tra trước khi duyệt. `seed:html-css` chỉ tạo hai khóa HTML/CSS nếu chưa tồn tại, không ghi đè khóa đã có. Các tài liệu được lập chỉ mục bằng Gemini trong bước `npm run index`; bước này sử dụng hạn mức API và cần Internet.

Kho mã nguồn có bộ dữ liệu mẫu cho JavaScript, HTML và CSS. Nội dung người dùng tự tạo, tài liệu tải lên và lịch sử học tập trên một máy không nằm trong bộ mẫu; muốn chuyển những dữ liệu đó cần sử dụng bản sao lưu riêng.

## Chạy website

```powershell
npm run dev
```

Mở `http://127.0.0.1:3000`. Sau `seed:demo`, có thể sử dụng các tài khoản kiểm thử sau trên máy cục bộ:

| Vai trò | Email | Mật khẩu mẫu |
| --- | --- | --- |
| Học viên | `hocvien@example.com` | `Student@12345` |
| Giảng viên | `giangvien@example.com` | `Teacher@12345` |
| Quản trị viên | `quantri@example.com` | `Admin@12345` |

Đây là tài khoản mẫu, không phải hộp thư thật. Đổi mật khẩu nếu triển khai ở môi trường có người dùng khác. Tài khoản học viên có thể tham gia các khóa HTML/CSS từ mục Tìm khóa học.

Trong mục Ôn tập, hệ thống gợi ý thời điểm ôn dựa trên lần trả lời gần nhất và điểm nắm vững hiện tại: dưới 50% sau 1 ngày; từ 50% sau 3 ngày; từ 70% sau 7 ngày; từ 85% sau 14 ngày. Chủ đề chưa có kết quả được đánh dấu riêng. Đây là quy tắc gợi ý của hệ thống, không phải lịch đã được kiểm chứng qua thực nghiệm người học. Bài luyện tập ưu tiên câu dễ, trung bình hoặc khó theo điểm và dùng các mức khác nếu cần.

Khi làm bài kiểm tra, thứ tự câu hỏi được sắp xếp riêng theo lượt làm và giữ ổn định khi tải lại; các phương án của mỗi câu giữ nguyên thứ tự. Nội dung câu hỏi nên độc lập, không tham chiếu số câu khác. Lịch sử kết quả hiển thị theo thứ tự của lượt; các lượt đã tạo trước khi bổ sung chức năng này cũng có thể được sắp xếp lại khi xem lịch sử. Giới hạn thời gian, số lượt và việc đổi thứ tự chỉ là các biện pháp hỗ trợ, không ngăn được mọi hình thức gian lận.

Mục Tiến độ hiển thị biểu đồ 20 lượt kiểm tra đã chấm gần nhất của học viên theo tỷ lệ điểm. Biểu đồ này thể hiện kết quả từng lượt, không phải lịch sử điểm nắm vững.

Trợ lý lưu hội thoại theo tài khoản. Khi hỏi tiếp trong cùng chủ đề, hệ thống dùng tối đa hai lượt hỏi–đáp gần nhất để hiểu ngữ cảnh; câu trả lời vẫn cần đối chiếu với học liệu và nguồn hiển thị. Học viên có thể tạo lại câu trả lời hoặc đánh giá mức hữu ích.

Giảng viên có thể vào Ngân hàng câu hỏi, chọn khóa học, chủ đề và độ khó, rồi chọn **Tạo câu hỏi nháp bằng AI**. Tài liệu của chủ đề cần được lập chỉ mục trước. Câu hỏi sinh ra gắn với một tài liệu nguồn và luôn ở trạng thái nháp; giảng viên phải đối chiếu nội dung, đáp án và lời giải trước khi duyệt. Thống kê trong ngân hàng câu hỏi dùng các lượt bài kiểm tra đã chấm và không bao gồm luyện tập.

Giảng viên có thể tải học liệu PDF, TXT, Markdown, Word (.docx) hoặc PowerPoint (.pptx), tối đa 5 MB, và gắn với chủ đề để lập chỉ mục. Với Word và PowerPoint, hệ thống trích xuất văn bản, giữ nguyên tệp gốc; ảnh, biểu đồ và bố cục không được đưa vào phần văn bản. PDF dạng ảnh chưa hỗ trợ nhận dạng chữ và cần chuyển thành văn bản trước.

Sau khi làm bài kiểm tra hoặc luyện tập, học viên có thể chọn **Báo lỗi câu hỏi** và mô tả vấn đề. Giảng viên phụ trách xem báo cáo, cập nhật trạng thái và phản hồi; học viên theo dõi trong mục cùng tên. Trên cơ sở dữ liệu cũ, chạy `SOURCE E:/datn/database/question-reports-migration.sql;` trước khi sử dụng.

Để sao lưu cục bộ, dừng website để hạn chế dữ liệu và học liệu bị thay đổi trong lúc sao lưu, sau đó chạy `npm run backup`. Bản sao gồm MySQL, thư mục `documents` và chỉ mục hiện có, lưu tại `backups/` và không được đẩy lên Git. Có thể đặt đường dẫn khác bằng `npm run backup -- --output E:/thu-muc-sao-luu`. Bản sao chứa dữ liệu cá nhân, cần giữ riêng; không sao chép tệp `.env` hoặc khóa API vào đó. Khôi phục cần tài khoản có quyền trong MySQL: tạo cơ sở dữ liệu đích, chọn cơ sở dữ liệu bằng `USE`, chạy `SOURCE duong-dan/database.sql;`, sau đó phục hồi `documents` và `vector-store/index.json` tương ứng. Thử phục hồi trên cơ sở dữ liệu riêng trước khi thay dữ liệu đang dùng.

Quản trị viên có thể xem trạng thái cấu hình Gemini, chỉ mục và thống kê tổng hợp RAG trên trang tổng quan. Số token chỉ cộng các phản hồi sinh câu trả lời mà Gemini có trả số liệu trong tối đa 5.000 lượt gần nhất; không gồm embedding, tạo câu hỏi hoặc lượt thiếu số liệu, không thể dùng làm tổng token hay chi phí thực tế. Nhật ký có thể bao gồm lượt kiểm thử và bảng điều khiển không tự kiểm tra kết nối Gemini. Mặc định nhật ký mới chỉ lưu số liệu tổng hợp, không lưu nội dung hỏi đáp hay danh tính. Nhật ký tạo trước bản cập nhật hoặc khi chủ động đặt `RAG_LOG_CONTENT=true` vẫn có thể chứa nội dung nhạy cảm; không đưa thư mục `data/rag-logs` lên GitHub hay chia sẻ công khai.

Các lệnh liên quan đến RAG:

```powershell
npm run check:models
npm run index
npm run eval:retrieval
```

Việc tạo lại chỉ mục cần cấu hình mô hình embedding phù hợp. `npm run eval:retrieval` dùng bộ kiểm thử có sẵn, không thay thế đánh giá với người học thực tế.

Để so sánh Gemini không dùng tài liệu và Gemini có RAG trên khóa JavaScript, chạy `npm run eval:generation -- --dataset test --scope course-topic --course-code JS_BASIC`. Kết quả và phiếu chấm thủ công được lưu trong `data/evaluation/runs`. Khi hạn mức Gemini không đủ cho cả bộ, có thể chia lượt bằng `--offset 0 --limit 10`, tiếp theo `--offset 10 --limit 10`. Nếu lượt bị gián đoạn, xem `evaluated_count` trong `results.json` rồi bắt đầu lượt sau tại `dataset_offset + evaluated_count`. Các điểm trùng từ tự động không phải tỷ lệ trả lời đúng.

Thư mục `data/evaluation/gemini-2026-12-06/` lưu kết quả thực nghiệm Gemini 50 câu và phiếu chấm thủ công chưa chấm. Các kết quả cũ tại `data/evaluation/submission/` thuộc cấu hình mô hình trước đây, được giữ để đối chiếu lịch sử. Dự án sử dụng mô hình có sẵn qua Gemini API, **không tự huấn luyện mô hình**; mã xử lý học liệu, lập chỉ mục và đánh giá nằm trong `src/services/` và `src/scripts/`.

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

