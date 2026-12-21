function courseCompactRow(course) {
  return `
    <div class="course-row">
      <span class="course-code">${escapeHtml(course.courseCode)}</span>
      <div><h4>${escapeHtml(course.title)}</h4><p>${course.lessonCount} bài học · ${course.documentCount} tài liệu</p></div>
      <button class="link-button" type="button" data-open-course="${course.courseId}">Xem khóa học →</button>
    </div>`;
}

async function renderDashboard() {
  const courses = await loadCourses(true);
  if (state.currentView !== "dashboard") return;
  const totalLessons = courses.reduce((sum, course) => sum + Number(course.lessonCount), 0);
  const totalDocuments = courses.reduce((sum, course) => sum + Number(course.documentCount), 0);
  const greeting = new Date().getHours() < 12 ? "Chào buổi sáng" : new Date().getHours() < 18 ? "Chào buổi chiều" : "Chào buổi tối";

  if (state.user.role === "student") {
    const [progressResult, recentResult, historyResult, reviewResult] = await Promise.allSettled([
      api('/progress'), api('/progress/recent-lesson'), api('/progress/history'), api('/review')
    ]);
    if (progressResult.status !== 'fulfilled') throw progressResult.reason;
    const progress = progressResult.value.progress;
    if (state.currentView !== "dashboard") return;
    const averageProgress = progress.length
      ? Math.round(progress.reduce((sum, item) => sum + Number(item.progressPercent), 0) / progress.length)
      : 0;
    const recent = recentResult.status === 'fulfilled' ? recentResult.value.lesson : null;
    const recentAttempt = historyResult.status === 'fulfilled' ? historyResult.value.attempts.at(-1) : null;
    const recommendations = reviewResult.status === 'fulfilled' ? reviewResult.value.recommendations.filter(item => item.masteryScore != null).slice(0,3) : [];
    const completedLessons = progress.reduce((sum, item) => sum + Number(item.completedLessons), 0);
    const completedCourses = progress.filter(item => Number(item.totalLessons) > 0 && Number(item.completedLessons) === Number(item.totalLessons)).length;
    elements.pageTitle.textContent = "Tổng quan học tập";
    elements.pageKicker.textContent = "KHÔNG GIAN HỌC VIÊN";
    elements.pageContent.innerHTML = `
      <section class="page-intro">
        <div><h2>${greeting}, ${escapeHtml(state.user.fullName.split(" ").pop())}!</h2><p>Tiếp tục bài học đang dở và dùng RAG khi cần giải thích từ đúng tài liệu.</p></div>
        ${recent ? `<button class="button button-primary" type="button" data-review-lesson="${Number(recent.lessonId)}" data-review-course="${Number(recent.courseId)}">Tiếp tục bài học →</button>` : '<button class="button button-primary" type="button" data-view="courses">Xem khóa học →</button>'}
      </section>
      <section class="metric-grid" aria-label="Số liệu học tập">
        <article class="metric-card"><small>Khóa học của tôi</small><strong>${courses.length}</strong><span>đã được ghi danh</span></article>
        <article class="metric-card"><small>Bài học hoàn thành</small><strong>${completedLessons}</strong><span>trong ${totalLessons} bài đã công bố</span></article>
        <article class="metric-card"><small>Khóa đã học hết bài</small><strong>${completedCourses}</strong><span>các bài đã được đánh dấu hoàn thành</span></article>
        <article class="metric-card"><small>Tiến độ trung bình</small><strong>${averageProgress}%</strong><span>cập nhật gần nhất</span></article>
      </section>
      <section class="dashboard-grid">
        <article class="panel"><div class="panel-header"><div><h3>Bài học gần nhất</h3><p>Tiếp tục nội dung bạn đã mở</p></div></div>
          ${recent ? `<div class="course-row"><div><h4>${escapeHtml(recent.lessonTitle)}</h4><p>${escapeHtml(recent.courseTitle)} · Tiến độ ${Number(recent.progressPercent)}%</p></div><button class="link-button" type="button" data-review-lesson="${Number(recent.lessonId)}" data-review-course="${Number(recent.courseId)}">Mở bài học →</button></div>` : `<div class="empty-state">${recentResult.status === 'rejected' ? 'Chưa tải được bài học gần nhất.' : 'Bạn chưa mở bài học nào.'}</div>`}
        </article>
        <article class="panel"><div class="panel-header"><div><h3>Kết quả gần nhất</h3><p>Bài kiểm tra đã chấm</p></div></div>
          ${recentAttempt ? `<div class="course-row"><div><h4>${escapeHtml(recentAttempt.quizTitle)}</h4><p>${escapeHtml(recentAttempt.courseTitle)} · ${Number(recentAttempt.percentage)}%</p></div><button class="link-button" type="button" data-attempt-detail="${Number(recentAttempt.attemptId)}">Xem kết quả →</button></div>` : `<div class="empty-state">${historyResult.status === 'rejected' ? 'Chưa tải được kết quả kiểm tra.' : 'Bạn chưa có bài kiểm tra đã chấm.'}</div>`}
        </article>
      </section>
      <section class="panel dashboard-review"><div class="panel-header"><div><h3>Chủ đề cần xem lại</h3><p>Sắp xếp theo kết quả và lịch sử làm bài</p></div><button class="link-button" type="button" data-view="review">Xem ôn tập →</button></div>
        ${recommendations.length ? recommendations.map(item => `<div class="course-row"><div><h4>${escapeHtml(item.topicTitle)}</h4><p>${escapeHtml(item.courseTitle)} · ${escapeHtml(item.reason)}</p></div><strong>${Number(item.masteryScore).toFixed(0)}%</strong></div>`).join('') : `<div class="empty-state">${reviewResult.status === 'rejected' ? 'Chưa tải được gợi ý ôn tập.' : 'Hãy làm bài kiểm tra hoặc luyện tập để xem kết quả theo chủ đề.'}</div>`}
      </section>
      <section class="dashboard-grid">
        <article class="panel">
          <div class="panel-header"><div><h3>Khóa học đang học</h3><p>Các khóa học bạn đã được ghi danh</p></div><button class="link-button" data-view="courses">Xem tất cả</button></div>
          <div class="course-list-compact">${courses.length ? courses.slice(0, 4).map(courseCompactRow).join("") : '<div class="empty-state">Chưa có khóa học.</div>'}</div>
        </article>
        <aside class="panel">
          <div class="panel-header"><div><h3>Quy trình học gợi ý</h3><p>Đơn giản và dễ theo dõi</p></div></div>
          <div class="study-plan">
            <div class="plan-step"><span>1</span><div><strong>Đọc bài học</strong><p>Nắm khái niệm và chạy lại ví dụ mã.</p></div></div>
            <div class="plan-step"><span>2</span><div><strong>Hỏi trợ lý RAG</strong><p>Yêu cầu giải thích phần chưa hiểu và kiểm tra nguồn.</p></div></div>
            <div class="plan-step"><span>3</span><div><strong>Cập nhật tiến độ</strong><p>Đánh dấu hoàn thành để theo dõi quá trình học.</p></div></div>
          </div>
        </aside>
      </section>`;
    return;
  }

  if (state.user.role === "teacher") {
    const [reportsResult,assignmentsResult]=await Promise.allSettled([api('/question-reports'),api('/assignments')]);
    const reports=reportsResult.status==='fulfilled'?reportsResult.value.reports:null;
    const pendingAssignments=assignmentsResult.status==='fulfilled'?assignmentsResult.value.assignments.filter(item=>Number(item.pendingCount)>0):null;
    if (state.currentView !== 'dashboard') return;
    const pendingReports = reports?.filter(report => report.status === 'open' || report.status === 'reviewing') || [];
    const totalStudents = courses.reduce((sum, course) => sum + Number(course.enrollmentCount || 0), 0);
    elements.pageTitle.textContent = "Tổng quan giảng dạy";
    elements.pageKicker.textContent = "KHÔNG GIAN GIẢNG VIÊN";
    elements.pageContent.innerHTML = `
      <section class="page-intro">
        <div><h2>${greeting}, ${escapeHtml(state.user.fullName.split(" ").pop())}!</h2><p>Theo dõi các lớp phụ trách và chuẩn bị nội dung học tập cho học viên.</p></div>
        <button class="button button-primary" type="button" data-view="manage">Soạn nội dung →</button>
      </section>
      <section class="metric-grid" aria-label="Số liệu giảng dạy">
        <article class="metric-card"><small>Khóa học phụ trách</small><strong>${courses.length}</strong><span>chỉ hiển thị khóa được giao</span></article>
        <article class="metric-card"><small>Học viên đang học</small><strong>${totalStudents}</strong><span>lượt ghi danh hoạt động</span></article>
        <article class="metric-card"><small>Bài học đã soạn</small><strong>${totalLessons}</strong><span>trong các khóa phụ trách</span></article>
        <article class="metric-card"><small>Tài liệu đã khai báo</small><strong>${totalDocuments}</strong><span>nguồn học liệu</span></article>
      </section>
      <section class="panel dashboard-review"><div class="panel-header"><div><h3>Phản hồi câu hỏi cần xử lý</h3><p>Trong tối đa 200 phản hồi gần nhất của các khóa bạn phụ trách.</p></div><button class="link-button" type="button" data-view="question-reports">Xem phản hồi →</button></div>
        ${reports ? (pendingReports.length ? pendingReports.slice(0,3).map(report => `<div class="course-row"><div><h4>${escapeHtml(report.courseTitle)}</h4><p>${escapeHtml(report.questionText)}</p><p>${report.status === 'open' ? 'Chưa xử lý' : 'Đang xem xét'}</p></div></div>`).join('') : '<div class="empty-state">Không có phản hồi cần xử lý trong danh sách gần nhất.</div>') : '<div class="empty-state">Chưa tải được phản hồi câu hỏi.</div>'}
      </section>
      <section class="panel dashboard-review"><div class="panel-header"><div><h3>Bài nộp chờ chấm</h3><p>Lượt nộp mới nhất chưa được chấm trong các khóa phụ trách.</p></div><button class="link-button" type="button" data-view="assignments">Mở bài tập →</button></div>${pendingAssignments?(pendingAssignments.length?pendingAssignments.slice(0,3).map(item=>`<div class="course-row"><div><h4>${escapeHtml(item.title)}</h4><p>${escapeHtml(item.courseTitle)}</p></div><strong>${Number(item.pendingCount)} bài</strong></div>`).join(''):'<div class="empty-state">Chưa có bài nộp cần chấm.</div>'):'<div class="empty-state">Chưa tải được danh sách bài nộp.</div>'}</section>
      <section class="dashboard-grid">
        <article class="panel">
          <div class="panel-header"><div><h3>Lớp đang phụ trách</h3><p>Giảng viên chỉ xem và sửa khóa học của mình</p></div><button class="link-button" data-view="courses">Xem chi tiết</button></div>
          <div class="course-list-compact">${courses.length ? courses.map(courseCompactRow).join("") : '<div class="empty-state">Chưa được giao khóa học.</div>'}</div>
        </article>
        <aside class="panel">
          <div class="panel-header"><div><h3>Công việc giảng dạy</h3><p>Các bước quản lý nội dung học tập</p></div></div>
          <div class="study-plan">
            <div class="plan-step"><span>1</span><div><strong>Kiểm tra khóa học</strong><p>Xem số bài học, tài liệu và học viên đang tham gia.</p></div></div>
            <div class="plan-step"><span>2</span><div><strong>Soạn nội dung</strong><p>Thêm bài học hoặc khai báo tài liệu mới.</p></div></div>
            <div class="plan-step"><span>3</span><div><strong>Kiểm tra RAG</strong><p>Đặt câu hỏi thử để kiểm tra nguồn truy xuất.</p></div></div>
          </div>
        </aside>
      </section>`;
    return;
  }

  const { summary } = await api("/admin/summary");
  let ai = null;
  try { ai = await api('/admin/ai-summary'); } catch (_error) { /* Phần còn lại của bảng tổng quan vẫn sử dụng được. */ }
  if (state.currentView !== "dashboard") return;
  elements.pageTitle.textContent = "Tổng quan hệ thống";
  elements.pageKicker.textContent = "KHÔNG GIAN QUẢN TRỊ VIÊN";
  elements.pageContent.innerHTML = `
    <section class="page-intro">
      <div><h2>${greeting}, ${escapeHtml(state.user.fullName.split(" ").pop())}!</h2><p>Kiểm tra tài khoản, khóa học và tình trạng dữ liệu chung của hệ thống.</p></div>
      <button class="button button-primary" type="button" data-view="users">Quản lý tài khoản →</button>
    </section>
    <section class="metric-grid" aria-label="Số liệu hệ thống">
      <article class="metric-card"><small>Tổng tài khoản</small><strong>${summary.totalUsers}</strong><span>${summary.activeCount} tài khoản hoạt động</span></article>
      <article class="metric-card"><small>Tổng khóa học</small><strong>${summary.courseCount}</strong><span>${summary.enrollmentCount} lượt ghi danh</span></article>
      <article class="metric-card"><small>Tổng bài học</small><strong>${summary.lessonCount}</strong><span>nội dung toàn hệ thống</span></article>
      <article class="metric-card"><small>Tổng tài liệu</small><strong>${summary.documentCount}</strong><span>nguồn dữ liệu RAG</span></article>
    </section>
    <section class="dashboard-grid">
      <article class="panel">
        <div class="panel-header"><div><h3>Toàn bộ khóa học</h3><p>Dữ liệu tổng hợp để quản trị kiểm tra</p></div><button class="link-button" data-view="courses">Xem tất cả</button></div>
        <div class="course-list-compact">${courses.length ? courses.slice(0, 4).map(courseCompactRow).join("") : '<div class="empty-state">Chưa có khóa học.</div>'}</div>
      </article>
      <aside class="panel">
        <div class="panel-header"><div><h3>Cơ cấu tài khoản</h3><p>Phân bố người dùng theo vai trò</p></div></div>
        <div class="role-summary">
          <div><span>HV</span><p><strong>${summary.studentCount}</strong> Học viên</p></div>
          <div><span>GV</span><p><strong>${summary.teacherCount}</strong> Giảng viên</p></div>
          <div><span>QT</span><p><strong>${summary.adminCount}</strong> Quản trị viên</p></div>
        </div>
      </aside>
    </section>
    <section class="panel ai-monitor"><div class="panel-header"><div><h3>Trạng thái trợ lý AI</h3><p>Số liệu từ nhật ký trên máy này, gồm cả các lượt kiểm thử.</p></div></div>${ai ? `<div class="ai-monitor-grid"><div><strong>MySQL</strong><span>Đã kết nối</span></div><div><strong>Gemini</strong><span>${ai.gemini.configured ? `Đã cấu hình ${escapeHtml(ai.gemini.model)} (chưa kiểm tra kết nối)` : 'Chưa cấu hình'}</span></div><div><strong>Chỉ mục học liệu</strong><span>${ai.vectorIndex.status === 'ready' ? `${Number(ai.vectorIndex.chunkCount)} đoạn · ${Number(ai.vectorIndex.dimensions)} chiều` : ({ missing:'Chưa có chỉ mục', invalid:'Chỉ mục không hợp lệ', incompatible:'Chỉ mục không khớp mô hình' }[ai.vectorIndex.status] || 'Không xác định')}</span></div><div><strong>Yêu cầu RAG</strong><span>${Number(ai.log.total)} lượt trong nhật ký</span></div><div><strong>${Number(ai.log.sampled)} lượt gần nhất</strong><span>${Number(ai.log.errors)} lỗi · ${Number(ai.log.noContext)} không tìm được ngữ cảnh</span></div><div><strong>Thời gian trung bình</strong><span>${ai.log.averageMs == null ? 'Chưa có dữ liệu' : `${(Number(ai.log.averageMs)/1000).toFixed(1)} giây`} · ${Number(ai.log.cached)} lượt từ bộ nhớ đệm</span></div><div><strong>Đánh giá câu trả lời</strong><span>${Number(ai.feedback.helpful)} hữu ích · ${Number(ai.feedback.unhelpful)} chưa hữu ích</span></div></div><p class="muted">${Number(ai.log.tokenRequests)} lượt gần nhất có số liệu: ${Number(ai.log.reportedTokens)} token Gemini báo cho phần sinh câu trả lời. Không gồm embedding, tạo câu hỏi, các lượt thiếu số liệu hoặc chi phí; kiểm tra tổng sử dụng trong Google AI Studio.</p>` : '<p class="muted">Không tải được trạng thái AI.</p>'}</section>`;
}

