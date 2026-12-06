function sortRecommendations(rows) {
  return rows.sort((a, b) => {
    const band = Math.floor(Number(a.masteryScore || 0) / 5) - Math.floor(Number(b.masteryScore || 0) / 5);
    const repeated = Number(b.repeatedWrong || 0) - Number(a.repeatedWrong || 0);
    const firstTime = a.lastActivityAt || a.lastAnsweredAt;
    const secondTime = b.lastActivityAt || b.lastAnsweredAt;
    return band || repeated || (firstTime ? new Date(firstTime).getTime() : 0) - (secondTime ? new Date(secondTime).getTime() : 0) || Number(a.sortOrder || 0) - Number(b.sortOrder || 0);
  });
}

// Lịch gợi ý theo điểm hiện tại và lần trả lời gần nhất; không thay đổi công thức mastery.
function buildReviewSchedule(row, now = Date.now()) {
  if (!Number(row.answerCount)) return { status: 'unstarted', intervalDays: null, dueAt: null };
  const score = Number(row.masteryScore);
  const lastAnswer = row.lastAnsweredAt ? new Date(row.lastAnsweredAt).getTime() : NaN;
  if (row.masteryScore == null || !Number.isFinite(score) || !Number.isFinite(lastAnswer)) return { status: 'unknown', intervalDays: null, dueAt: null };
  const intervalDays = score < 50 ? 1 : score < 70 ? 3 : score < 85 ? 7 : 14;
  const dueTime = lastAnswer + intervalDays * 86400000;
  return { status: dueTime <= now ? 'due' : 'upcoming', intervalDays, dueAt: new Date(dueTime).toISOString() };
}

module.exports = { sortRecommendations, buildReviewSchedule };
