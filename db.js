// データアクセス層。Supabase が未設定の場合は manuals.json を読み取り専用で使用します。
(function () {
  const config = window.SUPABASE_CONFIG || {};
  const configured = Boolean(config.url && config.anonKey)
    && !config.url.startsWith("YOUR_") && !config.anonKey.startsWith("YOUR_");
  const client = configured && window.supabase ? window.supabase.createClient(config.url, config.anonKey) : null;

  const DEFAULT_TEAM = "保守";
  const DEFAULT_STATUS = "運用中";
  const STATUSES = ["運用中", "廃棄"];

  function toDocument(row, categoryMap) {
    return {
      team: row.team || DEFAULT_TEAM,
      status: row.status || DEFAULT_STATUS,
      no: row.no,
      category: row.category,
      categoryName: categoryMap.get(row.category) || row.category,
      title: row.title,
      date: row.revised_date,
      url: row.url,
      riskAssessmentUrl: row.risk_assessment_url || ""
    };
  }

  async function loadFromJson() {
    const response = await fetch("./manuals.json");
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: manuals.json が見つかりません。Supabase の設定 (supabase-config.js) を確認してください。`);
    }
    return response.json();
  }

  function requireClient() {
    if (!client) {
      throw new Error("Supabase が未設定です。supabase-config.js に URL と anon キーを入力してください。");
    }
    return client;
  }

  async function fetchAll() {
    if (!client) {
      const data = await loadFromJson();
      const documents = data.documents.map((d) => ({ ...d, team: d.team || DEFAULT_TEAM, status: d.status || DEFAULT_STATUS }));
      const teams = data.teams || [...new Set(documents.map((d) => d.team))].map((name) => ({ name }));
      return { categories: data.categories, teams, documents };
    }
    const [cats, teamRes, docs] = await Promise.all([
      client.from("categories").select("code, name").order("code"),
      client.from("teams").select("name").order("sort_order").order("name"),
      client.from("documents").select("*").order("no")
    ]);
    if (cats.error) throw new Error(`分類の取得に失敗しました: ${cats.error.message}`);
    if (docs.error) throw new Error(`手順書の取得に失敗しました: ${docs.error.message}`);
    if (teamRes.error) throw new Error(`担当班の取得に失敗しました: ${teamRes.error.message}(schema.sql を再実行してください)`);
    const categoryMap = new Map(cats.data.map((c) => [c.code, c.name]));
    return { categories: cats.data, teams: teamRes.data, documents: docs.data.map((row) => toDocument(row, categoryMap)) };
  }

  async function addDocument(doc) {
    const { error } = await requireClient().from("documents").insert({
      no: doc.no,
      category: doc.category,
      team: doc.team || DEFAULT_TEAM,
      status: doc.status || DEFAULT_STATUS,
      title: doc.title,
      revised_date: doc.date,
      url: doc.url,
      risk_assessment_url: doc.riskAssessmentUrl || null
    });
    if (error) throw new Error(error.code === "23505" ? "この文書番号は既に登録されています。" : error.message);
  }

  async function bulkUpsert(rows, overwrite) {
    const payload = rows.map((doc) => ({
      no: doc.no,
      category: doc.category,
      team: doc.team || DEFAULT_TEAM,
      title: doc.title,
      revised_date: doc.date,
      url: doc.url,
      risk_assessment_url: doc.riskAssessmentUrl || null
    }));
    const chunkSize = 500;
    for (let i = 0; i < payload.length; i += chunkSize) {
      const { error } = await requireClient().from("documents")
        .upsert(payload.slice(i, i + chunkSize), { onConflict: "no", ignoreDuplicates: !overwrite });
      if (error) throw new Error(`${i + 1}件目付近で失敗しました: ${error.message}`);
    }
  }

  async function updateDocument(no, doc) {
    const { error } = await requireClient().from("documents").update({
      no: doc.no,
      category: doc.category,
      team: doc.team || DEFAULT_TEAM,
      status: doc.status || DEFAULT_STATUS,
      title: doc.title,
      revised_date: doc.date,
      url: doc.url,
      risk_assessment_url: doc.riskAssessmentUrl || null
    }).eq("no", no);
    if (error) throw new Error(error.code === "23505" ? "この文書番号は既に登録されています。" : error.message);
  }

  async function updateDate(no, date) {
    const { error } = await requireClient().from("documents").update({ revised_date: date }).eq("no", no);
    if (error) throw new Error(error.message);
  }

  async function deleteDocument(no) {
    const { error } = await requireClient().from("documents").delete().eq("no", no);
    if (error) throw new Error(error.message);
  }

  async function getSession() {
    const { data } = await requireClient().auth.getSession();
    return data.session;
  }

  async function signIn(email, password) {
    const { error } = await requireClient().auth.signInWithPassword({ email, password });
    if (error) throw new Error(error.message);
  }

  function getRole(session) {
    return session?.user?.app_metadata?.role || null;
  }

  function canEdit(role) {
    return role === "admin" || role === "editor";
  }

  async function manageUsers(payload) {
    const { data, error } = await requireClient().functions.invoke("admin-users", { body: payload });
    if (error) {
      let detail = error.message;
      try { detail = (await error.context.json()).error || detail; } catch { /* keep default message */ }
      throw new Error(detail);
    }
    if (data?.error) throw new Error(data.error);
    return data;
  }

  async function signOut() {
    await requireClient().auth.signOut();
  }

  window.ManualDB = { configured, STATUSES, fetchAll, addDocument, bulkUpsert, updateDocument, updateDate, deleteDocument, getSession, getRole, canEdit, manageUsers, signIn, signOut };
})();
