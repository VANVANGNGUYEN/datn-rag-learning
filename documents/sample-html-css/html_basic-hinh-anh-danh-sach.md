# Hình ảnh và danh sách

## Mục tiêu

Biết thêm hình ảnh và tạo danh sách có thứ tự hoặc không có thứ tự trong HTML.

## Hiển thị hình ảnh

Phần tử `<img>` sử dụng thuộc tính `src` để xác định đường dẫn tệp ảnh. Thuộc tính `alt` cung cấp văn bản thay thế, hữu ích khi ảnh không tải được và đối với công nghệ hỗ trợ người đọc.

```html
<img src="images/lop-hoc.jpg" alt="Các học viên đang học trong lớp">
```

Đường dẫn tương đối được tính từ vị trí của tệp HTML. Nếu tệp HTML nằm cùng thư mục với thư mục `images`, ví dụ trên sẽ tìm ảnh trong `images/lop-hoc.jpg`. Tên tệp và đường dẫn cần đúng với tệp thực tế.

## Danh sách không thứ tự

Dùng `<ul>` khi thứ tự các mục không quan trọng. Mỗi mục được đặt trong một phần tử `<li>`.

```html
<ul>
  <li>HTML</li>
  <li>CSS</li>
  <li>JavaScript</li>
</ul>
```

## Danh sách có thứ tự

Dùng `<ol>` khi thứ tự có ý nghĩa, chẳng hạn các bước thực hiện. Trình duyệt sẽ đánh số các mục theo thứ tự.

```html
<ol>
  <li>Đọc yêu cầu bài tập.</li>
  <li>Viết mã HTML.</li>
  <li>Mở trình duyệt để kiểm tra.</li>
</ol>
```

## Thực hành

Tạo trang giới thiệu một khóa học. Thêm một ảnh minh họa có `alt`, một danh sách các chủ đề sẽ học và một danh sách các bước bắt đầu học. Thử đổi sai tên ảnh để quan sát văn bản thay thế.

## Ghi nhớ

- `src` chỉ đường dẫn ảnh; `alt` mô tả ảnh.
- `ul` tạo danh sách không thứ tự, `ol` tạo danh sách có thứ tự.
