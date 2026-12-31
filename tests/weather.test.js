import test from 'node:test';
import assert from 'node:assert/strict';
import { describe, fetchWeather, isFresh, isUsable } from '../weather.js';
import { CITIES, TIME_ZONES } from '../config.js';

test('weather codes read as plain words', () => {
  const text = (code) => describe(code).text;
  assert.deepEqual([0, 2, 3, 48, 55, 65, 81, 86, 99].map(text),
    ['Clear', 'Partly cloudy', 'Cloudy', 'Foggy', 'Drizzle', 'Rain', 'Rain', 'Snow', 'Thunderstorm']);
});

test('readings refresh after half an hour and hide after three', () => {
  const w = { at: 0 };
  assert.equal(isFresh(w, 29 * 60000), true);
  assert.equal(isFresh(w, 31 * 60000), false);
  assert.equal(isUsable(w, 179 * 60000), true);
  assert.equal(isUsable(w, 181 * 60000), false);
  assert.equal(isUsable(undefined), false);
});

test('a bad reply is an error, not a zero-degree day', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => new Response('{"current":{}}'));
  await assert.rejects(fetchWeather([1, 2], 'fahrenheit'));
});

test('every listed city has a real zone and position', () => {
  for (const [city, zone, place] of CITIES) {
    new Intl.DateTimeFormat('en-US', { timeZone: zone });
    assert.ok(Math.abs(place[0]) <= 90 && Math.abs(place[1]) <= 180, city);
  }
  for (const { city, zone } of Object.values(TIME_ZONES)) {
    assert.ok(CITIES.some((c) => c[0] === city && c[1] === zone), city);
  }
});
