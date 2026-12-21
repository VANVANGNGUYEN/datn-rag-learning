let publicCourseRequest = 0;
let publicCourseSearch = '';
let landingAfterLogin = '';

function showLanding() {
  showLogin();
  elements.loginView.hidden = true;
  document.querySelector('#landing-view').hidden = false;
  loadPublicCategories();
  loadPublicCourses();
}

async function loadPublicCategories(){
  const select=document.querySelector('#public-category');try{const {categories}=await api('/categories',{},false);const previous=select.value;select.innerHTML='<option value="">Tất cả danh mục</option>'+categories.map(c=>`<option value="${Number(c.categoryId)}">${escapeHtml(c.name)}</option>`).join('');if(Array.from(select.options).some(option=>option.value===previous))select.value=previous;}catch(_error){select.innerHTML='<option value="">Chưa tải được danh mục</option>';}
}

function openAuthentication(mode) {
  showLogin();
  elements.loginForm.hidden = false;
  document.querySelector('#reset-password-form').hidden = true;
  document.querySelector('#forgot-password-form').hidden = true;
  document.querySelector('#forgot-toggle-line').hidden = false;
  document.querySelector('#register-toggle-line').hidden = false;
  const register = document.querySelector('#register-form');
  register.hidden = mode !== 'register';
  if (mode === 'register') register.querySelector('[name=fullName]').focus();
  else elements.loginEmail.focus();
  window.scrollTo(0, 0);
}

async function loadPublicCourses(page = 1) {
  const sequence = ++publicCourseRequest;
  const target = document.querySelector('#public-courses');
  const pages = document.querySelector('#public-course-pages');
  target.innerHTML = '<p class="landing-empty">Đang tải khóa học...</p>'; pages.innerHTML = '';
  try {
    const params = new URLSearchParams({ search:publicCourseSearch, page:String(page) });
    const category=document.querySelector('#public-category').value;if(category)params.set('categoryId',category);
    const data = await api(`/public/courses?${params}`, {}, false);
    if (sequence !== publicCourseRequest) return;
    target.innerHTML = data.courses.length ? data.courses.map(course => `<article class="landing-course-card">
      <div class="landing-course-cover"><span>${escapeHtml(course.courseCode)}</span><strong aria-hidden="true">&lt;/&gt;</strong></div>
      <div class="landing-course-body"><div class="landing-course-meta">${escapeHtml(course.categoryName||'KHÓA HỌC')} <span>·</span> ${Number(course.lessonCount)} BÀI HỌC</div><h3>${escapeHtml(course.title)}</h3>
      <p>${escapeHtml(course.description || 'Khám phá nội dung trong khóa học.')}</p><div class="landing-course-teacher">${escapeHtml(course.instructorName || 'Giảng viên chưa được phân công')}</div>
      <div class="landing-course-bottom"><span>${Number(course.studentCount)} học viên</span><button type="button" data-public-course="${Number(course.courseId)}">Xem chi tiết →</button></div></div></article>`).join('') : '<p class="landing-empty">Không tìm thấy khóa học phù hợp.</p>';
    const totalPages = Math.ceil(data.total / data.pageSize);
    if (totalPages > 1) pages.innerHTML = `<button type="button" data-public-page="${page-1}" ${page <= 1 ? 'disabled' : ''}>← Trước</button><span>Trang ${page} / ${totalPages}</span><button type="button" data-public-page="${page+1}" ${page >= totalPages ? 'disabled' : ''}>Tiếp →</button>`;
  } catch (_error) {
    if (sequence === publicCourseRequest) target.innerHTML = '<p class="landing-empty">Chưa tải được khóa học. Vui lòng thử lại sau.</p>';
  }
}

async function showPublicCourse(id) {
  try {
    const { course } = await api(`/public/courses/${Number(id)}`, {}, false);
    const dialog = document.createElement('dialog'); dialog.className = 'public-course-dialog';
    dialog.innerHTML = `<div class="public-dialog-head"><span class="landing-eyebrow">CHI TIẾT KHÓA HỌC</span><button type="button" data-close-public aria-label="Đóng">×</button></div>
      <h2>${escapeHtml(course.title)}</h2><p>${escapeHtml(course.description || 'Chưa có mô tả.')}</p><div class="public-course-facts"><span><strong>Giảng viên</strong>${escapeHtml(course.instructorName || 'Chưa được phân công')}</span><span><strong>Bài học đã công bố</strong>${Number(course.lessonCount)}</span><span><strong>Học viên</strong>${Number(course.studentCount)}</span></div>
      <p class="muted">Đăng nhập và tham gia khóa học để xem bài học và tài liệu.</p><div class="landing-actions"><button class="landing-primary" type="button" data-open-auth="login" data-after-auth="catalog">Đăng nhập để tham gia →</button><button class="landing-secondary" type="button" data-open-auth="register" data-after-auth="catalog">Tạo tài khoản</button></div>`;
    document.body.appendChild(dialog); dialog.addEventListener('close', () => dialog.remove());
    dialog.querySelector('[data-close-public]').addEventListener('click', () => dialog.close());
    dialog.showModal();
  } catch (error) { showToast(error.message, 'error'); }
}

document.querySelector('#public-course-search').addEventListener('submit', event => {
  event.preventDefault(); publicCourseSearch = document.querySelector('#public-search-input').value.trim().slice(0, 100); loadPublicCourses();
});
document.querySelector('#public-category').addEventListener('change',()=>loadPublicCourses());
document.querySelector('#landing-menu-toggle').addEventListener('click', event => {
  const expanded = event.currentTarget.getAttribute('aria-expanded') === 'true';
  event.currentTarget.setAttribute('aria-expanded', String(!expanded));
  document.querySelector('#landing-navigation').classList.toggle('open', !expanded);
});
document.querySelector('#back-to-landing').addEventListener('click', showLanding);
document.addEventListener('click', event => {
  const auth = event.target.closest('[data-open-auth]');
  if (auth) { landingAfterLogin = auth.dataset.afterAuth || ''; auth.closest('dialog')?.close(); openAuthentication(auth.dataset.openAuth); return; }
  const course = event.target.closest('[data-public-course]');
  if (course) { showPublicCourse(course.dataset.publicCourse); return; }
  const page = event.target.closest('[data-public-page]');
  if (page && !page.disabled) { loadPublicCourses(Number(page.dataset.publicPage)); return; }
  if (event.target.closest('#landing-navigation a')) {
    document.querySelector('#landing-navigation').classList.remove('open');
    document.querySelector('#landing-menu-toggle').setAttribute('aria-expanded', 'false');
  }
});
