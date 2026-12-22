# API設計 タスク管理ボード(Trello風)

| 項目 | 内容 |
|---|---|
| 最終更新 | 2026-12-22 |
| 目的 | 画面とサーバーの間の API(共通ルール・エンドポイント・検証ルール・セキュリティ方針) |
| 索引 | [ドキュメント一覧](./README.md) |

## 1. 共通ルール

| 項目 | 内容 |
|---|---|
| 形式 | JSON(`Content-Type: application/json`) |
| ベース URL | `/api` |
| 日付 | `yyyy-mm-dd` の文字列。未設定は `null` |
| エラー | 下記の形式で返す |
| 認証 | なし(`127.0.0.1` のみで待ち受けることで外部から遮断) |

**エラーの形式**

```json
{ "error": { "code": "VALIDATION_ERROR", "message": "タイトルは必須です。", "field": "title" } }
```

| HTTP | code | 状況 | 画面の対応 |
|---|---|---|---|
| 400 | `VALIDATION_ERROR` | 入力が不正(`field` に項目名) | その項目の下にメッセージを表示(E-01〜E-03) |
| 404 | `NOT_FOUND` | 対象のカードがない(他のタブで削除済みなど) | 警告バナーを表示し、ボードを再読み込み |
| 500 | `INTERNAL_ERROR` | サーバー・DB の異常 | 警告バナーを表示(E-04) |
| (通信失敗) | — | サーバー停止・接続できない | 警告バナーを表示(E-04)。入力内容は保持する |

## 2. エンドポイント一覧

| メソッド | パス | 目的 | 対応する機能 |
|---|---|---|---|
| GET | `/api/board` | ボード全体(カラムとカード)を取得 | F-01, F-02, F-09 |
| POST | `/api/cards` | カードを追加 | F-03 |
| PATCH | `/api/cards/:id` | カードの内容を更新(部分更新) | F-04 |
| DELETE | `/api/cards/:id` | カードを削除 | F-05 |
| POST | `/api/cards/:id/move` | カードを移動(カラム変更・並び替え) | F-06, F-07 |

## 3. 各 API の仕様

### GET /api/board

自動並び替え(F-08)用に、`sort` を指定できる。

| クエリ | 値 | 内容 |
|---|---|---|
| `sort` | `manual`(初期値) | `position` の順 |
| | `due` | 期限が近い順。期限なし(NULL)は最後。同じ期限は `position` の順 |
| | `priority` | 高 → 中 → 低。同じ優先度は `position` の順 |

応答 200:

```json
{
  "board": { "id": 1, "name": "マイボード" },
  "columns": [
    {
      "id": 1, "name": "未着手", "position": 0, "is_done": false,
      "cards": [
        { "id": 1, "title": "買い物", "description": "牛乳・卵",
          "priority": "high", "due": "2026-12-25", "position": 0 }
      ]
    },
    { "id": 2, "name": "作業中", "position": 1, "is_done": false, "cards": [] },
    { "id": 3, "name": "終了",   "position": 2, "is_done": true,  "cards": [] }
  ]
}
```

### POST /api/cards

要求:

```json
{ "column_id": 1, "title": "買い物", "description": "", "priority": "mid", "due": null }
```

- `column_id` と `title` は必須。他は省略可(省略時は初期値)。
- カードは、そのカラムの末尾(`position` の最大値 + 1)に入る。
- 応答 201: 作成したカード。

### PATCH /api/cards/:id

- 要求: 変更する項目だけを送る(`title` / `description` / `priority` / `due`)。カラム・順序の変更は `move` を使う。
- 応答 200: 更新後のカード。404: 対象なし。

### DELETE /api/cards/:id

- 応答 204(本文なし)。削除後、同じカラムの `position` を詰め直す。404: 対象なし。

### POST /api/cards/:id/move

要求:

```json
{ "column_id": 2, "before_card_id": 5 }
```

| 項目 | 内容 |
|---|---|
| `column_id` | 移動先のカラム |
| `before_card_id` | このカードの直前に入れる。`null` なら移動先の末尾 |

- v1 のドロップ処理(「ドロップ位置より下の最初のカードの前に入れる」)と同じ考え方。
- サーバーは、1つのトランザクションの中で、移動元・移動先の両カラムの `position` を 0 から振り直す。
- `before_card_id` が移動先のカラムにないカードなら、400 を返す。
- 応答 200: 移動後のカード。

## 4. サーバー側の検証ルール

[データ設計](./データ設計.md) 1.4 の入力ルールを、サーバーでも検査する。

| 項目 | ルール | 違反時 |
|---|---|---|
| title | 文字列。前後の空白を除いて1〜100字 | 400 / `field: title` |
| description | 文字列。1,000字以内 | 400 / `field: description` |
| priority | `high` / `mid` / `low` | 400 / `field: priority` |
| due | `null` または実在する `yyyy-mm-dd`。過去日付も可 | 400 / `field: due` |
| column_id | 存在するカラム | 400 / `field: column_id` |
| id(パス) | 正の整数 | 404 |
| 本文 | JSON として正しく、サイズは100KB以内 | 400 |

- 文字数は「文字」で数える(日本語も1文字は1)。画面の `maxlength` と同じ数え方に揃える。
- 画面側の検証は、使いやすさのためのもの。**正式な検証はサーバー**で行う。

## 5. セキュリティ上の方針

| 項目 | 方針 |
|---|---|
| SQL インジェクション | 値は必ずプレースホルダで渡し、SQL 文に文字列を連結しない |
| XSS | 画面側は `textContent` で表示する(v1 から継続)。サーバーは受け取った文字列を加工せずに保存する |
| 待ち受け | `127.0.0.1` のみ |
| 本文サイズ | 100KB に制限 |
| 秘密情報 | DB ファイル・ログに、利用者の入力以外の秘密情報を持たない |
