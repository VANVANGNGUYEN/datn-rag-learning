async function renderRag() {
  const courses = await loadCourses();
  let conversations = [];
  try { conversations = (await api('/chat/conversations')).conversations; state.ragCanSave = true; }
  catch (_error) { state.ragCanSave = false; }
  const topicGroups = await Promise.all(courses.map(async course => ({
    course,
    topics: (await api(`/courses/${course.courseId}/topics`)).topics
  })));
  const options = topicGroups.flatMap(group => group.topics.map(topic =>
    `<option value="${topic.topicId}">${escapeHtml(group.course.courseCode)} — ${escapeHtml(topic.title)}</option>`
  )).join("");

  elements.pageContent.innerHTML = `
    <section class="page-intro"><div><h2>Trợ lý ôn tập</h2><p>Hỏi theo chủ đề và xem nguồn tham khảo. Câu hỏi cùng các đoạn học liệu liên quan được gửi tới Gemini để tạo câu trả lời.</p></div><button class="button button-secondary" type="button" id="rag-clear">Cuộc trò chuyện mới</button></section>
    <section class="chat-layout">
      <article class="panel chat-panel">
        <div id="chat-result" class="chat-welcome"><div class="chat-orb">RAG</div><h3>Bạn đang cần hiểu phần nào?</h3><p>Chọn chủ đề rồi đặt câu hỏi ngắn và rõ.</p><div class="suggestions"><button data-suggestion="Hãy giải thích các khái niệm chính trong chủ đề này.">Giải thích khái niệm</button><button data-suggestion="Hãy nêu một ví dụ dễ hiểu về chủ đề này.">Cho ví dụ</button><button data-suggestion="Hãy tóm tắt kiến thức cần nhớ của chủ đề này.">Tóm tắt nội dung</button></div></div>
        <form id="rag-form" class="chat-form"><input id="rag-question" maxlength="1000" placeholder="Nhập câu hỏi về chủ đề đã chọn..." required><button class="button button-primary" type="submit">Gửi câu hỏi →</button></form>
      </article>
      <aside class="panel"><div class="panel-header"><div><h3>Phạm vi nguồn</h3><p>Chọn chủ đề thuộc khóa học của bạn</p></div></div><label class="field"><span>Chủ đề</span><select id="rag-topic"><option value="">Chọn chủ đề</option>${options}</select></label><label class="field"><span>Cách giải thích</span><select id="rag-style"><option value="auto">Phù hợp với kết quả học tập</option><option value="simple">Đơn giản, từng bước</option><option value="detailed">Chi tiết</option><option value="advanced">Nâng cao</option><option value="example">Cho ví dụ</option><option value="exercise">Gợi ý bài tập</option><option value="code">Giải thích lỗi code</option></select></label><div id="rag-sources" class="source-list"><div class="empty-state">Nguồn tham chiếu sẽ xuất hiện tại đây.</div></div><div class="chat-conversations"><h3>Lịch sử trò chuyện</h3>${state.ragCanSave ? (conversations.map(c => `<div class="conversation-row ${Number(state.ragConversationId) === Number(c.conversationId) ? 'is-current' : ''}"><button type="button" class="conversation-open" data-chat-open="${Number(c.conversationId)}">${escapeHtml(c.title)}</button><button type="button" class="link-button" data-chat-rename="${Number(c.conversationId)}" data-title="${escapeHtml(c.title)}">Đổi tên</button><button type="button" class="link-button" data-chat-delete="${Number(c.conversationId)}">Xóa</button></div>`).join('') || '<p class="muted">Chưa có cuộc trò chuyện nào.</p>') : '<p class="muted">Chưa thể lưu lịch sử. Hãy kiểm tra bảng lịch sử trong MySQL.</p>'}</div></aside>
    </section>`;

  renderWorkspaceTabs();
  document.querySelector("#rag-form").addEventListener("submit", handleRagQuestion);
  document.querySelector("#rag-clear").addEventListener("click", async () => {
    if (state.ragPending) { showToast("Vui lòng đợi câu trả lời hiện tại.", "error"); return; }
    state.ragHistory = [];
    state.ragConversationId = null;
    await renderRag();
  });
  const topicSelect = document.querySelector("#rag-topic");
  topicSelect.value = state.ragTopicId;
  topicSelect.addEventListener("change", () => { state.ragTopicId = topicSelect.value; });
  document.querySelector('#rag-form button[type="submit"]').disabled = state.ragPending;
  if (state.ragHistory.length) renderRagHistory();
}

function renderRagHistory() {
  const resultContainer = document.querySelector("#chat-result");
  const sourcesContainer = document.querySelector("#rag-sources");
  if (!resultContainer || !sourcesContainer) return;
  resultContainer.className = "chat-result";
  resultContainer.setAttribute("aria-live", "polite");
  resultContainer.innerHTML = state.ragHistory.map(turn => {
    const sources = (turn.sources || []).map(source => `<li><strong>${escapeHtml(source.heading || "Tài liệu")}</strong> — ${escapeHtml(source.source)}</li>`).join("");
    const actions = turn.pending || !turn.answer ? '' : `<div class="chat-turn-actions"><button class="link-button" type="button" data-copy-turn="${state.ragHistory.indexOf(turn)}">Sao chép</button>${turn.topicId && !turn.question.startsWith('Giải thích câu trả lời sai:') ? `<button class="link-button" type="button" data-retry-turn="${state.ragHistory.indexOf(turn)}">Tạo lại</button>` : ''}${turn.turnId ? `<button class="link-button ${turn.feedback === 'helpful' ? 'is-selected' : ''}" type="button" data-chat-feedback="helpful" data-turn-id="${turn.turnId}">Hữu ích</button><button class="link-button ${turn.feedback === 'unhelpful' ? 'is-selected' : ''}" type="button" data-chat-feedback="unhelpful" data-turn-id="${turn.turnId}">Chưa hữu ích</button>` : ''}</div>`;
    return `<div class="message message-user"><span class="chat-topic">${escapeHtml(turn.topicTitle)}</span>${escapeHtml(turn.question)}</div><div class="message message-assistant"><div class="learning-markdown">${renderLearningContent(turn.answer)}</div>${sources ? `<details class="chat-turn-sources"><summary>Nguồn tham khảo (${turn.sources.length})</summary><ul>${sources}</ul></details>` : ""}${actions}</div>`;
  }).join("");
  const last = state.ragHistory[state.ragHistory.length - 1];
  sourcesContainer.innerHTML = last.sources?.length ? last.sources.map((source, index) => `<div class="source-card"><strong>${index + 1}. ${escapeHtml(source.heading || "Tài liệu")}</strong><span>${escapeHtml(source.source)}</span></div>`).join("") : '<div class="empty-state">Không có nguồn tham khảo cho câu hỏi gần nhất.</div>';
  resultContainer.scrollTop = resultContainer.scrollHeight;
}

async function sendRagTurn({ topicId, topicTitle, question, endpoint, payload }) {
  if (state.ragPending) return;
  const userId = state.user.userId;
  const turn = { question, topicId: String(topicId), topicTitle, answer: "Đang tìm trong học liệu...", sources: [], pending: true };
  state.ragTopicId = String(topicId);
  state.ragPending = true;
  state.ragHistory.push(turn);
  if (state.ragHistory.length > 50) state.ragHistory.shift();
  const button = document.querySelector('#rag-form button[type="submit"]');
  if (button) button.disabled = true;
  renderRagHistory();
  try {
    const result = await api(endpoint, { method: "POST", body: JSON.stringify(payload) });
    if (state.user?.userId !== userId) return;
    turn.answer = result.answer;
    turn.sources = Array.isArray(result.sources) ? result.sources : [];
    turn.mode = result.mode;
    turn.turnId = result.turnId || null;
  } catch (error) {
    if (state.user?.userId === userId) turn.answer = `Không thể trả lời: ${error.message}`;
  } finally {
    turn.pending = false;
    if (state.user?.userId === userId) { state.ragPending = false; renderRagHistory(); }
    const currentButton = document.querySelector('#rag-form button[type="submit"]');
    if (currentButton && state.user?.userId === userId) currentButton.disabled = false;
  }
}

async function handleRagQuestion(event) {
  event.preventDefault();
  if (state.ragPending) return;
  const input = event.currentTarget.querySelector("#rag-question");
  const topic = document.querySelector("#rag-topic");
  const topicId = topic.value;
  if (!topicId) { showToast("Vui lòng chọn chủ đề.", "error"); return; }
  const question = input.value.trim();
  if (!question) return;
  const priorQuestions = state.ragHistory.filter(turn => turn.topicId === String(topicId) && turn.mode && turn.mode !== "no-context").slice(-2).map(turn => turn.question);
  const topicTitle = topic.selectedOptions[0].textContent;
  const style = document.querySelector("#rag-style").value;
  if (state.ragCanSave && !state.ragConversationId) {
    const button = event.currentTarget.querySelector('button[type="submit"]');
    const userId = state.user.userId;
    button.disabled = true;
    try {
      const conversation = await api('/chat/conversations', { method: 'POST', body: '{}' });
      if (state.user?.userId !== userId) return;
      state.ragConversationId = conversation.conversationId;
    } catch (error) { showToast(`Không lưu được cuộc trò chuyện: ${error.message}`, 'error'); return; }
    finally { button.disabled = false; }
  }
  input.value = "";
  const endpoint = state.ragCanSave ? `/chat/conversations/${state.ragConversationId}/turns` : '/rag/ask';
  await sendRagTurn({ topicId, topicTitle, question, endpoint, payload: { question, topicId, priorQuestions, style } });
  if (state.currentView === 'rag' && state.ragCanSave) await renderRag();
}

document.addEventListener('click', async event => {
  const open = event.target.closest('[data-chat-open]');
  const rename = event.target.closest('[data-chat-rename]');
  const remove = event.target.closest('[data-chat-delete]');
  const feedback = event.target.closest('[data-chat-feedback]');
  const copy = event.target.closest('[data-copy-turn]');
  const retry = event.target.closest('[data-retry-turn]');
  if (!open && !rename && !remove && !feedback && !copy && !retry) return;
  if (state.ragPending) { showToast('Vui lòng đợi câu trả lời hiện tại.', 'error'); return; }
  try {
    if (open) {
      const data = await api(`/chat/conversations/${open.dataset.chatOpen}`);
      state.ragConversationId = data.conversation.conversationId;
      state.ragHistory = data.turns.map(turn => ({ ...turn, topicId: String(turn.topicId || ''), sources: Array.isArray(turn.sources) ? turn.sources : [] }));
      if (state.ragHistory.length && state.ragHistory.at(-1).topicId) state.ragTopicId = state.ragHistory.at(-1).topicId;
      await renderRag();
    }
    if (rename) {
      const title = window.prompt('Tên cuộc trò chuyện:', rename.dataset.title);
      if (title === null) return;
      await api(`/chat/conversations/${rename.dataset.chatRename}`, { method: 'PATCH', body: JSON.stringify({ title }) });
      await renderRag();
    }
    if (remove) {
      if (!window.confirm('Xóa cuộc trò chuyện và toàn bộ câu trả lời trong đó?')) return;
      await api(`/chat/conversations/${remove.dataset.chatDelete}`, { method: 'DELETE' });
      if (Number(state.ragConversationId) === Number(remove.dataset.chatDelete)) { state.ragConversationId = null; state.ragHistory = []; }
      await renderRag();
    }
    if (feedback) {
      await api(`/chat/turns/${feedback.dataset.turnId}/feedback`, { method: 'PATCH', body: JSON.stringify({ feedback: feedback.dataset.chatFeedback }) });
      const turn = state.ragHistory.find(item => Number(item.turnId) === Number(feedback.dataset.turnId));
      if (turn) turn.feedback = feedback.dataset.chatFeedback;
      renderRagHistory(); showToast('Đã lưu phản hồi.');
    }
    if (copy) { await navigator.clipboard.writeText(state.ragHistory[Number(copy.dataset.copyTurn)].answer); showToast('Đã sao chép câu trả lời.'); }
    if (retry) {
      const turn = state.ragHistory[Number(retry.dataset.retryTurn)];
      const topic = document.querySelector('#rag-topic');
      if (!turn || !topic || !Array.from(topic.options).some(option => option.value === String(turn.topicId))) { showToast('Chủ đề không còn khả dụng.', 'error'); return; }
      topic.value = String(turn.topicId); state.ragTopicId = topic.value;
      const endpoint = state.ragCanSave && state.ragConversationId ? `/chat/conversations/${state.ragConversationId}/turns` : '/rag/ask';
      await sendRagTurn({ topicId:turn.topicId, topicTitle:topic.selectedOptions[0].textContent, question:turn.question, endpoint,
        payload:{ question:turn.question, topicId:turn.topicId, style:document.querySelector('#rag-style').value } });
      if (state.currentView === 'rag' && state.ragCanSave) await renderRag();
    }
  } catch (error) { showToast(error.message, 'error'); }
});

async function explainAttemptInChat(attemptId, answerId, topicId, questionText) {
  if (state.ragPending) { showToast("Vui lòng đợi câu trả lời hiện tại.", "error"); return; }
  state.ragTopicId = String(topicId);
  await navigate("rag");
  const topic = document.querySelector("#rag-topic");
  if (!topic || topic.value !== String(topicId)) { showToast("Không tìm thấy chủ đề hoặc bạn chưa tham gia khóa học.", "error"); return; }
  if (state.ragCanSave && !state.ragConversationId) {
    state.ragConversationId = (await api('/chat/conversations', { method: 'POST', body: '{}' })).conversationId;
  }
  await sendRagTurn({ topicId, topicTitle: topic.selectedOptions[0].textContent,
    question: `Giải thích câu trả lời sai: ${questionText}`,
    endpoint: state.ragCanSave ? `/chat/conversations/${state.ragConversationId}/turns` : `/quizzes/history/${attemptId}/answers/${answerId}/explain`,
    payload: state.ragCanSave ? { attemptId: Number(attemptId), answerId: Number(answerId) } : {} });
  if (state.currentView === 'rag' && state.ragCanSave) await renderRag();
}

