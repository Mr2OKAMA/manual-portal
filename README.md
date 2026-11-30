# Manual Hub

工場・プラント向けのマニュアル管理ポータルです。GitHub Pagesで公開できるVanilla JavaScript構成になっています。

- 公開サイト: https://mr2okama.github.io/manual-portal/

## Files

- `index.html`: ポータル画面の構造
- `style.css`: Microsoft 365 / SharePointを意識したレスポンシブUI
- `script.js`: 検索、分類絞り込み、件数集計、一覧描画
- `manuals.json`: 初期データ(Supabase 移行元)。Supabase 未設定時の読み取り専用フォールバック
- `supabase-config.js`: Supabase の URL / anon キーを設定する枠
- `db.js`: Supabase アクセス層(取得・登録・改訂日更新・削除・認証)
- `admin-console.html` / `admin-console.js` / `bulk.js`: アドミン専用ページ(CSV一括登録・アカウント管理)
- `supabase/roles.sql`: 権限(admin / editor)用の RLS ポリシー
- `supabase/functions/admin-users/index.ts`: アカウント管理用 Edge Function
- `supabase/schema.sql`: テーブル定義と RLS ポリシー
- `supabase/seed.sql`: `manuals.json` から生成した初期データ
- `admin.html`: サイト上で登録・削除を行う管理画面
- `admin.js`: 管理画面の処理とブラウザ保存
- `id-rules.html`: マニュアル管理番号の命名ルール一覧

## Supabase セットアップ

1. [Supabase](https://supabase.com/) で無料プロジェクトを作成
2. SQL Editor で `supabase/schema.sql` → `supabase/seed.sql` の順に実行
3. Authentication > Users で管理者ユーザー(メール/パスワード)を作成
4. Project Settings > API の **Project URL** と **anon (public) キー**を `supabase-config.js` に入力
5. 公開し、`admin.html` からログインして登録・改訂日更新・削除

- 閲覧は誰でも可能、書き込みはログイン済みユーザーのみ(RLS)
- `service_role` キーは絶対にリポジトリへ入れないでください
- 未設定の間は `manuals.json` を読み取り専用で表示します

## 権限とアドミン専用ページ

| 権限 | できること |
| --- | --- |
| `admin` | 手順書の編集(`admin.html`)+ アドミン専用ページ(`admin-console.html`: CSV一括登録・アカウント管理) |
| `editor` | 手順書の登録・編集・削除(`admin.html`) |

権限はユーザーの `app_metadata.role` に保存します(本人は書き換え不可)。

### セットアップ(初回のみ)
1. SQL Editor で `supabase/roles.sql` を実行(既存ユーザーは admin になります)
2. Edge Functions → Deploy a new function → 名前 `admin-users` で `supabase/functions/admin-users/index.ts` の内容を貼り付けてデプロイ
3. 関数の設定で **Verify JWT** を OFF にします(関数内で admin 権限を自前で検証します)
4. 一度ログアウト → ログインし直して権限を反映

`service_role` キーは Edge Function の環境変数として Supabase が自動で渡すため、リポジトリやブラウザには置きません。

## Site administration

一覧画面右上の「管理画面」から `admin.html` を開き、ログインします。文書番号、分類、タイトル、改訂日、SharePoint URL を入力して登録でき、登録済み手順書の改訂日更新・削除も可能です。変更は Supabase に保存され、全ユーザーに共有されます。

## Data

データは Supabase の `categories`(code, name)と `documents`(no, category, title, revised_date, url, risk_assessment_url)テーブルで管理します。分類コードは `01`(運転・運用)、`02`(保守・点検)、`03`(緊急時対応)、`04`(分析・測定)です。`url` は SharePoint 上の実際の文書 URL を入れます。JSON エディターは `manuals.json` の編集・バックアップ用途です。

SharePoint APIへの接続は行いません。SharePoint上のファイルを開くための URL だけを `url` に保持します。

## Document numbering rules（管理番号記入ルール）

電気班安全作業標準の書式に基づく管理番号の採番ルールです。サイト上では `id-rules.html`（一覧画面右上「管理番号ルール」リンク）から確認できます。

管理番号は次の形式です。

```
ET06-01-01
```

| 部分 | 例 | 内容 |
| --- | --- | --- |
| 1文字目 | `E` | 作業種別（下表） |
| 2文字目 | `T` | 定常区分（下表） |
| 3〜4文字目 | `06` | 点検種別（下表） |
| ハイフン後の2桁 | `01` | 施設番号（下表） |
| 末尾の2桁 | `01` | その施設から始まる昇順番号 |

**作業種別コード**：`M`=保守点検作業、`W`=水処理作業、`E`=電気点検作業、`C`=中央作業、`N`=日常点検、`S`=週点検

**定常区分コード**：`T`=定常作業、`H`=非定常作業

**点検種別コード**：`00`=非定常作業、`01`=月点検、`06`=6ヶ月点検、`12`=年次点検

**施設番号コード**：`01`流入ポンプ棟、`02`1系水処理、`03`2系水処理、`04`3系水処理、`05`4系水処理、`06`送風機棟、`07`ろ過池（Ⅰ-1）、`08`ろ過池（Ⅰ-2）、`09`ろ過池（Ⅱ-1）、`10`ろ過池（Ⅱ-2）、`11`薬品注入棟、`12`汚泥処理棟、`13`管理棟、`14`電気室、`15`ポンプ室、`16`計量棟、`17`取水施設、`18`沈砂池、`19`急速ろ過棟、`20`排水処理施設、`21`受変電設備、`22`その他

新しい施設が増設された場合は23から順に番号を増やします。改定日は最新のものだけを記入します。

JSONの形式を確認するには、リポジトリのルートで次のコマンドを実行します。

```bash
python3 -m json.tool manuals.json
```
