import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import MonitorSettings from './MonitorSettings';

const initialStatus = {
  mode: 'mock',
  input_id: 'hdmi1',
  volume: 50,
  inputs: [
    { id: 'hdmi1', label: 'HDMI 1' },
    { id: 'hdmi2', label: 'HDMI 2' },
    { id: 'dp1', label: 'DisplayPort' },
  ],
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('MonitorSettings', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('設定ボタンでメニューを開き、入力切替と音量調節ができる', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(jsonResponse(initialStatus))
      .mockResolvedValueOnce(jsonResponse({ ...initialStatus, input_id: 'hdmi2' }))
      .mockResolvedValueOnce(jsonResponse({ ...initialStatus, input_id: 'hdmi2', volume: 55 }));

    render(<MonitorSettings />);

    fireEvent.click(screen.getByRole('button', { name: 'モニター設定' }));

    expect(await screen.findByRole('dialog', { name: 'モニター制御' })).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'HDMI 1' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByText('50%')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'HDMI 2' }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'HDMI 2' })).toHaveAttribute(
        'aria-pressed',
        'true',
      );
    });
    expect(fetchMock).toHaveBeenNthCalledWith(2, '/api/monitor/input', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ input_id: 'hdmi2' }),
    });

    fireEvent.click(screen.getByRole('button', { name: '音量を上げる' }));
    expect(await screen.findByText('55%')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenNthCalledWith(3, '/api/monitor/volume', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ volume: 55 }),
    });
  });

  it('API取得に失敗したときエラーメッセージを表示する', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      jsonResponse({ detail: '失敗' }, 502),
    );

    render(<MonitorSettings />);
    fireEvent.click(screen.getByRole('button', { name: 'モニター設定' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'モニター状態の取得に失敗しました',
    );
  });

  it('Escapeキーでメニューを閉じられる', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(jsonResponse(initialStatus));

    render(<MonitorSettings />);
    const toggleButton = screen.getByRole('button', { name: 'モニター設定' });
    fireEvent.click(toggleButton);

    expect(await screen.findByRole('dialog', { name: 'モニター制御' })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'モニター制御' })).not.toBeInTheDocument();
  });
});
