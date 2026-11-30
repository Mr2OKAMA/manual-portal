let categories = [];
let documents = [];
let adminQuery = "";

const els = {
  authPanel: document.querySelector("#auth-panel"),
  loginForm: document.querySelector("#login-form"),
  loginMessage: document.querySelector("#login-message"),
  logout: document.querySelector("#logout-button"),
  grid: document.querySelector("#admin-grid"),
  form: document.querySelector("#manual-form"),
  message: document.querySelector("#form-message"),
  category: document.querySelector("#admin-category"),
  search: document.querySelector("#admin-search"),
  list: document.querySelector("#admin-list"),
  count: document.querySelector("#admin-result-count"),
  empty: document.querySelector("#admin-empty")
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
    <tr>
      <td><span class="document-number">${escapeHtml(d.no)}</span></td>
      <td>${escapeHtml(d.categoryName)}</td>
      <td class="title-cell">${escapeHtml(d.title)}</td>
      <td><input type="date" value="${escapeHtml(d.date)}" data-date-no="${escapeHtml(d.no)}" aria-label="${escapeHtml(d.no)} の改訂日"></td>
      <td>${linkCell(d.url)}</td>
      <td>${linkCell(d.riskAssessmentUrl)}</td>
      <td><button type="button" class="delete-button" data-delete-no="${escapeHtml(d.no)}">削除</button></td>
    </tr>`).join("");
}

async function reload() {
  const data = await ManualDB.fetchAll();
  categories = data.categories;
  documents = data.documents;
  els.category.innerHTML = categories.map((c) => `<option value="${escapeHtml(c.code)}">${escapeHtml(c.code)} ${escapeHtml(c.name)}</option>`).join("");
  renderList();
}

function showAdmin(loggedIn) {
  els.authPanel.hidden = loggedIn;
  els.grid.hidden = !loggedIn;
  els.logout.hidden = !loggedIn;
}

els.loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const data = new FormData(els.loginForm);
  try {
    await ManualDB.signIn(String(data.get("email")).trim(), String(data.get("password")));
    els.loginForm.reset();
    setMessage(els.loginMessage, "", false);
    showAdmin(true);
    await reload();
  } catch (error) {
    setMessage(els.loginMessage, `ログインに失敗しました: ${error.message}`, true);
  }
});

els.logout.addEventListener("click", async () => {
  await ManualDB.signOut();
  showAdmin(false);
});

els.form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(els.form));
  const doc = {
    no: data.no.trim(), category: data.category, title: data.title.trim(),
    date: data.date, url: data.url.trim(), riskAssessmentUrl: (data.riskAssessmentUrl || "").trim()
  };
  if (!doc.no || !doc.category || !doc.title || !doc.date || !doc.url) {
    setMessage(els.message, "必須項目をすべて入力してください。", true);
    return;
  }
  try {
    await ManualDB.addDocument(doc);
    els.form.reset();
    setMessage(els.message, `${doc.no} を登録しました。`, false);
    await reload();
  } catch (error) {
    setMessage(els.message, `登録に失敗しました: ${error.message}`, true);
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
  const no = event.target.dataset.deleteNo;
  if (!no || !confirm(`${no} を削除しますか?`)) return;
  try {
    await ManualDB.deleteDocument(no);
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
  showAdmin(Boolean(session));
  if (session) await reload();
}

initialize().catch((error) => setMessage(els.loginMessage, error.message, true));
