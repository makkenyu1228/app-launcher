import { useEffect, useState } from 'react';
import MonitorSettings from './MonitorSettings';

// バックエンド (/api/apps) から受け取るアプリ1件分の型
type AppItem = {
  id: string;
  name: string;
  description: string;
};

export default function App() {
  const [apps, setApps] = useState<AppItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    // 画面が閉じられた後に setState が走らないようにするためのフラグ
    let isMounted = true;

    async function fetchApps() {
      try {
        const response = await fetch('/api/apps');
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }
        const data: AppItem[] = await response.json();
        if (isMounted) {
          setApps(data);
        }
      } catch {
        if (isMounted) {
          setErrorMessage(
            'アプリ一覧の取得に失敗しました。バックエンドが起動しているか確認してください。',
          );
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    }

    void fetchApps();

    return () => {
      isMounted = false;
    };
  }, []);

  return (
    <div className="launcher">
      <header className="launcher-header">
        <h1>アプリランチャー</h1>
        <p className="launcher-subtitle">起動したいアプリを選んでください</p>
      </header>

      <main className="launcher-main">
        {isLoading && <p className="status-message">読み込み中...</p>}

        {!isLoading && errorMessage && (
          <section className="empty-card" aria-live="polite">
            <p className="empty-title">接続できませんでした</p>
            <p className="empty-description">{errorMessage}</p>
          </section>
        )}

        {!isLoading && !errorMessage && apps.length === 0 && (
          <section className="empty-card" aria-live="polite">
            <p className="empty-title">アプリがまだ登録されていません</p>
            <p className="empty-description">
              <code>dev/apps/&lt;app-id&gt;/manifest.json</code> を追加すると、ここに表示されます。
            </p>
          </section>
        )}

        {!isLoading && !errorMessage && apps.length > 0 && (
          <ul className="app-grid">
            {apps.map((app) => (
              <li key={app.id}>
                <button type="button" className="app-card">
                  <span className="app-name">{app.name}</span>
                  {app.description && <span className="app-description">{app.description}</span>}
                </button>
              </li>
            ))}
          </ul>
        )}
      </main>

      <MonitorSettings />
    </div>
  );
}
