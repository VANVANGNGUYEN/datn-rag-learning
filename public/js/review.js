async function renderMastery() {
  const data = await api("/mastery");
  const cards = data.mastery.map(item => `<article class="mastery-card"><div class="mastery-card-head"><div><h3>${escapeHtml(item.topicTitle)}</h3><p>${escapeHtml(item.courseTitle)}</p></div><span class="mastery-tag ${item.classification}">${masteryLabel(item.classification)}</span></div><div class="mastery-score"><strong>${Number(item.masteryScore).toFixed(0)}%</strong><div class="progress-track progress-large"><div class="progress-fill" style="width:${Math.min(100, Number(item.masteryScore))}%"></div></div></div><div class="mastery-detail"><span>Độ chính xác: ${Number(item.accuracyPercent)}%</span><span>Theo độ khó: ${Number(item.difficultyPercent)}%</span><span>Hạn chế sai lặp: ${Number(item.repetitionPercent)}%</span></div></article>`).join("");
  elements.pageContent.innerHTML = `<section class="page-intro"><div><h2>Mức độ nắm vững theo chủ đề</h2><p>Điểm được tổng hợp từ độ chính xác, độ khó, lỗi sai lặp, kết quả gần đây và thời gian học.</p></div><button class="button button-secondary" data-view="quizzes">Làm bài kiểm tra</button></section><section class="mastery-grid">${cards || '<div class="panel empty-state">Hãy hoàn thành ít nhất một bài kiểm tra để hệ thống tính mức độ nắm vững.</div>'}</section>`;
}

function renderReviewAnswer(result) {
  const sources = result.sources.map(source => `<li>${escapeHtml(source.heading)} — ${escapeHtml(source.source)}</li>`).join("");
  return `<p class="review-answer">${escapeHtml(result.answer)}</p>${sources ? `<p><strong>Nguồn tham khảo:</strong></p><ul>${sources}</ul>` : "<p>Không có nguồn phù hợp để tham khảo.</p>"}`;
}

function reviewScheduleText(schedule) {
  if (schedule.status === 'unstarted') return 'Chưa có kết quả luyện tập';
  if (schedule.status === 'unknown') return 'Chưa đủ dữ liệu xếp lịch';
  const date = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date(schedule.dueAt));
  return `${schedule.status === 'due' ? 'Đã đến lúc ôn' : 'Ôn tiếp'}: ${date} · sau ${schedule.intervalDays} ngày`;
}

async function renderReview() {
  const [{ recommendations }, mistakeResult] = await Promise.all([api('/review'), api('/review/mistakes').then(value=>({value})).catch(error=>({error}))]);
  if (state.currentView !== 'review') return;
  const due = recommendations.filter(item => item.schedule.status === 'due').length;
  const upcoming = recommendations.filter(item => item.schedule.status === 'upcoming').length;
  const unstarted = recommendations.filter(item => item.schedule.status === 'unstarted').length;
  elements.pageContent.innerHTML = `<section class="page-intro"><div><h2>Gợi ý và lịch ôn tập</h2><p>Thời điểm ôn được gợi ý từ mức nắm vững và lần trả lời gần nhất, tự cập nhật khi bạn làm bài.</p></div></section><section class="assessment-summary"><article class="assessment-stat"><strong data-review-count="due">${due}</strong><span>Chủ đề đã đến lúc ôn</span></article><article class="assessment-stat"><strong data-review-count="upcoming">${upcoming}</strong><span>Chủ đề sắp ôn</span></article><article class="assessment-stat"><strong data-review-count="unstarted">${unstarted}</strong><span>Chủ đề chưa luyện tập</span></article></section><p class="muted">Lịch là gợi ý: dưới 50% ôn sau 1 ngày; từ 50%, 70% và 85% lần lượt sau 3, 7 và 14 ngày.</p><section class="progress-list">${recommendations.map((item, index) => `<article class="panel"><div class="panel-header"><div><span class="tag">Ưu tiên ${index + 1}</span> <span data-schedule-topic="${item.topicId}" class="review-schedule review-schedule-${escapeHtml(item.schedule.status)}">${escapeHtml(reviewScheduleText(item.schedule))}</span><h3>${escapeHtml(item.topicTitle)}</h3><p>${escapeHtml(item.courseTitle)}${item.lessonTitle ? ` · Bài học: ${escapeHtml(item.lessonTitle)}` : ""}</p></div><strong data-review-score="${item.topicId}">${item.masteryScore == null ? "Chưa đánh giá" : `${Number(item.masteryScore).toFixed(0)}%`}</strong></div><p class="muted" data-review-reason="${item.topicId}">${escapeHtml(item.reason)}</p><div class="review-actions">${item.lessonId ? `<button class="button button-secondary" data-review-lesson="${item.lessonId}" data-review-course="${item.courseId}">Xem bài học</button>` : ""}<button class="button button-primary" data-practice-topic="${item.topicId}">Luyện tập</button><button class="button button-secondary" data-practice-wrong="${item.topicId}">Luyện câu đã sai</button><button class="button button-secondary" data-explain-topic="${item.topicId}">Giải thích theo tài liệu</button><button class="button button-secondary" data-generate-topic="${item.topicId}">Tạo câu hỏi tham khảo</button></div><div id="review-result-${item.topicId}"></div></article>`).join("") || '<div class="panel empty-state">Chưa có chủ đề để ôn tập.</div>'}</section>`;
  for (const label of document.querySelectorAll('[data-schedule-topic]')) label.closest('article').id=`review-topic-${Number(label.dataset.scheduleTopic)}`;
  const measured=recommendations.filter(item=>item.masteryScore!=null).sort((a,b)=>Number(a.masteryScore)-Number(b.masteryScore));
  const recent=mistakeResult.value?.mistakes || [];
  const summary=`<section class="panel review-analysis"><div class="panel-header"><div><h3>Phân tích kết quả ôn tập</h3><p>Dựa trên kết quả của tài khoản hiện tại; các chủ đề chưa làm bài không được tính là điểm 0.</p></div></div>${measured.length?`<p><strong>Cần củng cố:</strong> ${measured.slice(0,3).map(item=>`${escapeHtml(item.topicTitle)} (${Number(item.masteryScore).toFixed(0)}%)`).join(' · ')}</p><p><strong>Kết quả cao nhất:</strong> ${[...measured].reverse().slice(0,3).map(item=>`${escapeHtml(item.topicTitle)} (${Number(item.masteryScore).toFixed(0)}%)`).join(' · ')}</p>`:'<p class="muted">Chưa có kết quả để phân tích theo chủ đề.</p>'}<details><summary>Các lượt trả lời sai gần đây (${recent.length}, tối đa 30)</summary>${mistakeResult.error?'<p class="form-error">Không tải được các lượt trả lời sai.</p>':recent.length?recent.map(item=>`<article class="review-mistake"><strong>${escapeHtml(item.questionText)}</strong><p>${escapeHtml(item.courseTitle)} · ${escapeHtml(item.topicTitle)} · ${item.kind==='quiz'?'Bài kiểm tra':'Luyện tập'}</p><p>Đã chọn: ${escapeHtml(item.selectedAnswer||'Chưa trả lời')}<br>Đáp án: ${escapeHtml(item.correctAnswer)}</p><button type="button" class="link-button" data-go-review-topic="${Number(item.topicId)}">Ôn chủ đề này</button>${item.kind==='quiz'?` <button type="button" class="link-button" data-ai-answer="${Number(item.answerId)}" data-ai-attempt="${Number(item.attemptId)}" data-ai-topic="${Number(item.topicId)}" data-ai-question="${escapeHtml(item.questionText)}">Nhờ AI giải thích câu này</button>`:''}</article>`).join(''):'<p class="muted">Chưa có lượt trả lời sai trong các khóa đang tham gia.</p>'}</details><p class="muted">Kết quả giúp gợi ý ôn tập; không kết luận nguyên nhân suy nghĩ của học viên.</p></section>`;
  elements.pageContent.querySelector('.assessment-summary')?.insertAdjacentHTML('afterend',summary);
  elements.pageContent.querySelectorAll('[data-go-review-topic]').forEach(button=>button.addEventListener('click',()=>document.querySelector(`#review-topic-${Number(button.dataset.goReviewTopic)}`)?.scrollIntoView({behavior:'smooth',block:'start'})));
}

async function openPractice(topicId, wrongOnly = false) {
  const target = document.querySelector(`#review-result-${topicId}`);
  target.innerHTML = '<p class="muted">Đang tải câu hỏi...</p>';
  try {
    const data = await api(`/review/${topicId}/practice${wrongOnly ? '?wrongOnly=1' : '?adaptive=1'}`);
    const level = data.preferredDifficulty ? `<p class="muted">Ưu tiên câu hỏi mức ${difficultyLabel(data.preferredDifficulty).toLowerCase()} theo kết quả hiện tại; các mức khác được dùng nếu cần.</p>` : '';
    target.innerHTML = data.questions.length ? `${level}<div class="review-practice">${data.questions.map((q, i) => `<form class="review-question" data-practice-form="${topicId}" data-question-id="${q.questionId}"><h4>Câu ${i + 1}. ${escapeHtml(q.questionText)}</h4><div class="option-list">${q.options.map(o => `<label><input type="radio" name="optionId" value="${o.optionId}" required><span>${escapeHtml(o.label)}. ${escapeHtml(o.text)}</span></label>`).join("")}</div><button type="submit" class="button button-secondary">Kiểm tra đáp án</button><div class="practice-result" aria-live="polite"></div></form>`).join("")}</div>` : `<p class="muted">${wrongOnly ? 'Bạn chưa có câu hỏi đã trả lời sai trong chủ đề này.' : 'Chưa có câu hỏi luyện tập cho chủ đề này.'}</p>`;
  } catch (error) { target.innerHTML = `<p class="form-error">${escapeHtml(error.message)}</p>`; }
}

async function refreshReviewSchedule(topicId) {
  const { recommendations } = await api('/review');
  if (state.currentView !== 'review') return;
  for (const status of ['due', 'upcoming', 'unstarted']) {
    const counter = document.querySelector(`[data-review-count="${status}"]`);
    if (counter) counter.textContent = recommendations.filter(item => item.schedule.status === status).length;
  }
  const item = recommendations.find(entry => Number(entry.topicId) === Number(topicId));
  if (!item) return;
  const schedule = document.querySelector(`[data-schedule-topic="${Number(topicId)}"]`);
  if (schedule) { schedule.className = `review-schedule review-schedule-${item.schedule.status}`; schedule.textContent = reviewScheduleText(item.schedule); }
  const score = document.querySelector(`[data-review-score="${Number(topicId)}"]`);
  if (score) score.textContent = item.masteryScore == null ? 'Chưa đánh giá' : `${Number(item.masteryScore).toFixed(0)}%`;
  const reason = document.querySelector(`[data-review-reason="${Number(topicId)}"]`);
  if (reason) reason.textContent = item.reason;
}

document.addEventListener("submit", async event => {
  const form = event.target.closest("[data-practice-form]");
  if (!form) return;
  event.preventDefault();
  const button = form.querySelector("button[type=submit]");
  const target = form.querySelector(".practice-result");
  button.disabled = true;
  target.innerHTML = '<p class="muted">Đang kiểm tra...</p>';
  try {
    const result = await api(`/review/${form.dataset.practiceForm}/practice/check`, { method: "POST", body: JSON.stringify({ questionId: Number(form.dataset.questionId), optionId: Number(new FormData(form).get("optionId")) }) });
    target.innerHTML = `<p><strong>${result.isCorrect ? "Đúng" : "Chưa đúng"}.</strong> Đáp án: ${escapeHtml(result.correctAnswer)}</p>${result.explanation ? `<p>${escapeHtml(result.explanation)}</p>` : ""}${renderReviewAnswer(result.rag)}<button class="link-button" type="button" data-report-question="${Number(form.dataset.questionId)}">Báo lỗi câu hỏi</button>`;
    try { await refreshReviewSchedule(form.dataset.practiceForm); } catch (_error) { showToast('Đã lưu kết quả; tải lại trang để xem lịch mới.', 'error'); }
  } catch (error) { target.innerHTML = `<p class="form-error">${escapeHtml(error.message)}</p>`; }
  finally { button.disabled = false; }
});

async function explainReview(topicId) {
  const target = document.querySelector(`#review-result-${topicId}`);
  target.innerHTML = '<p class="muted">Đang tìm nội dung trong học liệu...</p>';
  try {
    const result = await api(`/review/${topicId}/explain`, { method: "POST" });
    target.innerHTML = `<div class="review-explanation">${result.question ? `<p><strong>Câu đã trả lời sai:</strong> ${escapeHtml(result.question)}</p><p><strong>Đáp án:</strong> ${escapeHtml(result.correctAnswer)}</p>` : "<p>Chưa có câu trả lời sai; hiển thị nội dung liên quan đến chủ đề.</p>"}${renderReviewAnswer(result.rag)}</div>`;
  } catch (error) { target.innerHTML = `<p class="form-error">${escapeHtml(error.message)}</p>`; }
}

async function generateReviewQuestion(topicId) {
  const target = document.querySelector(`#review-result-${topicId}`);
  target.innerHTML = '<p class="muted">Đang tìm tài liệu...</p>';
  try {
    const result = await api(`/review/${topicId}/generate`, { method: "POST" });
    if (result.rag.mode === "extractive-fallback") {
      target.innerHTML = '<p class="muted">Chưa cấu hình mô hình sinh câu hỏi. Bạn có thể dùng nút Luyện tập để làm câu hỏi có sẵn.</p>';
    } else if (result.rag.mode === "no-context") {
      target.innerHTML = `<p class="muted">${escapeHtml(result.rag.answer)}</p>`;
    } else {
      target.innerHTML = `<div class="review-explanation"><p>Câu hỏi tham khảo; hãy đối chiếu với tài liệu.</p>${renderReviewAnswer(result.rag)}</div>`;
    }
  } catch (error) { target.innerHTML = `<p class="form-error">${escapeHtml(error.message)}</p>`; }
}

