"""アプリ一覧の読み込みと API ルーティング。"""

import json
import os
from pathlib import Path

from fastapi import APIRouter
from pydantic import BaseModel

# 既定ではリポジトリの1つ上（dev/apps）を参照する。
# 別フォルダを使いたい場合は環境変数 APPS_DIR で上書きできる。
DEFAULT_APPS_DIR = Path(__file__).resolve().parents[3] / "apps"
APPS_DIR = Path(os.environ.get("APPS_DIR", str(DEFAULT_APPS_DIR)))

# APIRouter で「アプリ関連の窓口」だけをまとめて、main.py から読み込めるようにする
router = APIRouter(prefix="/api")


class AppItem(BaseModel):
    """ランチャー画面へ返すアプリ1件分の情報。"""

    id: str
    name: str
    description: str = ""


def load_apps(apps_dir: Path) -> list[AppItem]:
    """apps/<app-id>/manifest.json を読み込んで一覧を返す。"""
    if not apps_dir.exists():
        return []

    items: list[AppItem] = []
    # フォルダ名の昇順で安定して並ぶように sorted() を使う
    for manifest_path in sorted(apps_dir.glob("*/manifest.json")):
        try:
            data = json.loads(manifest_path.read_text(encoding="utf-8"))
            items.append(AppItem.model_validate(data))
        except (OSError, json.JSONDecodeError, ValueError):
            # 1つの壊れたマニフェストでランチャー全体が落ちないようにスキップする
            continue
    return items


@router.get("/apps", response_model=list[AppItem])
def list_apps() -> list[AppItem]:
    """登録済みアプリの一覧を返す。"""
    return load_apps(APPS_DIR)
