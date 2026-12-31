import subprocess
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.monitor import (
    DdcutilMonitorController,
    MockMonitorController,
    MonitorControlError,
    create_monitor_controller,
)

client = TestClient(app)


@pytest.fixture(autouse=True)
def reset_mock_controller(monkeypatch: pytest.MonkeyPatch) -> None:
    # テスト同士で状態が混ざらないよう、毎回新しいモックに差し替える
    monkeypatch.setattr("app.monitor.monitor_controller", MockMonitorController())


def test_get_monitor_status_returns_mock_defaults() -> None:
    response = client.get("/api/monitor")
    assert response.status_code == 200
    data = response.json()
    assert data["mode"] == "mock"
    assert data["input_id"] == "hdmi1"
    assert data["volume"] == 50
    assert [item["id"] for item in data["inputs"]] == ["hdmi1", "hdmi2", "dp1"]


def test_update_monitor_input_success() -> None:
    response = client.put("/api/monitor/input", json={"input_id": "hdmi2"})
    assert response.status_code == 200
    assert response.json()["input_id"] == "hdmi2"


def test_update_monitor_input_rejects_unknown_id() -> None:
    response = client.put("/api/monitor/input", json={"input_id": "vga"})
    assert response.status_code == 400


def test_update_monitor_volume_success() -> None:
    response = client.put("/api/monitor/volume", json={"volume": 75})
    assert response.status_code == 200
    assert response.json()["volume"] == 75


@pytest.mark.parametrize("invalid_volume", [-1, 101])
def test_update_monitor_volume_rejects_out_of_range(invalid_volume: int) -> None:
    response = client.put("/api/monitor/volume", json={"volume": invalid_volume})
    assert response.status_code == 422


def test_monitor_api_returns_502_on_control_error(monkeypatch: pytest.MonkeyPatch) -> None:
    class FailingController(MockMonitorController):
        def set_volume(self, volume: int):
            raise MonitorControlError("テスト用エラー")

    monkeypatch.setattr("app.monitor.monitor_controller", FailingController())
    response = client.put("/api/monitor/volume", json={"volume": 20})
    assert response.status_code == 502
    assert "テスト用エラー" in response.json()["detail"]


def test_ddcutil_controller_calls_safe_command_array(monkeypatch: pytest.MonkeyPatch) -> None:
    calls: list[tuple[list[str], dict]] = []

    def fake_run(cmd: list[str], **kwargs):
        calls.append((cmd, kwargs))
        if cmd[1] == "getvcp" and cmd[2] == "60":
            return SimpleNamespace(
                returncode=0,
                stdout="VCP code 0x60 (Input Source): HDMI-1 (sl=0x11)\n",
                stderr="",
            )
        if cmd[1] == "getvcp" and cmd[2] == "62":
            return SimpleNamespace(
                returncode=0,
                stdout="VCP code 0x62 (Audio speaker volume): current value = 35, max value = 100\n",
                stderr="",
            )
        return SimpleNamespace(returncode=0, stdout="", stderr="")

    monkeypatch.setattr(subprocess, "run", fake_run)

    controller = DdcutilMonitorController()
    status = controller.set_volume(40)
    assert status.volume == 40
    assert status.input_id == "hdmi1"

    assert calls[0][0] == ["ddcutil", "setvcp", "62", "40"]
    assert calls[0][1]["shell"] is False
    assert calls[0][1]["timeout"] == 5


def test_ddcutil_controller_handles_timeout(monkeypatch: pytest.MonkeyPatch) -> None:
    def fake_timeout(cmd: list[str], **kwargs):
        raise subprocess.TimeoutExpired(cmd=cmd, timeout=5)

    monkeypatch.setattr(subprocess, "run", fake_timeout)

    controller = DdcutilMonitorController()
    with pytest.raises(MonitorControlError, match="タイムアウト"):
        controller.get_status()


def test_create_monitor_controller_rejects_unknown_mode() -> None:
    with pytest.raises(ValueError, match="未対応"):
        create_monitor_controller("unknown")
