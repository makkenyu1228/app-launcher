import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from './App';

describe('App', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('アプリが0件のとき空状態メッセージを表示する', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify([]), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    render(<App />);

    expect(screen.getByRole('heading', { name: 'アプリランチャー' })).toBeInTheDocument();
    expect(await screen.findByText('アプリがまだ登録されていません')).toBeInTheDocument();
  });

  it('APIから取得したアプリを表示する', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify([{ id: 'demo', name: 'デモアプリ', description: '動作確認用' }]),
        {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        },
      ),
    );

    render(<App />);

    expect(await screen.findByRole('button', { name: /デモアプリ/ })).toBeInTheDocument();
  });
});
