let categories = [];
let documents = [];
let adminQuery = "";
let editingNo = null;

const els = {
  authPanel: document.querySelector("#auth-panel"),
  loginForm: document.querySelector("#login-form"),
  loginMessage: document.querySelector("#login-message"),
  logout: document.querySelector("#logout-button"),
  grid: document.querySelector("#admin-grid"),
  form: document.querySelector("#manual-form"),
  message: document.querySelector("#form-message"),
  category: document.querySelector("#admin-category"),
  team: document.querySelector("#admin-team"),
  status: document.querySelector("#admin-status"),
  search: document.querySelector("#admin-search"),
  list: document.querySelector("#admin-list"),
  count: document.querySelector("#admin-result-count"),
  empty: document.querySelector("#admin-empty"),
  submitLabel: document.querySelector("#submit-label"),
  hint: document.querySelector("#form-hint"),
  heading: document.querySelector("#add-heading"),
  cancel: document.querySelector("#cancel-edit")
};

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

function linkCell(url) {
  return /^https?:\/\//i.test(url || "") ? `<a class="open-link" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">開く ↗</a>` : "-";
}

function setMessage(el, text, isError) {
  el.textContent = text;
  el.dataset.state = isError ? "error" : "success";
}

function renderList() {
  const query = adminQuery.toLocaleLowerCase("ja-JP").replace(/\s/g, "");
  const items = documents.filter((d) => !query || `${d.no}${d.title}`.toLocaleLowerCase("ja-JP").replace(/\s/g, "").includes(query));
  els.count.textContent = `${items.length}件`;
  els.empty.hidden = items.length !== 0;
  els.list.innerHTML = items.map((d) => `
    <tr class="${d.no === editingNo ? "is-editing-row" : ""}">
      <td><span class="document-number">${escapeHtml(d.no)}</span></td>
      <td><span class="status-tag status-tag--${d.status === "廃棄" ? "retired" : "active"}">${escapeHtml(d.status)}</span></td>
      <td>${escapeHtml(d.team)}</td>
      <td>${escapeHtml(d.categoryName)}</td>
      <td class="title-cell">${escapeHtml(d.title)}</td>
      <td><input type="date" value="${escapeHtml(d.date)}" data-date-no="${escapeHtml(d.no)}" aria-label="${escapeHtml(d.no)} の改訂日"></td>
      <td>${linkCell(d.url)}</td>
      <td>${linkCell(d.riskAssessmentUrl)}</td>
      <td class="row-actions"><button type="button" class="secondary-button" data-edit-no="${escapeHtml(d.no)}">編集</button> <button type="button" class="delete-button" data-delete-no="${escapeHtml(d.no)}">削除</button></td>
    </tr>`).join("");
}

async function reload() {
  const data = await ManualDB.fetchAll();
  categories = data.categories;
  documents = data.documents;
  els.category.innerHTML = categories.map((c) => `<option value="${escapeHtml(c.code)}">${escapeHtml(c.code)} ${escapeHtml(c.name)}</option>`).join("");
  els.status.innerHTML = ManualDB.STATUSES.map((s) => `<option value="${escapeHtml(s)}">${escapeHtml(s)}</option>`).join("");
  els.team.innerHTML = data.teams.map((t) => `<option value="${escapeHtml(t.name)}">${escapeHtml(t.name)}</option>`).join("");
  renderList();
}

function showAdmin(loggedIn, role) {
  const allowed = loggedIn && ManualDB.canEdit(role);
  els.authPanel.hidden = loggedIn;
  els.grid.hidden = !allowed;
  els.logout.hidden = !loggedIn;
  document.querySelector("#console-link").hidden = !(allowed && role === "admin");
  document.querySelector("#no-role")?.remove();
  if (loggedIn && !allowed) {
    els.grid.insertAdjacentHTML("beforebegin", '<p class="form-message" data-state="error" id="no-role">このアカウントには編集権限がありません。管理者に権限付与を依頼してください。</p>');
  }
}

els.loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const data = new FormData(els.loginForm);
  try {
    await ManualDB.signIn(String(data.get("email")).trim(), String(data.get("password")));
    els.loginForm.reset();
    setMessage(els.loginMessage, "", false);
    const session = await ManualDB.getSession();
    showAdmin(true, ManualDB.getRole(session));
    if (ManualDB.canEdit(ManualDB.getRole(session))) await reload();
  } catch (error) {
    setMessage(els.loginMessage, `ログインに失敗しました: ${error.message}`, true);
  }
});

els.logout.addEventListener("click", async () => {
  await ManualDB.signOut();
  showAdmin(false);
});

function enterEditMode(doc) {
  editingNo = doc.no;
  els.form.elements.no.value = doc.no;
  els.form.elements.team.value = doc.team;
  els.form.elements.status.value = doc.status;
  els.form.elements.category.value = doc.category;
  els.form.elements.title.value = doc.title;
  els.form.elements.date.value = doc.date;
  els.form.elements.url.value = doc.url;
  els.form.elements.riskAssessmentUrl.value = doc.riskAssessmentUrl || "";
  els.heading.textContent = `${doc.no} を編集`;
  els.hint.textContent = "文書番号を含め、すべての項目を修正できます。内容を修正して保存してください。";
  els.submitLabel.textContent = "変更を保存";
  els.cancel.hidden = false;
  document.querySelector("#form-panel").classList.add("is-editing");
  renderList();
  els.form.scrollIntoView({ behavior: "smooth", block: "start" });
  els.form.elements.title.focus();
}

function exitEditMode() {
  editingNo = null;
  els.form.reset();
  els.team.value = "保守";
  els.status.value = "運用中";
  els.heading.textContent = "新規手順書を登録";
  els.hint.textContent = "文書番号・分類・タイトル・改訂日・本体URLは必須です。";
  els.submitLabel.textContent = "手順書を登録";
  els.cancel.hidden = true;
  document.querySelector("#form-panel").classList.remove("is-editing");
  renderList();
}

els.cancel.addEventListener("click", () => {
  exitEditMode();
  setMessage(els.message, "", false);
});

els.form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(els.form));
  const doc = {
    no: data.no.trim(), team: data.team, status: data.status, category: data.category, title: data.title.trim(),
    date: data.date, url: data.url.trim(), riskAssessmentUrl: (data.riskAssessmentUrl || "").trim()
  };
  if (!doc.no || !doc.team || !doc.category || !doc.title || !doc.date || !doc.url) {
    setMessage(els.message, "必須項目をすべて入力してください。", true);
    return;
  }
  try {
    if (editingNo) {
      await ManualDB.updateDocument(editingNo, doc);
      setMessage(els.message, editingNo === doc.no ? `${doc.no} を更新しました。` : `${editingNo} を ${doc.no} に変更して更新しました。`, false);
    } else {
      await ManualDB.addDocument(doc);
      setMessage(els.message, `${doc.no} を登録しました。`, false);
    }
    exitEditMode();
    await reload();
  } catch (error) {
    setMessage(els.message, `${editingNo ? "更新" : "登録"}に失敗しました: ${error.message}`, true);
  }
});

els.search.addEventListener("input", (event) => {
  adminQuery = event.target.value;
  renderList();
});

els.list.addEventListener("change", async (event) => {
  const no = event.target.dataset.dateNo;
  if (!no || !event.target.value) return;
  try {
    await ManualDB.updateDate(no, event.target.value);
    setMessage(els.message, `${no} の改訂日を更新しました。`, false);
    await reload();
  } catch (error) {
    setMessage(els.message, `更新に失敗しました: ${error.message}`, true);
    await reload();
  }
});

els.list.addEventListener("click", async (event) => {
  const editNo = event.target.dataset.editNo;
  if (editNo) {
    const doc = documents.find((d) => d.no === editNo);
    if (doc) enterEditMode(doc);
    return;
  }
  const no = event.target.dataset.deleteNo;
  if (!no || !confirm(`${no} を削除しますか?`)) return;
  try {
    await ManualDB.deleteDocument(no);
    if (editingNo === no) exitEditMode();
    setMessage(els.message, `${no} を削除しました。`, false);
    await reload();
  } catch (error) {
    setMessage(els.message, `削除に失敗しました: ${error.message}`, true);
  }
});

async function initialize() {
  if (!ManualDB.configured) {
    showAdmin(false);
    els.loginForm.hidden = true;
    els.authPanel.insertAdjacentHTML("afterbegin", '<p class="form-message" data-state="error">Supabase が未設定です。supabase-config.js に URL と anon キーを入力してください。</p>');
    return;
  }
  const session = await ManualDB.getSession();
  showAdmin(Boolean(session), ManualDB.getRole(session));
  if (session && ManualDB.canEdit(ManualDB.getRole(session))) await reload();
}

initialize().catch((error) => setMessage(els.loginMessage, error.message, true));
