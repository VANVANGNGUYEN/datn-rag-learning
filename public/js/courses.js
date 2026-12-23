function courseCard(course) {
  const description = course.description || "Khóa học đang được cập nhật nội dung.";
  const statusLabel = {draft:'Bản nháp',published:'Đã công bố',archived:'Đã lưu trữ'}[course.status] || course.status;
  const audience = state.user.role === "student"
    ? "Khóa học đã ghi danh"
    : `${Number(course.enrollmentCount || 0)} học viên`;
  return `
    <article class="course-card">
      <div class="course-card-top"><span class="tag ${course.status === "draft" ? "tag-draft" : ""}">${escapeHtml(statusLabel)}</span><span class="course-code">${escapeHtml(course.courseCode)}</span></div>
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
    <section class="page-intro"><div><h2>${heading}</h2><p>${description}</p></div>${state.user.role==='teacher'?'<button class="button button-primary" type="button" data-view="manage">Tạo khóa học</button>':''}</section>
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
      ${state.user.role === "student" ? `<div class="progress-wrap"><div class="progress-track"><div class="progress-fill" style="width:${Number(lesson.progressPercent)}%"></div></div><span class="progress-label">${Number(lesson.progressPercent)}% · <button class="link-button" data-update-progress="${lesson.lessonId}" data-current-progress="${Number(lesson.progressPercent)}">Cập nhật</button></span></div>` : `<div class="lesson-manage-actions"><span class="tag ${lesson.status === "draft" ? "tag-draft" : ""}">${lesson.status === 'draft' ? 'Nháp' : 'Đã công bố'}</span>${state.user.role === 'teacher' ? `<button type="button" class="link-button delete-link" data-delete-lesson="${lesson.lessonId}" data-lesson-title="${escapeHtml(lesson.title)}">Xóa bài học</button>` : ''}</div>`}
    </div>`).join("");
  const indexingLabels={pending:'Chưa lập chỉ mục',processing:'Đang lập chỉ mục',indexed:'Đã lập chỉ mục',failed:'Lập chỉ mục thất bại'};
  const documents = documentData.documents.map(document => `
    <div class="document-item"><strong>${escapeHtml(document.title)}</strong><span>${escapeHtml(document.topicTitle || document.fileType)} · ${escapeHtml(indexingLabels[document.indexingStatus] || document.indexingStatus)}</span><button class="link-button" data-read-document="${document.documentId}" data-file-type="${escapeHtml(document.fileType)}">Đọc tài liệu</button>${state.user.role === "teacher" ? `<button class="link-button" data-index-document="${document.documentId}">Lập lại chỉ mục</button>` : ""}</div>`).join("");

  elements.pageContent.innerHTML = `
    <section class="course-detail-head"><button class="back-button" type="button" data-back-courses>← Trở lại</button><div><span class="tag">${escapeHtml(course.courseCode)}</span><h2>${escapeHtml(course.title)}</h2><p class="muted">${escapeHtml(course.description || "")}</p>${state.user.role !== "student" ? `<button class="button button-secondary" data-course-results="${courseId}">Xem kết quả học viên</button> <button class="button button-secondary" data-edit-course="${courseId}">Sửa thông tin</button>` : ""}${state.user.role === 'teacher' ? `<button class="button button-secondary" type="button" id="course-manage-content">Thêm nội dung</button> <button class="button button-secondary" type="button" id="course-manage-questions">Câu hỏi</button> <button class="button button-secondary" type="button" id="course-manage-quizzes">Bài kiểm tra</button> <button class="button button-secondary" type="button" id="course-manage-assignments">Tạo bài tập</button>` : ''}${state.user.role === "admin" ? `<button class="button button-secondary" data-course-status="${courseId}" data-current-status="${escapeHtml(course.status)}">${course.status === "published" ? "Chuyển về nháp" : "Công bố khóa học"}</button>` : ""}</div></section>
    <section class="detail-columns">
      <article class="panel"><div class="panel-header"><div><h3>Nội dung bài học</h3><p>${lessonData.lessons.length} bài theo thứ tự</p></div></div><label class="field"><span>Tìm bài học</span><input type="search" id="course-lesson-search" placeholder="Nhập tên hoặc chủ đề"></label><p class="muted" id="course-lesson-empty" hidden>Không tìm thấy bài học phù hợp.</p><div class="lesson-list">${lessons || '<div class="empty-state">Chưa có bài học.</div>'}</div></article>
      <aside class="panel"><div class="panel-header"><div><h3>Tài liệu học tập</h3><p>Nguồn dùng cho RAG</p></div></div><div class="document-list">${documents || '<div class="empty-state">Chưa có tài liệu.</div>'}</div></aside>
    </section>`;
  const search=elements.pageContent.querySelector('#course-lesson-search');
  search.addEventListener('input',()=>{const term=search.value.trim().toLocaleLowerCase('vi');let found=0;elements.pageContent.querySelectorAll('.lesson-item').forEach(item=>{const match=item.querySelector('h4').textContent.toLocaleLowerCase('vi').includes(term)||item.querySelector('p').textContent.toLocaleLowerCase('vi').includes(term);item.hidden=!match;if(match)found++});elements.pageContent.querySelector('#course-lesson-empty').hidden=!term||found>0});
  elements.pageContent.querySelector('#course-manage-content')?.addEventListener('click',()=>{managementCourseId=Number(courseId);navigate('manage')});
  elements.pageContent.querySelector('#course-manage-questions')?.addEventListener('click',async()=>{await navigate('questions');await renderQuestionBank(courseId)});
  elements.pageContent.querySelector('#course-manage-quizzes')?.addEventListener('click',async()=>{await navigate('quizzes');await renderQuizzes(courseId)});
  elements.pageContent.querySelector('#course-manage-assignments')?.addEventListener('click',async()=>{await navigate('assignments');await createAssignment(courseId)});
  if (state.user.role === 'admin' && course.status !== 'published') {
    const button=elements.pageContent.querySelector('[data-course-status]');
    if(button){button.removeAttribute('data-course-status');button.setAttribute('data-view','course-reviews');button.textContent='Đến trang duyệt khóa học';}
  }
}

async function editCourse(courseId) {
  const { course } = await api(`/courses/${courseId}`);
  elements.pageContent.innerHTML = `<section class="panel"><button class="back-button" data-back-course-detail>← Trở lại</button><h2>Sửa thông tin khóa học</h2><form id="edit-course-form" class="form-stack"><label><span>Tên khóa học</span><input name="title" value="${escapeHtml(course.title)}" required></label><label><span>Mô tả</span><textarea name="description">${escapeHtml(course.description || "")}</textarea></label><button class="button button-primary">Lưu thay đổi</button></form></section>`;
  document.querySelector("#edit-course-form").addEventListener("submit", async event => {
    event.preventDefault();
    try { await api(`/courses/${courseId}`, { method: "PATCH", body: JSON.stringify(Object.fromEntries(new FormData(event.currentTarget))) }); state.courses = []; showToast("Đã cập nhật khóa học."); await openCourse(courseId); } catch (error) { showToast(error.message, "error"); }
  });
}

let latestLessonRequest = 0;
function youtubeFrame(videoId){
  return /^[A-Za-z0-9_-]{11}$/.test(String(videoId||''))?`<div class="lesson-video"><iframe title="Video bài học trên YouTube" src="https://www.youtube-nocookie.com/embed/${videoId}" loading="lazy" referrerpolicy="strict-origin-when-cross-origin" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen></iframe></div>`:'';
}
function youtubePreviewId(value){
  try{const url=new URL(value.trim());if(url.protocol!=='https:'||url.username||url.password||url.port)return null;let result='';if(url.hostname==='youtu.be')result=(url.pathname.match(/^\/([A-Za-z0-9_-]{11})\/?$/)||[])[1];else if(['youtube.com','www.youtube.com','m.youtube.com'].includes(url.hostname))result=url.pathname==='/watch'?url.searchParams.get('v'):(url.pathname.match(/^\/shorts\/([A-Za-z0-9_-]{11})\/?$/)||[])[1];return /^[A-Za-z0-9_-]{11}$/.test(result||'')?result:null;}catch(_){return null;}
}

function addLessonCodeCopyButtons(container) {
  container.querySelectorAll('.learning-markdown pre > code').forEach(code => {
    const pre = code.parentElement, wrapper = document.createElement('div'), button = document.createElement('button');
    wrapper.className = 'lesson-code-block'; button.type = 'button'; button.className = 'lesson-copy-code'; button.textContent = 'Sao chép';
    pre.parentNode.insertBefore(wrapper, pre); wrapper.append(pre, button);
    button.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(code.textContent); showToast('Đã sao chép đoạn code.'); }
      catch (_error) { showToast('Không thể sao chép. Hãy chọn đoạn code và sao chép thủ công.', 'error'); }
    });
  });
}

async function openLesson(lessonId) {
  const sequence = ++latestLessonRequest, courseId = state.selectedCourseId;
  const [{ lesson }, { lessons }] = await Promise.all([api(`/courses/${courseId}/lessons/${lessonId}`), api(`/courses/${courseId}/lessons`)]);
  if (sequence !== latestLessonRequest || Number(state.selectedCourseId) !== Number(courseId)) return;
  const current = lessons.findIndex(item => Number(item.lessonId) === Number(lesson.lessonId));
  const previous = current > 0 ? lessons[current - 1] : null, next = current >= 0 ? lessons[current + 1] : null;
  const lessonList = lessons.map((item, index) => `<button class="lesson-sidebar-item ${Number(item.lessonId) === Number(lesson.lessonId) ? 'active' : ''}" type="button" data-read-lesson="${Number(item.lessonId)}" ${Number(item.lessonId) === Number(lesson.lessonId) ? 'aria-current="page"' : ''}><span>${String(index + 1).padStart(2, '0')}</span><span>${escapeHtml(item.title)}${item.completedAt ? '<small>Đã hoàn thành</small>' : ''}</span></button>`).join('');
  const studentContent = `<div class="lesson-layout"><aside class="lesson-sidebar"><h3>Nội dung khóa học</h3><p>${lessons.length} bài học</p><div class="lesson-sidebar-list">${lessonList}</div></aside><article class="lesson-main"><h2>${escapeHtml(lesson.title)}</h2><div class="lesson-content learning-markdown">${renderLearningContent(lesson.content || 'Bài học chưa có nội dung.')}</div><button class="button button-primary" data-complete-lesson="${Number(lesson.lessonId)}">Đánh dấu hoàn thành</button><div class="lesson-next-previous">${previous ? `<button class="button button-secondary" type="button" data-read-lesson="${Number(previous.lessonId)}">← Bài trước</button>` : '<span></span>'}${next ? `<button class="button button-secondary" type="button" data-read-lesson="${Number(next.lessonId)}">Bài tiếp theo →</button>` : ''}</div><section class="lesson-note-box" id="lesson-note-box"><p class="muted">Đang tải ghi chú...</p></section></article></div>`;
  const adminContent=`<h2>${escapeHtml(lesson.title)}</h2><p class="muted">Trạng thái: ${lesson.status==='draft'?'Nháp':'Đã công bố'}</p>${lesson.videoId?youtubeFrame(lesson.videoId):''}<div class="lesson-content learning-markdown">${renderLearningContent(lesson.content||'Bài học chưa có nội dung.')}</div>`;
  elements.pageContent.innerHTML = `<section class="panel"><button class="back-button" data-back-course-detail>← Quay lại khóa học</button>${state.user.role === 'student' ? studentContent : state.user.role === 'admin' ? adminContent : `<h2>${escapeHtml(lesson.title)}</h2><form id="edit-lesson-form" class="form-stack"><label><span>Tên bài học</span><input name="title" value="${escapeHtml(lesson.title)}" required></label><label><span>Nội dung</span><textarea name="content">${escapeHtml(lesson.content || '')}</textarea></label><label><span>Trạng thái</span><select name="status"><option value="draft" ${lesson.status === 'draft' ? 'selected' : ''}>Nháp</option><option value="published" ${lesson.status === 'published' ? 'selected' : ''}>Công bố</option></select></label><button class="button button-primary">Lưu bài học</button></form>`}</section>`;
  const lessonBody = elements.pageContent.querySelector('.lesson-content');
  if (lessonBody) {
    const first = lessonBody.firstElementChild;
    if (first && /^H[3-5]$/.test(first.tagName) && first.textContent.trim().toLocaleLowerCase('vi') === lesson.title.trim().toLocaleLowerCase('vi')) first.remove();
    for (const heading of lessonBody.querySelectorAll('h3, h4, h5')) {
      if (heading.textContent.trim().toLocaleLowerCase('vi') === 'mục tiêu' && heading.nextElementSibling?.tagName === 'P') {
        heading.classList.add('lesson-objective-heading');
        heading.nextElementSibling.classList.add('lesson-objective-text');
      }
    }
  }
  addLessonCodeCopyButtons(elements.pageContent);
  if(state.user.role==='teacher') {
    const form=document.querySelector('#edit-lesson-form');
    form.insertAdjacentHTML('afterbegin',`<p class="muted">Với bài học đang hoặc sẽ được công bố trong khóa đang mở, nội dung sẽ được gửi duyệt trước khi áp dụng.</p><label><span>Đường dẫn video YouTube (không bắt buộc)</span><input name="videoUrl" type="url" value="${lesson.videoId?`https://www.youtube.com/watch?v=${escapeHtml(lesson.videoId)}`:''}" placeholder="https://www.youtube.com/watch?v=..."></label><button class="button button-secondary" type="button" id="preview-lesson-video">Xem trước video</button><div id="lesson-video-preview"></div><p class="muted">Xóa đường dẫn để gỡ video. Video không tự trở thành nguồn dữ liệu RAG.</p>`);
    form.querySelector('#preview-lesson-video').addEventListener('click',()=>{const id=youtubePreviewId(form.elements.videoUrl.value),preview=form.querySelector('#lesson-video-preview');preview.innerHTML=id?youtubeFrame(id):'<p class="form-error">Nhập liên kết YouTube hợp lệ để xem trước.</p>';});
  } else if(state.user.role==='student' && lesson.videoId) document.querySelector('.lesson-main h2').insertAdjacentHTML('afterend',youtubeFrame(lesson.videoId));
  if (state.user.role === 'student') {
    if (lesson.topicId) {
      const content = document.querySelector('.lesson-content');
      const actions = document.createElement('div'); actions.className = 'lesson-ai-actions';
      actions.innerHTML = '<button type="button" class="button button-secondary" data-lesson-ai="summary">Nhờ AI tóm tắt chủ đề</button><button type="button" class="button button-secondary" data-lesson-ai="selection">Giải thích đoạn đã chọn</button><p class="muted">Trợ lý tìm tài liệu theo chủ đề của bài học. Kiểm tra nội dung trước khi gửi.</p>';
      content.insertAdjacentElement('afterend',actions);
      let selectedText='';
      actions.querySelector('[data-lesson-ai="selection"]').addEventListener('pointerdown',()=>{const selection=window.getSelection();selectedText=selection&&content.contains(selection.anchorNode)&&content.contains(selection.focusNode)?selection.toString().trim().slice(0,600):'';});
      actions.addEventListener('click',async event=>{
        const choice=event.target.closest('[data-lesson-ai]');if(!choice)return;
        if(choice.dataset.lessonAi==='selection'&&!selectedText){showToast('Hãy bôi chọn một đoạn trong bài học trước.','error');return;}
        const question=choice.dataset.lessonAi==='selection'?`Giải thích đoạn kiến thức sau trong chủ đề này: ${selectedText}`:`Hãy tóm tắt kiến thức cần nhớ liên quan đến bài học "${lesson.title}" trong chủ đề này.`;
        state.ragTopicId=String(lesson.topicId);await navigate('rag');
        const topic=document.querySelector('#rag-topic'),input=document.querySelector('#rag-question');
        if(!topic||topic.value!==String(lesson.topicId)||!input){showToast('Không tìm thấy chủ đề của bài học.','error');return;}
        input.value=question.slice(0,1000);input.focus();showToast('Đã chuẩn bị câu hỏi. Bạn có thể chỉnh sửa trước khi gửi.');
      });
    }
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
  if (state.user.role === "teacher") document.querySelector("#edit-lesson-form").addEventListener("submit", async event => {
    event.preventDefault();
    try { const result=await api(`/courses/${state.selectedCourseId}/lessons/${lessonId}`, { method: "PATCH", body: JSON.stringify(Object.fromEntries(new FormData(event.currentTarget))) }); showToast(result.message); await openCourse(state.selectedCourseId); } catch (error) { showToast(error.message, "error"); }
  });
}

async function renderSavedLessons() {
  const { items } = await api('/progress/saved');
  elements.pageContent.innerHTML = `<section class="page-intro"><div><h2>Ghi chú và bài học yêu thích</h2><p>Những bài học bạn đã lưu, chỉ hiển thị trong tài khoản của bạn.</p></div></section><section class="progress-list">${items.map(item => `<article class="panel saved-lesson"><div class="panel-header"><div>${Number(item.isFavorite) ? '<span class="tag">Yêu thích</span>' : ''}<h3>${escapeHtml(item.lessonTitle)}</h3><p>${escapeHtml(item.courseTitle)}</p></div><button type="button" class="button button-secondary" data-review-lesson="${Number(item.lessonId)}" data-review-course="${Number(item.courseId)}">Mở bài học</button></div>${item.content ? `<p class="saved-note">${escapeHtml(item.content)}</p>` : '<p class="muted">Chưa có ghi chú.</p>'}</article>`).join('') || '<div class="panel empty-state">Chưa có ghi chú hoặc bài học yêu thích.</div>'}</section>`;
}

// Định dạng các dòng HTML trong tài liệu văn bản như ví dụ mã, luôn thoát HTML.
function renderDocumentContent(value) {
  const text = String(value ?? '').replace(/\r\n?/g, '\n');
  if (/^\s*```/m.test(text)) return renderLearningContent(text);
  const lines = text.split('\n'), output = [], prose = [];
  const flushProse = () => { if (prose.length) { output.push(renderLearningContent(prose.join('\n'))); prose.length = 0; } };
  const isMarkup = line => /^\s*<(?:!DOCTYPE\s+html|\/?[a-z][\w:-]*(?=[\s/>]))[^>]*>/i.test(line);
  for (let i = 0; i < lines.length;) {
    if (!isMarkup(lines[i])) { prose.push(lines[i++]); continue; }
    let j = i, count = 0, lastMarkup = i;
    while (j < lines.length && (isMarkup(lines[j]) || !lines[j].trim())) {
      if (isMarkup(lines[j])) { count++; lastMarkup = j; }
      j++;
    }
    if (count < 2) { prose.push(lines[i++]); continue; }
    flushProse();
    output.push(`<pre><code>${escapeHtml(lines.slice(i, lastMarkup + 1).join('\n'))}</code></pre>`);
    i = lastMarkup + 1;
  }
  flushProse();
  return output.join('');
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
  elements.pageContent.innerHTML = `<section class="panel document-reading"><button class="back-button" data-back-course-detail>← Quay lại khóa học</button><header class="document-reading-hero"><span>TÀI LIỆU HỌC TẬP</span><h2>${escapeHtml(data.title)}</h2><p>Đọc nội dung và các ví dụ trong tài liệu.</p></header><div class="lesson-content learning-markdown document-reading-content">${renderDocumentContent(data.content)}</div></section>`;
  const first = elements.pageContent.querySelector('.document-reading-content > p:first-child');
  if (first && !first.querySelector('br') && first.textContent.length <= 80 && /[A-Za-zÀ-ỹ]/.test(first.textContent) && first.textContent === first.textContent.toLocaleUpperCase('vi')) first.classList.add('document-lead-heading');
  addLessonCodeCopyButtons(elements.pageContent);
}

async function showCourseResults(courseId) {
  const { results, summary, topics } = await api(`/courses/${courseId}/results`);
  const average = summary.averagePercent == null ? "Chưa có" : `${Number(summary.averagePercent).toFixed(1)}%`;
  const topicRows = topics.map(t => `<div class="assessment-topic"><div><strong>${escapeHtml(t.topicTitle)}</strong><span>${Number(t.correctCount)}/${Number(t.answerCount)} lượt trả lời đúng</span></div><b>${Number(t.correctPercent).toFixed(1)}%</b></div>`).join("");
  const resultRows = results.map(r => `<div class="history-row"><div><strong>${escapeHtml(r.studentName)}</strong><span>${escapeHtml(r.email)} · ${escapeHtml(r.quizTitle)} · Lần ${Number(r.attemptNumber)}</span><button class="link-button" type="button" data-course-attempt="${Number(r.attemptId)}" data-course-id="${Number(courseId)}">Xem bài làm</button></div><b>${Number(r.score)}/${Number(r.maxScore)} điểm</b></div>`).join("");
  elements.pageContent.innerHTML = `<section class="page-intro"><div><button class="back-button" data-back-course-detail>← Quay lại khóa học</button><h2>Theo dõi kết quả học viên</h2><p>Tổng hợp các lượt kiểm tra đã chấm của khóa học.</p></div>${results.length ? '<button class="button button-secondary" type="button" id="export-course-results">Tải kết quả gần đây (.csv)</button>' : ''}</section><section class="assessment-summary"><article class="assessment-stat"><strong>${Number(summary.studentCount)}</strong><span>Học viên đã làm bài</span></article><article class="assessment-stat"><strong>${Number(summary.attemptCount)}</strong><span>Lượt kiểm tra đã chấm</span></article><article class="assessment-stat"><strong>${average}</strong><span>Điểm trung bình theo lượt</span></article></section><section class="detail-columns"><article class="panel"><h3>Kết quả theo chủ đề</h3><p class="muted">Tỷ lệ đúng tính trên các câu đã trả lời trong bài kiểm tra; không bao gồm luyện tập.</p>${topicRows || '<p class="muted">Chưa có câu trả lời để thống kê.</p>'}</article><article class="panel"><h3>Lượt làm bài gần đây</h3><p class="muted">Hiển thị và xuất tối đa 200 lượt gần nhất.</p>${resultRows || '<p class="muted">Chưa có kết quả.</p>'}</article></section>`;
  const reportPanel=document.createElement('section');reportPanel.className='panel';
  reportPanel.innerHTML='<h3>Xuất báo cáo học tập</h3><p class="muted">Khoảng ngày áp dụng cho bài kiểm tra và bài tập đã chấm. Tiến độ và mức nắm vững là dữ liệu hiện tại.</p><form id="report-form" class="form-stack"><label><span>Từ ngày</span><input type="date" name="from"></label><label><span>Đến ngày</span><input type="date" name="to"></label><p class="form-error" role="alert"></p><div><button type="button" class="button button-secondary" data-report-format="xlsx">Tải Excel (.xlsx)</button> <button type="button" class="button button-secondary" data-report-format="pdf">Tải PDF</button></div></form>';
  elements.pageContent.querySelector('.assessment-summary').insertAdjacentElement('beforebegin',reportPanel);
  reportPanel.querySelectorAll('[data-report-format]').forEach(button=>button.addEventListener('click',async()=>{const form=reportPanel.querySelector('form'),format=button.dataset.reportFormat,params=new URLSearchParams();if(form.elements.from.value)params.set('from',form.elements.from.value);if(form.elements.to.value)params.set('to',form.elements.to.value);button.disabled=true;try{const response=await requestApi(`/reports/course/${Number(courseId)}/${format}?${params}`);if(!response.ok){let message='Không xuất được báo cáo.';try{message=(await response.json()).error||message;}catch(_){}throw new Error(message);}const url=URL.createObjectURL(await response.blob()),link=document.createElement('a');link.href=url;link.download=`bao-cao-khoa-hoc-${Number(courseId)}.${format}`;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}catch(error){form.querySelector('[role=alert]').textContent=error.message;}finally{button.disabled=false;}}));
  document.querySelector('#export-course-results')?.addEventListener('click', () => {
    const cell = value => { let text = String(value ?? ''); if (/^[\s]*[=+@\-\t\r]/.test(text)) text = `'${text}`; return `"${text.replace(/"/g, '""')}"`; };
    const rows = [['Học viên', 'Email', 'Bài kiểm tra', 'Lần làm', 'Điểm', 'Điểm tối đa', 'Thời gian nộp'], ...results.map(item => [item.studentName, item.email, item.quizTitle, item.attemptNumber, item.score, item.maxScore, item.submittedAt || ''])];
    const blob = new Blob(['\ufeff', rows.map(row => row.map(cell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob); const link = document.createElement('a'); link.href = url; link.download = `ket-qua-khoa-hoc-${Number(courseId)}.csv`; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
}

function attemptExplanation(answer) {
  const text = String(answer.explanation || '').trim();
  const prefix = `Đáp án đúng: ${answer.correctAnswer || ''}.`;
  return text.startsWith(prefix) ? text.slice(prefix.length).trim() : text;
}

function attemptQuestion(answer, index, student, attemptId) {
  const correct = Number(answer.isCorrect) === 1;
  const explanation = attemptExplanation(answer);
  const aiAction = student && !correct ? `<button class="button button-secondary" type="button" data-ai-attempt="${Number(attemptId)}" data-ai-answer="${Number(answer.answerId)}" data-ai-topic="${Number(answer.topicId)}" data-ai-question="${escapeHtml(answer.questionText)}">Hỏi trợ lý giải thích</button>` : '';
  return `<article class="review-question attempt-question ${correct ? 'is-correct' : 'is-incorrect'}">
    <div class="attempt-question-top"><span class="attempt-number">Câu ${index + 1}</span><span class="tag">${escapeHtml(answer.topicTitle || 'Chủ đề')}</span><span class="attempt-status">${correct ? '✓ Đúng' : '✕ Chưa đúng'}</span></div>
    <h4>${escapeHtml(answer.questionText)}</h4>
    <div class="attempt-answers"><div><span>${student ? 'Bạn chọn' : 'Học viên chọn'}</span><strong>${escapeHtml(answer.selectedAnswer || 'Chưa trả lời')}</strong></div><div><span>Đáp án đúng</span><strong>${escapeHtml(answer.correctAnswer || 'Chưa có')}</strong></div></div>
    ${explanation ? `<div class="attempt-explanation"><strong>Giải thích</strong><p>${escapeHtml(explanation)}</p></div>` : ''}${aiAction}
  </article>`;
}

function attemptSummary(attempt, answers, student) {
  const correct = answers.filter(answer => Number(answer.isCorrect) === 1).length;
  const hasDetails = answers.length > 0;
  const name = student ? 'Kết quả của bạn' : (attempt.studentName || 'Học viên');
  const attemptLabel = Number(attempt.attemptNumber) > 0 ? ` · Lần ${Number(attempt.attemptNumber)}` : '';
  return `<div class="attempt-hero"><div><span class="attempt-eyebrow">KẾT QUẢ BÀI KIỂM TRA</span><h2>${escapeHtml(attempt.quizTitle)}</h2><p>${escapeHtml(name)}${attemptLabel}</p></div><div class="attempt-score"><strong>${Number(attempt.score)}/${Number(attempt.maxScore)}</strong><span>điểm</span></div></div>
    <div class="attempt-overview"><div><strong>${hasDetails ? answers.length : '—'}</strong><span>Câu hỏi</span></div><div><strong>${hasDetails ? correct : '—'}</strong><span>Trả lời đúng</span></div><div><strong>${hasDetails ? answers.length - correct : '—'}</strong><span>Chưa đúng</span></div></div>`;
}

async function showCourseAttempt(courseId, attemptId) {
  const { attempt, answers } = await api(`/courses/${courseId}/results/${attemptId}`);
  const rows = answers.map((answer, i) => attemptQuestion(answer, i, false, attemptId)).join('');
  elements.pageContent.innerHTML = `<section class="panel attempt-page"><button class="back-button" type="button" data-back-course-results="${Number(courseId)}">← Quay lại kết quả</button>${attemptSummary(attempt, answers, false)}<div class="attempt-section-heading"><h3>Chi tiết câu trả lời</h3><p>Xem lựa chọn và phần giải thích theo từng câu.</p></div>${rows || '<p class="muted">Không có câu trả lời.</p>'}</section>`;
}

async function renderProgress() {
  const [progressData, historyData, activityResult] = await Promise.all([api('/progress'), api('/progress/history'), api('/progress/study-activity').then(value => ({ value })).catch(error => ({ error }))]);
  if (state.currentView !== 'progress') return;
  const activity = activityResult.value;
  const week = activity?.days.slice(-7) || [];
  const todayAnswers = week.at(-1)?.answers || 0;
  const weekAnswers = week.reduce((sum, day) => sum + day.answers, 0);
  const monthAnswers = activity?.days.reduce((sum, day) => sum + day.answers, 0) || 0;
  const maxCount = Math.max(1, ...week.map(day => day.answers));
  const activityPanel = activity ? `<section class="panel study-activity"><div class="panel-header"><div><h3>Mục tiêu luyện tập hằng ngày</h3><p>Tính theo lượt luyện tập và câu trả lời trong bài kiểm tra đã chấm.</p></div></div><div class="study-goal-summary"><div><strong>${todayAnswers}${activity.dailyGoal ? ` / ${activity.dailyGoal}` : ''}</strong><span> lượt hôm nay${activity.dailyGoal && todayAnswers >= activity.dailyGoal ? ' · Đã đạt mục tiêu' : ''}</span></div><div><strong>${weekAnswers}</strong><span> lượt trong 7 ngày</span></div><div><strong>${monthAnswers}</strong><span> lượt trong 30 ngày</span></div></div><form id="study-goal-form" class="study-goal-form"><label for="daily-question-goal">Mục tiêu mỗi ngày (1–100 lượt)</label><input id="daily-question-goal" name="dailyGoal" type="number" min="1" max="100" step="1" value="${activity.dailyGoal ?? ''}" placeholder="Ví dụ: 5" required><button class="button button-secondary" type="submit">Lưu mục tiêu</button><span class="form-error" role="status"></span></form><h4>Hoạt động 7 ngày gần nhất</h4><div class="study-activity-chart" aria-label="Số lượt trả lời trong 7 ngày gần nhất">${week.map(day => `<div class="study-activity-day"><strong>${day.answers}</strong><span class="study-activity-bar" style="height:${Math.max(2, Math.round(day.answers / maxCount * 100))}px"></span><small>${escapeHtml(day.date.slice(8,10) + '/' + day.date.slice(5,7))}</small></div>`).join('')}</div><p class="muted">Theo giờ Việt Nam. Mỗi lần trả lời được tính một lượt; chỉ gồm các khóa học đang tham gia. Đây không phải thời gian học.</p></section>` : `<section class="panel"><h3>Mục tiêu học tập</h3><p class="muted">${escapeHtml(activityResult.error?.message || 'Không tải được hoạt động học tập.')}</p></section>`;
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
    ${activityPanel}<section class="progress-list">${progress.length ? progress.map(item => `
      <article class="progress-card"><div class="progress-card-head"><div><h3>${escapeHtml(item.title)}</h3><p>${item.completedLessons}/${item.totalLessons} bài đã hoàn thành</p></div><strong>${Number(item.progressPercent)}%</strong></div><div class="progress-track progress-large"><div class="progress-fill" style="width:${Number(item.progressPercent)}%"></div></div></article>`).join("") : '<div class="panel empty-state">Chưa có dữ liệu tiến độ.</div>'}</section><section class="panel progress-history"><h3>Kết quả kiểm tra gần đây</h3><p class="muted">Tối đa 20 lượt đã chấm, sắp xếp từ cũ đến mới. Điểm biểu diễn theo tỷ lệ phần trăm, không phải điểm nắm vững.</p>${chart}${points.length ? `<div class="history-list">${points.map(p => `<div class="history-row"><div><strong>${escapeHtml(p.quizTitle)}</strong><span>${escapeHtml(p.courseTitle)} · ${escapeHtml(date(p.submittedAt))}</span><button type="button" class="link-button" data-attempt-detail="${Number(p.attemptId)}">Xem bài làm</button></div><strong>${p.value.toFixed(1)}%</strong></div>`).join('')}</div>` : '<p class="muted">Chưa có bài kiểm tra đã chấm.</p>'}</section>`;
  renderWorkspaceTabs();
  const goalForm = document.querySelector('#study-goal-form');
  if (goalForm) goalForm.addEventListener('submit', async event => {
    event.preventDefault(); const button = goalForm.querySelector('button'); const status = goalForm.querySelector('[role=status]');
    button.disabled = true; status.textContent = '';
    try { const result = await api('/progress/study-goal', { method:'PUT', body:JSON.stringify({dailyGoal:Number(goalForm.elements.dailyGoal.value)}) }); showToast(result.message); if (state.currentView === 'progress') await renderProgress(); }
    catch (error) { status.textContent = error.message; }
    finally { button.disabled = false; }
  });
}

