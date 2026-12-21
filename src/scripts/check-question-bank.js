const fs = require("fs");
const config = require("../config");

const questions = JSON.parse(fs.readFileSync(config.paths.questionBank, "utf8"));
const topics = JSON.parse(fs.readFileSync(config.paths.topics, "utf8"));
const expectedTopics = new Set(topics.map(topic => topic.id));
const perTopic = {};
const ids = new Set();
const problems = [];
const reviewWarnings = [];
for (const question of questions) {
  const id = question.question_id;
  if (!id || ids.has(id)) problems.push(`${id || "(thiếu mã)"}: mã không hợp lệ hoặc trùng`);
  ids.add(id);
  if (!expectedTopics.has(question.topic)) problems.push(`${id}: chủ đề không hợp lệ`);
  if (!["easy", "medium", "hard"].includes(question.difficulty)) problems.push(`${id}: độ khó không hợp lệ`);
  const index = String(question.correct_option || "").charCodeAt(0) - 65;
  if (!Array.isArray(question.options) || question.options.length < 2 || index < 0 || index >= question.options.length || question.options[index] !== question.correct_answer) problems.push(`${id}: phương án đúng không khớp`);
  if (Array.isArray(question.options) && new Set(question.options).size !== question.options.length) problems.push(`${id}: các phương án bị trùng`);
  if (!question.explanation || !question.source) problems.push(`${id}: thiếu giải thích hoặc nguồn`);
  if (question.difficulty !== "easy" && /^Mô tả nào đúng nhất về /u.test(question.question_text || "")) {
    reviewWarnings.push(`${id}: câu hỏi thiên về nhận biết nhưng đang gắn mức ${question.difficulty}`);
  }
  perTopic[question.topic] ||= { total: 0, easy: 0, medium: 0, hard: 0 };
  perTopic[question.topic].total += 1;
  if (question.difficulty in perTopic[question.topic]) perTopic[question.topic][question.difficulty] += 1;
}
const report = { checked_at: new Date().toISOString(), total: questions.length, topicCount: Object.keys(perTopic).length, perTopic,
  problemCount: problems.length, problems, reviewWarningCount: reviewWarnings.length, reviewWarnings,
  note: "Kiểm tra cấu trúc không thay thế việc đối chiếu kiến thức, đáp án và độ khó với tài liệu." };
if (process.argv.includes("--save")) {
  const path = require("path");
  const crypto = require("crypto");
  const dir = path.join(path.dirname(config.paths.evaluation), "runs", `questions-${report.checked_at.replace(/[:.]/g, "-")}-${crypto.randomBytes(3).toString("hex")}`);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "results.json"), `${JSON.stringify(report, null, 2)}\n`, { encoding: "utf8", flag: "wx" });
  console.log(`Đã lưu kết quả kiểm tra tại ${path.join(dir, "results.json")}`);
}
console.log(JSON.stringify(report, null, 2));
if (problems.length) process.exitCode = 1;
