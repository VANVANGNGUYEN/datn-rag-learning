const reportReasons = { answer: 'Đáp án chưa đúng', content: 'Nội dung câu hỏi có lỗi', other: 'Vấn đề khác' };
const reportStatuses = { open: 'Mới gửi', reviewing: 'Đang xem xét', resolved: 'Đã xử lý' };

document.addEventListener('click', event => {
  const button = event.target.closest('[data-report-question]');
  if (!button) return;
  const questionId = Number(button.dataset.reportQuestion);
  const dialog = document.createElement('dialog');
  dialog.className = 'panel';
  dialog.innerHTML = `<form class="form-stack"><h3>Báo lỗi câu hỏi</h3><p>Mô tả vấn đề để giảng viên kiểm tra lại.</p>
    <label class="field"><span>Loại lỗi</span><select name="reason"><option value="answer">Đáp án chưa đúng</option><option value="content">Nội dung câu hỏi có lỗi</option><option value="other">Vấn đề khác</option></select></label>
    <label class="field"><span>Mô tả</span><textarea name="details" minlength="10" maxlength="1000" required placeholder="Ví dụ: đáp án B cũng đúng vì..."></textarea></label>
    <p class="form-error" aria-live="polite"></p><button class="button button-primary" type="submit">Gửi báo cáo</button><button class="button button-secondary" type="button" data-close-report>Hủy</button></form>`;
  document.body.appendChild(dialog);
  dialog.addEventListener('close', () => dialog.remove());
  dialog.querySelector('[data-close-report]').addEventListener('click', () => dialog.close());
  dialog.querySelector('form').addEventListener('submit', async submit => {
    submit.preventDefault();
    const form = submit.currentTarget, send = form.querySelector('[type=submit]');
    const values = Object.fromEntries(new FormData(form)); send.disabled = true;
    try { await api('/question-reports', { method:'POST', body:JSON.stringify({ questionId, ...values }) }); dialog.close(); showToast('Đã gửi báo cáo cho giảng viên.'); }
    catch (error) { form.querySelector('.form-error').textContent = error.message; }
    finally { send.disabled = false; }
  });
  dialog.showModal();
});

async function renderQuestionReports() {
  const { reports } = await api('/question-reports');
  if (state.currentView !== 'question-reports') return;
  const manager = state.user.role !== 'student';
  const cards = reports.map(report => `<article class="panel"><span class="tag">${escapeHtml(reportStatuses[report.status] || report.status)}</span>
    <h3>${escapeHtml(report.courseTitle)}</h3><p><strong>Câu hỏi:</strong> ${escapeHtml(report.questionText)}</p>
    <p><strong>Loại lỗi:</strong> ${escapeHtml(reportReasons[report.reason] || report.reason)}</p><p>${escapeHtml(report.details)}</p>
    ${manager ? `<p class="muted">Học viên: ${escapeHtml(report.studentName)}</p><form class="form-stack" data-report-update="${Number(report.reportId)}">
      <label class="field"><span>Trạng thái</span><select name="status">${Object.entries(reportStatuses).map(([id, label]) => `<option value="${id}" ${id === report.status ? 'selected' : ''}>${label}</option>`).join('')}</select></label>
      <label class="field"><span>Phản hồi cho học viên</span><textarea name="responseText" maxlength="1000">${escapeHtml(report.responseText || '')}</textarea></label>
      <button class="button button-secondary" type="submit">Lưu phản hồi</button>${report.questionId ? `<button class="link-button" type="button" data-report-edit-question="${Number(report.questionId)}">Xem và sửa câu hỏi</button>` : '<p class="muted">Câu hỏi đã được xóa.</p>'}</form>` : `<p><strong>Phản hồi:</strong> ${escapeHtml(report.responseText || 'Giảng viên chưa phản hồi.')}</p>`}</article>`).join('');
  elements.pageContent.innerHTML = `<section class="page-intro"><div><h2>Báo lỗi câu hỏi</h2><p>${manager ? 'Xem báo cáo của học viên trong các khóa học bạn phụ trách.' : 'Theo dõi các câu hỏi bạn đã báo lỗi.'}</p></div></section><section class="quiz-list">${cards || '<div class="panel empty-state">Chưa có báo cáo nào.</div>'}</section>`;
  elements.pageContent.querySelectorAll('[data-report-update]').forEach(form => form.addEventListener('submit', async event => {
    event.preventDefault(); const button = form.querySelector('[type=submit]'); button.disabled = true;
    try { await api(`/question-reports/${Number(form.dataset.reportUpdate)}`, { method:'PATCH', body:JSON.stringify(Object.fromEntries(new FormData(form))) }); showToast('Đã lưu phản hồi.'); await renderQuestionReports(); }
    catch (error) { showToast(error.message, 'error'); } finally { button.disabled = false; }
  }));
  elements.pageContent.querySelectorAll('[data-report-edit-question]').forEach(button => button.addEventListener('click', () => editQuestion(Number(button.dataset.reportEditQuestion))));
}
