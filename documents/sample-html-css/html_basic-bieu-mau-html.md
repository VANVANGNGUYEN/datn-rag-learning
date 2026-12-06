# Biểu mẫu trong HTML

## Mục tiêu

Biết tạo biểu mẫu nhập liệu và gắn nhãn phù hợp cho các trường.

## Form và các trường nhập

Phần tử `<form>` nhóm các trường nhập và nút gửi. Thuộc tính `name` xác định tên của trường khi dữ liệu được gửi. Thuộc tính `required` yêu cầu người dùng nhập giá trị trước khi trình duyệt cho gửi biểu mẫu.

```html
<form action="/dang-ky" method="post">
  <label for="name">Họ và tên</label>
  <input id="name" name="fullName" type="text" required>

  <label for="email">Email</label>
  <input id="email" name="email" type="email" required>

  <label for="password">Mật khẩu</label>
  <input id="password" name="password" type="password" minlength="8" required>

  <button type="submit">Đăng ký</button>
</form>
```

Giá trị `for` của `<label>` cần khớp với `id` của trường. Cách này giúp người dùng hiểu và chọn đúng trường. Kiểu `password` che ký tự khi nhập trên màn hình; việc truyền và lưu mật khẩu vẫn cần được xử lý an toàn ở máy chủ.

## Các phần tử khác

- `<textarea>` cho phép nhập văn bản nhiều dòng.
- `<select>` và `<option>` tạo danh sách lựa chọn.
- `<button type="submit">` gửi biểu mẫu.

```html
<label for="note">Ghi chú</label>
<textarea id="note" name="note" rows="4"></textarea>
```

## Kiểm tra dữ liệu

Trình duyệt hỗ trợ kiểm tra cơ bản qua `required`, `type="email"` và `minlength`. Tuy nhiên, máy chủ vẫn cần kiểm tra lại dữ liệu vì người dùng có thể gửi yêu cầu mà không thông qua biểu mẫu trên trang.

## Thực hành

Tạo biểu mẫu đăng ký gồm họ tên, email và mật khẩu. Thử để trống một trường bắt buộc, sau đó nhập email không hợp lệ để quan sát thông báo của trình duyệt.
