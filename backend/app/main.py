"""app-launcher バックエンドの入口（FastAPI）。

各機能のルーターをまとめて登録する役割だけを持つ。
"""

from fastapi import FastAPI

from app.apps import router as apps_router
from app.monitor import router as monitor_router

app = FastAPI(title="app-launcher API")

# 機能ごとに分けた API（APIRouter）を本体に登録する
app.include_router(apps_router)
app.include_router(monitor_router)


@app.get("/api/health")
def health_check() -> dict[str, str]:
    """サーバーの起動確認用エンドポイント。"""
    return {"status": "ok"}
