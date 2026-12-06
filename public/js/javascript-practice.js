async function renderJavascriptPractice() {
  const [{ exercises }, { attempts }] = await Promise.all([api('/javascript-practice/exercises'), api('/javascript-practice/history')]);
  if (state.currentView !== 'javascript-practice') return;
  elements.pageContent.innerHTML = `<section class="page-intro"><div><h2>Thực hành JavaScript</h2><p>Chọn bài tập, viết hàm và chạy các trường hợp kiểm tra.</p></div></section>
    <section class="detail-columns"><article class="panel"><h3>Bài tập</h3>
      <label class="field"><span>Chọn bài</span><select id="js-exercise">${exercises.map(item => `<option value="${escapeHtml(item.id)}">${escapeHtml(item.title)}</option>`).join('')}</select></label>
      <p id="js-description"></p><label class="field"><span>Mã JavaScript</span><textarea id="js-code" rows="14" maxlength="8000" spellcheck="false" style="font-family:monospace"></textarea></label>
      <button type="button" class="button button-primary" id="js-run">Chạy và kiểm tra</button> <button type="button" class="button button-secondary" id="js-hint">Nhờ AI gợi ý</button><p class="muted">Khi nhờ AI, mã bạn viết và đề bài sẽ được gửi đến Gemini.</p><div id="js-result" aria-live="polite"></div><div id="js-hint-result" aria-live="polite"></div></article>
      <article class="panel"><h3>Lịch sử gần đây</h3><p class="muted">Chọn một lượt để mở lại bài làm của bạn.</p><div id="js-history"></div></article></section>`;
  const select = document.querySelector('#js-exercise'), code = document.querySelector('#js-code'), description = document.querySelector('#js-description');
  const showExercise = () => { const exercise = exercises.find(item => item.id === select.value); description.textContent = exercise.description; code.value = exercise.starter; };
  const showHistory = () => {
    const history = document.querySelector('#js-history');
    history.innerHTML = attempts.length ? attempts.map(item => `<button type="button" class="button button-secondary" data-practice-attempt="${Number(item.attemptId)}">${escapeHtml(exercises.find(ex => ex.id === item.exerciseId)?.title || 'Bài tập')} · ${Number(item.passed)}/${Number(item.total)} · ${escapeHtml(new Date(item.createdAt).toLocaleString('vi-VN'))}</button>`).join(' ') : '<p class="muted">Bạn chưa có lượt thực hành.</p>';
    history.querySelectorAll('[data-practice-attempt]').forEach(button => button.addEventListener('click', () => {
      const attempt = attempts.find(item => Number(item.attemptId) === Number(button.dataset.practiceAttempt));
      if (!attempt || !exercises.some(item => item.id === attempt.exerciseId)) return;
      select.value = attempt.exerciseId; showExercise(); code.value = attempt.code;
    }));
  };
  select.addEventListener('change', showExercise);
  document.querySelector('#js-hint').addEventListener('click', async event => {
    const button = event.currentTarget, target = document.querySelector('#js-hint-result');
    button.disabled = true; target.textContent = 'Đang lấy gợi ý từ Gemini...';
    try {
      const data = await api('/javascript-practice/hint', { method:'POST', body:JSON.stringify({ exerciseId:select.value, code:code.value }) });
      target.innerHTML = `<h4>Gợi ý của AI</h4><p class="muted">Hãy đối chiếu gợi ý với kết quả kiểm tra của chương trình.</p>${renderLearningContent(data.answer)}`;
    } catch (error) { target.textContent = error.message; } finally { button.disabled = false; }
  });
  document.querySelector('#js-run').addEventListener('click', async event => {
    const button = event.currentTarget, result = document.querySelector('#js-result');
    button.disabled = true; result.textContent = 'Đang chạy bài thực hành...';
    try {
      const data = await api('/javascript-practice/run', { method: 'POST', body: JSON.stringify({ exerciseId: select.value, code: code.value }) });
      result.innerHTML = `<p><strong>Kết quả: ${Number(data.passed)}/${Number(data.total)} trường hợp đạt.</strong></p>${data.error ? `<p>${escapeHtml(data.error)}</p>` : ''}${data.logs.length ? `<pre>${escapeHtml(data.logs.join('\n'))}</pre>` : ''}`;
      const latest = await api('/javascript-practice/history'); attempts.splice(0, attempts.length, ...latest.attempts); showHistory();
    } catch (error) { result.textContent = error.message; }
    finally { button.disabled = false; }
  });
  showExercise(); showHistory();
}
