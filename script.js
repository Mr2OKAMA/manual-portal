const state = { query: "", category: "", team: "", routine: "" };
const ROUTINE_TYPES = [{ value: "T", label: "定常" }, { value: "H", label: "非定常" }];
let categories = [];
let teams = [];

async function loadDocuments() {
  const data = await ManualDB.fetchAll();
  categories = data.categories;
  teams = data.teams.map((t) => t.name);
  return data.documents;
}

const elements = {
  search: document.querySelector("#search-input"),
  filter: document.querySelector("#category-filter"),
  list: document.querySelector("#manual-list"),
  empty: document.querySelector("#empty-state"),
  total: document.querySelector("#total-count"),
  summary: document.querySelector("#category-summary"),
  tabs: document.querySelector("#team-tabs"),
  routineTabs: document.querySelector("#routine-tabs"),
  resultCount: document.querySelector("#result-count"),
  resultsLabel: document.querySelector("#results-label")
};

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

function safeUrl(value) {
  return /^https?:\/\//i.test(value || "") ? escapeHtml(value) : "#";
}

function normalize(value) {
  return value.toLocaleLowerCase("ja-JP").replace(/\s/g, "");
}

function formatDate(date) {
  return date.replaceAll("-", ".");
}

function renderCategoryOptions() {
  elements.filter.insertAdjacentHTML("beforeend", categories.map(({ code, name }) => `<option value="${escapeHtml(code)}">${escapeHtml(code)} ${escapeHtml(name)}</option>`).join(""));
}

function renderTabs(items) {
  const tabs = [{ value: "", label: "すべて", count: items.length }, ...teams.map((name) => ({ value: name, label: name, count: items.filter((i) => i.team === name).length }))];
  elements.tabs.innerHTML = tabs.map((t) => `<button type="button" role="tab" class="team-tab" aria-selected="${state.team === t.value}" data-team="${escapeHtml(t.value)}">${escapeHtml(t.label)}<span class="team-tab__count">${t.count}<small>件</small></span></button>`).join("");
}

// 文書番号の2文字目が定常区分(T=定常、H=非定常)
function routineOf(item) {
  return String(item.no || "").charAt(1).toUpperCase();
}

function inTeam(item) {
  return !state.team || item.team === state.team;
}

function inRoutine(item) {
  return !state.routine || routineOf(item) === state.routine;
}

function renderRoutineTabs(allItems) {
  const items = allItems.filter(inTeam);
  const tabs = [{ value: "", label: "すべて", count: items.length }, ...ROUTINE_TYPES.map((r) => ({ ...r, count: items.filter((i) => routineOf(i) === r.value).length }))];
  elements.routineTabs.innerHTML = tabs.map((t) => `<button type="button" role="tab" class="routine-tab" aria-selected="${state.routine === t.value}" data-routine="${escapeHtml(t.value)}">${escapeHtml(t.label)}<span class="routine-tab__count">${t.count}<small>件</small></span></button>`).join("");
}

function renderSummary(allItems) {
  const items = allItems.filter((i) => inTeam(i) && inRoutine(i));
  elements.total.textContent = items.length;
  elements.summary.innerHTML = categories.map(({ code, name }) => {
    const count = items.filter((item) => item.category === code).length;
    return `<div class="summary-item"><span class="summary-item__code">${escapeHtml(code)}</span><span>${escapeHtml(name)}</span><strong>${count}<small>件</small></strong></div>`;
  }).join("");
}

function getFilteredDocuments(items) {
  const query = normalize(state.query);
  return items.filter((item) => {
    const matchesQuery = !query || normalize(`${item.no}${item.title}`).includes(query);
    return matchesQuery && inTeam(item) && inRoutine(item) && (!state.category || item.category === state.category);
  });
}

function renderList(items) {
  const filteredDocuments = getFilteredDocuments(items);
  elements.resultCount.textContent = `${filteredDocuments.length}件`;
  elements.resultsLabel.textContent = state.query || state.category || state.team || state.routine ? "検索結果" : "マニュアル一覧";
  elements.list.innerHTML = filteredDocuments.map((item) => `
    <tr class="${item.status === "廃棄" ? "is-retired" : ""}">
      <td><span class="document-number">${escapeHtml(item.no)}</span></td>
      <td><span class="status-tag status-tag--${item.status === "廃棄" ? "retired" : "active"}">${escapeHtml(item.status)}</span></td>
      <td><span class="team-tag">${escapeHtml(item.team)}</span></td>
      <td><span class="category-tag category-tag--${escapeHtml(item.category)}">${escapeHtml(item.categoryName)}</span></td>
      <td class="title-cell">${escapeHtml(item.title)}</td>
      <td class="date-cell">${formatDate(item.date)}</td>
      <td class="action-column"><a class="open-link" href="${safeUrl(item.url)}" target="_blank" rel="noopener noreferrer">開く <span aria-hidden="true">↗</span></a></td>
      <td class="action-column"><a class="open-link" href="${safeUrl(item.riskAssessmentUrl)}" target="_blank" rel="noopener noreferrer" ${!item.riskAssessmentUrl ? 'disabled aria-disabled="true" style="opacity: 0.5; cursor: not-allowed;"' : ''}>開く <span aria-hidden="true">↗</span></a></td>
    </tr>`).join("");
  elements.empty.hidden = filteredDocuments.length !== 0;
}

async function initialize() {
  try {
    const loadedDocuments = await loadDocuments();
    renderCategoryOptions();
    renderTabs(loadedDocuments);
    renderRoutineTabs(loadedDocuments);
    renderSummary(loadedDocuments);
    renderList(loadedDocuments);

    elements.routineTabs.addEventListener("click", (event) => {
      const tab = event.target.closest("[data-routine]");
      if (!tab) return;
      state.routine = tab.dataset.routine;
      renderRoutineTabs(loadedDocuments);
      renderSummary(loadedDocuments);
      renderList(loadedDocuments);
    });

    elements.tabs.addEventListener("click", (event) => {
      const tab = event.target.closest("[data-team]");
      if (!tab) return;
      state.team = tab.dataset.team;
      renderTabs(loadedDocuments);
      renderRoutineTabs(loadedDocuments);
      renderSummary(loadedDocuments);
      renderList(loadedDocuments);
    });

    elements.search.addEventListener("input", (event) => {
      state.query = event.target.value;
      renderList(loadedDocuments);
    });
    elements.filter.addEventListener("change", (event) => {
      state.category = event.target.value;
      renderList(loadedDocuments);
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "/" && document.activeElement !== elements.search) {
        event.preventDefault();
        elements.search.focus();
      }
    });
  } catch (error) {
    console.error(error);
    elements.empty.hidden = false;
    elements.empty.querySelector("strong").textContent = "手順書情報を読み込めませんでした";
    elements.empty.querySelector("p").textContent = error.message || "manuals.json の内容と公開設定を確認してください。";
  }
}

initialize();
