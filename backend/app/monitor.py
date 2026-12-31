"""モニター制御（入力切替・音量調節）のロジックと API ルーティング。

開発PC（Windows）や自動テストではモックを既定にして、
Raspberry Pi 4 実機だけ環境変数 MONITOR_MODE=ddcutil で切り替える。
"""

import os
import re
import subprocess
from dataclasses import dataclass
from typing import Protocol

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

# --- モニター設定の定数（実機の ddcutil capabilities で確認して必要ならここだけ直す） ---
VCP_INPUT_SOURCE = "60"
VCP_VOLUME = "62"
VOLUME_MIN = 0
VOLUME_MAX = 100
DDCUTIL_TIMEOUT_SECONDS = 5


@dataclass(frozen=True)
class InputSourceDef:
    """入力端子1つ分の定義。UI へ返す情報と ddcutil に渡す値を1か所で管理する。"""

    id: str
    label: str
    vcp_value: str


INPUT_SOURCES: tuple[InputSourceDef, ...] = (
    InputSourceDef(id="hdmi1", label="HDMI 1", vcp_value="0x11"),
    InputSourceDef(id="hdmi2", label="HDMI 2", vcp_value="0x12"),
    InputSourceDef(id="dp1", label="DisplayPort", vcp_value="0x0f"),
)
INPUT_SOURCE_BY_ID: dict[str, InputSourceDef] = {item.id: item for item in INPUT_SOURCES}
INPUT_ID_BY_VCP_VALUE: dict[str, str] = {
    item.vcp_value.lower(): item.id for item in INPUT_SOURCES
}


class MonitorControlError(Exception):
    """モニター制御コマンドが失敗・タイムアウトしたときに投げる例外。"""


class InputSourceItem(BaseModel):
    """フロントエンドの入力切替ボタン用に返す情報。"""

    id: str
    label: str


class MonitorStatus(BaseModel):
    """現在のモニター状態と選択可能な入力一覧。"""

    mode: str
    input_id: str | None
    volume: int | None
    inputs: list[InputSourceItem]


class SetInputRequest(BaseModel):
    input_id: str


class SetVolumeRequest(BaseModel):
    # 0〜100 の範囲外の値を API の入口で弾く
    volume: int = Field(ge=VOLUME_MIN, le=VOLUME_MAX)


def _input_items() -> list[InputSourceItem]:
    return [InputSourceItem(id=item.id, label=item.label) for item in INPUT_SOURCES]


class MonitorController(Protocol):
    """実機とモックを同じ方法で扱うための共通インターフェース。"""

    mode: str

    def get_status(self) -> MonitorStatus: ...

    def set_input(self, input_id: str) -> MonitorStatus: ...

    def set_volume(self, volume: int) -> MonitorStatus: ...


class MockMonitorController:
    """開発PC（Windows）やテスト用のモック。実機コマンドは実行しない。"""

    mode = "mock"

    def __init__(self, initial_input: str = "hdmi1", initial_volume: int = 50) -> None:
        self._input_id = initial_input
        self._volume = initial_volume

    def get_status(self) -> MonitorStatus:
        return MonitorStatus(
            mode=self.mode,
            input_id=self._input_id,
            volume=self._volume,
            inputs=_input_items(),
        )

    def set_input(self, input_id: str) -> MonitorStatus:
        self._input_id = input_id
        return self.get_status()

    def set_volume(self, volume: int) -> MonitorStatus:
        self._volume = volume
        return self.get_status()


class DdcutilMonitorController:
    """Raspberry Pi 4 向けの ddcutil 実機アダプター。"""

    mode = "ddcutil"

    def _run_ddcutil(self, args: list[str]) -> str:
        # shell=False かつタイムアウト付きで実行し、失敗時は MonitorControlError に統一する
        try:
            result = subprocess.run(
                ["ddcutil", *args],
                check=False,
                capture_output=True,
                text=True,
                timeout=DDCUTIL_TIMEOUT_SECONDS,
                shell=False,
            )
        except FileNotFoundError as exc:
            raise MonitorControlError("ddcutil コマンドが見つかりません。") from exc
        except subprocess.TimeoutExpired as exc:
            raise MonitorControlError("モニター制御がタイムアウトしました。") from exc
        except OSError as exc:
            raise MonitorControlError(f"モニター制御の実行に失敗しました: {exc}") from exc

        if result.returncode != 0:
            detail = result.stderr.strip() or result.stdout.strip() or "不明なエラー"
            raise MonitorControlError(f"ddcutil の実行に失敗しました: {detail}")
        return result.stdout

    def _get_current_input(self) -> str | None:
        # 例: "VCP code 0x60 (Input Source): HDMI-1 (sl=0x11)" から 0x11 を取り出す
        output = self._run_ddcutil(["getvcp", VCP_INPUT_SOURCE])
        match = re.search(r"sl=(0x[0-9a-fA-F]+)", output)
        if not match:
            return None
        return INPUT_ID_BY_VCP_VALUE.get(match.group(1).lower())

    def _get_current_volume(self) -> int | None:
        # 例: "VCP code 0x62 (Audio speaker volume): current value =    50, max value =   100"
        output = self._run_ddcutil(["getvcp", VCP_VOLUME])
        match = re.search(r"current value\s*=\s*(\d+)", output)
        if not match:
            return None
        return max(VOLUME_MIN, min(VOLUME_MAX, int(match.group(1))))

    def get_status(self) -> MonitorStatus:
        return MonitorStatus(
            mode=self.mode,
            input_id=self._get_current_input(),
            volume=self._get_current_volume(),
            inputs=_input_items(),
        )

    def set_input(self, input_id: str) -> MonitorStatus:
        target = INPUT_SOURCE_BY_ID[input_id]
        self._run_ddcutil(["setvcp", VCP_INPUT_SOURCE, target.vcp_value])
        return MonitorStatus(
            mode=self.mode,
            input_id=input_id,
            volume=self._get_current_volume(),
            inputs=_input_items(),
        )

    def set_volume(self, volume: int) -> MonitorStatus:
        self._run_ddcutil(["setvcp", VCP_VOLUME, str(volume)])
        return MonitorStatus(
            mode=self.mode,
            input_id=self._get_current_input(),
            volume=volume,
            inputs=_input_items(),
        )


def create_monitor_controller(mode: str | None = None) -> MonitorController:
    """環境変数 MONITOR_MODE に応じてアダプターを切り替える。既定は mock。"""
    selected = (mode if mode is not None else os.environ.get("MONITOR_MODE", "mock")).lower()
    if selected == "mock":
        return MockMonitorController()
    if selected == "ddcutil":
        return DdcutilMonitorController()
    raise ValueError(f"未対応の MONITOR_MODE です: {selected}")


# アプリ起動中は同じアダプターを使い回す（モックの状態をリクエスト間で保持するため）
monitor_controller: MonitorController = create_monitor_controller()

router = APIRouter(prefix="/api/monitor")


@router.get("", response_model=MonitorStatus)
def get_monitor_status() -> MonitorStatus:
    """現在のモニター入力・音量と選択肢一覧を返す。"""
    try:
        return monitor_controller.get_status()
    except MonitorControlError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc


@router.put("/input", response_model=MonitorStatus)
def update_monitor_input(request: SetInputRequest) -> MonitorStatus:
    """モニターの入力端子を切り替える。"""
    if request.input_id not in INPUT_SOURCE_BY_ID:
        raise HTTPException(
            status_code=400,
            detail=f"指定された入力端子に対応していません: {request.input_id}",
        )
    try:
        return monitor_controller.set_input(request.input_id)
    except MonitorControlError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc


@router.put("/volume", response_model=MonitorStatus)
def update_monitor_volume(request: SetVolumeRequest) -> MonitorStatus:
    """モニターの音量を変更する（0〜100）。"""
    try:
        return monitor_controller.set_volume(request.volume)
    except MonitorControlError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
