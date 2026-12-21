const resetParams = new URLSearchParams(window.location.hash.slice(1));
let pendingPasswordResetToken = resetParams.get('reset') || '';
if (pendingPasswordResetToken) history.replaceState(null, '', window.location.pathname + window.location.search);

window.addEventListener('hashchange', () => {
  const token = new URLSearchParams(window.location.hash.slice(1)).get('reset');
  if (!token) return;
  pendingPasswordResetToken = token;
  history.replaceState(null, '', window.location.pathname + window.location.search);
  showLogin();
  elements.loginForm.hidden = true;
  document.querySelector('#forgot-toggle-line').hidden = true;
  document.querySelector('#register-toggle-line').hidden = true;
  document.querySelector('#register-form').hidden = true;
  document.querySelector('#forgot-password-form').hidden = true;
  document.querySelector('#reset-password-form').hidden = false;
});

document.querySelector('#show-forgot-password').addEventListener('click', () => {
  const form = document.querySelector('#forgot-password-form'); form.hidden = !form.hidden;
});
document.querySelector('#forgot-password-form').addEventListener('submit', async event => {
  event.preventDefault(); const form = event.currentTarget; const button = form.querySelector('button'); const message = document.querySelector('#forgot-password-message');
  button.disabled = true; message.textContent = '';
  try { const result = await api('/auth/forgot-password', { method:'POST', body:JSON.stringify({ email:form.elements.email.value }) }, false); message.textContent = result.message; }
  catch (error) { message.textContent = error.message; }
  finally { button.disabled = false; }
});
document.querySelector('#reset-password-form').addEventListener('submit', async event => {
  event.preventDefault(); const form = event.currentTarget; const button = form.querySelector('button'); const error = document.querySelector('#reset-password-error'); error.textContent = '';
  if (form.elements.newPassword.value !== form.elements.confirmPassword.value) { error.textContent = 'Mật khẩu nhập lại chưa khớp.'; return; }
  button.disabled = true;
  try {
    const result = await api('/auth/reset-password', { method:'POST', body:JSON.stringify({ token:pendingPasswordResetToken, newPassword:form.elements.newPassword.value }) }, false);
    pendingPasswordResetToken = ''; form.reset(); form.hidden = true; elements.loginForm.hidden = false; document.querySelector('#forgot-toggle-line').hidden = false; document.querySelector('#register-toggle-line').hidden = false;
    showLogin(); elements.loginError.textContent = result.message;
  } catch (problem) { error.textContent = problem.message; }
  finally { button.disabled = false; }
});

document.querySelector("#show-register").addEventListener("click", () => {
  const form = document.querySelector("#register-form");
  form.hidden = !form.hidden;
});
document.querySelector("#register-form").addEventListener("submit", async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const errorLabel = document.querySelector("#register-error");
  errorLabel.textContent = "";
  try {
    const result = await api("/auth/register", { method: "POST", body: JSON.stringify(Object.fromEntries(new FormData(form))) }, false);
    form.reset(); form.hidden = true;
    elements.loginError.textContent = result.message;
  } catch (error) { errorLabel.textContent = error.message; }
});

elements.loginForm.addEventListener("submit", async event => {
  event.preventDefault();
  elements.loginError.textContent = "";
  const submitButton = event.currentTarget.querySelector("button[type=submit]");
  submitButton.disabled = true;
  try {
    const response = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({ email: elements.loginEmail.value, password: elements.loginPassword.value })
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Không đăng nhập được.");
    state.accessToken = data.accessToken;
    state.user = data.user;
    state.courses = [];
    showApplication();
  } catch (error) {
    elements.loginError.textContent = error.message;
  } finally {
    submitButton.disabled = false;
  }
});

document.querySelector("#toggle-password").addEventListener("click", event => {
  const showing = elements.loginPassword.type === "text";
  elements.loginPassword.type = showing ? "password" : "text";
  event.currentTarget.textContent = showing ? "Hiện" : "Ẩn";
});

document.querySelector("#logout-button").addEventListener("click", async () => {
  try { await api("/auth/logout", { method: "POST" }, false); } catch (_error) { /* Vẫn xóa phiên phía client. */ }
  state.courses = [];
  showLogin();
});

document.querySelector("#menu-button").addEventListener("click", () => {
  elements.sidebar.classList.add("open");
  elements.sidebarBackdrop.classList.add("show");
});
elements.sidebarBackdrop.addEventListener("click", closeSidebar);

document.addEventListener("click", async event => {
  const explainAnswer = event.target.closest("[data-ai-answer]");
  if (explainAnswer) { explainAnswer.disabled = true; try { await explainAttemptInChat(explainAnswer.dataset.aiAttempt, explainAnswer.dataset.aiAnswer, explainAnswer.dataset.aiTopic, explainAnswer.dataset.aiQuestion); } catch (error) { showToast(error.message, "error"); } finally { explainAnswer.disabled = false; } return; }
  const courseAttempt = event.target.closest("[data-course-attempt]");
  if (courseAttempt) { try { await showCourseAttempt(courseAttempt.dataset.courseId, courseAttempt.dataset.courseAttempt); } catch (error) { showToast(error.message, "error"); } return; }
  const backCourseResults = event.target.closest("[data-back-course-results]");
  if (backCourseResults) { try { await showCourseResults(backCourseResults.dataset.backCourseResults); } catch (error) { showToast(error.message, "error"); } return; }
  const deleteCourse = event.target.closest("[data-delete-course]");
  if (deleteCourse) {
    if (!window.confirm(`Xóa khóa học “${deleteCourse.dataset.courseTitle}”?\n\nBài học, tài liệu trên website, câu hỏi, bài kiểm tra, kết quả và tiến độ thuộc khóa học sẽ bị xóa. Tệp tài liệu gốc vẫn được giữ trên máy. Không thể hoàn tác.`)) return;
    deleteCourse.disabled = true;
    try { const result = await api(`/courses/${deleteCourse.dataset.deleteCourse}`, { method: "DELETE" }); state.courses = []; showToast(result.message); await renderCourses(); }
    catch (error) { showToast(error.message, "error"); }
    finally { deleteCourse.disabled = false; }
    return;
  }
  const deleteLesson = event.target.closest("[data-delete-lesson]");
  if (deleteLesson) {
    if (!window.confirm(`Xóa bài học “${deleteLesson.dataset.lessonTitle}”?\n\nTiến độ của học viên đối với bài này sẽ bị xóa. Tài liệu vẫn được giữ trong khóa học. Không thể hoàn tác.`)) return;
    deleteLesson.disabled = true;
    try { const result = await api(`/courses/${state.selectedCourseId}/lessons/${deleteLesson.dataset.deleteLesson}`, { method: "DELETE" }); state.courses = []; showToast(result.message); await openCourse(state.selectedCourseId); }
    catch (error) { showToast(error.message, "error"); }
    finally { deleteLesson.disabled = false; }
    return;
  }
  const editCourseButton = event.target.closest("[data-edit-course]");
  if (editCourseButton) { try { await editCourse(editCourseButton.dataset.editCourse); } catch (error) { showToast(error.message, "error"); } return; }
  const indexDocument = event.target.closest("[data-index-document]");
  if (indexDocument) { indexDocument.disabled = true; try { const result = await api(`/courses/${state.selectedCourseId}/documents/${indexDocument.dataset.indexDocument}/index`, { method: "POST" }); showToast(result.message); await openCourse(state.selectedCourseId); } catch (error) { showToast(error.message, "error"); } finally { indexDocument.disabled = false; } return; }
  const editQuestionButton = event.target.closest("[data-edit-question]");
  if (editQuestionButton) { try { await editQuestion(editQuestionButton.dataset.editQuestion); } catch (error) { showToast(error.message, "error"); } return; }
  const editQuizButton = event.target.closest("[data-edit-quiz]");
  if (editQuizButton) { try { await editQuiz(editQuizButton.dataset.editQuiz); } catch (error) { showToast(error.message, "error"); } return; }
  const questionBack = event.target.closest("[data-back-question-bank]");
  if (questionBack) return renderQuestionBank(questionBack.dataset.backQuestionBank);
  const quizBack = event.target.closest("[data-back-quiz-course]");
  if (quizBack) return renderQuizzes(quizBack.dataset.backQuizCourse);
  const attempt = event.target.closest("[data-attempt-detail]");
  if (attempt) { try { await showAttempt(attempt.dataset.attemptDetail); } catch (error) { showToast(error.message, "error"); } return; }
  const enroll = event.target.closest("[data-enroll]");
  if (enroll) { try { await api(`/courses/${enroll.dataset.enroll}/enroll`, { method: "POST" }); state.courses = []; showToast("Đã tham gia khóa học."); await renderCatalog(); } catch (error) { showToast(error.message, "error"); } return; }
  if (event.target.closest("[data-back-course-detail]")) { try { await openCourse(state.selectedCourseId); } catch (error) { showToast(error.message, "error"); } return; }
  const lesson = event.target.closest("[data-read-lesson]");
  if (lesson) { try { await openLesson(lesson.dataset.readLesson); } catch (error) { showToast(error.message, "error"); } return; }
  const documentButton = event.target.closest("[data-read-document]");
  if (documentButton) { try { await readDocument(documentButton.dataset.readDocument, documentButton.dataset.fileType); } catch (error) { showToast(error.message, "error"); } return; }
  const completion = event.target.closest("[data-complete-lesson]");
  if (completion) { try { await api(`/progress/${completion.dataset.completeLesson}`, { method: "PUT", body: JSON.stringify({ progressPercent: 100 }) }); showToast("Đã hoàn thành bài học."); await openCourse(state.selectedCourseId); } catch (error) { showToast(error.message, "error"); } return; }
  const results = event.target.closest("[data-course-results]");
  if (results) { try { await showCourseResults(results.dataset.courseResults); } catch (error) { showToast(error.message, "error"); } return; }
  const courseStatus = event.target.closest("[data-course-status]");
  if (courseStatus) { try { await api(`/courses/${courseStatus.dataset.courseStatus}/status`, { method: "PATCH", body: JSON.stringify({ status: courseStatus.dataset.currentStatus === "published" ? "draft" : "published" }) }); showToast("Đã cập nhật khóa học."); await openCourse(state.selectedCourseId); } catch (error) { showToast(error.message, "error"); } return; }
  const reviewLesson = event.target.closest("[data-review-lesson]");
  if (reviewLesson) { state.selectedCourseId = Number(reviewLesson.dataset.reviewCourse); try { await openLesson(reviewLesson.dataset.reviewLesson); } catch (error) { showToast(error.message, "error"); } return; }
  const practiceButton = event.target.closest("[data-practice-topic]");
  if (practiceButton) return openPractice(practiceButton.dataset.practiceTopic);
  const wrongPracticeButton = event.target.closest("[data-practice-wrong]");
  if (wrongPracticeButton) return openPractice(wrongPracticeButton.dataset.practiceWrong, true);
  const explainButton = event.target.closest("[data-explain-topic]");
  if (explainButton) return explainReview(explainButton.dataset.explainTopic);
  const generateButton = event.target.closest("[data-generate-topic]");
  if (generateButton) return generateReviewQuestion(generateButton.dataset.generateTopic);
  const viewButton = event.target.closest("[data-view]");
  if (viewButton) return navigate(viewButton.dataset.view);
  const courseButton = event.target.closest("[data-open-course]");
  if (courseButton) {
    try { await openCourse(courseButton.dataset.openCourse); } catch (error) { showToast(error.message, "error"); }
    return;
  }
  if (event.target.closest("[data-back-courses]")) return renderCourses();
  if (event.target.closest("[data-back-quizzes]")) return renderQuizzes();
  const quizButton = event.target.closest("[data-open-quiz]");
  if (quizButton) {
    try { await openQuiz(quizButton.dataset.openQuiz); } catch (error) { showToast(error.message, "error"); await renderQuizzes(); }
    return;
  }
  const progressButton = event.target.closest("[data-update-progress]");
  if (progressButton) return updateProgress(Number(progressButton.dataset.updateProgress), Number(progressButton.dataset.currentProgress));
  const suggestion = event.target.closest("[data-suggestion]");
  if (suggestion) {
    const input = document.querySelector("#rag-question");
    if (input) { input.value = suggestion.dataset.suggestion; input.focus(); }
  }
});

async function boot() {
  elements.todayLabel.textContent = new Intl.DateTimeFormat("vi-VN", { weekday: "long", day: "2-digit", month: "2-digit" }).format(new Date());
  if (pendingPasswordResetToken) { showLogin(); elements.loginForm.hidden = true; document.querySelector('#forgot-toggle-line').hidden = true; document.querySelector('#register-toggle-line').hidden = true; document.querySelector('#reset-password-form').hidden = false; return; }
  try {
    const restored = await refreshSession();
    if (restored) showApplication();
    else showLanding();
  } catch (_error) {
    showLanding();
  }
}

boot();
