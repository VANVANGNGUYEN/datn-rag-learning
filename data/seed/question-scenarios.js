// Tình huống cho các câu 005–010 của từng chủ đề. Bộ test RAG được giữ riêng.
module.exports = {
  "bien-va-kieu-du-lieu": [
    "Một chương trình lưu tên dạng chuỗi, điểm dạng số và trạng thái đúng/sai. Mô tả nào giúp phân loại các giá trị này?",
    "Sau `let score;`, đọc `score` trước khi gán sẽ nhận giá trị gì và vì sao? Chọn mô tả phù hợp.",
    "Sau khi xóa lựa chọn, chương trình chủ động gán `selectedUser = null`. Mô tả nào giải thích ý nghĩa của giá trị này?",
    "Một đoạn kiểm tra nhận kết quả `typeof null` là `object`. Mô tả nào giải thích kết quả này?",
    "Với `const a = '5'; const b = 5;`, điều kiện `a === b` không chạy nhánh đúng. Mô tả nào giải thích việc so sánh cả kiểu và giá trị?",
    "Cần ghép tên và điểm vào chuỗi `` `Học viên ${name}: ${score}` `` sau khi đã tính điểm. Mô tả nào giải thích cách chèn hai biểu thức vào chuỗi?"
  ],
  "cau-lenh-dieu-kien": [
    "Với `user && user.name`, nếu `user` là `null`, biểu thức dừng tại `null`. Mô tả nào giải thích kết quả?",
    "Với `pageSize = 0`, biểu thức `pageSize || 20` cho kết quả 20. Mô tả nào giải thích vì sao số 0 bị thay thế?",
    "Với `pageSize = 0`, biểu thức `pageSize ?? 20` vẫn giữ số 0. Mô tả nào giải thích kết quả?",
    "Cần chọn thông báo theo các mã trạng thái cố định `pending`, `done`, `error`. Mô tả nào phù hợp với cấu trúc so sánh nhiều trường hợp?",
    "Sau khi kiểm tra cả điểm và số lần nộp bằng `score >= 5 && attempts < 3`, chương trình cần chọn một trong hai chuỗi bằng biểu thức ngắn. Mô tả nào phù hợp?",
    "Trong hàm nộp bài, lần lượt kiểm tra thiếu học viên và thiếu câu trả lời rồi `return` sớm trước khi chấm điểm. Mô tả nào giải thích cách tổ chức này?"
  ],
  "vong-lap": [
    "Cần xem tên các thuộc tính có thể liệt kê của đối tượng `student`. Mô tả nào phù hợp với vòng lặp được chọn?",
    "Trong vòng lặp duyệt bài học, khi tìm thấy bài cần tìm thì chương trình dừng ngay vòng lặp hiện tại. Mô tả nào giải thích lệnh dừng?",
    "Khi duyệt điểm, chương trình bỏ qua một điểm không hợp lệ nhưng vẫn xử lý các điểm tiếp theo. Mô tả nào giải thích lệnh được dùng?",
    "Dùng `lessons.forEach(show)` để gọi hàm hiển thị cho mỗi bài. Mô tả nào nêu đúng đặc điểm và giới hạn của cách duyệt này?",
    "Một vòng lặp chạy n học viên; bên trong, vòng khác chạy n bài cho từng học viên. Mô tả nào giải thích số lượt xử lý tăng khi n tăng?",
    "Trong `while (i < 10)`, biến `i` không được thay đổi và ban đầu bằng 0. Mô tả nào giải thích vì sao chương trình có thể không dừng?"
  ],
  "ham": [
    "Hàm `sum(...scores)` nhận số lượng điểm không cố định. Mô tả nào giải thích `scores` bên trong hàm?",
    "Hàm kiểm tra dùng `return false` khi dữ liệu không hợp lệ và không chạy các lệnh sau đó. Mô tả nào giải thích tác dụng của `return`?",
    "`createCounter` tạo biến `count` và trả về hàm con; mỗi lần gọi hàm con, giá trị `count` vẫn được giữ. Mô tả nào giải thích hiện tượng này?",
    "`setTimeout(showMessage, 1000)` nhận hàm `showMessage` để gọi sau. Mô tả nào giải thích vai trò của hàm được truyền vào?",
    "Hàm `makeMultiplier(factor)` trả về một hàm khác, còn `map(fn)` nhận một hàm để xử lý mảng. Mô tả nào bao quát đặc điểm chung của hai hàm ngoài?",
    "So sánh `add(a,b) { return a+b; }` với hàm vừa cộng vừa sửa biến toàn cục. Mô tả nào giải thích vì sao hàm đầu có thể là hàm thuần?"
  ],
  "mang": [
    "Muốn xóa một bài tại vị trí 2 và cập nhật trực tiếp mảng bài học hiện có. Mô tả nào giải thích phương thức phù hợp?",
    "Từ mảng điểm, cần tạo mảng mới chứa điểm sau khi cộng thêm 1 mà không thay mảng ban đầu. Mô tả nào phù hợp?",
    "Cần tạo mảng mới chỉ gồm học viên có điểm đạt điều kiện. Mô tả nào phù hợp với cách lọc?",
    "Cần cộng toàn bộ điểm trong mảng thành một tổng duy nhất, cập nhật giá trị tích lũy qua từng phần tử. Mô tả nào phù hợp?",
    "Trong danh sách có nhiều học viên đạt yêu cầu, cần lấy người đầu tiên; nếu không có thì xử lý `undefined`. Mô tả nào giải thích kết quả mong muốn?",
    "Sau `const sorted = values.sort()`, mảng gốc cũng đổi; đồng thời `[10, 2]` mặc định xếp thành `[10, 2]`. Mô tả nào giải thích cả hai hiện tượng?"
  ],
  "doi-tuong": [
    "Với `student.show()`, method thông thường đọc `this.name`. Mô tả nào giải thích đối tượng mà `this` trỏ tới trong lời gọi này?",
    "Sau `const b = a`, sửa `b.name` làm `a.name` đổi theo. Mô tả nào giải thích mối quan hệ giữa hai biến?",
    "Sau `const copy = {...original}`, sửa `copy.profile.name` cũng làm thay đổi `original.profile.name`. Mô tả nào giải thích?",
    "Với `const {name: displayName = 'Ẩn danh'} = user`, chương trình lấy `name`, đổi tên biến và đặt giá trị dự phòng. Mô tả nào phù hợp?",
    "Để chuyển các thuộc tính trực tiếp có thể liệt kê của một đối tượng điểm thành các cặp tên–giá trị rồi duyệt chúng, mô tả nào phù hợp?",
    "Ứng dụng cần lưu đối tượng vào chuỗi rồi đọc lại thành dữ liệu JavaScript hợp lệ. Mô tả nào giải thích hai bước chuyển đổi cần dùng?"
  ],
  "lop-va-huong-doi-tuong": [
    "Cần tạo `Admin` từ `User` để dùng lại hành vi của lớp cha. Mô tả nào giải thích quan hệ được khai báo?",
    "Trong constructor của lớp con, cần khởi tạo phần lớp cha trước khi gán `this.name`. Mô tả nào giải thích thứ tự này?",
    "Phương thức `Score.isValid(value)` cần được gọi qua tên lớp mà không tạo đối tượng Score. Mô tả nào phù hợp?",
    "Lớp lưu `#password`; mã bên ngoài không được truy cập trực tiếp trường đó. Mô tả nào giải thích phạm vi truy cập?",
    "Lớp dùng cú pháp `get total()` để đọc và `set total(value)` để kiểm tra trước khi gán, trong khi bên ngoài vẫn viết `obj.total`. Mô tả nào phù hợp?",
    "Sau `class Child extends Parent {}`, kiểm tra `new Child() instanceof Parent` trả về true. Mô tả nào giải thích kết quả dựa vào chuỗi prototype?"
  ],
  "bat-dong-bo": [
    "Một tác vụ Promise cần xử lý dữ liệu khi thành công, ghi lỗi khi thất bại và dọn dẹp ở cả hai trường hợp. Mô tả nào phù hợp?",
    "Gọi hàm `async function getCount() { return 3; }` mà không `await` nhận được Promise. Mô tả nào giải thích?",
    "Trong hàm async, `await loadData()` lấy kết quả khi thành công và chuyển lỗi sang `catch` khi Promise bị từ chối. Mô tả nào phù hợp?",
    "Hai yêu cầu độc lập phải cùng thành công; nếu một yêu cầu thất bại thì toàn bộ thao tác báo lỗi sớm. Mô tả nào phù hợp?",
    "Một trang cần chạy ba yêu cầu độc lập, đợi cả yêu cầu thành công lẫn thất bại rồi hiển thị trạng thái từng yêu cầu. Mô tả nào phù hợp?",
    "`fetch('/api')` nhận HTTP 500 nhưng vẫn vào nhánh `then`; chương trình phải tự quyết định có ném lỗi hay không. Mô tả nào giải thích hai bước xử lý?"
  ],
  "module": [
    "Một file có một giá trị xuất chính; file nhập muốn đặt tên khác cho giá trị đó. Mô tả nào phù hợp?",
    "Trang HTML cần dùng câu lệnh `import` trong một file script chạy trên trình duyệt. Mô tả nào chỉ ra cấu hình liên quan?",
    "Một dự án Node.js cần chạy file dùng cú pháp ES module. Mô tả nào nêu cách khai báo phù hợp?",
    "Trong backend Node.js, một file dùng `module.exports` và file khác dùng `require`. Mô tả nào gọi đúng cơ chế này?",
    "Trang chỉ cần tải module biểu đồ khi người dùng mở báo cáo, rồi chờ module tải xong trước khi gọi hàm. Mô tả nào giải thích cơ chế phù hợp?",
    "Module A nhập B; B lại nhập A trước khi cả hai hoàn tất khởi tạo, gây khó theo dõi trạng thái phụ thuộc. Mô tả nào gọi đúng tình huống này?"
  ],
  "dom-va-su-kien": [
    "Ứng dụng gán văn bản do người dùng nhập vào `element.innerHTML`. Mô tả nào giải thích vì sao cần kiểm tra dữ liệu trước?",
    "Sau `const item = document.createElement('li')`, trang chưa hiển thị phần tử đó. Mô tả nào giải thích trạng thái của phần tử?",
    "Một nút cần thêm nhiều hàm xử lý sự kiện độc lập mà không ghi đè hàm đã đăng ký. Mô tả nào phù hợp?",
    "Listener đặt ở danh sách cha nhưng người dùng nhấn nút con. Mô tả nào phân biệt phần tử phát sinh sự kiện và phần tử đang chạy listener?",
    "Trong listener của form, chương trình cần tự kiểm tra dữ liệu và gửi bằng `fetch` thay vì để trình duyệt tự chuyển trang. Mô tả nào giải thích thao tác ngăn hành vi mặc định?",
    "Các nút bài học được thêm động sau khi trang tải; cần xử lý nhấp chuột bằng một listener chung ở danh sách cha. Mô tả nào giải thích cách này?"
  ]
};
