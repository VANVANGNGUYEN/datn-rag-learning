const state = {
  accessToken: null,
  user: null,
  courses: [],
  currentView: "dashboard",
  selectedCourseId: null,
  toastTimer: null,
  ragHistory: [],
  ragConversationId: null,
  ragCanSave: false,
  ragTopicId: "",
  ragPending: false
};

const elements = {
  loginView: document.querySelector("#login-view"),
  appView: document.querySelector("#app-view"),
  loginForm: document.querySelector("#login-form"),
  loginEmail: document.querySelector("#login-email"),
  loginPassword: document.querySelector("#login-password"),
  loginError: document.querySelector("#login-error"),
  navigation: document.querySelector("#main-navigation"),
  pageContent: document.querySelector("#page-content"),
  pageTitle: document.querySelector("#page-title"),
  pageKicker: document.querySelector("#page-kicker"),
  todayLabel: document.querySelector("#today-label"),
  userName: document.querySelector("#user-name"),
  userRole: document.querySelector("#user-role"),
  userAvatar: document.querySelector("#user-avatar"),
  toast: document.querySelector("#toast"),
  sidebar: document.querySelector("#sidebar"),
  sidebarBackdrop: document.querySelector("#sidebar-backdrop")
};

const roleLabels = { student: "Học viên", teacher: "Giảng viên", admin: "Quản trị viên" };
const navigationByRole = {
  student: [
    ["dashboard", "⌂", "Tổng quan"], ["courses", "▤", "Khóa học"], ["catalog", "+", "Tìm khóa học"],
    ["progress", "↗", "Tiến độ"], ["saved", "☆", "Ghi chú và yêu thích"], ["quizzes", "✓", "Bài kiểm tra"], ["question-reports", "!", "Báo lỗi câu hỏi"],
    ["mastery", "◌", "Nắm vững chủ đề"], ["review", "↻", "Ôn tập"], ["javascript-practice", "⌘", "Thực hành JavaScript"], ["rag", "✦", "Hỏi đáp RAG"], ["profile", "◎", "Hồ sơ cá nhân"]
  ],
  teacher: [
    ["dashboard", "⌂", "Tổng quan giảng dạy"], ["courses", "▤", "Khóa học phụ trách"],
    ["manage", "＋", "Soạn nội dung"], ["questions", "?", "Ngân hàng câu hỏi"],
    ["quizzes", "✓", "Bài kiểm tra"], ["question-reports", "!", "Báo lỗi câu hỏi"], ["rag", "✦", "Kiểm tra RAG"], ["profile", "◎", "Hồ sơ cá nhân"]
  ],
  admin: [
    ["dashboard", "⌂", "Tổng quan hệ thống"], ["users", "◎", "Tài khoản"],
    ["courses", "▤", "Toàn bộ khóa học"], ["manage", "＋", "Nội dung hệ thống"],
    ["questions", "?", "Ngân hàng câu hỏi"], ["quizzes", "✓", "Bài kiểm tra"], ["question-reports", "!", "Báo lỗi câu hỏi"],
    ["rag", "✦", "Kiểm tra RAG"], ["profile", "◎", "Hồ sơ cá nhân"]
  ]
};
const pageInformation = {
  dashboard: ["Tổng quan", "KHÔNG GIAN HỌC TẬP"],
  courses: ["Khóa học", "NỘI DUNG HỌC TẬP"],
  progress: ["Tiến độ", "THEO DÕI HỌC TẬP"],
  rag: ["Hỏi đáp RAG", "TRỢ LÝ THEO HỌC LIỆU"],
  manage: ["Soạn nội dung", "DÀNH CHO GIẢNG VIÊN"],
  users: ["Quản lý tài khoản", "DÀNH CHO QUẢN TRỊ VIÊN"],
  questions: ["Ngân hàng câu hỏi", "QUẢN LÝ CÂU HỎI"],
  quizzes: ["Bài kiểm tra", "KIỂM TRA VÀ ĐÁNH GIÁ"],
  mastery: ["Mức độ nắm vững", "THEO DÕI THEO CHỦ ĐỀ"],
  review: ["Gợi ý ôn tập", "ÔN TẬP THEO CHỦ ĐỀ"],
  catalog: ["Tìm khóa học", "KHÓA HỌC ĐANG MỞ"],
  saved: ['Ghi chú và yêu thích', 'HỌC LIỆU ĐÃ LƯU'],
  profile: ["Hồ sơ cá nhân", "TÀI KHOẢN CỦA BẠN"],
  'javascript-practice': ['Thực hành JavaScript', 'LUYỆN TẬP LẬP TRÌNH'],
  'question-reports': ['Báo lỗi câu hỏi', 'PHẢN HỒI HỌC TẬP']
};

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

// Học liệu chỉ hỗ trợ cú pháp văn bản thông dụng; HTML gốc luôn được thoát.
function renderLearningContent(value) {
  const lines = String(value ?? "").replace(/\r\n?/g, "\n").split("\n");
  const output = [];
  let paragraph = [], code = [], inCode = false, list = null;
  const inline = text => escapeHtml(text).replace(/`([^`\n]+)`/g, "<code>$1</code>").replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>");
  const flushParagraph = () => { if (paragraph.length) { output.push(`<p>${paragraph.map(inline).join("<br>")}</p>`); paragraph = []; } };
  const closeList = () => { if (list) { output.push(`</${list}>`); list = null; } };
  for (const line of lines) {
    if (/^\s*```/.test(line)) {
      flushParagraph(); closeList();
      if (inCode) { output.push(`<pre><code>${escapeHtml(code.join("\n"))}</code></pre>`); code = []; }
      inCode = !inCode; continue;
    }
    if (inCode) { code.push(line); continue; }
    const heading = line.match(/^\s*(#{1,3})\s+(.+?)\s*#*\s*$/);
    if (heading) { flushParagraph(); closeList(); const level = Math.min(heading[1].length + 2, 5); output.push(`<h${level}>${inline(heading[2])}</h${level}>`); continue; }
    const item = line.match(/^\s*(?:([-*])\s+|(\d+)\.\s+)(.*)$/);
    if (item) { flushParagraph(); const kind = item[1] ? "ul" : "ol"; if (list !== kind) { closeList(); list = kind; output.push(`<${kind}>`); } output.push(`<li>${inline(item[3])}</li>`); continue; }
    if (!line.trim()) { flushParagraph(); closeList(); continue; }
    closeList(); paragraph.push(line.trim());
  }
  flushParagraph(); closeList();
  if (inCode) output.push(`<pre><code>${escapeHtml(code.join("\n"))}</code></pre>`);
  return output.join("");
}

function initials(name) {
  return String(name || "User").split(/\s+/).slice(-2).map(part => part[0]).join("").toUpperCase();
}

function showToast(message, type = "success") {
  clearTimeout(state.toastTimer);
  elements.toast.textContent = message;
  elements.toast.className = `toast show ${type === "error" ? "error" : ""}`;
  state.toastTimer = setTimeout(() => { elements.toast.className = "toast"; }, 3200);
}

function setLoading() {
  elements.pageContent.innerHTML = '<div class="loading" aria-label="Đang tải"></div>';
}

let refreshInProgress = null;
async function refreshSession() {
  if (refreshInProgress) return refreshInProgress;
  refreshInProgress = refreshSessionOnce();
  try { return await refreshInProgress; } finally { refreshInProgress = null; }
}

async function refreshSessionOnce() {
  const response = await fetch("/api/auth/refresh", { method: "POST", credentials: "same-origin" });
  if (!response.ok) return false;
  const data = await response.json();
  state.accessToken = data.accessToken;
  state.user = data.user;
  return true;
}

async function requestApi(path, options = {}, retry = true) {
  const headers = { ...(options.headers || {}) };
  if (options.body && !(options.body instanceof FormData)) headers["Content-Type"] = "application/json";
  if (state.accessToken) headers.Authorization = `Bearer ${state.accessToken}`;
  const response = await fetch(`/api${path}`, { ...options, headers, credentials: "same-origin" });

  if (response.status === 401 && retry && !path.startsWith("/auth/")) {
    const refreshed = await refreshSession();
    if (refreshed) return requestApi(path, options, false);
    showLogin();
  }

  return response;
}

async function api(path, options = {}, retry = true) {
  const response = await requestApi(path, options, retry);

  if (!response.ok) {
    let message = "Không thể xử lý yêu cầu.";
    try { message = (await response.json()).error || message; } catch (_error) { /* Không có JSON. */ }
    throw new Error(message);
  }
  if (response.status === 204) return null;
  return response.json();
}

function showLogin() {
  state.accessToken = null;
  state.user = null;
  state.ragHistory = [];
  state.ragConversationId = null;
  state.ragCanSave = false;
  state.ragTopicId = "";
  state.ragPending = false;
  elements.appView.hidden = true;
  elements.loginView.hidden = false;
  elements.loginPassword.value = "";
}

function showApplication() {
  elements.loginView.hidden = true;
  elements.appView.hidden = false;
  elements.userName.textContent = state.user.fullName;
  elements.userRole.textContent = roleLabels[state.user.role];
  elements.userAvatar.textContent = initials(state.user.fullName);
  renderNavigation();
  navigate("dashboard");
}

function renderNavigation() {
  elements.navigation.innerHTML = navigationByRole[state.user.role].map(([id, icon, label]) => `
    <button class="nav-button ${id === state.currentView ? "active" : ""}" type="button" data-view="${id}">
      <span aria-hidden="true">${icon}</span>${label}
    </button>
  `).join("");
}

function closeSidebar() {
  elements.sidebar.classList.remove("open");
  elements.sidebarBackdrop.classList.remove("show");
}

async function navigate(view) {
  if (!navigationByRole[state.user.role].some(item => item[0] === view)) view = "dashboard";
  state.currentView = view;
  state.selectedCourseId = null;
  const [title, kicker] = pageInformation[view];
  elements.pageTitle.textContent = title;
  elements.pageKicker.textContent = kicker;
  renderNavigation();
  closeSidebar();
  setLoading();
  elements.pageContent.focus();

  try {
    if (view === "dashboard") await renderDashboard();
    if (view === "courses") await renderCourses();
    if (view === "catalog") await renderCatalog();
    if (view === "progress") await renderProgress();
    if (view === "saved") await renderSavedLessons();
    if (view === "rag") await renderRag();
    if (view === "manage") await renderManagement();
    if (view === "users") await renderUsers();
    if (view === "questions") await renderQuestionBank();
    if (view === "quizzes") await renderQuizzes();
    if (view === "mastery") await renderMastery();
    if (view === "review") await renderReview();
    if (view === "javascript-practice") await renderJavascriptPractice();
    if (view === "question-reports") await renderQuestionReports();
    if (view === "profile") await renderProfile();
  } catch (error) {
    elements.pageContent.innerHTML = `<div class="panel empty-state"><h3>Không tải được dữ liệu</h3><p>${escapeHtml(error.message)}</p></div>`;
  }
}

async function loadCourses(force = false) {
  if (!state.courses.length || force) {
    const data = await api("/courses");
    state.courses = data.courses;
  }
  return state.courses;
}

