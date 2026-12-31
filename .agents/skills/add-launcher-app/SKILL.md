---
name: add-launcher-app
description: app-launcher の起動対象アプリをリポジトリ外の dev/apps/<app-id>/manifest.json として新規追加・登録し、バリデーションと一覧表示を確認するときに使う。
---

# 起動対象アプリの追加手順

`app-launcher` は DB や Docker を使わず、リポジトリ外の **`dev/apps/<app-id>/manifest.json`**（環境変数 `APPS_DIR` で変更可）によるマニフェスト方式でアプリを管理します。

## 手順

1. **既存スキーマの確認**
   - `backend/app/apps.py` の `AppItem` / `load_apps` および既存の `dev/apps/*/manifest.json` を確認し、実装されているスキーマ定義に合わせる。
   - フィールドを追加したい場合は、勝手に仕様を増やさず、まず最小限のフィールド案（`id`, `name`, `description`, `command`, `args`, `cwd`, `icon` など）を提示して確認する。
2. **ディレクトリと `manifest.json` の作成**
   - 各アプリは別リポジトリとして `dev/apps/<app-id>/`（小文字英数字とハイフン推奨）に配置・クローンする。
   - `manifest.json` を作成する。
     - `command` / `args` は配列形式で記述し、シェル文字列結合（`shell=True` 前提）を避ける。
     - Windows（開発PC）と Raspberry Pi 4 でパスが壊れないよう、絶対パスやユーザー名入りパスをハードコードしない。
     - 説明文（`name`, `description`）は日本語で書く。
3. **モック確認用の安全チェック**
   - 実機ハードを操作しないダミー起動コマンドまたはモック起動が用意されているか確認する。
   - 依存ライブラリが必要なアプリは、各アプリのリポジトリ側（`venv` やビルド済みバイナリ等）で完結させる前提にする。
4. **検証**
   - [verify-app](../verify-app/SKILL.md) の手順でリント・テストを実行し、一時フォルダを使ったマニフェスト読込テストと一覧表示に反映されることを確認する。
   - Raspberry Pi 4 上での実アプリ起動・終了後のランチャー復帰が未確認なら「未検証（実機確認が必要）」として報告する。
