# Manual Hub

工場・プラント向けのマニュアル管理ポータルです。フロントエンドは GitHub Pages で公開する Vanilla JavaScript、データと認証は Supabase(無料プラン)で管理します。マニュアル本体は SharePoint に置き、このポータルは URL だけを保持します。

- 公開サイト: https://mr2okama.github.io/manual-portal/

## 機能

| 画面 | 利用者 | できること |
| --- | --- | --- |
| `index.html`(一覧) | 誰でも | 文書番号・タイトル検索(`/` キーで検索欄へ移動)、担当班タブ、定常・非定常の切り替え(文書番号の2文字目 `T`=定常 / `H`=非定常で判定)、分類絞り込み、件数集計、本体・リスクアセスメント資料を開く |
| `id-rules.html` | 誰でも | 管理番号の採番ルールを確認、登録済み番号の一覧・欠番・次に使える番号を確認(新規作成時の採番用) |
| `admin.html`(管理画面) | admin / editor | 手順書の新規登録、全項目の編集、改訂日の直接変更、削除、検索 |
| `admin-console.html`(アドミン専用) | admin のみ | CSV 一括登録、アカウント管理(作成・権限変更・パスワード再設定・削除) |

### 権限

| 権限 | できること |
| --- | --- |
| `admin` | 管理画面の全操作 + アドミン専用ページ |
| `editor` | 管理画面での手順書の登録・編集・削除 |
| (未設定・未ログイン) | 閲覧のみ |

権限は各ユーザーの `app_metadata.role` に保存します(本人は書き換えできません)。管理画面の上部には、admin にだけ「アドミン専用ページ」のリンクが表示されます。

### 手順書の編集(`admin.html`)
- 新規登録: 文書番号・分類・タイトル・改訂日・本体 URL は必須、リスクアセスメント URL は任意
- 状態: `運用中` / `廃棄` を選択(既定は運用中)。使わなくなった手順書は「編集」で廃棄に変更します。一覧では廃棄の手順書が取り消し線で表示されます
- 編集: 一覧の「編集」でフォームに読み込み、「変更を保存」。文書番号を含むすべての項目を修正できます(既存の番号と重複する場合はエラー)
- 改訂日: 一覧の日付欄から直接変更
- 削除: 確認ダイアログあり

### CSV 一括登録(`admin-console.html`)
1. 「テンプレートCSVをダウンロード」で雛形を取得
2. Excel の表を貼り付ける、または CSV ファイルを選択(UTF-8 / Shift_JIS 対応、タブ区切りも可)
3. 「内容を確認」で行ごとの結果(新規・更新・スキップ・エラー)を確認
4. エラーがなければ「この内容で登録」(500 件ずつ登録)

列の順番: `文書番号, 分類コード, タイトル, 改訂日, 本体URL, リスクURL(任意)`(1行目の見出し行は自動判別)。改訂日は `2026-11-30` / `2026/11/30` 形式。登録済みの文書番号は「スキップ」か「上書き更新」を選べます(上書き時も状態は変更されません。新規は運用中)。検証内容は、必須項目・分類コードの存在・日付・URL(http/https)・ファイル内の重複です。

### アカウント管理(`admin-console.html`)
- 作成(メール・初期パスワード 8 文字以上・権限。メール確認は不要)
- 権限変更(次回ログインから反映)、パスワード再設定、削除
- 安全策: 自分自身の削除・権限の降格はできず、最後の admin は削除できません

## 構成

```
ブラウザ(GitHub Pages) ──▶ Supabase Data API(categories / documents、RLS で保護)
                       └─▶ Supabase Auth(ログイン)
                       └─▶ Edge Function admin-users(アカウント管理。admin のみ)
各手順書の本体 ──▶ SharePoint(URL を開くだけ。SharePoint API への接続はなし)
```

## Files

- `index.html` / `script.js`: 一覧画面(検索・絞り込み・件数集計)
- `admin.html` / `admin.js`: 管理画面(ログイン、登録・編集・削除)
- `admin-console.html` / `admin-console.js` / `bulk.js`: アドミン専用ページ(アカウント管理、CSV 一括登録)
- `id-rules.html` / `id-rules.js`: 管理番号ルール一覧、番号グループ別の使用済み番号・欠番・次の番号
- `style.css`: Microsoft 365 / SharePoint を意識したレスポンシブ UI
- `db.js`: Supabase アクセス層(取得・登録・更新・一括登録・削除・認証・アカウント管理呼び出し)
- `supabase-config.js`: Supabase の URL / anon キー(公開前提のキーのみ)
- `supabase/schema.sql`: テーブル定義、RLS、API 権限(GRANT)
- `supabase/seed.sql`: `manuals.json` から生成した初期データ(分類 4 件・手順書 377 件)
- `supabase/roles.sql`: admin / editor 用の RLS ポリシー
- `supabase/functions/admin-users/index.ts`: アカウント管理用 Edge Function
- `manuals.json`: 初期データ(移行元)。Supabase 未設定時の読み取り専用フォールバック

## Supabase セットアップ

### 1. プロジェクト作成
[Supabase](https://supabase.com/) で無料プロジェクトを作成します。「データ API を有効にする」はオンにします。「新しいテーブルに API アクセスを自動付与」「RLS を自動有効化」はオフで構いません(`schema.sql` が明示的に設定します)。

### 2. テーブルと初期データ
SQL Editor で次の順に実行します。
1. `supabase/schema.sql`(テーブル・RLS・GRANT)
2. `supabase/seed.sql`(初期データ)
3. `supabase/roles.sql`(権限ポリシー。**既存の全ユーザーが admin になります**)

Table Editor で `categories` が 4 件、`documents` が 377 件あれば成功です。

### 3. ユーザー作成と新規登録の停止
- Authentication > Users > Add user で最初の管理者を作成(Auto Confirm User にチェック)
- Authentication > Sign In / Providers で **Allow new users to sign up を OFF**(誰でも自己登録できる状態を防ぐ)
- `roles.sql` は最初のユーザーを作成した後に実行してください(admin 権限が付与されます)

### 4. Edge Function のデプロイ
アカウントの作成・削除には管理用キー(`service_role`)が必要なため、ブラウザではなく Edge Function で処理します。
1. Edge Functions > Deploy a new function > Via Editor
2. 関数名を **`admin-users`** にし、`supabase/functions/admin-users/index.ts` の全文を貼り付けて Deploy
3. 関数の設定で **Verify JWT を OFF**(関数内で admin 権限を自前で検証します)

`service_role` キーは Supabase が関数の環境変数として自動で渡します。リポジトリやブラウザには置かないでください。

### 5. サイトとの接続
Project Settings > API の **Project URL** と **anon(Publishable)キー**を `supabase-config.js` に入力します。`service_role` / `secret` キーは絶対に入力しないでください。

### 6. 動作確認
1. 公開サイトの一覧に 377 件が表示される
2. `admin.html` でログインでき、登録・編集・削除ができる
3. 権限変更後は、一度ログアウトしてログインし直す(権限はログイン時のトークンに入るため)
4. admin でログインすると「アドミン専用ページ」のリンクが表示される

### トラブルシューティング
| 症状 | 原因と対処 |
| --- | --- |
| `permission denied for table ...` | `schema.sql` 末尾の GRANT が未実行。SQL Editor で再実行 |
| 一覧が 0 件 | `seed.sql` 未実行、または GRANT 不足 |
| 管理画面で「編集権限がありません」 | `roles.sql` 未実行、または権限付与後に再ログインしていない |
| アカウント一覧を取得できない | Edge Function が未デプロイ、名前が `admin-users` でない、または Verify JWT が ON |
| 「管理者(admin)権限が必要です」 | 再ログインしていない、または role が `admin` でない |

### 運用上の注意
- 閲覧は誰でも可能(anon キー)、書き込みは admin / editor のみ(RLS)
- 無料プランでは、一定期間アクセスがないとプロジェクトが一時停止されます。定期的にアクセスするか、有料プランを検討してください
- バックアップが必要な場合は、Table Editor から CSV をエクスポートしてください

## データ

`categories`(code, name)と `documents`(no, category, team, status, title, revised_date, url, risk_assessment_url)の 2 テーブルで管理します。分類コードは `01`(運転・運用)、`02`(保守・点検)、`03`(緊急時対応)、`04`(分析・測定)です。`url` は SharePoint 上の実際の文書 URL を入れます。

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
