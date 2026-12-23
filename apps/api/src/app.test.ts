import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from './app.js';
import { createStore } from './store.js';

let baseUrl = '';
let server: ReturnType<ReturnType<typeof createApp>['listen']>;

beforeAll(async () => {
  const store = createStore({ localFilePath: null });
  const app = createApp(store);
  await new Promise<void>((resolve) => {
    server = app.listen(0, () => {
      const addr = server.address() as AddressInfo;
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

describe('HustleHack API v1', () => {
  it('returns healthy status and ecosystem metadata', async () => {
    const res = await fetch(`${baseUrl}/health`);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { status: string; ecosystem: string[] };
    expect(body.status).toBe('ok');
    expect(body.ecosystem).toContain('juicedUP');
    expect(body.ecosystem).toContain('ejesse.com');
  });

  it('bootstraps seeded hustles, habits, streaks, and heatmap', async () => {
    const res = await fetch(`${baseUrl}/api/v1/bootstrap`);
    expect(res.status).toBe(200);
    const data = (await res.json()) as {
      hustles: unknown[];
      habits: { id: string }[];
      heatmap: unknown[];
      todayLocalDate: string;
    };
    expect(data.hustles.length).toBeGreaterThanOrEqual(3);
    expect(data.habits.length).toBeGreaterThanOrEqual(4);
    expect(data.heatmap).toHaveLength(91);

    // Check in a habit and verify undo
    const habitId = data.habits[0]!.id;
    const logRes = await fetch(`${baseUrl}/api/v1/habit-logs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        habitId,
        localDate: data.todayLocalDate,
        status: 'done',
        note: 'Shipped test',
      }),
    });
    expect(logRes.status).toBe(201);

    const undoRes = await fetch(
      `${baseUrl}/api/v1/habit-logs?habitId=${encodeURIComponent(habitId)}&localDate=${encodeURIComponent(data.todayLocalDate)}`,
      { method: 'DELETE' }
    );
    expect(undoRes.status).toBe(204);
  });

  it('creates a focus sprint session and rejects invalid payloads', async () => {
    const boot = (await (await fetch(`${baseUrl}/api/v1/bootstrap`)).json()) as {
      hustles: { id: string }[];
    };
    const now = new Date();
    const start = new Date(now.getTime() - 25 * 60_000);
    const okRes = await fetch(`${baseUrl}/api/v1/focus-sessions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        hustleId: boot.hustles[0]!.id,
        durationMinutes: 25,
        startedAt: start.toISOString(),
        endedAt: now.toISOString(),
        reflection: 'Finished API integration tests',
      }),
    });
    expect(okRes.status).toBe(201);

    const badRes = await fetch(`${baseUrl}/api/v1/focus-sessions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ hustleId: '', durationMinutes: 999 }),
    });
    expect(badRes.status).toBe(400);
  });
});
