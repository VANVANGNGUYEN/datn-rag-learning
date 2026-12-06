# Responsive và Media Query

## Mục tiêu

Hiểu giao diện responsive và biết dùng media query để điều chỉnh bố cục theo chiều rộng màn hình.

## Giao diện responsive

Một giao diện responsive có thể thích ứng với nhiều kích thước màn hình. Ví dụ, danh sách khóa học có thể hiển thị nhiều cột trên máy tính và chuyển thành một cột trên điện thoại.

Trong HTML, cấu hình viewport thường được đặt trong `<head>`:

```html
<meta name="viewport" content="width=device-width, initial-scale=1">
```

Thẻ này giúp trình duyệt thiết bị di động sử dụng chiều rộng viewport phù hợp để hiển thị trang.

## Sử dụng media query

```css
.course-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 16px;
}

@media (max-width: 600px) {
  .course-grid {
    grid-template-columns: 1fr;
  }
}
```

Khi viewport rộng tối đa 600px, quy tắc trong media query được áp dụng và lưới chuyển thành một cột. Mốc 600px trong ví dụ là một lựa chọn thiết kế; có thể điều chỉnh tùy nội dung.

## Kích thước linh hoạt

Dùng `max-width` để giới hạn chiều rộng và `%` để thành phần có thể co giãn theo ngữ cảnh. Thuộc tính phần trăm thường phụ thuộc kích thước tham chiếu của phần tử chứa, nhưng cách tính cụ thể tùy thuộc tính CSS.

```css
img { max-width: 100%; height: auto; }
.container { width: 90%; max-width: 1100px; margin: 0 auto; }
```

## Thực hành

Tạo ba thẻ khóa học trong một lưới. Thu nhỏ cửa sổ hoặc bật chế độ thiết bị trong công cụ phát triển của trình duyệt. Kiểm tra chữ, ảnh và nút có vừa màn hình và không tràn ngang hay không.
