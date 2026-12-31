import test from 'node:test';
import assert from 'node:assert/strict';
import { as, makeDatabase, rpc } from './helpers.js';

const TABLES = ['members', 'habits', 'checks', 'answers', 'answered', 'calls'];
const today = new Date().toISOString().slice(0, 10);

test('strangers and signed-out visitors get nothing', async () => {
  const db = await makeDatabase();
  await rpc(db, 'a', 'set_check', { p_day: today, p_habit: 'h1', p_done: true });
  await rpc(db, 'a', 'save_answer', { p_day: today, p_body: 'secret' });
  assert.equal(await rpc(db, 'stranger', 'snapshot'), null);
  await assert.rejects(rpc(db, 'nobody', 'snapshot'), /permission denied/);
  for (const table of TABLES) {
    assert.deepEqual(await as(db, 'stranger', `select * from public.${table}`), [], table);
    await assert.rejects(as(db, 'nobody', `select * from public.${table}`), /permission denied/, table);
  }
  const writes = {
    set_check: { p_day: today, p_habit: 'h1', p_done: true },
    save_answer: { p_day: today, p_body: 'hi' },
    save_call: { p_id: 'x', p_day: today, p_minutes: 5, p_note: '' },
    delete_call: { p_id: 'x' },
    save_habits: { p_habits: JSON.stringify([]) },
    set_city: { p_side: 'a', p_city: 'X', p_zone: 'Y' },
  };
  for (const [fn, args] of Object.entries(writes)) {
    await assert.rejects(rpc(db, 'stranger', fn, args), /not linked/, fn);
    await assert.rejects(rpc(db, 'nobody', fn, args), /permission denied/, fn);
  }
});

test('even the two of us cannot write to tables directly', async () => {
  const db = await makeDatabase();
  for (const table of TABLES) {
    await assert.rejects(as(db, 'a', `delete from public.${table}`), /permission denied/, table);
  }
  await assert.rejects(as(db, 'a', `insert into public.checks values ('b', '${today}', 'h1')`), /permission denied/);
});

test('checks belong to whoever made them', async () => {
  const db = await makeDatabase();
  await rpc(db, 'a', 'set_check', { p_day: today, p_habit: 'h1', p_done: true });
  await rpc(db, 'a', 'set_check', { p_day: today, p_habit: 'h1', p_done: true });
  await rpc(db, 'b', 'set_check', { p_day: today, p_habit: 'h1', p_done: false }); // can't undo a's
  assert.deepEqual((await rpc(db, 'b', 'snapshot')).checks, [{ side: 'a', day: today, habit: 'h1' }]);
  await rpc(db, 'a', 'set_check', { p_day: today, p_habit: 'h1', p_done: false });
  assert.deepEqual((await rpc(db, 'b', 'snapshot')).checks, []);
});

test('answers stay sealed until both are in, then lock', async () => {
  const db = await makeDatabase();
  await rpc(db, 'a', 'save_answer', { p_day: today, p_body: 'first try' });
  await rpc(db, 'a', 'save_answer', { p_day: today, p_body: ' final ' });

  const before = await rpc(db, 'b', 'snapshot');
  assert.deepEqual(before.answered, [{ side: 'a', day: today }]);
  assert.deepEqual(before.answers, []);
  assert.deepEqual(await as(db, 'b', 'select * from public.answers'), []);

  await rpc(db, 'b', 'save_answer', { p_day: today, p_body: 'mine' });
  for (const who of ['a', 'b']) {
    const { answers } = await rpc(db, who, 'snapshot');
    assert.deepEqual(answers.map((x) => x.body).sort(), ['final', 'mine']);
  }
  await assert.rejects(rpc(db, 'a', 'save_answer', { p_day: today, p_body: 'changed my mind' }), /already open/);
});

test('answering one day does not open another', async () => {
  const db = await makeDatabase();
  await rpc(db, 'a', 'save_answer', { p_day: '2026-01-02', p_body: 'secret' });
  await rpc(db, 'b', 'save_answer', { p_day: '2026-01-01', p_body: 'other day' });
  const seen = await as(db, 'b', 'select body from public.answers');
  assert.deepEqual(seen, [{ body: 'other day' }]);
});

test('older days still count for the streak', async () => {
  const db = await makeDatabase();
  await rpc(db, 'a', 'set_check', { p_day: '2026-01-02', p_habit: 'h1', p_done: true });
  await rpc(db, 'a', 'set_check', { p_day: '2026-01-02', p_habit: 'h2', p_done: true });
  await rpc(db, 'b', 'save_answer', { p_day: '2026-01-02', p_body: 'hi' });
  const { showed_up: shown } = await rpc(db, 'a', 'snapshot');
  assert.deepEqual(shown.map((x) => x.side).sort(), ['a', 'b']);
});

test('calls, habits and cities are shared', async () => {
  const db = await makeDatabase();
  await rpc(db, 'a', 'save_call', { p_id: 'c1', p_day: today, p_minutes: 30, p_note: '' });
  await rpc(db, 'b', 'save_call', { p_id: 'c1', p_day: today, p_minutes: 45, p_note: 'dinner' });
  await assert.rejects(rpc(db, 'a', 'save_call', { p_id: 'c2', p_day: today, p_minutes: 0, p_note: '' }));
  await rpc(db, 'b', 'set_city', { p_side: 'a', p_city: 'Tokyo', p_zone: 'Asia/Tokyo' });

  await rpc(db, 'a', 'set_check', { p_day: today, p_habit: 'h1', p_done: true });
  const list = [{ id: 'h3', name: 'Water' }, { id: 'h2', name: 'Outside' }, { id: 'new', name: ' Stretch ' }];
  await rpc(db, 'b', 'save_habits', { p_habits: JSON.stringify(list) });
  await assert.rejects(rpc(db, 'b', 'save_habits', { p_habits: JSON.stringify(list.slice(1)) }), /3 to 5/);

  const s = await rpc(db, 'a', 'snapshot');
  assert.deepEqual(s.calls, [{ id: 'c1', date: today, minutes: 45, note: 'dinner' }]);
  assert.deepEqual(s.habits.map((h) => h.name), ['Water', 'Outside', 'Stretch']);
  assert.equal(s.members.find((m) => m.side === 'a').city, 'Tokyo');
  assert.equal(s.checks.length, 1); // a hidden habit keeps its history
  await rpc(db, 'a', 'delete_call', { p_id: 'c1' });
  assert.deepEqual((await rpc(db, 'b', 'snapshot')).calls, []);
});
