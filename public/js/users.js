async function renderProfile() {
  const { user } = await api('/auth/me');
  elements.pageContent.innerHTML = `<section class="page-intro"><div><h2>Hồ sơ cá nhân</h2><p>Cập nhật thông tin và quản lý mật khẩu tài khoản.</p></div></section><section class="management-grid"><article class="panel"><h3>Thông tin tài khoản</h3><form id="profile-form" class="form-stack"><label class="field"><span>Họ và tên</span><input name="fullName" minlength="2" maxlength="120" value="${escapeHtml(user.fullName)}" required autocomplete="name"></label><label class="field"><span>Email đăng nhập</span><input value="${escapeHtml(user.email)}" readonly></label><p class="muted">Vai trò: ${escapeHtml(roleLabels[user.role])}</p><button class="button button-primary" type="submit">Lưu họ tên</button></form></article><article class="panel"><h3>Đổi mật khẩu</h3><p class="muted">Sau khi đổi thành công, bạn cần đăng nhập lại trên các thiết bị.</p><form id="change-password-form" class="form-stack"><label class="field"><span>Mật khẩu hiện tại</span><input name="currentPassword" type="password" autocomplete="current-password" required></label><label class="field"><span>Mật khẩu mới</span><input name="newPassword" type="password" minlength="8" autocomplete="new-password" required></label><label class="field"><span>Nhập lại mật khẩu mới</span><input name="confirmPassword" type="password" minlength="8" autocomplete="new-password" required></label><p class="form-error" id="password-change-error" role="alert"></p><button class="button button-primary" type="submit">Đổi mật khẩu</button></form></article></section>`;
  const profile = document.querySelector('#profile-form');
  profile.addEventListener('submit', async event => {
    event.preventDefault(); const button = profile.querySelector('button'); button.disabled = true;
    try {
      const result = await api('/auth/profile', { method:'PATCH', body:JSON.stringify({ fullName:profile.elements.fullName.value }) });
      state.user = result.user; state.accessToken = result.accessToken;
      elements.userName.textContent = state.user.fullName; elements.userAvatar.textContent = initials(state.user.fullName);
      showToast(result.message);
    } catch (error) { showToast(error.message, 'error'); }
    finally { if (button.isConnected) button.disabled = false; }
  });
  const passwordForm = document.querySelector('#change-password-form');
  passwordForm.addEventListener('submit', async event => {
    event.preventDefault(); const errorLabel = document.querySelector('#password-change-error'); errorLabel.textContent = '';
    if (passwordForm.elements.newPassword.value !== passwordForm.elements.confirmPassword.value) { errorLabel.textContent = 'Mật khẩu nhập lại chưa khớp.'; return; }
    const button = passwordForm.querySelector('button'); button.disabled = true;
    try {
      const result = await api('/auth/change-password', { method:'POST', body:JSON.stringify({ currentPassword:passwordForm.elements.currentPassword.value, newPassword:passwordForm.elements.newPassword.value }) });
      state.courses = []; showLogin(); elements.loginError.textContent = result.message;
    } catch (error) { errorLabel.textContent = error.message; }
    finally { if (button.isConnected) button.disabled = false; }
  });
}

async function renderUsers() {
  const users = (await api("/admin/users")).users;
  const activeUsers = users.filter(user => user.status === "active").length;
  elements.pageContent.innerHTML = `
    <section class="page-intro">
      <div><h2>Quản lý tài khoản</h2><p>Quản trị viên xem vai trò và thay đổi trạng thái hoạt động của tài khoản.</p></div>
      <span class="tag">${activeUsers}/${users.length} đang hoạt động</span>
    </section>
    <section class="panel">
      <div class="account-list">
        ${users.map(user => {
          const isCurrentUser = Number(user.userId) === Number(state.user.userId);
          return `
            <article class="account-row">
              <span class="avatar account-avatar">${initials(user.fullName)}</span>
              <div class="account-main"><strong>${escapeHtml(user.fullName)}</strong><span>${escapeHtml(user.email)}</span></div>
              <label class="account-status"><span>Vai trò</span><select data-user-role="${user.userId}" ${isCurrentUser ? "disabled" : ""}>${Object.entries(roleLabels).map(([role, label]) => `<option value="${role}" ${user.role === role ? "selected" : ""}>${label}</option>`).join("")}</select></label>
              <label class="account-status"><span>Trạng thái</span><select data-user-status="${user.userId}" ${isCurrentUser ? "disabled" : ""}>
                <option value="active" ${user.status === "active" ? "selected" : ""}>Hoạt động</option>
                <option value="locked" ${user.status === "locked" ? "selected" : ""}>Đã khóa</option>
                <option value="inactive" ${user.status === "inactive" ? "selected" : ""}>Ngừng hoạt động</option>
              </select></label>
            </article>`;
        }).join("")}
      </div>
    </section>`;

  document.querySelectorAll("[data-user-status]").forEach(select => {
    select.addEventListener("change", async event => {
      event.currentTarget.disabled = true;
      try {
        await api(`/admin/users/${event.currentTarget.dataset.userStatus}/status`, {
          method: "PATCH",
          body: JSON.stringify({ status: event.currentTarget.value })
        });
        showToast("Đã cập nhật trạng thái tài khoản.");
      } catch (error) {
        showToast(error.message, "error");
        await renderUsers();
      } finally {
        if (document.body.contains(event.currentTarget)) event.currentTarget.disabled = false;
      }
    });
  });
  document.querySelectorAll("[data-user-role]").forEach(select => select.addEventListener("change", async event => {
    try { await api(`/admin/users/${event.currentTarget.dataset.userRole}/role`, { method: "PATCH", body: JSON.stringify({ role: event.currentTarget.value }) }); showToast("Đã cập nhật vai trò."); }
    catch (error) { showToast(error.message, "error"); await renderUsers(); }
  }));
}

