function quizCard(quiz, student = false) {
  const statusLabels={draft:'Bản nháp',published:'Đã công bố',closed:'Đã đóng'};
  const courseNames={JS_BASIC:'JavaScript cơ bản',HTML_BASIC:'HTML cơ bản',CSS_BASIC:'CSS cơ bản'};
  const courseName=quiz.courseTitle||courseNames[quiz.courseCode]||quiz.courseCode||'Khóa học';
  const count=Number(quiz.questionCount)||0;
  const extra=student?`${Number(quiz.attemptCount)||0}/${Number(quiz.maxAttempts)||0} lượt đã dùng`:(statusLabels[quiz.status]||quiz.status||'');
  return `<article class="quiz-card"><div class="quiz-card-heading"><span class="quiz-card-icon" aria-hidden="true">✓</span><div><span class="quiz-course-label">${escapeHtml(courseName)}</span><h3>${escapeHtml(quiz.title)}</h3></div></div><p class="quiz-description">${escapeHtml(quiz.description || "Bài kiểm tra theo các chủ đề đã học.")}</p><div class="quiz-meta"><span><strong>${count}</strong> câu hỏi</span><span><strong>${quiz.timeLimitMinutes ? `${Number(quiz.timeLimitMinutes)} phút` : 'Không giới hạn'}</strong> thời gian</span><span>${escapeHtml(extra)}</span></div>${student ? `<button class="button button-primary quiz-action" data-open-quiz="${quiz.quizId}"><span class="quiz-action-label">Làm bài</span><span class="quiz-action-arrow" aria-hidden="true">→</span></button>` : `<button class="button button-secondary quiz-action" data-edit-quiz="${quiz.quizId}"><span class="quiz-action-label">Chỉnh sửa</span><span class="quiz-action-arrow" aria-hidden="true">→</span></button>`}</article>`;
}

async function renderQuizzes(courseId) {
  const quizData = await api("/quizzes");
  if (state.user.role === "student") {
    const historyData = await api("/quizzes/history/mine");
    const history = historyData.attempts.map(item => `<div class="history-row"><div><strong>${escapeHtml(item.quizTitle)}</strong><span>${escapeHtml(item.courseTitle)} · Lần ${item.attemptNumber}</span><button class="link-button" data-attempt-detail="${item.attemptId}">Xem chi tiết</button></div><b>${Number(item.score)}/${Number(item.maxScore)} điểm (${Number(item.percentage)}%)</b></div>`).join("");
    elements.pageContent.innerHTML = `
      <section class="page-intro assessment-intro"><div><span class="section-eyebrow">KIỂM TRA KIẾN THỨC</span><h2>Bài kiểm tra</h2><p>Chọn bài kiểm tra theo khóa học và theo dõi kết quả sau mỗi lần làm bài.</p></div><div class="assessment-count"><strong>${quizData.quizzes.length}</strong><span>bài kiểm tra<br>đang mở</span></div></section>
      <div class="section-heading"><div><h3>Khám phá bài kiểm tra</h3><p>Lựa chọn nội dung bạn muốn đánh giá</p></div></div><section class="quiz-grid">${quizData.quizzes.map(quiz => quizCard(quiz, true)).join("") || '<div class="panel empty-state">Chưa có bài kiểm tra được công bố.</div>'}</section>
      <section class="panel history-panel"><div class="panel-header"><div><h3>Lịch sử làm bài</h3><p>Điểm số của các lần đã nộp bài.</p></div></div><div class="history-list">${history || '<div class="empty-state">Chưa có lượt làm bài nào.</div>'}</div></section>`;
    return;
  }

  const courses = await loadCourses(true);
  if (!courses.length) { elements.pageContent.innerHTML = '<div class="panel empty-state">Chưa có khóa học để tạo bài kiểm tra.</div>'; return; }
  const selectedCourseId = Number(courseId) || Number(courses[0].courseId);
  const questionData = await api(`/quizzes/questions?courseId=${selectedCourseId}`);
  const courseOptions = courses.map(course => `<option value="${course.courseId}" ${Number(course.courseId) === selectedCourseId ? "selected" : ""}>${escapeHtml(course.courseCode)} — ${escapeHtml(course.title)}</option>`).join("");
  const questionChoices = questionData.questions.filter(question => question.status === "approved").map(question => `<label class="check-row"><input type="checkbox" name="questionId" value="${question.questionId}"><span><strong>${escapeHtml(question.questionText)}</strong><small>${escapeHtml(question.topicTitle)} · ${difficultyLabel(question.difficulty)}</small></span></label>`).join("");
  const ownQuizzes = quizData.quizzes.filter(quiz => Number(quiz.courseId) === selectedCourseId).map(quiz => quizCard(quiz)).join("");
  elements.pageContent.innerHTML = `
    <section class="page-intro"><div><h2>Tạo bài kiểm tra</h2><p>Chọn câu hỏi đã được duyệt từ ngân hàng để công bố cho học viên.</p></div></section>
    <section class="panel selector-panel"><label class="field"><span>Khóa học</span><select id="quiz-course">${courseOptions}</select></label></section>
    <section class="management-grid"><article class="panel"><div class="panel-header"><div><h3>Bài kiểm tra mới</h3><p>Cần chọn ít nhất một câu hỏi.</p></div></div>
      <form id="quiz-form" class="form-grid"><label class="field field-full"><span>Tên bài kiểm tra</span><input name="title" required placeholder="Kiểm tra JavaScript cơ bản"></label><label class="field field-full"><span>Mô tả</span><textarea name="description" placeholder="Phạm vi câu hỏi và yêu cầu làm bài"></textarea></label><label class="field"><span>Thời gian (phút)</span><input name="timeLimitMinutes" type="number" min="1" max="300" placeholder="15"></label><label class="field"><span>Số lần được làm</span><input name="maxAttempts" type="number" min="1" max="10" value="2"></label><div class="field field-full"><span>Chọn câu hỏi</span><div class="question-check-list">${questionChoices || '<p class="muted">Chưa có câu hỏi để chọn.</p>'}</div></div><button class="button button-primary field-full" type="submit">Tạo và công bố</button></form>
    </article><article class="panel"><div class="panel-header"><div><h3>Bài kiểm tra đã tạo</h3><p>${ownQuizzes ? "Danh sách theo khóa học đang chọn." : "Chưa có bài kiểm tra."}</p></div></div><div class="quiz-list">${ownQuizzes || '<div class="empty-state">Chưa có bài kiểm tra.</div>'}</div></article></section>`;
  document.querySelector("#quiz-course").addEventListener("change", event => renderQuizzes(event.target.value));
  document.querySelector("#quiz-form").addEventListener("submit", async event => {
    event.preventDefault();
    const form = Object.fromEntries(new FormData(event.currentTarget));
    form.courseId = selectedCourseId;
    form.questionIds = [...event.currentTarget.querySelectorAll('input[name="questionId"]:checked')].map(input => Number(input.value));
    try {
      await api("/quizzes", { method: "POST", body: JSON.stringify(form) });
      showToast("Đã tạo và công bố bài kiểm tra.");
      await renderQuizzes(selectedCourseId);
    } catch (error) { showToast(error.message, "error"); }
  });
}

async function showAttempt(attemptId) {
  const { attempt, answers } = await api(`/quizzes/history/${attemptId}`);
  elements.pageContent.innerHTML = `<section class="panel attempt-page"><button class="back-button" data-back-quizzes>← Quay lại lịch sử</button>${attemptSummary(attempt, answers, true)}<div class="attempt-section-heading"><div><h3>Chi tiết câu trả lời</h3><p>Xem đáp án và phần giải thích theo từng câu.</p></div><button class="button button-secondary" data-view="review">Xem chủ đề cần ôn</button></div>${answers.map((answer, i) => attemptQuestion(answer, i, true, attempt.attemptId)).join('') || '<p class="muted">Không có dữ liệu chi tiết câu trả lời cho lượt làm này.</p>'}</section>`;
  document.querySelectorAll('.review-question').forEach((article, index) => {
    const button = document.createElement('button');
    button.type = 'button'; button.className = 'link-button'; button.textContent = 'Báo lỗi câu hỏi';
    button.dataset.reportQuestion = answers[index].questionId; article.appendChild(button);
  });
}

async function editQuestion(questionId) {
  const { question, options } = await api(`/quizzes/questions/${questionId}`);
  const statusOptions = [["draft", "Nháp"], ["approved", "Đã duyệt"], ["inactive", "Ngừng sử dụng"]].map(([value, label]) => `<option value="${value}" ${question.status === value ? "selected" : ""}>${label}</option>`).join("");
  elements.pageContent.innerHTML = `<section class="panel"><button class="back-button" data-back-question-bank="${question.courseId}">← Trở lại</button><h2>Chỉnh sửa câu hỏi</h2>${question.sourceDocumentTitle ? `<p class="question-source"><strong>Tài liệu tham khảo:</strong> ${escapeHtml(question.sourceDocumentTitle)}</p>` : ''}<p class="muted">Hãy đối chiếu câu hỏi, đáp án và lời giải với tài liệu trước khi duyệt. Câu hỏi đã có lịch sử làm bài chỉ được thay đổi trạng thái.</p><form id="edit-question-form" class="form-grid"><label class="field field-full"><span>Nội dung</span><textarea name="questionText" required>${escapeHtml(question.questionText)}</textarea></label><label class="field"><span>Độ khó</span><select name="difficulty">${["easy", "medium", "hard"].map(value => `<option value="${value}" ${question.difficulty === value ? "selected" : ""}>${difficultyLabel(value)}</option>`).join("")}</select></label><label class="field"><span>Trạng thái</span><select name="status">${statusOptions}</select></label>${options.map((o, i) => `<label class="field"><span>Phương án ${escapeHtml(o.label)}</span><input name="option${i}" value="${escapeHtml(o.text)}" required></label>`).join("")}<label class="field"><span>Đáp án đúng</span><select name="correctIndex">${options.map((o, i) => `<option value="${i}" ${Number(o.isCorrect) ? "selected" : ""}>${escapeHtml(o.label)}</option>`).join("")}</select></label><label class="field field-full"><span>Giải thích</span><textarea name="explanation">${escapeHtml(question.explanation || "")}</textarea></label><button class="button button-primary" type="submit">Lưu nội dung</button><button class="button button-secondary" type="button" id="save-question-status">Chỉ lưu trạng thái</button></form></section>`;
  const form = document.querySelector("#edit-question-form");
  form.addEventListener("submit", async event => {
    event.preventDefault(); const values = Object.fromEntries(new FormData(form));
    values.options = options.map((_o, i) => values[`option${i}`]);
    try { await api(`/quizzes/questions/${questionId}`, { method: "PATCH", body: JSON.stringify(values) }); showToast("Đã cập nhật câu hỏi."); await renderQuestionBank(question.courseId); } catch (error) { showToast(error.message, "error"); }
  });
  document.querySelector("#save-question-status").addEventListener("click", async () => {
    try { await api(`/quizzes/questions/${questionId}`, { method: "PATCH", body: JSON.stringify({ status: form.elements.status.value }) }); showToast("Đã cập nhật trạng thái."); await renderQuestionBank(question.courseId); } catch (error) { showToast(error.message, "error"); }
  });
}

async function editQuiz(quizId) {
  const { quiz, questions } = await api(`/quizzes/${quizId}`);
  const bank = (await api(`/quizzes/questions?courseId=${quiz.courseId}`)).questions.filter(item => item.status === "approved");
  const currentIds = new Set(questions.map(item => Number(item.questionId)));
  bank.sort((a, b) => Number(currentIds.has(Number(b.questionId))) - Number(currentIds.has(Number(a.questionId))));
  const choices = bank.map(item => `<label class="check-row"><input type="checkbox" name="questionId" value="${item.questionId}" ${currentIds.has(Number(item.questionId)) ? "checked" : ""}><span><strong>${escapeHtml(item.questionText)}</strong><small>${escapeHtml(item.topicTitle)}</small></span></label>`).join("");
  elements.pageContent.innerHTML = `<section class="panel"><button class="back-button" data-back-quiz-course="${quiz.courseId}">← Trở lại</button><h2>Chỉnh sửa bài kiểm tra</h2><form id="edit-quiz-form" class="form-stack"><label><span>Tên bài kiểm tra</span><input name="title" required value="${escapeHtml(quiz.title)}"></label><label><span>Mô tả</span><textarea name="description">${escapeHtml(quiz.description || "")}</textarea></label><label><span>Trạng thái</span><select name="status">${[["draft", "Nháp"], ["published", "Công bố"], ["closed", "Đã đóng"]].map(([value, label]) => `<option value="${value}" ${quiz.status === value ? "selected" : ""}>${label}</option>`).join("")}</select></label><button class="button button-primary">Lưu thông tin</button></form><form id="edit-quiz-questions" class="form-stack"><h3>Câu hỏi trong bài</h3><p class="muted">Chỉ thay được câu hỏi khi chưa có học viên làm bài.</p><div class="question-check-list">${choices || '<p class="muted">Chưa có câu hỏi được duyệt.</p>'}</div><button class="button button-secondary">Lưu danh sách câu hỏi</button></form></section>`;
  document.querySelector("#edit-quiz-form").addEventListener("submit", async event => {
    event.preventDefault();
    try { await api(`/quizzes/${quizId}`, { method: "PATCH", body: JSON.stringify(Object.fromEntries(new FormData(event.currentTarget))) }); showToast("Đã cập nhật bài kiểm tra."); await renderQuizzes(quiz.courseId); } catch (error) { showToast(error.message, "error"); }
  });
  document.querySelector("#edit-quiz-questions").addEventListener("submit", async event => {
    event.preventDefault();
    const questionIds = [...event.currentTarget.querySelectorAll('input[name="questionId"]:checked')].map(input => Number(input.value));
    try { await api(`/quizzes/${quizId}/questions`, { method: "PUT", body: JSON.stringify({ questionIds }) }); showToast("Đã cập nhật câu hỏi."); await renderQuizzes(quiz.courseId); } catch (error) { showToast(error.message, "error"); }
  });
}

async function openQuiz(quizId) {
  setLoading();
  const session = await api(`/quizzes/${quizId}/start`, { method: "POST" });
  const data = await api(`/quizzes/${quizId}`);
  const questionForms = data.questions.map((question, index) => `<article class="quiz-question"><div class="question-number">Câu ${index + 1}</div><h3>${escapeHtml(question.questionText)}</h3><p>${escapeHtml(question.topicTitle)} · ${question.points} điểm</p><div class="option-list">${question.options.map(option => `<label><input type="radio" name="question-${question.questionId}" value="${option.optionId}"><span><b>${option.optionLabel}.</b> ${escapeHtml(option.optionText)}</span></label>`).join("")}</div></article>`).join("");
  elements.pageTitle.textContent = data.quiz.title;
  elements.pageKicker.textContent = "LÀM BÀI KIỂM TRA";
  elements.pageContent.innerHTML = `<section class="course-detail-head"><button class="back-button" type="button" data-back-quizzes>← Trở lại</button><div><span class="tag">${escapeHtml(data.quiz.courseCode || "Bài kiểm tra")}</span><h2>${escapeHtml(data.quiz.title)}</h2><p class="muted">${escapeHtml(data.quiz.description || "Chọn đáp án phù hợp nhất rồi nộp bài.")}</p><p id="quiz-timer" role="status"></p></div></section><form id="take-quiz-form" class="take-quiz-form">${questionForms}<button class="button button-primary" type="submit">Nộp bài và chấm điểm</button></form>`;
  const form = document.querySelector("#take-quiz-form");
  if (session.remainingSeconds !== null) {
    const deadline = Date.now() + Number(session.remainingSeconds) * 1000;
    const updateTimer = () => {
      if (!form.isConnected) return false;
      const seconds = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      document.querySelector("#quiz-timer").textContent = `Còn ${Math.floor(seconds / 60)} phút ${String(seconds % 60).padStart(2, "0")} giây. Thời gian vẫn tiếp tục khi rời trang.`;
      if (seconds <= 1) { form.requestSubmit(); return false; }
      return true;
    };
    const timer = setInterval(() => { if (!updateTimer()) clearInterval(timer); }, 1000);
  }
  form.addEventListener("submit", async event => {
    event.preventDefault();
    const button = form.querySelector('button[type="submit"]');
    if (button.disabled) return;
    button.disabled = true;
    const answers = data.questions.map(question => ({ questionId: question.questionId, optionId: Number(event.currentTarget.querySelector(`input[name="question-${question.questionId}"]:checked`)?.value) || null }));
    try {
      const result = await api(`/quizzes/${quizId}/submit`, { method: "POST", body: JSON.stringify({ answers, attemptId: session.attemptId }) });
      showToast(`Đã chấm điểm: ${result.score}/${result.maxScore} (${result.percentage}%).`);
      await renderQuizzes();
    } catch (error) { showToast(error.message, "error"); if (form.isConnected) button.disabled = false; }
  });
}

