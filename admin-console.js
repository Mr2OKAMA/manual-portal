// アドミン専用ページ: 管理者(admin)のみ。一括登録は bulk.js、アカウント管理はこのファイル。
const gate = {
  panel: document.querySelector("#gate-panel"),
  message: document.querySelector("#gate-message"),
  console: document.querySelector("#console"),
  logout: document.querySelector("#logout-button")
};
const acc = {
  form: document.querySelector("#account-form"),
  message: document.querySelector("#account-message"),
  list: document.querySelector("#account-list")
};
let currentUserId = null;

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

function setMessage(el, text, isError) {
  el.textContent = text;
  el.dataset.state = isError ? "error" : "success";
}

const formatDate = (value) => (value ? new Date(value).toLocaleString("ja-JP") : "-");

async function loadAccounts() {
  const { users } = await ManualDB.manageUsers({ action: "list" });
  acc.list.innerHTML = users.map((u) => {
    const self = u.id === currentUserId;
    const options = ["admin", "editor"].map((r) => `<option value="${r}" ${u.role === r ? "selected" : ""}>${r}</option>`).join("");
    const roleCell = u.role ? "" : '<option value="" selected disabled>未設定</option>';
    return `<tr>
      <td>${escapeHtml(u.email)}${self ? " <small>(あなた)</small>" : ""}</td>
      <td><select data-role-id="${escapeHtml(u.id)}" aria-label="${escapeHtml(u.email)} の権限" ${self ? "disabled" : ""}>${roleCell}${options}</select></td>
      <td>${formatDate(u.created_at)}</td>
      <td>${formatDate(u.last_sign_in_at)}</td>
      <td class="row-actions">
        <button type="button" class="secondary-button" data-reset-id="${escapeHtml(u.id)}" data-email="${escapeHtml(u.email)}">パスワード再設定</button>
        <button type="button" class="delete-button" data-delete-id="${escapeHtml(u.id)}" data-email="${escapeHtml(u.email)}" ${self ? "disabled" : ""}>削除</button>
      </td></tr>`;
  }).join("");
}

async function run(action, payload, okText) {
  try {
    await ManualDB.manageUsers({ action, ...payload });
    setMessage(acc.message, okText, false);
    await loadAccounts();
  } catch (error) {
    setMessage(acc.message, `失敗しました: ${error.message}`, true);
    await loadAccounts().catch(() => {});
  }
}

acc.form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(acc.form));
  if (!data.email.trim() || !data.password) {
    setMessage(acc.message, "メールアドレスとパスワードを入力してください。", true);
    return;
  }
  await run("create", { email: data.email.trim(), password: data.password, role: data.role }, `${data.email.trim()} を作成しました。`);
  if (acc.message.dataset.state === "success") acc.form.reset();
});

acc.list.addEventListener("change", (event) => {
  const id = event.target.dataset.roleId;
  if (id) run("setRole", { id, role: event.target.value }, "権限を変更しました。次回ログイン時から反映されます。");
});

acc.list.addEventListener("click", (event) => {
  const { resetId, deleteId, email } = event.target.dataset;
  if (resetId) {
    const password = prompt(`${email} の新しいパスワード(8文字以上)`);
    if (password) run("resetPassword", { id: resetId, password }, `${email} のパスワードを再設定しました。`);
  } else if (deleteId && confirm(`${email} を削除しますか?`)) {
    run("delete", { id: deleteId }, `${email} を削除しました。`);
  }
});

gate.logout.addEventListener("click", async () => {
  await ManualDB.signOut();
  location.reload();
});

async function initialize() {
  if (!ManualDB.configured) {
    setMessage(gate.message, "Supabase が未設定です。", true);
    return;
  }
  const session = await ManualDB.getSession();
  if (!session) {
    setMessage(gate.message, "ログインしていません。管理画面でログインしてから開いてください。", true);
    return;
  }
  gate.logout.hidden = false;
  if (ManualDB.getRole(session) !== "admin") {
    setMessage(gate.message, "このページは管理者(admin)専用です。", true);
    return;
  }
  currentUserId = session.user.id;
  gate.panel.hidden = true;
  gate.console.hidden = false;
  await loadAccounts().catch((error) => setMessage(acc.message, `アカウント一覧を取得できません: ${error.message}(Edge Function のデプロイを確認してください)`, true));
}

initialize().catch((error) => setMessage(gate.message, error.message, true));
