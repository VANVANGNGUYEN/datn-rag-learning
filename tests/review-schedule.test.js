const test = require('node:test');
const assert = require('node:assert/strict');
const { buildReviewSchedule } = require('../src/services/recommendation-service');
const lastAnsweredAt = '2026-01-01T00:00:00.000Z';
const now = Date.parse('2026-01-04T00:00:00.000Z');
test('Không nhầm chủ đề chưa luyện với điểm 0', () => {
  assert.equal(buildReviewSchedule({ answerCount: 0, masteryScore: 0 }, now).status, 'unstarted');
  assert.equal(buildReviewSchedule({ answerCount: 1, masteryScore: 0, lastAnsweredAt }, now).status, 'due');
  assert.equal(buildReviewSchedule({ answerCount: 1, masteryScore: 20 }, now).status, 'unknown');
});
test('Lịch ôn thay đổi theo điểm, đúng các mốc và ngày trả lời gần nhất', () => {
  for (const [masteryScore, expected] of [[0, 1], [49.99, 1], [50, 3], [69.99, 3], [70, 7], [84.99, 7], [85, 14], [100, 14]]) {
    const result = buildReviewSchedule({ answerCount: 1, masteryScore, lastAnsweredAt }, now);
    assert.equal(result.intervalDays, expected);
    assert.equal(Date.parse(result.dueAt), Date.parse(lastAnsweredAt) + expected * 86400000);
    assert.equal(result.status, expected <= 3 ? 'due' : 'upcoming');
  }
  assert.equal(buildReviewSchedule({ answerCount: 4, masteryScore: 40, lastAnsweredAt: '2026-01-04T00:00:00.000Z' }, now).status, 'upcoming');
});
