const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { WebSocket } = require('ws');
const { createApp } = require('../src/index');

describe('Task Manager API', () => {
  let server;
  let wss;
  let db;
  let baseUrl;
  let wsUrl;

  before(async () => {
    const appBundle = createApp({ dbPath: ':memory:' });
    db = appBundle.db;
    server = appBundle.server;
    wss = appBundle.wss;
    await new Promise((resolve) => {
      server.listen(0, '127.0.0.1', () => {
        const { port } = server.address();
        baseUrl = `http://127.0.0.1:${port}`;
        wsUrl = `ws://127.0.0.1:${port}`;
        resolve();
      });
    });
  });

  after(async () => {
    wss.close();
    await new Promise((resolve) => server.close(resolve));
    db.close();
  });

  async function api(path, options = {}) {
    const res = await fetch(`${baseUrl}${path}`, {
      headers: { 'Content-Type': 'application/json' },
      ...options,
    });
    const body = await res.json();
    return { status: res.status, body };
  }

  it('returns ok on /health and empty list initially', async () => {
    const health = await api('/health');
    assert.equal(health.status, 200);
    assert.equal(health.body.status, 'ok');

    const tasks = await api('/tasks');
    assert.equal(tasks.status, 200);
    assert.deepEqual(tasks.body, []);
  });

  it('validates invalid task payloads', async () => {
    const noTitle = await api('/tasks', {
      method: 'POST',
      body: JSON.stringify({ title: '   ', category: 'daily' }),
    });
    assert.equal(noTitle.status, 400);

    const badCategory = await api('/tasks', {
      method: 'POST',
      body: JSON.stringify({ title: 'Test', category: 'yearly' }),
    });
    assert.equal(badCategory.status, 400);

    const missingTime = await api('/tasks', {
      method: 'POST',
      body: JSON.stringify({
        title: 'Meditation',
        category: 'daily',
        reminder_enabled: true,
      }),
    });
    assert.equal(missingTime.status, 400);

    const missingWeekday = await api('/tasks', {
      method: 'POST',
      body: JSON.stringify({
        title: 'Church',
        category: 'weekly',
        reminder_enabled: true,
        reminder_time: '10:00',
      }),
    });
    assert.equal(missingWeekday.status, 400);

    const badMonthDay = await api('/tasks', {
      method: 'POST',
      body: JSON.stringify({
        title: 'Pay Bills',
        category: 'monthly',
        reminder_enabled: true,
        reminder_time: '10:00',
        day_of_month: 32,
      }),
    });
    assert.equal(badMonthDay.status, 400);
  });

  it('creates daily, weekly, and monthly tasks and filters by category', async () => {
    const daily = await api('/tasks', {
      method: 'POST',
      body: JSON.stringify({
        title: 'Meditation',
        category: 'daily',
        reminder_enabled: true,
        reminder_time: '06:00',
      }),
    });
    assert.equal(daily.status, 201);
    assert.equal(daily.body.reminder_enabled, true);
    assert.equal(daily.body.is_paused, false);

    const dailyNoReminder = await api('/tasks', {
      method: 'POST',
      body: JSON.stringify({
        title: 'Take Vitamins',
        category: 'daily',
        reminder_enabled: false,
      }),
    });
    assert.equal(dailyNoReminder.status, 201);
    assert.equal(dailyNoReminder.body.reminder_enabled, false);
    assert.equal(dailyNoReminder.body.reminder_time, null);

    const weekly = await api('/tasks', {
      method: 'POST',
      body: JSON.stringify({
        title: 'Go to Church',
        category: 'weekly',
        reminder_enabled: true,
        reminder_time: '10:00',
        day_of_week: 'Sunday',
      }),
    });
    assert.equal(weekly.status, 201);
    assert.equal(weekly.body.day_of_week, 'Sunday');

    const monthly = await api('/tasks', {
      method: 'POST',
      body: JSON.stringify({
        title: 'Pay Bills',
        category: 'monthly',
        reminder_enabled: true,
        reminder_time: '10:00',
        day_of_month: 1,
      }),
    });
    assert.equal(monthly.status, 201);
    assert.equal(monthly.body.day_of_month, 1);

    const dailyList = await api('/tasks/daily');
    assert.equal(dailyList.status, 200);
    assert.equal(dailyList.body.length, 2);

    const weeklyList = await api('/tasks/weekly');
    assert.equal(weeklyList.body.length, 1);

    const monthlyList = await api('/tasks/monthly');
    assert.equal(monthlyList.body.length, 1);

    const invalidCat = await api('/tasks/yearly');
    assert.equal(invalidCat.status, 400);
  });

  it('moves paused tasks to the bottom and back when unpaused', async () => {
    const before = await api('/tasks/daily');
    assert.equal(before.body[0].title, 'Meditation');
    assert.equal(before.body[1].title, 'Take Vitamins');

    // Pause Meditation -> should move below Take Vitamins
    const paused = await api(`/tasks/${before.body[0].id}/pause`, {
      method: 'PATCH',
    });
    assert.equal(paused.status, 200);
    assert.equal(paused.body.is_paused, true);

    const afterPause = await api('/tasks/daily');
    assert.equal(afterPause.body[0].title, 'Take Vitamins');
    assert.equal(afterPause.body[1].title, 'Meditation');
    assert.equal(afterPause.body[1].is_paused, true);

    // Unpause Meditation -> should move back to top (06:00 before no-time)
    const unpaused = await api(`/tasks/${paused.body.id}/pause`, {
      method: 'PATCH',
    });
    assert.equal(unpaused.status, 200);
    assert.equal(unpaused.body.is_paused, false);

    const afterUnpause = await api('/tasks/daily');
    assert.equal(afterUnpause.body[0].title, 'Meditation');
  });

  it('updates and deletes tasks cleanly', async () => {
    const weeklyList = await api('/tasks/weekly');
    const targetId = weeklyList.body[0].id;

    // Update weekly task to monthly -> clears day_of_week
    const updated = await api(`/tasks/${targetId}`, {
      method: 'PUT',
      body: JSON.stringify({
        title: 'Monthly Review',
        category: 'monthly',
        reminder_enabled: true,
        reminder_time: '09:30',
        day_of_month: 15,
      }),
    });
    assert.equal(updated.status, 200);
    assert.equal(updated.body.category, 'monthly');
    assert.equal(updated.body.day_of_week, null);
    assert.equal(updated.body.day_of_month, 15);

    const removed = await api(`/tasks/${targetId}`, { method: 'DELETE' });
    assert.equal(removed.status, 200);
    assert.equal(removed.body.deleted, true);

    const missing = await api(`/tasks/${targetId}`, { method: 'DELETE' });
    assert.equal(missing.status, 404);
  });

  it('broadcasts tasks_updated over WebSocket on task mutations', async () => {
    const client = new WebSocket(wsUrl);
    await new Promise((resolve, reject) => {
      client.once('open', resolve);
      client.once('error', reject);
    });

    const msgPromise = new Promise((resolve) => {
      client.once('message', (raw) => resolve(JSON.parse(raw.toString())));
    });

    const created = await api('/tasks', {
      method: 'POST',
      body: JSON.stringify({
        title: 'WS Sync Test',
        category: 'daily',
        reminder_enabled: false,
      }),
    });
    assert.equal(created.status, 201);

    const msg = await msgPromise;
    assert.equal(msg.type, 'tasks_updated');
    client.close();
  });
});
