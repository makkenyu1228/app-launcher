# app-launcher

アプリを選択・起動するためのトップ画面（ランチャー）兼、ハード制御を行う基盤アプリ。

> **ステータス**: 設計ドラフト（未決定事項は候補・おすすめを記載）

---

## 1. 要件定義

### 目的・利用想定
- **現在**: 自分用として Raspberry Pi 4 上で動作させる。
- **将来**: アプリケーションとしてのリリースや、オンラインサーバーとしての運用も視野に入れる。
- **操作方法**: USB 対応コントローラー（開発中はキーボード操作も併用できると便利）。

### 最小機能（MVP）
- [ ] 複数アプリの開発基盤となる **アプリランチャー画面**（日本語UI）
- [ ] Raspberry Pi 起動時の **自動起動**
- [ ] モニターの **入力表示切替・音量操作** などを GUI から操作可能
- [ ] ランチャーから起動する **対象アプリ（中身は TODO）**

### 未決定・検討事項
- **載せるアプリの内容**: TODO
- **対象アプリの増やし方（決定）**
  - **初期は Docker を使わず、「マニフェスト（`manifest.json` / `app.toml`）＋通常プロセス起動」**を採用する。
  - 各アプリはリポジトリを分けて管理し、必要な依存分離はアプリ側（`venv` / ビルド済みバイナリ等）で行う。
  - （将来のオンラインサーバー・バックエンド系のみ Docker Compose を再検討する）

---

## 2. ハードウェア構成

| 機器 | 内容 | メモ / 確認事項 |
| :--- | :--- | :--- |
| 本体（兼サーバー予定） | Raspberry Pi 4 | RAM 容量は TODO。Pi 4 での描画性能を考慮してレンダラー選定が必要 |
| 操作デバイス | USB コントローラー | 接続時の自動認識、ボタン割り当て（決定・戻る・上下左右・システムメニュー）を決める |
| ストレージ | microSD 64GB | 書き込み負荷が高いと劣化しやすいため、ログ抑制や将来の SSD 化・バックアップも視野に |
| ディスプレイ | JAPANNEXT モニター | **DDC/CI（`ddcutil`）対応を確認済み**。入力切替・モニター音量を `ddcutil` で制御する |

### 安全性・実機確認メモ
- 音量は **モニター側** を `ddcutil`（DDC/CI）で制御する（実機で対象 VCP コード・応答速度・連続操作時の挙動を確認する）。
- 通信・制御が失敗してもランチャー全体が落ちないようにし、実機がない開発PCではモックで代替できるようにする。

---

## 3. 開発環境・ツール一覧

### 確定している方針
- **対象 OS**: Raspberry Pi OS（推奨 OS。64-bit 版を想定）
- **UI・ドキュメント言語**: 日本語
- **開発PC**: Windows（`c:\dev\app-launcher`）※ 実機（Pi 4）と異なるため、ハード制御はモック切り替え可能にする
- **開発PC ↔ 実機のコード転送**: GitHub 経由（Windows で push → Raspberry Pi 4 で `git pull`）
- **ランチャー本体の技術スタック（決定）**:
  - **フロントエンド（UI）**: **React + TypeScript + Vite**（`frontend/`、パッケージ管理は `npm`）
  - **バックエンド（API・アプリ起動・ハード制御）**: **Python + FastAPI + Uvicorn**（`backend/`、パッケージ管理は `python -m venv` + `pip`、`uv` も可）
  - **表示方式（Pi 4 本番想定）**: ゲーム機のように見せるため、本番ではタブ・アドレスバーのないフルスクリーン専用画面（まずは Chromium の `--kiosk` モード、将来は `pywebview` や Tauri で独立ウィンドウ化も可）
- **テスト・品質管理**:
  - フロントエンド: ESLint / TypeScript (`tsc --noEmit`) / Vitest
  - バックエンド: `ruff` / `pytest`

> フロントエンドとバックエンドの責務分担・処理フロー図の詳細は [docs/architecture.md](./docs/architecture.md) を参照してください。

### ディレクトリ構成（リポジトリ外に `apps/` を配置）

各アプリは別リポジトリとして管理するため、`app-launcher/` の中ではなく 1つ上の階層（`dev/apps/`）にクローンします。

```text
dev/
├── app-launcher/      # このリポジトリ
│   ├── frontend/      # React + TypeScript + Vite（ランチャー画面）
│   ├── backend/       # Python + FastAPI（マニフェスト読込・アプリ起動・ddcutil 制御）
│   │   ├── app/
│   │   │   ├── main.py    # 入口（ルーター登録・起動確認）
│   │   │   └── apps.py    # manifest.json 読込・アプリ一覧 API
│   │   └── tests/
│   ├── docs/          # 設計ドキュメント（architecture.md など）
│   ├── AGENTS.md      # エージェント向け常時ルール
│   └── .agents/       # カスタムエージェント・スキル定義
└── apps/              # 別リポジトリから clone するアプリ置き場（環境変数 APPS_DIR で変更可）
    └── mock-game/
        └── manifest.json
```

### アプリ配布・疎結合な管理（決定）
- 各アプリは独立したリポジトリにして、`dev/apps/<app-id>/manifest.json`（名前・説明・起動コマンド等）でランチャーに登録する。
- 依存分離が必要なアプリは、各アプリ側（`venv` やビルド済みバイナリ等）で完結させる（初期は Docker 不使用）。
- バックエンドは既定で「`app-launcher` の1つ上の `apps/`」を参照する。別の場所に置きたい場合は環境変数 `APPS_DIR` を指定する。

> （参考）市販のゲーム機・ランチャーで定番の技術: Steam Big Picture は Web/React（CEF）、EmulationStation / RetroArch は C++（SDL2）、Pegasus は Qt/QML、Playnite は C#（WPF）など。載せるゲーム本体は今後 Godot 4 等を別リポジトリで作ってランチャーから起動できる。

---

## 4. アーキテクチャ（ドラフト）

### データベース（DB）は必要か？（決定）
- **初期は不要**。設定やアプリ一覧は JSON / TOML のマニフェストファイルで管理する。
- 中期（履歴・スコア・設定が増えてきたら）は **SQLite**、将来（オンラインサーバー化・複数ユーザー対応）は **PostgreSQL** を検討する。

### 「画面」と「ハード制御」の分離とは？
UI のコードの中に `ddcutil` などのハード操作コマンドを直接書かず、間に **制御層（インターフェース）** を1枚挟む設計です。

```mermaid
flowchart LR
    UI["ランチャー画面 (UI)"] --> AppMgr["アプリ管理 (manifest 読込・起動/終了)"]
    UI --> HwIF["ハード制御インターフェース (音量・入力切替)"]
    HwIF --> Real["実機アダプター (Pi 4: ddcutil / wpctl 等)"]
    HwIF --> Mock["モックアダプター (開発PC・テスト用)"]
```

- **メリット**:
  1. 実機やモニターがつながっていない開発PCでも、UI の開発・テストが全部できる。
  2. モニターや制御コマンドが変わっても、差し替えるのは「実機アダプター」だけで済む（画面を直さなくていい）。
  3. 制御エラーやタイムアウト時の安全処理を一か所にまとめられる。

詳しい責務分担とシーケンス図は [docs/architecture.md](./docs/architecture.md) を参照してください。

### 画面の表示方式（ブラウザか、別ウィンドウか？）
開発中は普段のブラウザ（Chrome / Edge 等）で確認しますが、**本番（Raspberry Pi 4）ではアドレスバーやタブのない専用画面**として動かせます。

| 方式 | 特徴 | 向いている時期 |
| :--- | :--- | :--- |
| **Chromium キオスクモード（`--kiosk`）** | タブ・URLバーなしの全画面になり、見た目は完全にゲーム機風。追加技術が不要 | **まずはこれ（MVP / Step 3）** |
| **`pywebview` / Tauri（ネイティブウィンドウ）** | OS 上で独立した1つのアプリウィンドウとして起動できる（配布リリース向き） | **将来のアプリ配布時** |

どちらの場合も、今作っている React の画面コードはそのまま流用できます。

---

## 5. ローカル起動・テスト方法

### ① ローカルで起動して画面を確認する（Windows PowerShell）

**初回セットアップ（1回だけ）**

```powershell
# バックエンド（Python 仮想環境の作成と依存インストール）
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt

# フロントエンド（npm パッケージのインストール）
cd ..\frontend
npm install
```

**普段の起動（ターミナルを2つ開く）**

```powershell
# ターミナル1: バックエンド（FastAPI）
cd backend
.\.venv\Scripts\uvicorn.exe app.main:app --reload
```

```powershell
# ターミナル2: フロントエンド（React + Vite）
cd frontend
npm run dev
```

表示された URL（通常 `http://localhost:5173`）を開くとランチャー画面が表示されます。終了するときは各ターミナルで `Ctrl + C` を押します。

> **別フォルダのアプリ一覧を読み込みたい場合**
> 既定では `dev/apps/` を参照します。変更するときはバックエンド起動前に環境変数 `APPS_DIR` を設定してください（PowerShell 例: `$env:APPS_DIR="D:\my-apps"`）。

> **Raspberry Pi 4（Linux）での起動**
> 仮想環境のパスだけ `.venv/bin/python`・`.venv/bin/uvicorn` に読み替えて実行します。

### ② 自動テスト・品質チェック（ローカル実行）

変更したあとに、次のコマンドで壊れていないか確認できます。

#### バックエンド（`backend/` で実行）

| コマンド（Windows） | 何を確認するか |
| :--- | :--- |
| `.\.venv\Scripts\ruff.exe check .` | コードの書き方ミス・未使用インポート・整形ルールのチェック（リント） |
| `.\.venv\Scripts\pytest.exe -v` | API の応答や `manifest.json` 読み込みなどの自動テスト |

※ Linux / Raspberry Pi 4 では `.\.venv\Scripts\...` を `.venv/bin/...` に読み替えます。

#### フロントエンド（`frontend/` で実行）

| コマンド | 何を確認するか |
| :--- | :--- |
| `npm run lint` | ESLint によるコードの書き方・Hooks ルールのチェック |
| `npx tsc --noEmit` | TypeScript の型エラーチェック（ファイル出力なし） |
| `npm test -- --run` | Vitest による画面・表示ロジックの自動テスト（1回実行して終了） |
| `npm test` | Vitest のウォッチモード（ファイル保存のたびに自動再テスト） |
| `npm run build` | 型チェック ＋ 本番用ビルドが通るか確認（`dist/` を生成） |

### ③ テストの考え方（自動テストと手動確認の使い分け）
- **ローカルの自動テスト（`pytest` / `vitest`）**: 実際の `dev/apps/` やモニター（`ddcutil`）がなくても毎回同じ結果になるよう、一時フォルダ（`tmp_path`）やモック（偽の `fetch`）を使って検証します。
- **ローカルの手動確認**: バックエンド・フロントエンドを両方起動し、ブラウザ上で見た目・エラー表示・プロキシ経由の通信を確認します。
- **実機確認（Raspberry Pi 4）**: `ddcutil` の入力切替・音量制御、USB コントローラー実機の操作感、自動起動（キオスク表示）は実機で確認します。

---

## 6. マイルストーン

1. **Step 1: アプリ一覧画面の試作**
   - 採用フレームワークを決定する。
   - 日本語でアプリ一覧らしい画面を表示し、キーボード / USB コントローラーで選択できるようにする。
2. **Step 2: モックアプリ起動 ＋ ハード制御オプション**
   - `manifest.json` ベースのモックアプリを起動・終了してランチャーへ戻れるようにする。
   - 音量調整・モニター入力切替の UI を作り、モックで動作確認後、Pi 4 実機で疎通する（DDC/CI 対応状況もここで確認）。
3. **Step 3: ラズパイ4 自動起動（キオスク構成）**
   - Raspberry Pi 4 起動時にフルスクリーンでランチャーが自動起動するように設定する（systemd / デスクトップ autostart 等）。
   - コントローラーだけで操作が完結することを確認する。
4. **Step 4（将来）: 実アプリ追加・配布・オンライン対応**
   - 載せるアプリの本実装・追加運用。
   - アプリとしてのリリース形態、オンラインサーバー機能（API / DB / Docker 運用等）の設計。

---

## 7. 次に決めること（TODO）

- [x] ランチャー本体の技術スタック決定（**React + TypeScript + Vite / Python + FastAPI**）
- [ ] JAPANNEXT モニターの型番メモと、`ddcutil` での入力切替・音量 VCP コード実機確認
- [x] 音量は「モニター側（`ddcutil`）」を制御することに決定
- [x] 開発PC（Windows）↔ 実機（Raspberry Pi 4）の転送は GitHub 経由に決定
- [x] DB なし・マニフェスト方式（初期は Docker 不使用）に決定
- [x] 決まった内容を [AGENTS.md](./AGENTS.md)・[.agents/agents/code-reviewer.md](./.agents/agents/code-reviewer.md)・[.agents/skills/verify-app/SKILL.md](./.agents/skills/verify-app/SKILL.md) に反映
- [x] `frontend/`・`backend/` の最小ひな型作成（空のランチャー画面表示・ローカルテスト環境整備）
- [x] アプリ置き場をリポジトリ外の `dev/apps/` に分離（環境変数 `APPS_DIR` で変更可能）
- [ ] ブラウザ上での表示確認と、`dev/apps/` に最初のモックアプリを追加（マイルストーン Step 2）
