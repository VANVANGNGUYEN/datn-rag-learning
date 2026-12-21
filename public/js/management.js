async function renderManagement() {
  const courses = await loadCourses(true);
  const instructors = state.user.role === "admin"
    ? (await api("/admin/users")).users.filter(user => user.role === "teacher" && user.status === "active")
    : [];
  elements.pageTitle.textContent = state.user.role === "admin" ? "Nội dung hệ thống" : "Soạn nội dung";
  elements.pageKicker.textContent = state.user.role === "admin" ? "DÀNH CHO QUẢN TRỊ VIÊN" : "DÀNH CHO GIẢNG VIÊN";
  const selectedCourseId=courses.some(course=>Number(course.courseId)===Number(managementCourseId))?Number(managementCourseId):Number(courses[0]?.courseId);
  const courseOptions = courses.map(course => `<option value="${course.courseId}" ${Number(course.courseId)===selectedCourseId?'selected':''}>${escapeHtml(course.courseCode)} — ${escapeHtml(course.title)}</option>`).join("");
  const instructorField = state.user.role === "admin" ? `<label class="field field-full"><span>Giảng viên phụ trách</span><select name="instructorId" required><option value="">Chọn giảng viên</option>${instructors.map(user => `<option value="${user.userId}">${escapeHtml(user.fullName)} — ${escapeHtml(user.email)}</option>`).join("")}</select></label>` : "";
  elements.pageContent.innerHTML = `
    <section class="page-intro"><div><h2>${state.user.role === "admin" ? "Quản lý nội dung toàn hệ thống" : "Soạn nội dung học tập"}</h2><p>Tạo khóa học, bài học và khai báo tài liệu. Nội dung mới ở trạng thái nháp để kiểm tra trước khi công bố.</p></div></section>
    <section class="management-grid">
      <article class="panel"><div class="panel-header"><div><h3>Tạo khóa học</h3><p>Thông tin cơ bản</p></div></div><form id="course-form" class="form-grid"><label class="field"><span>Mã khóa học</span><input name="courseCode" placeholder="JS_ADVANCED" required></label><label class="field"><span>Tên khóa học</span><input name="title" placeholder="JavaScript nâng cao" required></label>${instructorField}<label class="field field-full"><span>Mô tả</span><textarea name="description" placeholder="Mục tiêu và nội dung chính"></textarea></label><button class="button button-primary field-full" type="submit">Tạo khóa học</button></form></article>
      ${courses.length ? `<article class="panel"><h3>Thêm chủ đề</h3><form id="topic-form" class="form-grid"><label class="field field-full"><span>Khóa học</span><select name="courseId">${courseOptions}</select></label><label class="field"><span>Tên chủ đề</span><input name="title" required></label><label class="field"><span>Mã chủ đề</span><input name="slug" placeholder="ham-javascript" required></label><button class="button button-primary field-full">Thêm chủ đề</button></form></article>` : ""}
      <article class="panel"><div class="panel-header"><div><h3>Thêm bài học</h3><p>Gắn bài học với một chủ đề</p></div></div>${courses.length ? `<form id="lesson-form" class="form-grid"><label class="field field-full"><span>Khóa học</span><select id="manage-course" name="courseId">${courseOptions}</select></label><label class="field"><span>Tên bài học</span><input name="title" required></label><label class="field"><span>Slug</span><input name="slug" placeholder="ham-trong-javascript" required></label><label class="field field-full"><span>Chủ đề</span><select id="manage-topic" name="topicId"></select></label><label class="field field-full"><span>Nội dung tóm tắt</span><textarea name="content"></textarea></label><button class="button button-primary field-full" type="submit">Thêm bài học</button></form>` : '<div class="empty-state">Hãy tạo khóa học trước.</div>'}</article>
      <article class="panel"><div class="panel-header"><div><h3>Tải tài liệu</h3><p>PDF, TXT, Markdown, Word (.docx) hoặc PowerPoint (.pptx); tối đa 5 MB.</p></div></div>${courses.length ? `<form id="document-form" class="form-grid"><label class="field field-full"><span>Khóa học</span><select id="document-course" name="courseId">${courseOptions}</select></label><label class="field field-full"><span>Tên tài liệu</span><input name="title" required></label><label class="field field-full"><span>Tệp tài liệu</span><input name="file" type="file" accept=".pdf,.txt,.md,.docx,.pptx" required></label><label class="field"><span>Chủ đề</span><select id="document-topic" name="topicId" required></select></label><label class="field"><span>Bài học (không bắt buộc)</span><select id="document-lesson" name="lessonId"></select></label><button class="button button-primary field-full" type="submit">Tải lên và lập chỉ mục</button></form>` : '<div class="empty-state">Hãy tạo khóa học trước.</div>'}</article>
      <article class="panel"><div class="panel-header"><div><h3>Dữ liệu hiện có</h3><p>Tổng hợp nhanh</p></div></div><div class="course-list-compact">${courses.map(courseCompactRow).join("") || '<div class="empty-state">Chưa có dữ liệu.</div>'}</div></article>
    </section>`;

  document.querySelector("#course-form").addEventListener("submit", handleCreateCourse);
  document.querySelector("#topic-form")?.addEventListener("submit", async event => {
    event.preventDefault(); const form = Object.fromEntries(new FormData(event.currentTarget));
    try { await api(`/courses/${form.courseId}/topics`, { method: "POST", body: JSON.stringify(form) }); showToast("Đã thêm chủ đề."); await renderManagement(); } catch (error) { showToast(error.message, "error"); }
  });
  if (courses.length) {
    await populateManagementFields(selectedCourseId);
    document.querySelector("#manage-course").addEventListener("change", event => populateLessonTopics(event.target.value));
    document.querySelector("#document-course").addEventListener("change", event => populateDocumentFields(event.target.value));
    document.querySelector("#lesson-form").addEventListener("submit", handleCreateLesson);
    document.querySelector("#document-form").addEventListener("submit", handleCreateDocument);
  }
}

async function populateLessonTopics(courseId) {
  const topics = (await api(`/courses/${courseId}/topics`)).topics;
  document.querySelector("#manage-topic").innerHTML = topics.map(topic => `<option value="${topic.topicId}">${escapeHtml(topic.title)}</option>`).join("");
}

async function populateDocumentFields(courseId) {
  const [topicData, lessonData] = await Promise.all([api(`/courses/${courseId}/topics`), api(`/courses/${courseId}/lessons`)]);
  document.querySelector("#document-topic").innerHTML = '<option value="">Chưa gắn</option>' + topicData.topics.map(topic => `<option value="${topic.topicId}">${escapeHtml(topic.title)}</option>`).join("");
  document.querySelector("#document-lesson").innerHTML = '<option value="">Chưa gắn</option>' + lessonData.lessons.map(lesson => `<option value="${lesson.lessonId}">${escapeHtml(lesson.title)}</option>`).join("");
}

async function populateManagementFields(courseId) {
  await Promise.all([populateLessonTopics(courseId), populateDocumentFields(courseId)]);
}

async function handleCreateCourse(event) {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  try {
    await api("/courses", { method: "POST", body: JSON.stringify(Object.fromEntries(form)) });
    showToast("Đã tạo khóa học ở trạng thái nháp.");
    state.courses = [];
    await renderManagement();
  } catch (error) { showToast(error.message, "error"); }
}

async function handleCreateLesson(event) {
  event.preventDefault();
  const form = Object.fromEntries(new FormData(event.currentTarget));
  try {
    await api(`/courses/${form.courseId}/lessons`, { method: "POST", body: JSON.stringify(form) });
    showToast("Đã thêm bài học.");
    state.courses = [];
    await renderManagement();
  } catch (error) { showToast(error.message, "error"); }
}

async function handleCreateDocument(event) {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  const button = event.currentTarget.querySelector('button[type="submit"]');
  button.disabled = true;
  try {
    const result = await api(`/courses/${form.get("courseId")}/documents/upload`, { method: "POST", body: form });
    showToast(result.message, result.indexingStatus === "failed" ? "error" : "success");
    state.courses = [];
    await renderManagement();
  } catch (error) { showToast(error.message, "error"); }
  finally { if (document.body.contains(button)) button.disabled = false; }
}

async function updateProgress(lessonId, currentProgress) {
  const nextProgress = currentProgress >= 100 ? 25 : Math.min(100, currentProgress + 25);
  try {
    await api(`/progress/${lessonId}`, { method: "PUT", body: JSON.stringify({ progressPercent: nextProgress }) });
    showToast(`Đã cập nhật tiến độ lên ${nextProgress}%.`);
    await openCourse(state.selectedCourseId);
  } catch (error) { showToast(error.message, "error"); }
}

function difficultyLabel(value) {
  return { easy: "Dễ", medium: "Trung bình", hard: "Khó" }[value] || value;
}

function masteryLabel(value) {
  return {
    urgent_review: "Cần ôn ngay", reinforce: "Cần củng cố",
    achieved: "Đạt yêu cầu", mastered: "Nắm vững"
  }[value] || value;
}

function createTopicSlug(title, topics) {
  const base = title.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[đĐ]/g, "d")
    .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80).replace(/-+$/, "") || "chu-de";
  const used = new Set(topics.map(topic => topic.slug));
  let slug = base.length >= 2 ? base : `${base}-chu-de`;
  const prefix = slug;
  let suffix = 2;
  while (used.has(slug)) slug = `${prefix}-${suffix++}`;
  return slug;
}

async function renderQuestionBank(courseId, selectedTopicId = null) {
  const courses = await loadCourses(true);
  if (!courses.length) {
    elements.pageContent.innerHTML = '<div class="panel empty-state">Chưa có khóa học để tạo câu hỏi.</div>';
    return;
  }
  const selectedCourseId = Number(courseId) || Number(courses[0].courseId);
  const [topicData, questionData] = await Promise.all([
    api(`/courses/${selectedCourseId}/topics`), api(`/quizzes/questions?courseId=${selectedCourseId}`)
  ]);
  const courseOptions = courses.map(course => `<option value="${course.courseId}" ${Number(course.courseId) === selectedCourseId ? "selected" : ""}>${escapeHtml(course.courseCode)} — ${escapeHtml(course.title)}</option>`).join("");
  const hasTopics = topicData.topics.length > 0;
  const statusLabels = { draft: "Chờ duyệt", approved: "Đã duyệt", inactive: "Ngừng sử dụng" };
  const statusCounts = { draft: 0, approved: 0, inactive: 0 };
  questionData.questions.forEach(question => { if (question.status in statusCounts) statusCounts[question.status]++; });
  const topicOptions = `<option value="">${hasTopics ? "Chọn chủ đề" : "Chưa có chủ đề"}</option>` + topicData.topics.map(topic => `<option value="${topic.topicId}" ${Number(topic.topicId) === Number(selectedTopicId) ? "selected" : ""}>${escapeHtml(topic.title)}</option>`).join("");
  const rows = questionData.questions.map(question => `
    <div class="question-row" data-question-status="${escapeHtml(question.status)}"><div><span class="tag difficulty-${escapeHtml(question.difficulty)}">${difficultyLabel(question.difficulty)}</span><h4>${escapeHtml(question.questionText)}</h4><p>${escapeHtml(question.topicTitle)} · ${question.optionCount} phương án</p><button class="link-button" data-edit-question="${question.questionId}">${question.status === "draft" ? "Xem và duyệt" : "Xem và chỉnh sửa"}</button></div><span class="question-status">${escapeHtml(statusLabels[question.status] || question.status)}</span></div>`).join("");
  elements.pageContent.innerHTML = `
    <section class="page-intro"><div><h2>Ngân hàng câu hỏi</h2><p>Thêm câu hỏi trắc nghiệm theo từng chủ đề để sử dụng khi tạo bài kiểm tra.</p></div></section>
    <section class="panel selector-panel"><label class="field"><span>Khóa học</span><select id="question-course">${courseOptions}</select></label></section>
    <section class="management-grid">
      <article class="panel"><div class="panel-header"><div><h3>Thêm câu hỏi</h3><p>Lưu nháp để rà soát trước khi đưa vào bài kiểm tra.</p></div></div>
        <details class="question-topic-create" ${hasTopics ? "" : "open"}>
          <summary>Thêm chủ đề cho khóa học này</summary>
          <p class="muted">${hasTopics ? "Tạo chủ đề mới nếu danh sách chưa có nội dung bạn cần." : "Khóa học này chưa có chủ đề. Hãy tạo chủ đề trước khi thêm câu hỏi."}</p>
          <form id="quick-topic-form" class="form-stack">
            <label class="field"><span>Tên chủ đề</span><input name="title" minlength="3" maxlength="180" placeholder="Ví dụ: Bất đồng bộ trong JavaScript" required></label>
            <button class="button button-secondary" type="submit">Tạo chủ đề</button>
          </form>
        </details>
        <form id="question-form" class="form-grid">
          <label class="field field-full"><span>Chủ đề</span><select name="topicId" required ${hasTopics ? "" : "disabled"}>${topicOptions}</select></label>
          <label class="field"><span>Độ khó</span><select name="difficulty"><option value="easy">Dễ</option><option value="medium" selected>Trung bình</option><option value="hard">Khó</option></select></label>
          <label class="field"><span>Đáp án đúng</span><select name="correctIndex"><option value="0">A</option><option value="1">B</option><option value="2">C</option><option value="3">D</option></select></label>
          <div class="field-full ai-question-box"><p>Gemini tạo câu hỏi nháp từ tài liệu đã lập chỉ mục. Các đoạn liên quan được gửi tới Gemini; giảng viên cần kiểm tra và duyệt trước khi sử dụng.</p><button class="button button-secondary" id="generate-question-ai" type="button" ${hasTopics ? "" : "disabled"}>Tạo câu hỏi nháp bằng AI</button></div>
          <label class="field field-full"><span>Trạng thái</span><select name="status"><option value="draft">Lưu nháp — chờ duyệt</option><option value="approved">Đã duyệt — cho phép đưa vào bài kiểm tra</option></select></label>
          <label class="field field-full"><span>Nội dung câu hỏi</span><textarea name="questionText" required placeholder="Nhập nội dung câu hỏi"></textarea></label>
          <label class="field"><span>Phương án A</span><input name="optionA" required></label><label class="field"><span>Phương án B</span><input name="optionB" required></label>
          <label class="field"><span>Phương án C</span><input name="optionC" required></label><label class="field"><span>Phương án D</span><input name="optionD" required></label>
          <label class="field field-full"><span>Giải thích sau khi chấm (không bắt buộc)</span><textarea name="explanation" placeholder="Nêu ngắn gọn lý do đáp án đúng"></textarea></label>
          <button class="button button-primary field-full" type="submit" ${hasTopics ? "" : "disabled"}>Lưu câu hỏi</button>
        </form>
      </article>
      <article class="panel"><div class="panel-header"><div><h3>Rà soát câu hỏi</h3><p>${statusCounts.draft} chờ duyệt · ${statusCounts.approved} đã duyệt · ${statusCounts.inactive} ngừng sử dụng</p></div></div><button class="button button-secondary" type="button" id="show-question-analytics">Xem câu thường trả lời sai</button><div id="question-analytics"></div><label class="field question-filter"><span>Lọc theo trạng thái</span><select id="question-status-filter"><option value="all">Tất cả (${questionData.questions.length})</option><option value="draft">Chờ duyệt (${statusCounts.draft})</option><option value="approved">Đã duyệt (${statusCounts.approved})</option><option value="inactive">Ngừng sử dụng (${statusCounts.inactive})</option></select></label><div class="question-list">${rows || '<div class="empty-state">Chưa có câu hỏi.</div>'}</div><p id="question-filter-empty" class="muted" hidden>Không có câu hỏi ở trạng thái này.</p></article>
    </section>`;
  document.querySelector("#question-course").addEventListener("change", event => renderQuestionBank(event.target.value));
  document.querySelector('#show-question-analytics').addEventListener('click', async event => {
    const button = event.currentTarget; const target = document.querySelector('#question-analytics');
    if (!target.hidden && target.dataset.loaded === 'yes') { target.hidden = true; button.textContent = 'Xem câu thường trả lời sai'; return; }
    target.hidden = false; target.innerHTML = '<p class="muted">Đang tải kết quả...</p>'; button.disabled = true;
    try {
      const { questions } = await api(`/quizzes/questions/analytics?courseId=${selectedCourseId}`);
      target.innerHTML = `<div class="question-analytics"><p class="muted">Tối đa 100 câu, sắp xếp theo tỷ lệ đúng tăng dần trong các bài kiểm tra đã chấm; không tính luyện tập.</p>${questions.map(q => `<div class="analytics-row"><strong>${escapeHtml(q.questionText)}</strong><p>${escapeHtml(q.topicTitle)} · ${Number(q.correctCount)}/${Number(q.answerCount)} lượt đúng (${Number(q.correctPercent).toFixed(1)}%) · ${Number(q.studentCount)} học viên</p><button type="button" class="link-button" data-edit-question="${Number(q.questionId)}">Xem câu hỏi</button></div>`).join('') || '<p>Chưa có câu hỏi được trả lời trong bài kiểm tra.</p>'}</div>`;
      target.dataset.loaded = 'yes'; button.textContent = 'Ẩn thống kê';
    } catch (error) { target.textContent = error.message; }
    finally { if (button.isConnected) button.disabled = false; }
  });
  document.querySelector('#generate-question-ai').addEventListener('click', async event => {
    const button = event.currentTarget;
    const form = document.querySelector('#question-form');
    const topicId = Number(form.elements.topicId.value);
    if (!topicId) { showToast('Hãy chọn chủ đề trước.', 'error'); return; }
    if (['questionText', 'optionA', 'optionB', 'optionC', 'optionD'].some(name => form.elements[name].value.trim()) && !window.confirm('Bạn đang nhập câu hỏi thủ công. Nội dung chưa lưu sẽ mất khi mở câu hỏi do AI tạo. Tiếp tục?')) return;
    button.disabled = true; button.textContent = 'Đang tạo câu hỏi...';
    try {
      const result = await api('/quizzes/questions/generate', { method: 'POST', body: JSON.stringify({ courseId: selectedCourseId, topicId, difficulty: form.elements.difficulty.value }) });
      showToast('Đã lưu câu hỏi nháp. Vui lòng kiểm tra trước khi duyệt.');
      await editQuestion(result.questionId);
    } catch (error) { showToast(error.message, 'error'); }
    finally { if (button.isConnected) { button.disabled = false; button.textContent = 'Tạo câu hỏi nháp bằng AI'; } }
  });
  document.querySelector("#question-status-filter").addEventListener("change", event => {
    let visible = 0;
    document.querySelectorAll("[data-question-status]").forEach(row => { const show = event.target.value === "all" || row.dataset.questionStatus === event.target.value; row.hidden = !show; if (show) visible++; });
    document.querySelector("#question-filter-empty").hidden = visible > 0 || !questionData.questions.length;
  });
  document.querySelector("#quick-topic-form").addEventListener("submit", async event => {
    event.preventDefault();
    const topicForm = event.currentTarget;
    const title = topicForm.elements.title.value.trim();
    if (title.length < 3) { showToast("Tên chủ đề phải có ít nhất 3 ký tự.", "error"); return; }
    const button = topicForm.querySelector('button[type="submit"]');
    const questionForm = document.querySelector("#question-form");
    const draft = Object.fromEntries(new FormData(questionForm));
    button.disabled = true;
    try {
      const result = await api(`/courses/${selectedCourseId}/topics`, { method: "POST", body: JSON.stringify({ title, slug: createTopicSlug(title, topicData.topics) }) });
      showToast("Đã tạo chủ đề. Bạn có thể thêm câu hỏi.");
      if (document.querySelector("#question-course")?.value === String(selectedCourseId)) {
        await renderQuestionBank(selectedCourseId, result.topicId);
        const restored = document.querySelector("#question-form");
        for (const [name, value] of Object.entries(draft)) if (name !== "topicId" && restored.elements[name]) restored.elements[name].value = value;
      }
    } catch (error) { showToast(error.message, "error"); }
    finally { if (topicForm.isConnected) button.disabled = false; }
  });
  document.querySelector("#question-form").addEventListener("submit", async event => {
    event.preventDefault();
    const form = Object.fromEntries(new FormData(event.currentTarget));
    form.courseId = selectedCourseId;
    form.options = [form.optionA, form.optionB, form.optionC, form.optionD];
    try {
      await api("/quizzes/questions", { method: "POST", body: JSON.stringify(form) });
      showToast(form.status === "draft" ? "Đã lưu câu hỏi chờ duyệt." : "Đã thêm câu hỏi đã duyệt.");
      await renderQuestionBank(selectedCourseId);
    } catch (error) { showToast(error.message, "error"); }
  });
}

