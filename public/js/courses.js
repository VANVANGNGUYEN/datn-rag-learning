function courseCard(course) {
  const description = course.description || "Khóa học đang được cập nhật nội dung.";
  const audience = state.user.role === "student"
    ? "Khóa học đã ghi danh"
    : `${Number(course.enrollmentCount || 0)} học viên`;
  return `
    <article class="course-card">
      <div class="course-card-top"><span class="tag ${course.status === "draft" ? "tag-draft" : ""}">${escapeHtml(course.status)}</span><span class="course-code">${escapeHtml(course.courseCode)}</span></div>
      <h3>${escapeHtml(course.title)}</h3><p>${escapeHtml(description)}</p>
      <div class="course-meta"><span>${course.lessonCount} bài học</span><span>${course.documentCount} tài liệu</span><span>${audience}</span></div>
      <button class="button button-secondary" type="button" data-open-course="${course.courseId}">Mở khóa học</button>
      ${state.user.role !== "student" ? `<button class="button button-danger-outline" type="button" data-delete-course="${course.courseId}" data-course-title="${escapeHtml(course.title)}">Xóa khóa học</button>` : ""}
    </article>`;
}

async function renderCourses() {
  const courses = await loadCourses(true);
  const introductions = {
    student: ["Khóa học của tôi", "Các khóa học bạn đã được ghi danh để học và cập nhật tiến độ."],
    teacher: ["Khóa học phụ trách", "Chỉ hiển thị các khóa học được phân công cho giảng viên hiện tại."],
    admin: ["Toàn bộ khóa học", "Quản trị viên xem tổng thể nội dung và số lượt ghi danh trong hệ thống."]
  };
  const [heading, description] = introductions[state.user.role];
  elements.pageContent.innerHTML = `
    <section class="page-intro"><div><h2>${heading}</h2><p>${description}</p></div></section>
    <section class="course-grid">${courses.length ? courses.map(courseCard).join("") : '<div class="panel empty-state">Chưa có khóa học phù hợp với tài khoản.</div>'}</section>`;
}

async function renderCatalog() {
  const { courses } = await api("/courses/catalog/all");
  elements.pageContent.innerHTML = `<section class="page-intro"><div><h2>Khóa học đang mở</h2><p>Chọn khóa học để bắt đầu học.</p></div></section><section class="course-grid">${courses.map(c => `<article class="course-card"><span class="tag">${escapeHtml(c.courseCode)}</span><h3>${escapeHtml(c.title)}</h3><p>${escapeHtml(c.description || "Chưa có mô tả.")}</p><p>Giảng viên: ${escapeHtml(c.instructorName || "Chưa cập nhật")}</p>${c.enrollmentStatus === "active" || c.enrollmentStatus === "completed" ? '<button class="button button-secondary" disabled>Đã tham gia</button>' : `<button class="button button-primary" data-enroll="${c.courseId}">Tham gia khóa học</button>`}</article>`).join("") || '<div class="panel empty-state">Chưa có khóa học được công bố.</div>'}</section>`;
}

async function openCourse(courseId) {
  setLoading();
  const [courseData, lessonData, documentData] = await Promise.all([
    api(`/courses/${courseId}`), api(`/courses/${courseId}/lessons`), api(`/courses/${courseId}/documents`)
  ]);
  const course = courseData.course;
  state.selectedCourseId = Number(courseId);
  elements.pageTitle.textContent = course.title;

  const lessons = lessonData.lessons.map((lesson, index) => `
    <div class="lesson-item">
      <span class="lesson-number">${String(index + 1).padStart(2, "0")}</span>
      <div><h4>${escapeHtml(lesson.title)}</h4><p>${escapeHtml(lesson.topicTitle || "Chưa gắn chủ đề")}</p><button class="link-button" data-read-lesson="${lesson.lessonId}">Mở bài học</button></div>
      ${state.user.role === "student" ? `<div class="progress-wrap"><div class="progress-track"><div class="progress-fill" style="width:${Number(lesson.progressPercent)}%"></div></div><span class="progress-label">${Number(lesson.progressPercent)}% · <button class="link-button" data-update-progress="${lesson.lessonId}" data-current-progress="${Number(lesson.progressPercent)}">Cập nhật</button></span></div>` : `<div class="lesson-manage-actions"><span class="tag ${lesson.status === "draft" ? "tag-draft" : ""}">${escapeHtml(lesson.status)}</span><button type="button" class="link-button delete-link" data-delete-lesson="${lesson.lessonId}" data-lesson-title="${escapeHtml(lesson.title)}">Xóa bài học</button></div>`}
    </div>`).join("");
  const documents = documentData.documents.map(document => `
    <div class="document-item"><strong>${escapeHtml(document.title)}</strong><span>${escapeHtml(document.topicTitle || document.fileType)} · ${escapeHtml(document.indexingStatus)}</span><button class="link-button" data-read-document="${document.documentId}" data-file-type="${escapeHtml(document.fileType)}">Đọc tài liệu</button>${state.user.role !== "student" ? `<button class="link-button" data-index-document="${document.documentId}">Lập lại chỉ mục</button>` : ""}</div>`).join("");

  elements.pageContent.innerHTML = `
    <section class="course-detail-head"><button class="back-button" type="button" data-back-courses>← Trở lại</button><div><span class="tag">${escapeHtml(course.courseCode)}</span><h2>${escapeHtml(course.title)}</h2><p class="muted">${escapeHtml(course.description || "")}</p>${state.user.role !== "student" ? `<button class="button button-secondary" data-course-results="${courseId}">Xem kết quả học viên</button> <button class="button button-secondary" data-edit-course="${courseId}">Sửa thông tin</button>` : ""}${state.user.role === "admin" ? `<button class="button button-secondary" data-course-status="${courseId}" data-current-status="${escapeHtml(course.status)}">${course.status === "published" ? "Chuyển về nháp" : "Công bố khóa học"}</button>` : ""}</div></section>
    <section class="detail-columns">
      <article class="panel"><div class="panel-header"><div><h3>Nội dung bài học</h3><p>${lessonData.lessons.length} bài theo thứ tự</p></div></div><div class="lesson-list">${lessons || '<div class="empty-state">Chưa có bài học.</div>'}</div></article>
      <aside class="panel"><div class="panel-header"><div><h3>Tài liệu học tập</h3><p>Nguồn dùng cho RAG</p></div></div><div class="document-list">${documents || '<div class="empty-state">Chưa có tài liệu.</div>'}</div></aside>
    </section>`;
}

async function editCourse(courseId) {
  const { course } = await api(`/courses/${courseId}`);
  elements.pageContent.innerHTML = `<section class="panel"><button class="back-button" data-back-course-detail>← Trở lại</button><h2>Sửa thông tin khóa học</h2><form id="edit-course-form" class="form-stack"><label><span>Tên khóa học</span><input name="title" value="${escapeHtml(course.title)}" required></label><label><span>Mô tả</span><textarea name="description">${escapeHtml(course.description || "")}</textarea></label><button class="button button-primary">Lưu thay đổi</button></form></section>`;
  document.querySelector("#edit-course-form").addEventListener("submit", async event => {
    event.preventDefault();
    try { await api(`/courses/${courseId}`, { method: "PATCH", body: JSON.stringify(Object.fromEntries(new FormData(event.currentTarget))) }); state.courses = []; showToast("Đã cập nhật khóa học."); await openCourse(courseId); } catch (error) { showToast(error.message, "error"); }
  });
}

async function openLesson(lessonId) {
  const { lesson } = await api(`/courses/${state.selectedCourseId}/lessons/${lessonId}`);
  elements.pageContent.innerHTML = `<section class="panel"><button class="back-button" data-back-course-detail>← Quay lại khóa học</button><h2>${escapeHtml(lesson.title)}</h2>${state.user.role === "student" ? `<div class="lesson-content learning-markdown">${renderLearningContent(lesson.content || "Bài học chưa có nội dung.")}</div><button class="button button-primary" data-complete-lesson="${lesson.lessonId}">Đánh dấu hoàn thành</button><section class="lesson-note-box" id="lesson-note-box"><p class="muted">Đang tải ghi chú...</p></section>` : `<form id="edit-lesson-form" class="form-stack"><label><span>Tên bài học</span><input name="title" value="${escapeHtml(lesson.title)}" required></label><label><span>Nội dung</span><textarea name="content">${escapeHtml(lesson.content || "")}</textarea></label><label><span>Trạng thái</span><select name="status"><option value="draft" ${lesson.status === "draft" ? "selected" : ""}>Nháp</option><option value="published" ${lesson.status === "published" ? "selected" : ""}>Công bố</option></select></label><button class="button button-primary">Lưu bài học</button></form>`}</section>`;
  if (state.user.role === 'student') {
    const box = document.querySelector('#lesson-note-box');
    try {
      const { note } = await api(`/progress/${lesson.lessonId}/note`);
      if (!box.isConnected) return;
      box.innerHTML = `<h3>Ghi chú cá nhân</h3><p class="muted">Chỉ tài khoản của bạn xem được ghi chú này.</p><form id="lesson-note-form" class="form-stack"><label class="field"><span>Nội dung ghi chú</span><textarea name="content" maxlength="10000" placeholder="Ghi lại những điều bạn muốn nhớ...">${escapeHtml(note.content)}</textarea></label><label class="favorite-label"><input type="checkbox" name="favorite" ${Number(note.isFavorite) ? 'checked' : ''}><span>Đánh dấu bài học yêu thích</span></label><button class="button button-secondary" type="submit">Lưu ghi chú và yêu thích</button></form>`;
      const form = box.querySelector('#lesson-note-form');
      form.addEventListener('submit', async event => {
        event.preventDefault(); const button = form.querySelector('button'); button.disabled = true;
        try { const result = await api(`/progress/${lesson.lessonId}/note`, { method:'PUT', body:JSON.stringify({ content:form.elements.content.value, isFavorite:form.elements.favorite.checked }) }); showToast(result.message); }
        catch (error) { showToast(error.message, 'error'); }
        finally { if (button.isConnected) button.disabled = false; }
      });
    } catch (error) { if (box.isConnected) box.innerHTML = `<p class="form-error">Không tải được ghi chú: ${escapeHtml(error.message)}</p>`; }
  }
  if (state.user.role !== "student") document.querySelector("#edit-lesson-form").addEventListener("submit", async event => {
    event.preventDefault();
    try { await api(`/courses/${state.selectedCourseId}/lessons/${lessonId}`, { method: "PATCH", body: JSON.stringify(Object.fromEntries(new FormData(event.currentTarget))) }); showToast("Đã cập nhật bài học."); await openCourse(state.selectedCourseId); } catch (error) { showToast(error.message, "error"); }
  });
}

async function renderSavedLessons() {
  const { items } = await api('/progress/saved');
  elements.pageContent.innerHTML = `<section class="page-intro"><div><h2>Ghi chú và bài học yêu thích</h2><p>Những bài học bạn đã lưu, chỉ hiển thị trong tài khoản của bạn.</p></div></section><section class="progress-list">${items.map(item => `<article class="panel saved-lesson"><div class="panel-header"><div>${Number(item.isFavorite) ? '<span class="tag">Yêu thích</span>' : ''}<h3>${escapeHtml(item.lessonTitle)}</h3><p>${escapeHtml(item.courseTitle)}</p></div><button type="button" class="button button-secondary" data-review-lesson="${Number(item.lessonId)}" data-review-course="${Number(item.courseId)}">Mở bài học</button></div>${item.content ? `<p class="saved-note">${escapeHtml(item.content)}</p>` : '<p class="muted">Chưa có ghi chú.</p>'}</article>`).join('') || '<div class="panel empty-state">Chưa có ghi chú hoặc bài học yêu thích.</div>'}</section>`;
}

async function readDocument(documentId, fileType) {
  const courseId = state.selectedCourseId;
  if (fileType === "pdf") {
    const response = await requestApi(`/courses/${courseId}/documents/${documentId}/content`);
    if (!response.ok) throw new Error("Không thể mở tài liệu PDF.");
    const url = URL.createObjectURL(await response.blob());
    elements.pageContent.innerHTML = `<section class="panel"><button class="back-button" data-back-course-detail>← Quay lại khóa học</button><iframe title="Tài liệu PDF" class="document-frame" src="${url}"></iframe></section>`;
    return;
  }
  const data = await api(`/courses/${courseId}/documents/${documentId}/content`);
  elements.pageContent.innerHTML = `<section class="panel"><button class="back-button" data-back-course-detail>← Quay lại khóa học</button><h2>${escapeHtml(data.title)}</h2><div class="lesson-content learning-markdown">${renderLearningContent(data.content)}</div></section>`;
}

async function showCourseResults(courseId) {
  const { results, summary, topics } = await api(`/courses/${courseId}/results`);
  const average = summary.averagePercent == null ? "Chưa có" : `${Number(summary.averagePercent).toFixed(1)}%`;
  const topicRows = topics.map(t => `<div class="assessment-topic"><div><strong>${escapeHtml(t.topicTitle)}</strong><span>${Number(t.correctCount)}/${Number(t.answerCount)} lượt trả lời đúng</span></div><b>${Number(t.correctPercent).toFixed(1)}%</b></div>`).join("");
  const resultRows = results.map(r => `<div class="history-row"><div><strong>${escapeHtml(r.studentName)}</strong><span>${escapeHtml(r.email)} · ${escapeHtml(r.quizTitle)} · Lần ${Number(r.attemptNumber)}</span><button class="link-button" type="button" data-course-attempt="${Number(r.attemptId)}" data-course-id="${Number(courseId)}">Xem bài làm</button></div><b>${Number(r.score)}/${Number(r.maxScore)} điểm</b></div>`).join("");
  elements.pageContent.innerHTML = `<section class="page-intro"><div><button class="back-button" data-back-course-detail>← Quay lại khóa học</button><h2>Theo dõi kết quả học viên</h2><p>Tổng hợp các lượt kiểm tra đã chấm của khóa học.</p></div>${results.length ? '<button class="button button-secondary" type="button" id="export-course-results">Tải kết quả gần đây (.csv)</button>' : ''}</section><section class="assessment-summary"><article class="assessment-stat"><strong>${Number(summary.studentCount)}</strong><span>Học viên đã làm bài</span></article><article class="assessment-stat"><strong>${Number(summary.attemptCount)}</strong><span>Lượt kiểm tra đã chấm</span></article><article class="assessment-stat"><strong>${average}</strong><span>Điểm trung bình theo lượt</span></article></section><section class="detail-columns"><article class="panel"><h3>Kết quả theo chủ đề</h3><p class="muted">Tỷ lệ đúng tính trên các câu đã trả lời trong bài kiểm tra; không bao gồm luyện tập.</p>${topicRows || '<p class="muted">Chưa có câu trả lời để thống kê.</p>'}</article><article class="panel"><h3>Lượt làm bài gần đây</h3><p class="muted">Hiển thị và xuất tối đa 200 lượt gần nhất.</p>${resultRows || '<p class="muted">Chưa có kết quả.</p>'}</article></section>`;
  document.querySelector('#export-course-results')?.addEventListener('click', () => {
    const cell = value => { let text = String(value ?? ''); if (/^[\s]*[=+@\-\t\r]/.test(text)) text = `'${text}`; return `"${text.replace(/"/g, '""')}"`; };
    const rows = [['Học viên', 'Email', 'Bài kiểm tra', 'Lần làm', 'Điểm', 'Điểm tối đa', 'Thời gian nộp'], ...results.map(item => [item.studentName, item.email, item.quizTitle, item.attemptNumber, item.score, item.maxScore, item.submittedAt || ''])];
    const blob = new Blob(['\ufeff', rows.map(row => row.map(cell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob); const link = document.createElement('a'); link.href = url; link.download = `ket-qua-khoa-hoc-${Number(courseId)}.csv`; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
}

async function showCourseAttempt(courseId, attemptId) {
  const { attempt, answers } = await api(`/courses/${courseId}/results/${attemptId}`);
  const rows = answers.map((answer, i) => `<article class="review-question"><span class="tag">${escapeHtml(answer.topicTitle)}</span><h4>Câu ${i + 1}. ${escapeHtml(answer.questionText)}</h4><p><strong>${Number(answer.isCorrect) ? "Đúng" : "Chưa đúng"}</strong> · Học viên chọn: ${escapeHtml(answer.selectedAnswer || "Chưa trả lời")}</p><p>Đáp án đúng: ${escapeHtml(answer.correctAnswer)}</p>${answer.explanation ? `<p>${escapeHtml(answer.explanation)}</p>` : ""}</article>`).join("");
  elements.pageContent.innerHTML = `<section class="panel"><button class="back-button" type="button" data-back-course-results="${Number(courseId)}">← Quay lại kết quả</button><h2>${escapeHtml(attempt.quizTitle)}</h2><p>${escapeHtml(attempt.studentName)} · Lần ${Number(attempt.attemptNumber)} · <strong>${Number(attempt.score)}/${Number(attempt.maxScore)} điểm</strong></p>${rows || '<p class="muted">Không có câu trả lời.</p>'}</section>`;
}

async function renderProgress() {
  const [progressData, historyData] = await Promise.all([api('/progress'), api('/progress/history')]);
  const progress = progressData.progress;
  const attempts = historyData.attempts;
  const points = attempts.map((attempt, index) => {
    const value = Math.max(0, Math.min(100, Number(attempt.percentage) || 0));
    return { ...attempt, value, x: attempts.length === 1 ? 300 : 30 + index * 540 / (attempts.length - 1), y: 130 - value };
  });
  const chart = points.length ? `<svg class="progress-chart" viewBox="0 0 600 160" role="img" aria-label="Biểu đồ tỷ lệ điểm của các lượt kiểm tra gần đây"><line x1="30" y1="30" x2="570" y2="30"/><line x1="30" y1="80" x2="570" y2="80"/><line x1="30" y1="130" x2="570" y2="130"/><text x="0" y="34">100%</text><text x="5" y="84">50%</text><text x="11" y="134">0%</text><polyline points="${points.map(p => `${p.x},${p.y}`).join(' ')}"/>${points.map(p => `<circle cx="${p.x}" cy="${p.y}" r="4"><title>${escapeHtml(p.quizTitle)}: ${p.value}%</title></circle>`).join('')}</svg>` : '';
  const date = value => new Intl.DateTimeFormat('vi-VN', { dateStyle:'short', timeStyle:'short', timeZone:'Asia/Ho_Chi_Minh' }).format(new Date(value));
  elements.pageContent.innerHTML = `
    <section class="page-intro"><div><h2>Tiến độ học tập</h2><p>Tiến độ được tổng hợp từ từng bài học đã mở và hoàn thành.</p></div></section>
    <section class="progress-list">${progress.length ? progress.map(item => `
      <article class="progress-card"><div class="progress-card-head"><div><h3>${escapeHtml(item.title)}</h3><p>${item.completedLessons}/${item.totalLessons} bài đã hoàn thành</p></div><strong>${Number(item.progressPercent)}%</strong></div><div class="progress-track progress-large"><div class="progress-fill" style="width:${Number(item.progressPercent)}%"></div></div></article>`).join("") : '<div class="panel empty-state">Chưa có dữ liệu tiến độ.</div>'}</section><section class="panel progress-history"><h3>Kết quả kiểm tra gần đây</h3><p class="muted">Tối đa 20 lượt đã chấm, sắp xếp từ cũ đến mới. Điểm biểu diễn theo tỷ lệ phần trăm, không phải điểm nắm vững.</p>${chart}${points.length ? `<div class="history-list">${points.map(p => `<div class="history-row"><div><strong>${escapeHtml(p.quizTitle)}</strong><span>${escapeHtml(p.courseTitle)} · ${escapeHtml(date(p.submittedAt))}</span><button type="button" class="link-button" data-attempt-detail="${Number(p.attemptId)}">Xem bài làm</button></div><strong>${p.value.toFixed(1)}%</strong></div>`).join('')}</div>` : '<p class="muted">Chưa có bài kiểm tra đã chấm.</p>'}</section>`;
}

