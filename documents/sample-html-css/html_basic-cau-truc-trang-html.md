# Cấu trúc trang HTML

## Mục tiêu

Sau bài này, bạn có thể tạo một trang HTML đơn giản và phân biệt phần thông tin trang với nội dung hiển thị.

## HTML là gì?

HTML là ngôn ngữ đánh dấu dùng để mô tả cấu trúc nội dung trên trang web. Trình duyệt đọc các phần tử HTML để hiển thị tiêu đề, đoạn văn, hình ảnh và các thành phần khác. HTML không thay thế CSS để định dạng hay JavaScript để xử lý tương tác.

## Một tài liệu HTML cơ bản

```html
<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Trang học HTML</title>
</head>
<body>
  <h1>Xin chào!</h1>
  <p>Đây là trang HTML đầu tiên của tôi.</p>
</body>
</html>
```

Khai báo `<!DOCTYPE html>` cho trình duyệt biết tài liệu sử dụng HTML5. Phần tử `<html>` bao quanh tài liệu; thuộc tính `lang="vi"` cho biết ngôn ngữ chính là tiếng Việt.

## Phần head và body

`<head>` chứa thông tin phục vụ trình duyệt. Ví dụ, `charset="UTF-8"` giúp hiển thị tiếng Việt, còn `<title>` đặt tiêu đề trên thẻ trình duyệt. Thẻ viewport giúp trang hiển thị phù hợp hơn trên thiết bị di động.

`<body>` chứa nội dung người dùng nhìn thấy, chẳng hạn tiêu đề `<h1>` và đoạn văn `<p>`. Phần lớn phần tử gồm thẻ mở, nội dung và thẻ đóng; một số phần tử như `<meta>` không có thẻ đóng riêng.

## Thực hành

1. Tạo tệp `index.html` và nhập ví dụ trên.
2. Đổi nội dung trong `<title>`, `<h1>` và `<p>` theo ý bạn.
3. Lưu tệp rồi mở bằng trình duyệt. Quan sát sự khác nhau giữa tiêu đề trên thẻ trình duyệt và tiêu đề trong trang.

## Ghi nhớ

- Mỗi trang HTML cần có cấu trúc rõ ràng với `head` và `body`.
- Dùng UTF-8 để văn bản tiếng Việt được hiển thị đúng.
