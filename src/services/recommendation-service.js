function sortRecommendations(rows) {
  return rows.sort((a, b) => {
    const band = Math.floor(Number(a.masteryScore || 0) / 5) - Math.floor(Number(b.masteryScore || 0) / 5);
    const repeated = Number(b.repeatedWrong || 0) - Number(a.repeatedWrong || 0);
    const firstTime = a.lastActivityAt || a.lastAnsweredAt;
    const secondTime = b.lastActivityAt || b.lastAnsweredAt;
    return band || repeated || (firstTime ? new Date(firstTime).getTime() : 0) - (secondTime ? new Date(secondTime).getTime() : 0) || Number(a.sortOrder || 0) - Number(b.sortOrder || 0);
  });
}

module.exports = { sortRecommendations };
