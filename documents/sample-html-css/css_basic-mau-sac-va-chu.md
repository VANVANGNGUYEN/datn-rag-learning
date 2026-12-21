# Màu sắc và chữ trong CSS

## Mục tiêu

Biết thay đổi màu chữ, màu nền, phông chữ, kích thước và cách căn văn bản.

## Màu chữ và màu nền

Thuộc tính `color` đặt màu chữ, còn `background-color` đặt màu nền. Màu có thể viết bằng tên màu hoặc mã màu, ví dụ `teal`, `#006b64` và `#ffffff`.

```css
body {
  color: #24343a;
  background-color: #f4f8f7;
}
```

Nên chọn màu chữ và màu nền có độ tương phản đủ rõ để nội dung dễ đọc.

## Định dạng chữ

```css
body {
  font-family: Arial, sans-serif;
  font-size: 16px;
  line-height: 1.6;
}
h1 {
  font-size: 2rem;
  font-weight: 700;
  text-align: center;
}
```

`font-family` khai báo phông chữ và phương án dự phòng; `font-size` xác định cỡ chữ; `font-weight` xác định độ đậm. `line-height` tạo khoảng cách giữa các dòng và `text-align` căn nội dung văn bản theo chiều ngang.

## Một số đơn vị thường dùng

`px` là đơn vị CSS dùng để xác định kích thước. `rem` dựa trên cỡ chữ của phần tử gốc `html`, còn `em` phụ thuộc cỡ chữ theo ngữ cảnh của thuộc tính và phần tử. Khi dùng đơn vị tương đối, nên kiểm tra giao diện ở nhiều kích thước màn hình.

## Thực hành

Tạo một trang giới thiệu khóa học. Đặt màu nền nhạt cho `body`, màu chữ dễ đọc và cỡ chữ phù hợp. Căn giữa tiêu đề chính, sau đó thay đổi `line-height` để so sánh mức độ dễ đọc của đoạn văn.

## Ghi nhớ

- `color` thay đổi chữ; `background-color` thay đổi nền.
- Cần kiểm tra độ tương phản và khoảng cách dòng khi trình bày văn bản.
