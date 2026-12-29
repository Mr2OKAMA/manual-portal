// 管理番号一覧・空き番号。番号形式: 作業種別(1)+定常区分(1)+点検種別(2) - 施設番号(2)+昇順番号(2)
(function () {
  const NUMBER_PATTERN = /^([A-Z])([A-Z])(\d{2})-(\d{2})(\d{2})$/;
  const MAX_SEQ = 99;

  const elements = {
    filters: {
      workType: document.querySelector("#filter-work-type"),
      routine: document.querySelector("#filter-routine"),
      inspection: document.querySelector("#filter-inspection"),
      facility: document.querySelector("#filter-facility")
    },
    next: document.querySelector("#next-number"),
    status: document.querySelector("#number-status"),
    groups: document.querySelector("#number-groups"),
    irregular: document.querySelector("#number-irregular")
  };

  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  }

  // ページ内のコード表(セクション 2〜5)から選択肢を作る
  function readCodeTable(id) {
    return new Map([...document.querySelectorAll(`#${id} tr`)].map((row) => {
      const cells = row.querySelectorAll("td");
      return [cells[0].textContent.trim(), cells[1].textContent.trim()];
    }));
  }

  const codeTables = {
    workType: readCodeTable("code-work-type"),
    routine: readCodeTable("code-routine"),
    inspection: readCodeTable("code-inspection"),
    facility: readCodeTable("code-facility")
  };

  function pad(n) {
    return String(n).padStart(2, "0");
  }

  function parseNumber(no) {
    const m = NUMBER_PATTERN.exec(String(no || "").trim().toUpperCase());
    if (!m) return null;
    return { workType: m[1], routine: m[2], inspection: m[3], facility: m[4], seq: Number(m[5]) };
  }

  function buildGroups(documents) {
    const groups = new Map();
    const irregular = [];
    for (const doc of documents) {
      const parsed = parseNumber(doc.no);
      if (!parsed || parsed.seq === 0) {
        irregular.push(doc);
        continue;
      }
      const prefix = `${parsed.workType}${parsed.routine}${parsed.inspection}`;
      const key = `${prefix}-${parsed.facility}`;
      if (!groups.has(key)) groups.set(key, { key, prefix, ...parsed, docs: [] });
      groups.get(key).docs.push({ ...doc, seq: parsed.seq });
    }
    for (const group of groups.values()) {
      group.docs.sort((a, b) => a.seq - b.seq);
      const used = new Set(group.docs.map((d) => d.seq));
      group.max = Math.max(...used);
      group.gaps = [];
      for (let i = 1; i < group.max; i += 1) if (!used.has(i)) group.gaps.push(i);
      group.next = group.max < MAX_SEQ ? group.max + 1 : null;
      const counts = new Map();
      group.docs.forEach((d) => counts.set(d.seq, (counts.get(d.seq) || 0) + 1));
      group.duplicates = new Set([...counts].filter(([, c]) => c > 1).map(([s]) => s));
    }
    return { groups: [...groups.values()].sort((a, b) => a.key.localeCompare(b.key)), irregular };
  }

  function fillSelect(select, table, usedCodes) {
    const codes = [...new Set([...table.keys(), ...usedCodes])].sort();
    select.innerHTML = `<option value="">すべて</option>` + codes.map((code) => {
      const label = table.get(code) || "(ルール表にないコード)";
      return `<option value="${escapeHtml(code)}">${escapeHtml(code)} ${escapeHtml(label)}</option>`;
    }).join("");
  }

  function currentFilter() {
    return Object.fromEntries(Object.entries(elements.filters).map(([k, el]) => [k, el.value]));
  }

  function matches(group, filter) {
    return Object.entries(filter).every(([k, v]) => !v || group[k] === v);
  }

  function formatNumber(prefix, facility, seq) {
    return `${prefix}-${facility}${pad(seq)}`;
  }

  function chip(doc, group) {
    const classes = ["number-chip"];
    if (doc.status === "廃棄") classes.push("number-chip--retired");
    if (group.duplicates.has(doc.seq)) classes.push("number-chip--duplicate");
    const title = `${doc.no} ${doc.title || ""}${doc.status === "廃棄" ? "(廃棄)" : ""}`;
    return `<span class="${classes.join(" ")}" title="${escapeHtml(title)}">${pad(doc.seq)}</span>`;
  }

  function renderNext(groups, filter) {
    const complete = Object.values(filter).every(Boolean);
    if (!complete) {
      elements.next.innerHTML = `<span class="next-number__hint">4つの項目をすべて選ぶと、新規作成に使う番号を表示します。</span>`;
      return;
    }
    const prefix = `${filter.workType}${filter.routine}${filter.inspection}`;
    const group = groups.find((g) => g.prefix === prefix && g.facility === filter.facility);
    const facilityName = codeTables.facility.get(filter.facility) || "";
    if (group && group.next === null) {
      elements.next.innerHTML = `<span class="next-number__label">次の番号</span><strong class="next-number__value next-number__value--full">空きなし</strong><span class="next-number__hint">昇順番号が ${MAX_SEQ} まで使用済みです。採番方法を担当者に確認してください。</span>`;
      return;
    }
    const nextSeq = group ? group.next : 1;
    const gapText = group && group.gaps.length ? `欠番: ${group.gaps.map((s) => formatNumber(prefix, filter.facility, s)).join("、")}` : "欠番なし";
    const usedText = group ? `${facilityName} で ${group.docs.length} 件登録済み(最大 ${formatNumber(prefix, filter.facility, group.max)})。${gapText}` : `${facilityName} ではまだ登録がありません。`;
    elements.next.innerHTML = `<span class="next-number__label">次の番号</span><strong class="next-number__value">${escapeHtml(formatNumber(prefix, filter.facility, nextSeq))}</strong><span class="next-number__hint">${escapeHtml(usedText)}</span>`;
  }

  function renderGroups(groups, filter) {
    const visible = groups.filter((g) => matches(g, filter));
    elements.status.textContent = `${visible.length} グループ / ${visible.reduce((n, g) => n + g.docs.length, 0)} 件`;
    elements.groups.innerHTML = visible.length ? visible.map((g) => `
      <tr>
        <td><span class="document-number">${escapeHtml(g.key)}xx</span></td>
        <td class="nowrap-cell">${escapeHtml(codeTables.facility.get(g.facility) || "-")}</td>
        <td>${g.docs.length}</td>
        <td><div class="number-chips">${g.docs.map((d) => chip(d, g)).join("")}</div></td>
        <td>${g.gaps.length ? `<div class="number-chips">${g.gaps.map((s) => `<span class="number-chip number-chip--gap">${pad(s)}</span>`).join("")}</div>` : "-"}</td>
        <td class="nowrap-cell"><span class="document-number">${g.next === null ? "空きなし" : escapeHtml(formatNumber(g.prefix, g.facility, g.next))}</span></td>
      </tr>`).join("") : `<tr><td colspan="6" class="admin-empty">該当する登録はありません。</td></tr>`;
  }

  function renderIrregular(irregular) {
    if (!irregular.length) {
      elements.irregular.innerHTML = "";
      return;
    }
    elements.irregular.innerHTML = `<div class="notice notice--warning"><strong>形式外の番号</strong><span>次の番号はルールの形式(例: MT01-0201)に合わないため一覧から除外しています: ${irregular.map((d) => `<span class="inline-code" title="${escapeHtml(d.title)}">${escapeHtml(d.no)}</span>`).join(" ")}</span></div>`;
  }

  async function initialize() {
    try {
      const { documents } = await ManualDB.fetchAll();
      const { groups, irregular } = buildGroups(documents);
      for (const key of Object.keys(elements.filters)) {
        fillSelect(elements.filters[key], codeTables[key], groups.map((g) => g[key]));
      }
      const render = () => {
        const filter = currentFilter();
        renderNext(groups, filter);
        renderGroups(groups, filter);
      };
      Object.values(elements.filters).forEach((el) => el.addEventListener("change", render));
      render();
      renderIrregular(irregular);
    } catch (error) {
      elements.status.textContent = `番号一覧を読み込めませんでした: ${error.message}`;
    }
  }

  initialize();
})();
