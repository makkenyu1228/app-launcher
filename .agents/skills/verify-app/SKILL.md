---
name: verify-app
description: app-launcher の frontend（React + TypeScript + Vite）と backend（Python + FastAPI）のリント・型チェック・ビルド・テストを実行し、結果をまとめるときに使う。
---

# 動作確認・検証手順

`app-launcher` の変更後に、開発PC（Windows）で安全に品質確認を行い、実機確認が必要な項目を切り分けるための手順です。

## 前提・安全ルール

- 検証時は必ず **モックアダプター** を使用し、実機 `ddcutil` や危険な外部プロセスを実行しない。
- `frontend/` または `backend/` がまだ作成されていない場合は、該当セクションをスキップして「未作成のため未実施」と報告する。

## 手順

1. **リポジトリ状態の確認**
   - `git status --short` と `git diff --stat` で変更ファイルを確認する。
2. **フロントエンド確認（`frontend/` が存在する場合）**
   - `frontend/` で以下を実行する（`package.json` の scripts に定義があるものを優先）：
     - リント: `npm run lint`
     - 型チェック: `npx tsc --noEmit`
     - テスト: `npm test -- --run`（Vitest の非ウォッチ実行）
     - ビルド: `npm run build`
3. **バックエンド確認（`backend/` が存在する場合）**
   - 仮想環境（`.venv` 等）を確認したうえで、`backend/` で以下を実行する：
     - リント: `ruff check .`
     - テスト: `pytest`（ハード制御はモックで検証されていること）
4. **マニフェスト確認（マニフェスト読込・スキーマを変更した場合）**
   - `backend/` のテスト（`tmp_path` 等の一時フォルダ）で正常系・不正 JSON スキップが通ることを確認する。
   - 実環境の `dev/apps/` を参照してテスト結果がブレないよう、テストコードでは一時ディレクトリを使う。
5. **結果の整理**
   - 実行したコマンドと成功 / 失敗（失敗時はエラー要点）を一覧で報告する。
   - 開発PC では確認できない項目を **「未検証（実機確認が必要）」** として明記する：
     - Raspberry Pi 4 上での起動・表示（Chromium キオスク / 自動起動）
     - JAPANNEXT モニターに対する `ddcutil` 入力切替・音量制御（対象 VCP コード含む）
     - USB コントローラー実機での操作感
     - 起動対象アプリからランチャー画面への復帰挙動
