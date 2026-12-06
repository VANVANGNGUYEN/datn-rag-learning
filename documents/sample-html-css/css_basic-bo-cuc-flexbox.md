# Bố cục Flexbox

## Mục tiêu

Biết tạo flex container, sắp xếp các phần tử theo hàng hoặc cột và căn chỉnh trên hai trục.

## Tạo flex container

Đặt `display: flex` cho phần tử cha. Các phần tử con trực tiếp trở thành flex item và được sắp xếp theo trục chính.

```html
<div class="course-list">
  <article>HTML</article>
  <article>CSS</article>
  <article>JavaScript</article>
</div>
```

```css
.course-list {
  display: flex;
  gap: 16px;
  flex-wrap: wrap;
}
```

`gap` tạo khoảng cách giữa các mục. `flex-wrap: wrap` cho phép các mục xuống dòng khi không đủ chỗ.

## Trục chính và trục phụ

Mặc định `flex-direction: row` xếp các mục theo hàng. Dùng `flex-direction: column` để xếp theo cột. Khi hướng thay đổi, trục chính và trục phụ cũng thay đổi theo.

`justify-content` căn các mục theo trục chính; `align-items` căn theo trục phụ.

```css
.toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
}
```

Ví dụ trên đẩy các mục về hai phía theo trục chính và căn giữa theo trục phụ.

## Thực hành

Tạo một thanh gồm tiêu đề bên trái và nút bên phải. Sử dụng flexbox để căn hai phần tử. Sau đó thêm ba thẻ khóa học, đặt `gap` và thử thu nhỏ trình duyệt khi có `flex-wrap`.

## Ghi nhớ

- Flexbox phù hợp để sắp xếp các phần tử theo một chiều chính.
- Cần xác định `flex-direction` trước khi xét cách căn theo hai trục.
