from pathlib import Path

from fastapi.testclient import TestClient

from app.apps import load_apps
from app.main import app

client = TestClient(app)


def test_health_check() -> None:
    response = client.get("/api/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_list_apps_returns_empty_list_when_dir_missing(tmp_path: Path, monkeypatch) -> None:
    # 実環境の dev/apps の中身にテスト結果が左右されないよう、空の一時パスに差し替える
    missing_dir = tmp_path / "missing-apps"
    monkeypatch.setattr("app.apps.APPS_DIR", missing_dir)

    response = client.get("/api/apps")
    assert response.status_code == 200
    assert response.json() == []


def test_load_apps_skips_invalid_manifest(tmp_path: Path) -> None:
    # 正常なアプリと壊れたアプリを両方置いて、正常な方だけ読めることを確認する
    valid_dir = tmp_path / "sample-app"
    valid_dir.mkdir()
    (valid_dir / "manifest.json").write_text(
        '{"id": "sample-app", "name": "サンプルアプリ", "description": "テスト用"}',
        encoding="utf-8",
    )

    broken_dir = tmp_path / "broken-app"
    broken_dir.mkdir()
    (broken_dir / "manifest.json").write_text("{broken json", encoding="utf-8")

    apps = load_apps(tmp_path)
    assert len(apps) == 1
    assert apps[0].id == "sample-app"
    assert apps[0].name == "サンプルアプリ"
