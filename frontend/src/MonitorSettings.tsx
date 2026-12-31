import { useEffect, useRef, useState } from 'react';

type InputSourceItem = {
  id: string;
  label: string;
};

type MonitorStatus = {
  mode: string;
  input_id: string | null;
  volume: number | null;
  inputs: InputSourceItem[];
};

const VOLUME_STEP = 5;

export default function MonitorSettings() {
  const [isOpen, setIsOpen] = useState(false);
  const [status, setStatus] = useState<MonitorStatus | null>(null);
  const [volumeDraft, setVolumeDraft] = useState<number>(50);
  const [isLoading, setIsLoading] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const toggleButtonRef = useRef<HTMLButtonElement>(null);

  // メニューを開いたタイミングで現在のモニター状態を取得する
  useEffect(() => {
    if (!isOpen) {
      return;
    }

    let isMounted = true;

    async function fetchStatus() {
      setIsLoading(true);
      setErrorMessage(null);
      try {
        const response = await fetch('/api/monitor');
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }
        const data: MonitorStatus = await response.json();
        if (isMounted) {
          setStatus(data);
          setVolumeDraft(data.volume ?? 0);
        }
      } catch {
        if (isMounted) {
          setErrorMessage('モニター状態の取得に失敗しました。バックエンドを確認してください。');
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    }

    void fetchStatus();

    return () => {
      isMounted = false;
    };
  }, [isOpen]);

  // Escape キーでメニューを閉じ、設定ボタンにフォーカスを戻す
  useEffect(() => {
    if (!isOpen) {
      return;
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setIsOpen(false);
        toggleButtonRef.current?.focus();
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  function handleClose() {
    setIsOpen(false);
    toggleButtonRef.current?.focus();
  }

  async function handleSelectInput(inputId: string) {
    setIsUpdating(true);
    setErrorMessage(null);
    try {
      const response = await fetch('/api/monitor/input', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ input_id: inputId }),
      });
      if (!response.ok) {
        const errorBody = await response.json().catch(() => null);
        throw new Error(errorBody?.detail ?? `HTTP ${response.status}`);
      }
      const data: MonitorStatus = await response.json();
      setStatus(data);
      setVolumeDraft(data.volume ?? volumeDraft);
    } catch (error) {
      const detail = error instanceof Error ? error.message : '';
      setErrorMessage(detail ? `入力切替に失敗しました: ${detail}` : '入力切替に失敗しました。');
    } finally {
      setIsUpdating(false);
    }
  }

  async function saveVolume(nextVolume: number) {
    const clamped = Math.max(0, Math.min(100, nextVolume));
    setVolumeDraft(clamped);
    setIsUpdating(true);
    setErrorMessage(null);
    try {
      const response = await fetch('/api/monitor/volume', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ volume: clamped }),
      });
      if (!response.ok) {
        const errorBody = await response.json().catch(() => null);
        throw new Error(errorBody?.detail ?? `HTTP ${response.status}`);
      }
      const data: MonitorStatus = await response.json();
      setStatus(data);
      setVolumeDraft(data.volume ?? clamped);
    } catch (error) {
      const detail = error instanceof Error ? error.message : '';
      setErrorMessage(detail ? `音量の変更に失敗しました: ${detail}` : '音量の変更に失敗しました。');
    } finally {
      setIsUpdating(false);
    }
  }

  return (
    <div className="monitor-settings">
      {isOpen && (
        <section
          id="monitor-menu"
          className="monitor-menu"
          role="dialog"
          aria-label="モニター制御"
        >
          <div className="monitor-menu-header">
            <h2 className="monitor-menu-title">モニター制御</h2>
            {status?.mode === 'mock' && <span className="monitor-badge">モック動作中</span>}
            <button
              type="button"
              className="monitor-close-button"
              onClick={handleClose}
              aria-label="閉じる"
            >
              ×
            </button>
          </div>

          {isLoading && <p className="monitor-message">読み込み中...</p>}

          {errorMessage && (
            <p className="monitor-error" role="alert">
              {errorMessage}
            </p>
          )}

          {!isLoading && status && (
            <>
              <div className="monitor-section">
                <p className="monitor-label">入力切替</p>
                <div className="monitor-input-list">
                  {status.inputs.map((input) => {
                    const isSelected = input.id === status.input_id;
                    return (
                      <button
                        key={input.id}
                        type="button"
                        className={`monitor-input-button${isSelected ? ' is-selected' : ''}`}
                        aria-pressed={isSelected}
                        disabled={isUpdating}
                        onClick={() => void handleSelectInput(input.id)}
                      >
                        {input.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="monitor-section">
                <div className="monitor-volume-header">
                  <label htmlFor="monitor-volume-slider" className="monitor-label">
                    音量調節
                  </label>
                  <span className="monitor-volume-value">{volumeDraft}%</span>
                </div>
                <div className="monitor-volume-controls">
                  <button
                    type="button"
                    className="monitor-step-button"
                    aria-label="音量を下げる"
                    disabled={isUpdating || volumeDraft <= 0}
                    onClick={() => void saveVolume(volumeDraft - VOLUME_STEP)}
                  >
                    -{VOLUME_STEP}
                  </button>
                  <input
                    id="monitor-volume-slider"
                    type="range"
                    min={0}
                    max={100}
                    value={volumeDraft}
                    disabled={isUpdating}
                    onChange={(event) => setVolumeDraft(Number(event.target.value))}
                    // ドラッグ中に API を連打しないよう、操作が確定したタイミングで送信する
                    onPointerUp={() => void saveVolume(volumeDraft)}
                    onKeyUp={() => void saveVolume(volumeDraft)}
                    onBlur={() => {
                      if (status.volume !== volumeDraft) {
                        void saveVolume(volumeDraft);
                      }
                    }}
                  />
                  <button
                    type="button"
                    className="monitor-step-button"
                    aria-label="音量を上げる"
                    disabled={isUpdating || volumeDraft >= 100}
                    onClick={() => void saveVolume(volumeDraft + VOLUME_STEP)}
                  >
                    +{VOLUME_STEP}
                  </button>
                </div>
              </div>
            </>
          )}
        </section>
      )}

      <button
        ref={toggleButtonRef}
        type="button"
        className="settings-fab"
        aria-label="モニター設定"
        aria-expanded={isOpen}
        aria-controls="monitor-menu"
        onClick={() => setIsOpen((prev) => !prev)}
      >
        <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" fill="none">
          <path
            d="M12 15.25a3.25 3.25 0 1 0 0-6.5 3.25 3.25 0 0 0 0 6.5Z"
            stroke="currentColor"
            strokeWidth="2"
          />
          <path
            d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>
    </div>
  );
}
