const test = require("node:test");
const assert = require("node:assert/strict");
const { recalculateMastery } = require("../src/services/mastery-service");
const { sortRecommendations } = require("../src/services/recommendation-service");

test("điểm nắm vững tính theo độ đúng, độ khó, lỗi lặp và ba lượt gần nhất", async () => {
  const now = new Date();
  let saved;
  const connection = { async execute(sql, params) {
    if (sql.includes("information_schema.tables")) return [[{ count: 0 }]];
    if (sql.includes("SELECT topic_id AS topicId")) return [[{ topicId: 7 }]];
    if (sql.includes("FROM attempt_answers aa")) return [[
      { isCorrect: 1, difficulty: "medium", attemptId: 3, questionId: 9, answeredAt: now },
      { isCorrect: 0, difficulty: "medium", attemptId: 2, questionId: 9, answeredAt: now },
      { isCorrect: 0, difficulty: "medium", attemptId: 1, questionId: 9, answeredAt: now }
    ]];
    if (sql.includes("FROM learning_progress")) return [[{ lastAccessedAt: null }]];
    if (sql.includes("INSERT INTO topic_mastery")) { saved = params; return [{}]; }
    throw new Error("Truy vấn ngoài dự kiến");
  } };
  await recalculateMastery(connection, 1, 2);
  assert.equal(saved[7], 47.67);
  assert.equal(saved[8], "urgent_review");
  assert.ok(Math.abs(saved[4] - 2 / 3) < 0.0001);
  assert.ok(Math.abs(saved[5] - 0.6) < 0.0001);
});

test("khi điểm và lỗi bằng nhau ưu tiên chủ đề lâu chưa học hoặc làm bài", () => {
  const rows = [
    { topicId: 1, masteryScore: 50, lastAnsweredAt: "2026-01-01", lastActivityAt: "2026-03-01" },
    { topicId: 2, masteryScore: 50, lastAnsweredAt: "2026-02-01", lastActivityAt: "2026-02-01" }
  ];
  assert.deepEqual(sortRecommendations(rows).map(row => row.topicId), [2, 1]);
});

test("ưu tiên lỗi lặp và thời gian ôn khi điểm nằm cùng nhóm 5 điểm", () => {
  const rows = [
    { topicId: 1, masteryScore: 42, repeatedWrong: 1, lastAnsweredAt: "2026-01-01T00:00:00Z", sortOrder: 1 },
    { topicId: 2, masteryScore: 44, repeatedWrong: 2, lastAnsweredAt: "2026-02-01T00:00:00Z", sortOrder: 2 },
    { topicId: 3, masteryScore: 25, repeatedWrong: 0, lastAnsweredAt: "2026-03-01T00:00:00Z", sortOrder: 3 }
  ];
  assert.deepEqual(sortRecommendations(rows).map(item => item.topicId), [3, 2, 1]);
});
