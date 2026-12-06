# Văn bản và liên kết trong HTML

## Mục tiêu

Biết tạo tiêu đề, đoạn văn và liên kết, đồng thời sử dụng các phần tử mang ý nghĩa phù hợp với nội dung.

## Tiêu đề và đoạn văn

HTML có các cấp tiêu đề từ `<h1>` đến `<h6>`. `<h1>` thường thể hiện tiêu đề chính của trang, còn các cấp thấp hơn tổ chức nội dung thành các phần. Dùng `<p>` cho một đoạn văn; `<br>` chỉ dùng khi cần xuống dòng trong cùng nội dung, không dùng để tạo khoảng cách giữa các đoạn.

```html
<h1>Học HTML cơ bản</h1>
<h2>Giới thiệu</h2>
<p>HTML giúp xây dựng cấu trúc nội dung của trang web.</p>
<p>Mỗi bài học gồm phần lý thuyết và thực hành.</p>
```

## Nhấn mạnh nội dung

`<strong>` thể hiện nội dung quan trọng, còn `<em>` nhấn mạnh một từ hoặc cụm từ. Trình duyệt thường hiển thị chúng bằng chữ đậm và chữ nghiêng, nhưng ý nghĩa của chúng không chỉ là thay đổi hình thức.

```html
<p><strong>Chú ý:</strong> Lưu bài trước khi đóng trình duyệt.</p>
<p>Hãy <em>tự chạy thử</em> từng ví dụ.</p>
```

## Tạo liên kết

Thẻ `<a>` dùng để tạo liên kết. Thuộc tính `href` chứa địa chỉ cần mở. Địa chỉ có thể là đường dẫn tới một trang trong cùng dự án hoặc một địa chỉ đầy đủ trên Internet.

```html
<a href="bai-hoc.html">Xem bài học</a>
<a href="https://example.com">Trang ví dụ</a>
```

Chọn nội dung liên kết có ý nghĩa như “Xem bài học HTML” thay vì chỉ ghi “Bấm vào đây”, để người đọc biết liên kết dẫn đến đâu.

## Thực hành

Tạo một trang giới thiệu khóa học có một tiêu đề chính, hai tiêu đề phụ, hai đoạn văn và một liên kết đến tệp `bai-hoc.html`. Mở thử liên kết để kiểm tra đường dẫn.

## Ghi nhớ

- Dùng tiêu đề theo cấp để nội dung dễ đọc.
- `href` là thuộc tính chỉ đích đến của liên kết.
