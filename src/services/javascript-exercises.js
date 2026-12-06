const exercises = [
  { id: 'tong-hai-so', title: 'Tính tổng hai số', description: 'Viết hàm tong(a, b) trả về tổng của hai số.', starter: 'function tong(a, b) {\n  // Viết câu trả lời ở đây\n}', tests: ['tong(2, 3) === 5', 'tong(-2, 5) === 3', 'tong(0, 0) === 0'] },
  { id: 'kiem-tra-chan', title: 'Kiểm tra số chẵn', description: 'Viết hàm laSoChan(n) trả về true nếu n là số chẵn, ngược lại trả về false.', starter: 'function laSoChan(n) {\n  // Viết câu trả lời ở đây\n}', tests: ['laSoChan(4) === true', 'laSoChan(3) === false', 'laSoChan(0) === true'] },
  { id: 'tong-mang', title: 'Tính tổng mảng', description: 'Viết hàm tongMang(values) trả về tổng các phần tử; mảng rỗng có tổng bằng 0.', starter: 'function tongMang(values) {\n  // Viết câu trả lời ở đây\n}', tests: ['tongMang([1, 2, 3]) === 6', 'tongMang([]) === 0', 'tongMang([-3, 1]) === -2'] }
];
module.exports = { exercises };
