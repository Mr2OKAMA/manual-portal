const state = { query: "", category: "" };
let categories = [];

async function loadDocuments() {
  const data = await ManualDB.fetchAll();
  categories = data.categories;
  return data.documents;
}

const elements = {
  search: document.querySelector("#search-input"),
  filter: document.querySelector("#category-filter"),
  list: document.querySelector("#manual-list"),
  empty: document.querySelector("#empty-state"),
  total: document.querySelector("#total-count"),
  summary: document.querySelector("#category-summary"),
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

function renderSummary(items) {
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
    return matchesQuery && (!state.category || item.category === state.category);
  });
}

function renderList(items) {
  const filteredDocuments = getFilteredDocuments(items);
  elements.resultCount.textContent = `${filteredDocuments.length}件`;
  elements.resultsLabel.textContent = state.query || state.category ? "検索結果" : "マニュアル一覧";
  elements.list.innerHTML = filteredDocuments.map((item) => `
    <tr>
      <td><span class="document-number">${escapeHtml(item.no)}</span></td>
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
    renderSummary(loadedDocuments);
    renderList(loadedDocuments);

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
