import test from 'node:test';
import assert from 'node:assert/strict';
import { dateIn, addDays, weekStart, offsetMinutes, formatMinutes, streak, weekTotal, talkedOn } from '../logic.js';

const yes = { a: { done: ['h1'], answer: '' }, b: { done: [], answer: 'hi' } };
const half = { a: { done: ['h1'], answer: '' }, b: { done: [], answer: '' } };

test('each person has their own local date', () => {
  const now = new Date('2026-03-02T06:30:00Z');
  assert.equal(dateIn('America/New_York', now), '2026-03-02');
  assert.equal(dateIn('America/Los_Angeles', now), '2026-03-01');
});

test('day math crosses months, years and clock changes', () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2026-03-09', -1), '2026-03-08');
  assert.equal(weekStart('2026-03-01', 1), '2026-02-23');
  assert.equal(weekStart('2026-03-01', 0), '2026-03-01');
});

test('offsets handle half hours, midnight and seconds', () => {
  assert.equal(offsetMinutes('Asia/Kolkata', new Date('2026-03-01T18:30:45Z')), 330);
  assert.equal(offsetMinutes('America/New_York', new Date('2026-01-01T05:00:00Z')), -300);
});

test('streak forgives one missed day but not two', () => {
  const days = { '2026-03-10': yes, '2026-03-09': half, '2026-03-08': yes, '2026-03-05': yes };
  assert.equal(streak(days, '2026-03-10'), 2);
});

test('an unfinished day is not a missed day', () => {
  const days = { '2026-03-10': half, '2026-03-08': yes };
  assert.equal(streak(days, '2026-03-10'), 1);
  // Partner is still on the 9th and the 8th was missed.
  const behind = { '2026-03-09': half, '2026-03-07': yes };
  assert.equal(streak(behind, '2026-03-10', '2026-03-09'), 1);
  assert.equal(streak({}, '2026-03-10'), 0);
});

test('weekly total only counts this week', () => {
  const calls = [{ date: '2026-03-02', minutes: 40 }, { date: '2026-03-04', minutes: 25 }, { date: '2026-03-01', minutes: 90 }];
  assert.equal(weekTotal(calls, '2026-03-04', 1), 65);
  assert.equal(talkedOn(calls, '2026-03-04'), true);
  assert.equal(talkedOn(calls, '2026-03-05'), false);
  assert.equal(formatMinutes(65), '1h 5m');
  assert.equal(formatMinutes(120), '2h');
});
