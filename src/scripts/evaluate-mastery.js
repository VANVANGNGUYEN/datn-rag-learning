const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const config = require("../config");
const { recalculateMastery } = require("../services/mastery-service");
const { sortRecommendations } = require("../services/recommendation-service");

// Các tình huống mô phỏng được gán nhãn trước khi chạy, không phải dữ liệu người học thật.
const scenarios = [
  { id: "weak-one", note: "Một chủ đề yếu rõ rệt", expected: ["A", "B"], topics: [
    { id:"A", answers:[[0,"easy","a1"],[0,"easy","a2"],[0,"easy","a3"]] },
    { id:"B", answers:[[1,"easy","b1"],[1,"easy","b2"],[1,"easy","b3"]] }] },
  { id: "repeated-errors", note: "Sai lặp lại cùng câu hỏi", expected: ["A", "B"], topics: [
    { id:"A", answers:[[0,"easy","a1"],[0,"easy","a1"],[0,"easy","a1"]] },
    { id:"B", answers:[[0,"easy","b1"],[0,"easy","b2"],[0,"easy","b3"]] }] },
  { id: "hard-errors", note: "Sai câu khó với cùng tỷ lệ đúng", expected: ["A", "B"], topics: [
    { id:"A", answers:[[1,"easy","a1"],[0,"hard","a2"]] },
    { id:"B", answers:[[1,"hard","b1"],[0,"easy","b2"]] }] },
  { id: "recent-improvement", note: "Kết quả gần đây cải thiện", expected: ["B", "A"], topics: [
    { id:"A", answers:[[1,"medium","a1"],[1,"medium","a2"],[0,"medium","a3"],[0,"medium","a4"]] },
    { id:"B", answers:[[0,"medium","b1"],[0,"medium","b2"],[1,"medium","b3"],[1,"medium","b4"]] }] },
  { id: "long-unreviewed", note: "Cùng kết quả nhưng một chủ đề lâu chưa học", expected: ["A", "B"], topics: [
    { id:"A", daysAgo: 29, answers:[[1,"easy","a1"],[1,"easy","a2"],[1,"easy","a3"]] },
    { id:"B", daysAgo: 0, answers:[[1,"easy","b1"],[1,"easy","b2"],[1,"easy","b3"]] }] },
  { id: "multiple-weak", note: "Hai chủ đề cùng yếu", expected: ["A", "B", "C"], topics: [
    { id:"A", answers:[[0,"easy","a1"],[0,"easy","a2"],[0,"easy","a3"]] },
    { id:"B", answers:[[1,"easy","b1"],[0,"easy","b2"],[0,"easy","b3"]] },
    { id:"C", answers:[[1,"easy","c1"],[1,"easy","c2"],[1,"easy","c3"]] }] }
];

async function runScenario(scenario, now) {
  const saved = [];
  const rowsByTopic = new Map(scenario.topics.map((topic, index) => [index + 1,
    topic.answers.map(([correct, difficulty, questionId], answerIndex) => ({
      isCorrect: correct, difficulty, questionId, attemptId: `${topic.id}-${answerIndex}`,
      answeredAt: new Date(now - (topic.daysAgo || 0) * 86400000 - answerIndex * 3600000)
    }))
  ]));
  const connection = { async execute(sql, params = []) {
    if (sql.includes("information_schema.tables")) return [[{ count: 0 }]];
    if (sql.includes("SELECT topic_id AS topicId")) return [scenario.topics.map((_topic, index) => ({ topicId: index + 1 }))];
    if (sql.includes("FROM attempt_answers aa")) return [rowsByTopic.get(params[2])];
    if (sql.includes("FROM learning_progress")) return [[{ lastAccessedAt: null }]];
    if (sql.includes("INSERT INTO topic_mastery")) { saved.push({ topicId: params[1], masteryScore: params[7], classification: params[8] }); return [{}]; }
    throw new Error(`Truy vấn không hỗ trợ: ${sql}`);
  } };
  await recalculateMastery(connection, 1, 1);
  const ranking = saved.map(item => {
    const index = Number(item.topicId) - 1;
    const answers = rowsByTopic.get(item.topicId);
    const wrongCounts = new Map();
    for (const answer of answers) if (!answer.isCorrect) wrongCounts.set(answer.questionId, (wrongCounts.get(answer.questionId) || 0) + 1);
    return { id: scenario.topics[index].id, score: item.masteryScore, classification: item.classification,
      masteryScore: item.masteryScore, repeatedWrong: Math.max(0, ...wrongCounts.values()),
      lastAnsweredAt: answers[0]?.answeredAt || null, sortOrder: index + 1 };
  });
  sortRecommendations(ranking);
  const actual = ranking.map(item => item.id);
  return { scenario_id: scenario.id, description: scenario.note, expected_order: scenario.expected, actual_order: actual,
    top1_correct: actual[0] === scenario.expected[0], order_correct: JSON.stringify(actual) === JSON.stringify(scenario.expected),
    input: scenario.topics,
    topics: ranking.map(({ id, score, classification }) => ({ id, score, classification })) };
}

async function main() {
  const start = new Date();
  const results = [];
  for (const scenario of scenarios) results.push(await runScenario(scenario, start.getTime()));
  const total = results.length;
  const output = { evaluated_at: start.toISOString(), dataset: "Lịch sử làm bài mô phỏng, nhãn kỳ vọng thiết lập trước",
    summary: { scenarios: total, top1_correct: results.filter(item => item.top1_correct).length, order_correct: results.filter(item => item.order_correct).length }, results };
  const runDir = path.join(path.dirname(config.paths.evaluation), "runs", `mastery-${start.toISOString().replace(/[:.]/g, "-")}-${crypto.randomBytes(3).toString("hex")}`);
  fs.mkdirSync(runDir, { recursive: true });
  fs.writeFileSync(path.join(runDir, "results.json"), `${JSON.stringify(output, null, 2)}\n`, { encoding:"utf8", flag:"wx" });
  console.log(`Top-1 đúng: ${output.summary.top1_correct}/${total}; thứ tự đúng: ${output.summary.order_correct}/${total}`);
  console.log(`Kết quả: ${path.join(runDir, "results.json")}`);
}

main().catch(error => { console.error(`Không chạy được đánh giá: ${error.message}`); process.exitCode = 1; });
