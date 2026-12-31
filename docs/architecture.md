# フロントエンドとバックエンドの責務分担

このドキュメントでは、`app-launcher` が **フロントエンド（React）** と **バックエンド（Python / FastAPI）** の2つに分かれている理由と、それぞれの役割を整理します。

---

## 1. 全体構成図

```mermaid
flowchart LR
    User["ユーザー<br/>(USBコントローラー / キーボード / マウス)"]
    FE["フロントエンド<br/>React + TypeScript + Vite<br/>(画面表示・操作)"]
    BE["バックエンド<br/>Python + FastAPI<br/>(窓口API・アプリ管理・ハード制御)"]
    Apps["別リポジトリのアプリ群<br/>dev/apps/&lt;app-id&gt;/manifest.json"]
    HwIF["ハード制御の窓口<br/>(切り替え層)"]
    Real["実機アダプター<br/>Raspberry Pi 4: ddcutil"]
    Mock["モックアダプター<br/>Windows / 自動テスト用"]

    User -->|"操作"| FE
    FE -->|"HTTP API (/api/...)"| BE
    BE -->|"読み込み・起動/終了"| Apps
    BE --> HwIF
    HwIF -->|"本番 (Pi 4)"| Real
    HwIF -->|"開発・テスト"| Mock
```

---

## 2. ひとことで言うと？

- **フロントエンド（React）= 「見た目と操作（店員さん）」**  
  画面を描いたり、コントローラー・キーボードの入力を受け取ったりします。重い処理や PC・モニターへの直接命令はしません。
- **バックエンド（Python）= 「裏方の実作業（厨房）」**  
  `dev/apps/` からアプリ一覧を読み取ったり、アプリを起動したり、モニターの音量・入力切替（`ddcutil`）を実行したりします。

---

## 3. 責務の分担表

| 項目 | フロントエンド (`frontend/`) | バックエンド (`backend/`) |
| :--- | :--- | :--- |
| **使用技術** | React + TypeScript + Vite | Python + FastAPI + Uvicorn |
| **やること** | ・アプリ一覧や設定画面の表示（日本語UI）<br/>・ローディング / エラー / 空状態の表示<br/>・USBコントローラー（Gamepad API）やキーボード操作<br/>・`fetch('/api/...')` でバックエンドに依頼 | ・`dev/apps/*/manifest.json` の読み込みと検証<br/>・登録アプリ一覧や状態の JSON 返却<br/>・アプリのプロセス起動・終了管理（今後実装）<br/>・`ddcutil` によるモニター制御（今後実装）<br/>・実機 / モックの切り替え（今後実装） |
| **やらないこと** | ・OS コマンドの直接実行<br/>・`ddcutil` や VCP コードの知識を持つこと<br/>・ファイルシステムへの直接アクセス | ・HTML / CSS などの画面デザイン<br/>・コントローラーのボタン長押し・フォーカス移動などのUI操作 |

---

## 4. 処理の流れ（シーケンス図）

### 現在実装済み：アプリ一覧を表示する

```mermaid
sequenceDiagram
    participant FE as フロントエンド (React)
    participant BE as バックエンド (FastAPI)
    participant FS as dev/apps/

    FE->>BE: GET /api/apps
    BE->>FS: */manifest.json を探して読み込み
    FS-->>BE: ファイル一覧（今は0件 or フォルダなし）
    BE-->>FE: JSON 配列（例: []）
    FE->>FE: 0件なら「アプリがまだ登録されていません」を表示
```

### 今後実装予定：アプリ起動・モニター音量変更

```mermaid
sequenceDiagram
    participant User as ユーザー
    participant FE as フロントエンド (React)
    participant BE as バックエンド (FastAPI)
    participant HW as ハード制御 / アプリ

    User->>FE: 音量を上げる / アプリを選ぶ
    FE->>BE: POST /api/monitor/volume または /api/apps/{id}/launch
    BE->>BE: 入力値をチェック（安全な範囲・許可パスか）
    BE->>HW: ddcutil 実行 or 別プロセス起動（開発時はモック）
    HW-->>BE: 成功 / 失敗
    BE-->>FE: 結果 JSON（成功なら状態更新、失敗ならエラー内容）
    FE->>User: 画面に結果を反映（落ちずにメッセージ表示）
```

---

## 5. 開発時と本番（ラズパイ）でのつながり方

```mermaid
flowchart TB
    subgraph Dev["開発PC (Windows)"]
        direction LR
        D_FE["Vite 開発サーバー<br/>(localhost:5173)"] -->|"/api を自動転送 (プロキシ)"| D_BE["FastAPI<br/>(127.0.0.1:8000)"]
    end

    subgraph Prod["本番 (Raspberry Pi 4)"]
        direction LR
        P_Win["専用フルスクリーン画面<br/>(Chromium キオスク等)"] -->|"HTTP API"| P_BE["FastAPI + ddcutil"]
    end
```

- 開発中は [vite.config.ts](../frontend/vite.config.ts) のプロキシ設定により、React から `fetch('/api/apps')` と書くだけで自動的に Python サーバー（`127.0.0.1:8000`）へ届きます。

---

## 6. なぜ2つに分けるのか？（3つのメリット）

1. **開発PC（Windows）で安全に作れる**  
   モニターや `ddcutil` がなくても、バックエンド側をモックにすれば画面・テストがすべて動きます。
2. **変更の影響が小さい（疎結合）**  
   画面デザインを変えてもバックエンドは壊れにくく、逆にモニター制御の仕組みを変えても React のコードはほぼ直さずに済みます。
3. **将来のオンライン化・専用ウィンドウ化にそのまま使える**  
   API を介しているため、画面をブラウザ・キオスク・デスクトップウィンドウ（Tauri / pywebview）・スマホ対応 Web などに変えてもバックエンドを作り直す必要がありません。
