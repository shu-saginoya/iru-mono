# API仕様（MVP）

エンドポイントと入出力の正本。機能の目的と対象外は [プロダクト仕様](SPEC.md)、データ構造は [DBスキーマ](DB_SCHEMA.md) を参照する。

## 1. 共通方針

認証とセッション管理は Supabase Auth に委譲する。アプリ API にログイン・パスワード登録処理は実装しない。

- 認証済みユーザーは Supabase SSR のセッションから特定する
- `listId` は URL から受け取るが、アクセス権は必ず `ListMember` で確認する
- 所属していないリストは `403 Forbidden` または `404 Not Found`
- 入力値は Zod で検証する

## 2. 認証

| Method | Path             | 説明                                    |
| ------ | ---------------- | --------------------------------------- |
| GET    | `/auth/callback` | Google OAuth のコードをセッションへ交換 |
| POST   | `/auth/logout`   | Supabase Auth のセッション終了          |
| GET    | `/auth/me`       | 自分のプロフィール取得                  |

Google OAuth の開始:

```ts
await supabase.auth.signInWithOAuth({
  provider: "google",
  options: { redirectTo: `${origin}/auth/callback` },
});
```

## 3. リスト

| Method | Path                             | 説明                         |
| ------ | -------------------------------- | ---------------------------- |
| GET    | `/lists`                         | 自分が所属するリスト一覧     |
| POST   | `/lists`                         | リスト作成。作成者を自動追加 |
| GET    | `/lists/:listId`                 | リストとメンバー取得         |
| PUT    | `/lists/:listId`                 | リスト名変更                 |
| DELETE | `/lists/:listId`                 | 作成者がリスト削除           |
| POST   | `/lists/:listId/members`         | 作成者が招待リンクを発行     |
| DELETE | `/lists/:listId/members/:userId` | 作成者がメンバー除外         |
| DELETE | `/lists/:listId/membership`      | 自分が退会                   |
| GET    | `/invitations`                   | 自分宛ての未承認招待取得     |
| GET    | `/invitations/:token`            | 招待リンクを承認             |

`GET /lists` は所属リストを `updated_at` の降順で返す。`updated_at` はリスト自身の作成・名前変更時に更新し、アイテムの変更では更新しない。

`POST /lists/:listId/members` のリクエスト:

```json
{ "email": "invitee@example.com" }
```

レスポンスには招待ID、有効期限、共有用の招待リンクを含める。アプリはメールを送信しない。

`GET /invitations` はログイン中のメールアドレスに一致する未承認・有効期限内の招待だけを返す。

`GET /invitations/:token` はログイン中のユーザーのメールアドレスと招待先が一致する場合だけメンバー登録し、招待を承認済みにする。未ログインの場合はログイン画面へ遷移し、ログイン後に元の招待を継続する。

## 4. アイテム

| Method | Path                                  | 説明                   |
| ------ | ------------------------------------- | ---------------------- |
| GET    | `/lists/:listId/items`                | アイテム一覧           |
| POST   | `/lists/:listId/items`                | アイテム作成           |
| PUT    | `/lists/:listId/items/:itemId`        | アイテム名・数量の更新 |
| PATCH  | `/lists/:listId/items/:itemId/toggle` | 完了状態の切り替え     |
| DELETE | `/lists/:listId/items/:itemId`        | 未完了アイテムの削除   |

作成リクエスト:

```json
{ "title": "牛乳", "quantity": 1 }
```

クエリパラメータ:

- `status`: `pending`（既定） / `completed` / `all`
- `sort`: `createdAt:desc`（既定） / `updatedAt:desc`
- `limit`: 既定 50、最大 100。全件が必要な画面は`offset`を増やして複数回取得する
- `offset`: 既定 0

`status=all` を指定した場合もページングを適用する。レスポンスの `pagination.total` は、指定したステータスに該当する全件数を返す。

## 5. アイテムの状態

- 未完了から完了にすると `completedAt` を現在時刻にする
- 完了から未完了に戻すと `completedAt` を null にする
- 完了済みアイテムは完了から30日以上経過後、定期ジョブで自動削除する
- 完了済みアイテムを手動削除しようとした場合は `409 COMPLETED_ITEM_CANNOT_BE_DELETED`

## 6. 共通ステータス

`200` 成功、`201` 作成成功、`204` 削除成功、`400` 不正、`401` 未認証、`403` 権限不足、`404` 未存在、`409` 競合、`422` 入力検証失敗。

共通エラー:

```json
{ "error": "Error message", "code": "ERROR_CODE" }
```

## 7. 対象外

追加候補は [プロダクト仕様](SPEC.md) の「対象外」を参照する。この文書には実装済み MVP の API だけを記載する。

最終更新: 2026年9月2日
