// Supabase Edge Function: アカウント管理(admin 権限のユーザーのみ実行可能)
// service_role キーはこの関数内(サーバー側)でのみ使用し、ブラウザには渡しません。
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS"
};
const ROLES = ["admin", "editor"];

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const url = Deno.env.get("SUPABASE_URL")!;
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

  const caller = createClient(url, anonKey, {
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } }
  });
  const { data: { user } } = await caller.auth.getUser();
  if (!user) return json({ error: "ログインが必要です。" }, 401);
  if (user.app_metadata?.role !== "admin") return json({ error: "管理者(admin)権限が必要です。" }, 403);

  const admin = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });

  let payload: Record<string, string>;
  try {
    payload = await req.json();
  } catch {
    return json({ error: "リクエストが不正です。" }, 400);
  }
  const { action, id, email, password, role } = payload;

  const listAll = async () => {
    const { data, error } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
    if (error) throw error;
    return data.users;
  };
  const adminCount = async () => (await listAll()).filter((u) => u.app_metadata?.role === "admin").length;

  try {
    switch (action) {
      case "list": {
        const users = await listAll();
        return json({
          users: users.map((u) => ({
            id: u.id,
            email: u.email,
            role: u.app_metadata?.role ?? null,
            created_at: u.created_at,
            last_sign_in_at: u.last_sign_in_at
          }))
        });
      }
      case "create": {
        if (!email || !/^\S+@\S+\.\S+$/.test(email)) return json({ error: "メールアドレスの形式が不正です。" }, 400);
        if (!password || password.length < 8) return json({ error: "パスワードは8文字以上にしてください。" }, 400);
        if (!ROLES.includes(role)) return json({ error: "権限が不正です。" }, 400);
        const { error } = await admin.auth.admin.createUser({
          email, password, email_confirm: true, app_metadata: { role }
        });
        if (error) throw error;
        return json({ ok: true });
      }
      case "setRole": {
        if (!id || !ROLES.includes(role)) return json({ error: "リクエストが不正です。" }, 400);
        if (id === user.id && role !== "admin") return json({ error: "自分自身の管理者権限は外せません。" }, 400);
        const { error } = await admin.auth.admin.updateUserById(id, { app_metadata: { role } });
        if (error) throw error;
        return json({ ok: true });
      }
      case "resetPassword": {
        if (!id || !password || password.length < 8) return json({ error: "パスワードは8文字以上にしてください。" }, 400);
        const { error } = await admin.auth.admin.updateUserById(id, { password });
        if (error) throw error;
        return json({ ok: true });
      }
      case "delete": {
        if (!id) return json({ error: "リクエストが不正です。" }, 400);
        if (id === user.id) return json({ error: "自分自身は削除できません。" }, 400);
        const target = (await listAll()).find((u) => u.id === id);
        if (target?.app_metadata?.role === "admin" && (await adminCount()) <= 1) {
          return json({ error: "最後の管理者は削除できません。" }, 400);
        }
        const { error } = await admin.auth.admin.deleteUser(id);
        if (error) throw error;
        return json({ ok: true });
      }
      default:
        return json({ error: "不明な操作です。" }, 400);
    }
  } catch (error) {
    return json({ error: (error as Error).message }, 400);
  }
});
