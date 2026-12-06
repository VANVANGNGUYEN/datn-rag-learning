# Bảng dữ liệu trong HTML

## Mục tiêu

Biết tạo bảng đơn giản, xác định hàng, ô tiêu đề và ô dữ liệu.

## Khi nào dùng bảng?

Bảng phù hợp để biểu diễn dữ liệu có quan hệ theo hàng và cột, ví dụ kết quả học tập. Không nên dùng bảng chỉ để dàn trang, vì CSS có các công cụ bố cục phù hợp hơn.

## Cấu trúc cơ bản

`<table>` chứa bảng, `<tr>` tạo một hàng, `<th>` tạo ô tiêu đề và `<td>` tạo ô dữ liệu. Có thể thêm `<caption>` để đặt tên cho bảng.

```html
<table>
  <caption>Kết quả kiểm tra</caption>
  <thead>
    <tr><th scope="col">Học viên</th><th scope="col">Điểm</th></tr>
  </thead>
  <tbody>
    <tr><td>An</td><td>8</td></tr>
    <tr><td>Bình</td><td>9</td></tr>
  </tbody>
</table>
```

`<thead>` nhóm phần tiêu đề và `<tbody>` nhóm các hàng dữ liệu. `scope="col"` cho biết ô tiêu đề áp dụng cho một cột, giúp công nghệ hỗ trợ hiểu quan hệ trong bảng.

## Gộp ô

Thuộc tính `colspan` cho phép một ô trải qua nhiều cột; `rowspan` cho phép một ô trải qua nhiều hàng. Chỉ dùng khi cấu trúc dữ liệu thực sự cần gộp ô, vì bảng quá phức tạp sẽ khó đọc.

```html
<tr><td colspan="2">Chưa có kết quả</td></tr>
```

## Thực hành

Tạo bảng danh sách ba bài học với hai cột “Tên bài” và “Trạng thái”. Thêm tiêu đề bảng, sau đó dùng CSS để tạo đường viền và khoảng đệm cho các ô.

## Ghi nhớ

- Một bảng gồm các hàng; mỗi hàng chứa các ô tiêu đề hoặc dữ liệu.
- Dùng `th` để xác định tiêu đề thay vì chỉ làm chữ đậm bằng CSS.
