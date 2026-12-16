-- Supabase の SQL Editor で実行してください。

create table if not exists public.categories (
  code text primary key,
  name text not null
);

-- 担当班(今後の追加は teams に行を追加するだけ)
create table if not exists public.teams (
  name text primary key,
  sort_order int not null default 0
);

insert into public.teams (name, sort_order) values
  ('保守', 1), ('水処理', 2), ('電気', 3), ('中央', 4)
on conflict (name) do nothing;

create table if not exists public.documents (
  no text primary key,
  category text not null references public.categories (code),
  title text not null,
  revised_date date not null,
  url text not null,
  risk_assessment_url text,
  created_at timestamptz not null default now()
);

-- 既存DBへの移行: 既存の手順書はすべて「保守」になります
alter table public.documents add column if not exists team text not null default '保守' references public.teams (name);

-- 状態(運用中 / 廃棄)。既存の手順書はすべて「運用中」になります
alter table public.documents add column if not exists status text not null default '運用中';
alter table public.documents drop constraint if exists documents_status_check;
alter table public.documents add constraint documents_status_check check (status in ('運用中', '廃棄'));

create index if not exists documents_team_idx on public.documents (team);
create index if not exists documents_category_idx on public.documents (category);

alter table public.categories enable row level security;
alter table public.teams enable row level security;
alter table public.documents enable row level security;

-- 閲覧は誰でも可(anon キー)
drop policy if exists "categories_read" on public.categories;
create policy "categories_read" on public.categories for select using (true);

drop policy if exists "teams_read" on public.teams;
create policy "teams_read" on public.teams for select using (true);

drop policy if exists "documents_read" on public.documents;
create policy "documents_read" on public.documents for select using (true);

-- 登録・更新・削除はログイン済みユーザー(Supabase Auth)のみ
drop policy if exists "categories_write" on public.categories;
create policy "categories_write" on public.categories for all to authenticated using (true) with check (true);

drop policy if exists "teams_write" on public.teams;
create policy "teams_write" on public.teams for all to authenticated using (true) with check (true);

drop policy if exists "documents_write" on public.documents;
create policy "documents_write" on public.documents for all to authenticated using (true) with check (true);

-- Data API 経由のアクセス権限(RLS ポリシーと併用)
grant usage on schema public to anon, authenticated;
grant select on public.categories, public.teams, public.documents to anon, authenticated;
grant insert, update, delete on public.categories, public.teams, public.documents to authenticated;
