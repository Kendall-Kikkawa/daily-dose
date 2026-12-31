// Date, streak and total rules. No screen code here, so it is easy to test.
// Days are 'YYYY-MM-DD' strings. Each person logs into their own local date.

const DAY_MS = 86400000;
const utc = (day) => Date.parse(`${day}T00:00:00Z`);

export function dateIn(zone, now = new Date()) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' })
      .formatToParts(now).map((p) => [p.type, p.value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}`;
}

export const addDays = (day, n) => new Date(utc(day) + n * DAY_MS).toISOString().slice(0, 10);

export const dayNumber = (day) => Math.round(utc(day) / DAY_MS);

export function weekStart(day, startsOn = 1) {
  const back = (new Date(utc(day)).getUTCDay() - startsOn + 7) % 7;
  return addDays(day, -back);
}

export const formatDay = (day, options) =>
  new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', ...options }).format(new Date(utc(day)));

export function formatMinutes(total) {
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (!h) return `${m}m`;
  return m ? `${h}h ${m}m` : `${h}h`;
}

export function offsetMinutes(zone, now = new Date()) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric',
    }).formatToParts(now).map((x) => [x.type, Number(x.value)]),
  );
  return Math.round((Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - Math.floor(now / 60000) * 60000) / 60000);
}

// Showing up means one habit checked or the question answered. Small counts.
export const showedUp = (record, person) =>
  Boolean(record?.[person] && (record[person].done.length || record[person].answer || record[person].answered));

export const bothShowedUp = (record) => showedUp(record, 'a') && showedUp(record, 'b');

// Counts days both people showed up. One missed day is forgiven; two in a row
// start a new streak. Days from `openFrom` on are still in progress for at
// least one person, so they never count as missed.
export function streak(days, today, openFrom = today) {
  let count = 0;
  let missed = 0;
  for (let day = today; missed < 2; day = addDays(day, -1)) {
    if (bothShowedUp(days[day])) {
      count += 1;
      missed = 0;
    } else if (day < openFrom) {
      missed += 1;
    }
  }
  return count;
}

export function weekTotal(calls, today, startsOn = 1) {
  const start = weekStart(today, startsOn);
  return calls
    .filter((c) => weekStart(c.date, startsOn) === start)
    .reduce((sum, c) => sum + c.minutes, 0);
}

// A partner further east may log a call under tomorrow's date. It still counts.
export const talkedOn = (calls, today) => calls.some((c) => c.date >= today);
