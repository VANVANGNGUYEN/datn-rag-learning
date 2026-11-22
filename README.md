# Hệ thống học tập trực tuyến tích hợp RAG

Đồ án xây dựng website học JavaScript cơ bản, hỗ trợ học bài, làm bài kiểm tra, theo dõi kết quả theo chủ đề, gợi ý ôn tập và hỏi đáp theo học liệu. Hệ thống có các vai trò học viên, giảng viên và quản trị viên.

Mã nguồn: https://github.com/VANVANGNGUYEN/datn-rag-learning

## 1. Công nghệ và yêu cầu

- Node.js 18 trở lên, npm và MySQL Server 8.0.
- Giao diện HTML, CSS và JavaScript; máy chủ Node.js, Express và MySQL.
- Ollama với `bge-m3` và `qwen2.5:3b` để chạy đầy đủ hỏi đáp RAG và đánh giá bằng mô hình cục bộ. Cần dung lượng lưu trữ và bộ nhớ phù hợp.
- Git để tải mã nguồn; các lệnh dưới đây minh họa trên Windows PowerShell.

Đề tài sử dụng các mô hình có sẵn, không huấn luyện lại mô hình. Khi không cấu hình dịch vụ mô hình, chế độ embedding cục bộ dùng đặc trưng từ vựng; phản hồi có thể chuyển sang trích xuất từ tài liệu. Chế độ này phù hợp để kiểm tra luồng xử lý, không tương đương thử nghiệm bge-m3 và qwen2.5:3b.

## 2. Tải mã nguồn và cài thư viện

```powershell
git clone https://github.com/VANVANGNGUYEN/datn-rag-learning.git
cd datn-rag-learning
npm ci
Copy-Item .env.example .env
```

Nếu đã có thư mục dự án, mở PowerShell tại thư mục đó và chạy từ `npm ci`. Tệp `.env` chứa cấu hình riêng trên máy và được Git bỏ qua.

## 3. Khởi tạo cơ sở dữ liệu

Khởi động MySQL Server. Mở **MySQL Command Line Client**, đăng nhập bằng tài khoản quản trị và chạy hai tệp SQL bằng đường dẫn tuyệt đối tới thư mục dự án. Ví dụ nếu dự án ở `E:/datn-rag-learning`:

```sql
SOURCE E:/datn-rag-learning/database/schema.sql;
SOURCE E:/datn-rag-learning/database/seed.sql;
```

Thay đường dẫn ví dụ bằng vị trí thực tế trên máy. Tạo tài khoản MySQL riêng cho ứng dụng theo mẫu [`database/create-app-user.sql.example`](database/create-app-user.sql.example): sao chép mẫu thành `database/create-app-user.sql`, thay mật khẩu bằng mật khẩu tự đặt rồi chạy tệp đó bằng tài khoản quản trị. Không đưa tệp đã điền mật khẩu lên Git.

Nếu dùng cơ sở dữ liệu đã tạo từ phiên bản trước, đọc [`database/README.md`](database/README.md) và chạy `database/practice-migration.sql` khi cần bổ sung bảng luyện tập. Không chạy lại các lệnh khởi tạo trên dữ liệu quan trọng khi chưa sao lưu và kiểm tra nội dung SQL.

## 4. Cấu hình kết nối và mô hình

Mở `.env` và điền thông số MySQL khớp với tài khoản vừa tạo. Đặt `JWT_ACCESS_SECRET` thành chuỗi ngẫu nhiên dài ít nhất 32 ký tự; không dùng giá trị ví dụ cho hệ thống công khai.

```dotenv
DB_HOST=127.0.0.1
DB_PORT=3306
DB_NAME=datn_learning
DB_USER=datn_app
DB_PASSWORD=MAT_KHAU_MYSQL_TU_DAT
JWT_ACCESS_SECRET=THAY_BANG_CHUOI_NGAU_NHIEN_DAI_IT_NHAT_32_KY_TU
PORT=3000
```

Để chạy mô hình cục bộ, cài và mở Ollama, sau đó tải mô hình trong PowerShell:

```powershell
ollama pull bge-m3
ollama pull qwen2.5:3b
```

Nếu PowerShell không nhận lệnh `ollama`, mở lại terminal sau khi cài hoặc dùng đường dẫn đầy đủ đến `ollama.exe` trên máy. Trong `.env`, chỉnh hoặc thêm các dòng sau; chỉ giữ một giá trị cho mỗi biến:

```dotenv
EMBEDDING_PROVIDER=api
EMBEDDING_API_URL=http://127.0.0.1:11434/v1
EMBEDDING_API_KEY=ollama
EMBEDDING_MODEL=bge-m3
LLM_API_URL=http://127.0.0.1:11434/v1
LLM_API_KEY=ollama
LLM_MODEL=qwen2.5:3b
```

`ollama` ở đây là giá trị giữ chỗ cho kết nối Ollama cục bộ. Sau khi đổi mô hình embedding phải chạy lại `npm run index` để tạo chỉ mục tương ứng.

## 5. Tạo dữ liệu mẫu và chạy website

Trong PowerShell tại thư mục dự án:

```powershell
npm run validate:data
npm run seed:demo
npm run import:questions
npm run index
npm run check:models
npm run dev
```

Mở http://127.0.0.1:3000. Giữ terminal và các dịch vụ MySQL, Ollama đang chạy. `seed:demo` tạo khóa học, bài học, tài khoản demo và một số dữ liệu làm bài mô phỏng; chạy lại có thể đặt lại mật khẩu và trạng thái của các tài khoản demo. Chỉ sử dụng lệnh này trên cơ sở dữ liệu kiểm thử. Lệnh `import:questions` nhập các câu chưa có ở trạng thái nháp để giảng viên rà soát trước khi duyệt.

Các tài khoản sau được tạo bởi `npm run seed:demo` và chỉ dùng cho môi trường cục bộ:

| Vai trò | Email | Mật khẩu demo |
| --- | --- | --- |
| Học viên | `hocvien@datn.local` | `Student@12345` |
| Giảng viên | `giangvien@datn.local` | `Teacher@12345` |
| Quản trị viên | `admin@datn.local` | `Admin@12345` |

Nếu đã thay đổi mật khẩu các tài khoản này, sử dụng mật khẩu hiện tại hoặc chạy lại seed trên cơ sở dữ liệu kiểm thử. Không dùng các tài khoản và mật khẩu demo khi triển khai công khai.

## 6. Kiểm tra và đánh giá

Chạy kiểm thử tự động và đánh giá gợi ý ôn tập mô phỏng:

```powershell
node --test tests/*.test.js
npm run eval:mastery
```

Ví dụ thử hỏi đáp và đánh giá truy xuất:

```powershell
npm run ask -- "Sự khác nhau giữa let và const là gì?"
npm run eval:retrieval
```

Để đánh giá sinh câu trả lời theo bộ test-v2 và phạm vi khóa học, sau khi tạo dữ liệu mẫu, lập chỉ mục và kiểm tra kết nối mô hình:

```powershell
npm run eval:generation -- --dataset test-v2 --scope course-topic --course-code JS_BASIC
```

Lệnh này gọi mô hình nhiều lần và có thể mất thời gian. Có thể thêm `--limit 2` để thử nhanh hai câu; kết quả chạy mới được ghi trong `data/evaluation/runs/` và không tự động đưa lên Git. Kết quả, cấu hình và giới hạn của một lần chạy 50 câu cùng kết quả sáu tình huống mô phỏng được lưu trong [`data/evaluation/submission/`](data/evaluation/submission/README.md).

## 7. Cấu trúc chính

```text
database/          Cấu trúc MySQL, dữ liệu khởi tạo và migration
data/seed/         Dữ liệu gốc cho học liệu và câu hỏi
data/generated/    Bộ dữ liệu đã chuẩn bị, gồm test RAG
data/evaluation/   Một số kết quả đánh giá và minh chứng thực nghiệm
documents/         Học liệu JavaScript làm nguồn truy xuất
public/            Giao diện web
src/               API, xử lý dữ liệu, RAG và các lệnh đánh giá
tests/             Kiểm thử tự động
server.js          Điểm khởi động máy chủ
```

Không đưa `.env`, mật khẩu thật, token, dữ liệu người dùng hoặc tài liệu tải lên riêng tư vào kho mã nguồn.
