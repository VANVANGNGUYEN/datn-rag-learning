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
    ["dashboard", "⌂", "Tổng quan"], ["courses", "▤", "Khóa học"], ["classes", "◇", "Lớp học"], ["catalog", "+", "Tìm khóa học"],
    ["progress", "↗", "Tiến độ"], ["learning-paths", "◇", "Lộ trình học"], ["assignments", "▣", "Bài tập"], ["saved", "☆", "Ghi chú và yêu thích"], ["quizzes", "✓", "Bài kiểm tra"], ["question-reports", "!", "Báo lỗi câu hỏi"],
    ["mastery", "◌", "Nắm vững chủ đề"], ["review", "↻", "Ôn tập"], ["ai-practice", "?", "Luyện tập AI"], ["javascript-practice", "⌘", "Thực hành JavaScript"], ["rag", "✦", "Hỏi đáp RAG"], ["personal-ai-lessons", "✧", "Bài học AI"], ["announcements", "♢", "Thông báo"], ["support", "?", "Hỗ trợ"], ["profile", "◎", "Hồ sơ cá nhân"]
  ],
  teacher: [
    ["dashboard", "⌂", "Tổng quan giảng dạy"], ["courses", "▤", "Khóa học phụ trách"], ["classes", "◇", "Lớp học"],
    ["manage", "＋", "Soạn nội dung"], ["course-reviews", "◈", "Yêu cầu duyệt khóa"], ["lesson-revisions", "◇", "Yêu cầu duyệt bài"], ["learning-paths", "◇", "Lộ trình học"], ["assignments", "▣", "Bài tập"], ["questions", "?", "Ngân hàng câu hỏi"],
    ["quizzes", "✓", "Bài kiểm tra"], ["question-reports", "!", "Báo lỗi câu hỏi"], ["rag", "✦", "Kiểm tra RAG"], ["announcements", "♢", "Thông báo"], ["support", "?", "Hỗ trợ"], ["profile", "◎", "Hồ sơ cá nhân"]
  ],
  admin: [
    ["dashboard", "⌂", "Tổng quan hệ thống"], ["users", "◎", "Tài khoản"],
    ["courses", "▤", "Toàn bộ khóa học"], ["categories", "▦", "Danh mục"], ["course-reviews", "◈", "Duyệt khóa học"], ["lesson-revisions", "◇", "Duyệt sửa bài"],
    ["audit", "≡", "Nhật ký quản trị"], ["announcements", "♢", "Thông báo"], ["support", "?", "Hỗ trợ"], ["profile", "◎", "Hồ sơ cá nhân"]
  ]
};
const navigationGroups = {
  student: [
    ['learning','▤','Học tập',['courses','classes','catalog','learning-paths','saved']],
    ['assessment','✓','Kiểm tra và ôn tập',['assignments','quizzes','progress','mastery','review','javascript-practice','question-reports']],
    ['assistant','✦','Trợ lý AI',['rag','personal-ai-lessons','ai-practice']],
    ['account','◎','Cá nhân',['announcements','support','profile']]
  ],
  teacher: [
    ['teaching','▤','Khóa học và nội dung',['courses','classes','manage','learning-paths']],
    ['assessment','✓','Bài tập và kiểm tra',['assignments','questions','quizzes','question-reports']],
    ['approval','◈','Yêu cầu kiểm duyệt',['course-reviews','lesson-revisions']],
    ['assistant','✦','Trợ lý AI',['rag']],
    ['account','◎','Cá nhân',['announcements','support','profile']]
  ],
  admin: [
    ['management','▤','Quản lý hệ thống',['users','courses','categories']],
    ['approval','◈','Kiểm duyệt nội dung',['course-reviews','lesson-revisions']],
    ['operations','≡','Vận hành',['audit','announcements','support','profile']]
  ]
};
let openNavigationGroup = '';
let managementCourseId = null;
const combinedViews = {
  student: [
    { ids:['progress','mastery','review'], labels:['Tiến độ','Nắm vững chủ đề','Ôn tập'], name:'Kết quả và ôn tập' },
    { ids:['rag','personal-ai-lessons','ai-practice'], labels:['Hỏi đáp theo học liệu','Bài học AI','Luyện tập AI'], name:'Trợ lý AI' }
  ]
};
const pageInformation = {
  dashboard: ["Tổng quan", "KHÔNG GIAN HỌC TẬP"],
  courses: ["Khóa học", "NỘI DUNG HỌC TẬP"],
  classes: ["Lớp học", "THEO DÕI HỌC TẬP"],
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
  'learning-paths': ['Lộ trình học', 'KẾ HOẠCH HỌC TẬP'],
  assignments: ['Bài tập', 'GIAO VÀ NỘP BÀI'],
  'course-reviews': ['Duyệt khóa học', 'KIỂM DUYỆT NỘI DUNG'],
  'lesson-revisions': ['Duyệt sửa bài', 'KIỂM DUYỆT NỘI DUNG'],
  support: ['Hỗ trợ', 'YÊU CẦU HỖ TRỢ'],
  announcements: ['Thông báo', 'TIN TỨC VÀ CẬP NHẬT'],
  'personal-ai-lessons': ['Bài học AI', 'HỌC LIỆU CÁ NHÂN'],
  audit: ['Nhật ký quản trị', 'THEO DÕI THAO TÁC'],
  categories: ['Danh mục khóa học', 'QUẢN LÝ NỘI DUNG'],
  'ai-practice': ['Luyện tập AI', 'CÂU HỎI THAM KHẢO'],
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
  openNavigationGroup = '';
  elements.appView.hidden = true;
  document.querySelector('#landing-view').hidden = true;
  elements.loginView.hidden = false;
  elements.loginPassword.value = "";
}

function showApplication() {
  elements.loginView.hidden = true;
  document.querySelector('#landing-view').hidden = true;
  elements.appView.hidden = false;
  elements.userName.textContent = state.user.fullName;
  elements.userRole.textContent = roleLabels[state.user.role];
  elements.userAvatar.textContent = initials(state.user.fullName);
  renderNavigation();
  const initialView = state.user.role === 'student' && landingAfterLogin === 'catalog' ? 'catalog' : 'dashboard';
  landingAfterLogin = '';
  navigate(initialView);
}

function renderNavigation() {
  const items=navigationByRole[state.user.role],lookup=new Map(items.map(item=>[item[0],item]));
  const dashboard=lookup.get('dashboard');
  const groups=navigationGroups[state.user.role];
  elements.navigation.innerHTML=`<button class="nav-button ${state.currentView==='dashboard'?'active':''}" type="button" data-view="dashboard"><span aria-hidden="true">${dashboard[1]}</span>${dashboard[2]}</button>`+groups.map(([key,icon,label,ids])=>{
    const active=ids.includes(state.currentView),open=key===openNavigationGroup||(!openNavigationGroup&&active);
    const visible=ids.filter(id=>!(state.user.role==='student'&&['mastery','review','personal-ai-lessons','ai-practice'].includes(id))&&!(state.user.role==='teacher'&&id==='manage'));
    return `<details class="nav-group" data-nav-group="${key}" ${open?'open':''}><summary class="nav-group-toggle ${active?'has-active':''}"><span class="nav-group-icon" aria-hidden="true">${icon}</span><span class="nav-group-label">${label}</span><span class="nav-group-chevron" aria-hidden="true">⌄</span></summary><div class="nav-group-items">${visible.map(id=>{const item=lookup.get(id),combined=(combinedViews[state.user.role]||[]).find(group=>group.ids[0]===id);const selected=combined?combined.ids.includes(state.currentView):id===state.currentView;return item?`<button class="nav-subitem ${selected?'active':''}" type="button" data-view="${id}">${combined?combined.name:item[2]}</button>`:'';}).join('')}</div></details>`;
  }).join('');
  elements.navigation.querySelectorAll('[data-nav-group]').forEach(group=>group.addEventListener('toggle',()=>{
    if(!group.isConnected)return;
    if(group.open){openNavigationGroup=group.dataset.navGroup;for(const other of elements.navigation.querySelectorAll('[data-nav-group]'))if(other!==group)other.open=false;}
    else if(openNavigationGroup===group.dataset.navGroup)openNavigationGroup='';
  }));
}

function closeSidebar() {
  elements.sidebar.classList.remove("open");
  elements.sidebarBackdrop.classList.remove("show");
}
function renderWorkspaceTabs() {
  const combined=(combinedViews[state.user?.role]||[]).find(group=>group.ids.includes(state.currentView));
  if(!combined||elements.pageContent.querySelector('.workspace-tabs'))return;
  const tabs=document.createElement('nav');tabs.className='workspace-tabs';tabs.setAttribute('aria-label',combined.name);
  tabs.innerHTML=combined.ids.map((id,index)=>`<button type="button" class="workspace-tab ${id===state.currentView?'active':''}" data-view="${id}" ${id===state.currentView?'aria-current="page"':''}>${combined.labels[index]}</button>`).join('');elements.pageContent.prepend(tabs);
}

async function navigate(view) {
  if (!navigationByRole[state.user.role].some(item => item[0] === view)) view = "dashboard";
  state.currentView = view;
  const group=navigationGroups[state.user.role].find(item=>item[3].includes(view));
  openNavigationGroup=group?group[0]:'';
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
    if (view === "classes") await renderClasses();
    if (view === "catalog") await renderCatalog();
    if (view === "progress") await renderProgress();
    if (view === "saved") await renderSavedLessons();
    if (view === "learning-paths") await renderLearningPaths();
    if (view === "assignments") await renderAssignments();
    if (view === "course-reviews") await renderCourseReviews();
    if (view === "lesson-revisions") await renderLessonRevisions();
    if (view === "support") await renderSupport();
    if (view === "announcements") await renderAnnouncements();
    if (view === "personal-ai-lessons") await renderPersonalAiLessons();
    if (view === "audit") await renderAudit();
    if (view === "categories") await renderCategories();
    if (view === "ai-practice") await renderAiPractice();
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
    if(state.currentView===view)renderWorkspaceTabs();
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

