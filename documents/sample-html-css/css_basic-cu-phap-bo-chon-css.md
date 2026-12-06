# Cú pháp và bộ chọn CSS

## Mục tiêu

Biết liên kết tệp CSS với HTML, viết một quy tắc và chọn phần tử theo thẻ, class hoặc id.

## CSS dùng để làm gì?

CSS quy định cách hiển thị các phần tử HTML, ví dụ màu sắc, cỡ chữ và bố cục. Một quy tắc CSS gồm bộ chọn và các khai báo thuộc tính: giá trị.

```css
p {
  color: #234;
  font-size: 16px;
}
```

Trong ví dụ này, `p` chọn các đoạn văn, `color` và `font-size` là thuộc tính. Mỗi khai báo kết thúc bằng dấu chấm phẩy.

## Liên kết tệp CSS

Tạo tệp `style.css`, sau đó đặt phần tử sau trong `<head>` của tệp HTML:

```html
<link rel="stylesheet" href="style.css">
```

Đường dẫn `href` cần đúng với vị trí của tệp CSS so với tệp HTML.

## Bộ chọn thường gặp

```css
p { color: #333; }
.note { background-color: #eef5f3; }
#main-title { color: teal; }
```

Bộ chọn `p` áp dụng cho phần tử `<p>`. Dấu chấm trong `.note` chọn các phần tử có class là `note`; dấu `#` trong `#main-title` chọn phần tử có id tương ứng. Một class có thể dùng cho nhiều phần tử; id cần duy nhất trong một trang.

## Thực hành

Tạo trang có một tiêu đề và hai đoạn văn. Gán class `note` cho một đoạn, sau đó viết CSS đổi màu chữ và màu nền của đoạn đó. Thử bỏ dấu chấm trước `note` và quan sát sự khác biệt.

## Ghi nhớ

- Chọn phần tử bằng tên thẻ, class hoặc id tùy trường hợp.
- Dùng `/* nội dung */` để viết chú thích trong CSS.
