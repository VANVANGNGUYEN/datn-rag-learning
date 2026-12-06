# Mô hình hộp trong CSS

## Mục tiêu

Phân biệt nội dung, padding, border và margin; biết sử dụng `box-sizing` khi tính kích thước phần tử.

## Các phần của mô hình hộp

Mỗi phần tử có thể được xem như một hộp. Từ trong ra ngoài, hộp gồm vùng nội dung, `padding`, `border` và `margin`.

- Content: vùng chứa văn bản hoặc nội dung.
- Padding: khoảng đệm giữa nội dung và đường viền.
- Border: đường viền bao quanh nội dung và padding.
- Margin: khoảng cách bên ngoài đường viền.

```css
.card {
  width: 300px;
  padding: 16px;
  border: 1px solid #b9cdca;
  margin: 20px;
}
```

Trong ví dụ, padding là 16px và margin là 20px ở mỗi phía. Dùng các giá trị riêng như `margin-top` khi chỉ muốn thay đổi một phía.

## Thuộc tính box-sizing

Với mặc định `content-box`, `width` áp dụng cho vùng nội dung; padding và border được cộng thêm vào kích thước hộp. Với `border-box`, width bao gồm nội dung, padding và border, nhưng không bao gồm margin.

```css
.card {
  box-sizing: border-box;
  width: 300px;
  padding: 16px;
  border: 1px solid #b9cdca;
}
```

Ở đây chiều rộng phần nội dung được điều chỉnh để cả hộp đến hết đường viền rộng 300px.

## Thực hành

Tạo hai thẻ `.card` giống nhau, đặt padding và border. Quan sát bằng công cụ kiểm tra phần tử của trình duyệt. Chuyển giữa `content-box` và `border-box` để so sánh kích thước.

## Ghi nhớ

Padding nằm trong đường viền; margin nằm ngoài. Margin theo chiều dọc giữa một số phần tử có thể gộp, nên không phải lúc nào hai margin cũng cộng lại đơn giản.
