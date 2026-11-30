-- 権限(role)対応。Supabase の SQL Editor で実行してください。
-- role はユーザーの app_metadata.role に保存します(ユーザー自身は書き換え不可)。
--   admin : 手順書の編集 + アドミン専用ページ(一括登録・アカウント管理)
--   editor: 手順書の登録・編集・削除

-- 1) 既存ユーザーのうち role 未設定のものを admin にする(最初の管理者の移行用)
update auth.users
set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role": "admin"}'::jsonb
where raw_app_meta_data ->> 'role' is null;

-- 2) 書き込みは admin / editor のみ。分類(categories)の変更は admin のみ
drop policy if exists "documents_write" on public.documents;
create policy "documents_write" on public.documents for all to authenticated
  using ((auth.jwt() -> 'app_metadata' ->> 'role') in ('admin', 'editor'))
  with check ((auth.jwt() -> 'app_metadata' ->> 'role') in ('admin', 'editor'));

drop policy if exists "categories_write" on public.categories;
create policy "categories_write" on public.categories for all to authenticated
  using ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
  with check ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');
