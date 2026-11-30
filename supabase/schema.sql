-- Supabase の SQL Editor で実行してください。

create table if not exists public.categories (
  code text primary key,
  name text not null
);

create table if not exists public.documents (
  no text primary key,
  category text not null references public.categories (code),
  title text not null,
  revised_date date not null,
  url text not null,
  risk_assessment_url text,
  created_at timestamptz not null default now()
);

create index if not exists documents_category_idx on public.documents (category);

alter table public.categories enable row level security;
alter table public.documents enable row level security;

-- 閲覧は誰でも可(anon キー)
drop policy if exists "categories_read" on public.categories;
create policy "categories_read" on public.categories for select using (true);

drop policy if exists "documents_read" on public.documents;
create policy "documents_read" on public.documents for select using (true);

-- 登録・更新・削除はログイン済みユーザー(Supabase Auth)のみ
drop policy if exists "categories_write" on public.categories;
create policy "categories_write" on public.categories for all to authenticated using (true) with check (true);

drop policy if exists "documents_write" on public.documents;
create policy "documents_write" on public.documents for all to authenticated using (true) with check (true);

-- Data API 経由のアクセス権限(RLS ポリシーと併用)
grant usage on schema public to anon, authenticated;
grant select on public.categories, public.documents to anon, authenticated;
grant insert, update, delete on public.categories, public.documents to authenticated;
