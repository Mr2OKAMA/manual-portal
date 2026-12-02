// CSV / Excel 貼り付けによる手順書の一括登録
(function () {
  const $ = (selector) => document.querySelector(selector);
  const els = {
    text: $("#bulk-text"),
    file: $("#bulk-file"),
    template: $("#bulk-template"),
    preview: $("#bulk-preview"),
    run: $("#bulk-run"),
    message: $("#bulk-message"),
    result: $("#bulk-result"),
    rows: $("#bulk-rows")
  };
  const HEADER_WORDS = ["文書番号", "no", "番号"];
  let validRows = [];

  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  }

  function setMessage(text, isError) {
    els.message.textContent = text;
    els.message.dataset.state = isError ? "error" : "success";
  }

  // 引用符・改行入りセルに対応した CSV/TSV パーサー
  function parseDelimited(text) {
    const firstLine = text.split(/\r?\n/, 1)[0];
    const delimiter = firstLine.includes("\t") ? "\t" : ",";
    const records = [];
    let row = [];
    let cell = "";
    let quoted = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (quoted) {
        if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
        else if (ch === '"') quoted = false;
        else cell += ch;
      } else if (ch === '"') quoted = true;
      else if (ch === delimiter) { row.push(cell); cell = ""; }
      else if (ch === "\n" || ch === "\r") {
        if (ch === "\r" && text[i + 1] === "\n") i++;
        row.push(cell); cell = "";
        records.push(row); row = [];
      } else cell += ch;
    }
    if (cell !== "" || row.length) { row.push(cell); records.push(row); }
    return records.filter((r) => r.some((c) => c.trim() !== ""));
  }

  function normalizeDate(value) {
    const m = String(value).trim().match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
    if (!m) return null;
    const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
    const date = new Date(Date.UTC(y, mo - 1, d));
    if (date.getUTCFullYear() !== y || date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d) return null;
    return `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  }

  const isUrl = (value) => /^https?:\/\/\S+$/i.test(value);

  function validate(records, categoryCodes, teamNames, existing, overwrite) {
    if (records.length && HEADER_WORDS.includes(records[0][0].trim().toLowerCase())) records = records.slice(1);
    const seen = new Set();
    return records.map((cols, index) => {
      const [no = "", category = "", title = "", date = "", url = "", ra = "", teamCol = ""] = cols.map((c) => c.trim());
      const team = teamCol || "保守";
      const doc = { line: index + 1, no, team, category, title, date: normalizeDate(date), url, riskAssessmentUrl: ra };
      const errors = [];
      if (!no) errors.push("文書番号が空です");
      if (!categoryCodes.has(category)) errors.push(`分類コード「${category}」が存在しません`);
      if (!teamNames.has(team)) errors.push(`担当班「${team}」が存在しません`);
      if (!title) errors.push("タイトルが空です");
      if (!doc.date) errors.push("改訂日の形式が不正です");
      if (!isUrl(url)) errors.push("本体URLが不正です");
      if (ra && !isUrl(ra)) errors.push("リスクURLが不正です");
      if (no && seen.has(no)) errors.push("ファイル内で文書番号が重複しています");
      seen.add(no);
      if (errors.length) return { ...doc, status: "error", note: errors.join(" / ") };
      if (existing.has(no)) return { ...doc, status: overwrite ? "update" : "skip", note: overwrite ? "上書き更新" : "登録済みのためスキップ" };
      return { ...doc, status: "new", note: "新規登録" };
    });
  }

  function render(results) {
    const labels = { new: ["bulk-status--ok", "新規"], update: ["bulk-status--ok", "更新"], skip: ["bulk-status--skip", "スキップ"], error: ["bulk-status--error", "エラー"] };
    els.rows.innerHTML = results.map((r) => {
      const [cls, label] = labels[r.status];
      return `<tr><td>${r.line}</td><td><span class="${cls}">${label}</span><br><small>${escapeHtml(r.status === "error" || r.status === "skip" ? r.note : "")}</small></td><td>${escapeHtml(r.no)}</td><td>${escapeHtml(r.team)}</td><td>${escapeHtml(r.category)}</td><td class="title-cell">${escapeHtml(r.title)}</td><td>${escapeHtml(r.date || "")}</td></tr>`;
    }).join("");
    els.result.hidden = results.length === 0;
  }

  async function previewImport() {
    validRows = [];
    els.run.disabled = true;
    const text = els.text.value.replace(/^\uFEFF/, "");
    if (!text.trim()) { setMessage("CSV の内容を貼り付けるか、ファイルを選択してください。", true); return; }
    try {
      const overwrite = document.querySelector('input[name="bulk-mode"]:checked').value === "overwrite";
      const data = await ManualDB.fetchAll();
      const results = validate(parseDelimited(text), new Set(data.categories.map((c) => c.code)), new Set(data.teams.map((t) => t.name)), new Set(data.documents.map((d) => d.no)), overwrite);
      render(results);
      const count = (s) => results.filter((r) => r.status === s).length;
      validRows = results.filter((r) => r.status === "new" || r.status === "update");
      const summary = `新規 ${count("new")}件 / 更新 ${count("update")}件 / スキップ ${count("skip")}件 / エラー ${count("error")}件`;
      if (count("error")) {
        setMessage(`${summary}。エラーの行を修正してから、もう一度「内容を確認」を押してください。`, true);
      } else if (!validRows.length) {
        setMessage(`${summary}。登録する行がありません。`, true);
      } else {
        setMessage(`${summary}。問題なければ「この内容で登録」を押してください。`, false);
        els.run.disabled = false;
      }
    } catch (error) {
      setMessage(`確認に失敗しました: ${error.message}`, true);
    }
  }

  async function runImport() {
    if (!validRows.length) return;
    const overwrite = document.querySelector('input[name="bulk-mode"]:checked').value === "overwrite";
    els.run.disabled = true;
    els.preview.disabled = true;
    setMessage("登録しています...", false);
    try {
      await ManualDB.bulkUpsert(validRows, overwrite);
      setMessage(`${validRows.length}件を登録しました。`, false);
      els.text.value = "";
      els.result.hidden = true;
      validRows = [];
      document.dispatchEvent(new Event("documents-changed"));
    } catch (error) {
      setMessage(`登録に失敗しました: ${error.message}`, true);
      els.run.disabled = false;
    } finally {
      els.preview.disabled = false;
    }
  }

  async function readFile(file) {
    const buffer = await file.arrayBuffer();
    try {
      return new TextDecoder("utf-8", { fatal: true }).decode(buffer);
    } catch {
      return new TextDecoder("shift_jis").decode(buffer); // Excel の「CSV」保存形式
    }
  }

  function downloadTemplate() {
    const csv = "\uFEFF文書番号,分類コード,タイトル,改訂日,本体URL,リスクURL(任意),担当班(任意・省略時は保守)\r\nMH00-9999,02,サンプル手順書,2026-11-30,https://sharepoint.example.com/manuals/sample,,保守\r\n";
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    link.download = "manuals-template.csv";
    link.click();
    URL.revokeObjectURL(link.href);
  }

  els.file.addEventListener("change", async (event) => {
    const [file] = event.target.files || [];
    if (!file) return;
    els.text.value = await readFile(file);
    event.target.value = "";
    previewImport();
  });
  els.text.addEventListener("input", () => { els.run.disabled = true; });
  document.querySelectorAll('input[name="bulk-mode"]').forEach((r) => r.addEventListener("change", () => { els.run.disabled = true; }));
  els.template.addEventListener("click", downloadTemplate);
  els.preview.addEventListener("click", previewImport);
  els.run.addEventListener("click", runImport);
})();
