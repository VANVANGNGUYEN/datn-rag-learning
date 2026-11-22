# Kết quả thực nghiệm

Các tệp trong thư mục này là kết quả lưu lại từ môi trường thử nghiệm cục bộ ngày 21/11/2026, không chứa thông tin kết nối hay tài khoản thực.

- `rag-test-v2-results.json`: cấu hình, chỉ số tổng hợp, 50 câu hỏi và kết quả baseline/RAG của lần chạy test-v2.
- `rag-test-v2-manifest.json`: mã băm kết quả và các tệp liên quan tại thời điểm chạy. Chỉ mục vector cục bộ không được đưa lên Git; mã băm của tệp đó là thông tin đối chiếu lịch sử, không có nghĩa tệp chỉ mục nằm trong kho.
- `rag-test-v2-manual-template.csv`: phiếu trống để người có chuyên môn đánh giá câu trả lời; không phải kết quả chấm độc lập.
- `mastery-scenarios-results.json`: đầu vào mô phỏng, thứ tự kỳ vọng và kết quả của 6 tình huống gợi ý ôn tập.

Trong lần chạy test-v2, baseline và RAG cùng sử dụng qwen2.5:3b; RAG sử dụng bge-m3 và Top-k bằng 3. Token F1 trung bình tương ứng là 0,175984 và 0,261152. Hit@3 theo tài liệu là 50/50, nhưng mỗi chủ đề khi đó chỉ có một tài liệu chuẩn và truy xuất đã lọc theo chủ đề; kết quả không chứng minh chọn đúng đoạn hoặc trả lời đúng. Chỉ số trùng token không phải tỷ lệ chính xác. Kết quả sáu tình huống nắm vững là dữ liệu mô phỏng, chưa đánh giá hiệu quả với người học thực tế.

Đồ án sử dụng mô hình có sẵn và không thực hiện huấn luyện lại. Hướng dẫn cấu hình và chạy đánh giá nằm trong README ở thư mục gốc.
