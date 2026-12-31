import { SUPABASE, LABELS, HABITS, TIME_ZONES, WEEK_STARTS_ON, TEMPERATURE_UNIT, QUESTIONS, CITIES } from './config.js';
import {
  dateIn, addDays, dayNumber, formatDay, formatMinutes, offsetMinutes, bothShowedUp, streak, weekTotal, talkedOn,
} from './logic.js';
import { emptyDay, sampleState, sampleVisit, sampleSleep } from './sample-data.js';
import { createLive } from './live.js';
import { describe, fetchWeather, isFresh, isUsable } from './weather.js';

const DEMO_STORE = 'daily-dose:v1';
const LIVE_STORE = 'daily-dose:live:v1';
const CAN_SYNC = Boolean(SUPABASE.url && SUPABASE.publishableKey);
const MIN_HABITS = 3;
const MAX_HABITS = 5;
const RECENT_CALLS = 3;

const $ = (selector) => document.querySelector(selector);
const app = $('#app');
const demo = $('#demo');
const sheet = $('#sheet');

const escapeMap = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (text) => String(text).replace(/[&<>"']/g, (c) => escapeMap[c]);

// ---------- State ----------

let state;
let live = null; // the connection to the other phone, or nothing in the demo
let syncStatus = 'ok';
let editing = false; // changing an answer that's already saved
let me = 'a'; // whose phone this is
let day; // the date on screen
let lookingBack = false; // finishing yesterday while the other person is still on it
let showAllCalls = false;
const drafts = {}; // half-written answers, so nothing gets lost mid-thought

const them = () => (me === 'a' ? 'b' : 'a');
const zoneOf = (person) => state.zones?.[person] || TIME_ZONES[person];
const placeOf = (person) => {
  const { city, zone } = zoneOf(person);
  return CITIES.find((c) => c[0] === city && c[1] === zone)?.[2];
};
const todayFor = (person) => dateIn(zoneOf(person).zone);
const habits = () => state.habits || HABITS.map((name, i) => ({ id: `h${i + 1}`, name }));
const questionFor = (date) => QUESTIONS[dayNumber(date) % QUESTIONS.length];
const record = () => {
  state.days[day] ||= emptyDay();
  return state.days[day];
};

// Sample data only: once a new day starts for Partner, pretend they've been by.
function visitFromPartner() {
  const date = todayFor('b');
  const r = state.days[date] ||= emptyDay();
  if (r.visited) return;
  r.visited = true;
  if (!r.b.done.length && !r.b.answer) r.b = sampleVisit(questionFor(date));
}

function save() {
  try {
    localStorage.setItem(live ? LIVE_STORE : DEMO_STORE, JSON.stringify(state));
  } catch { /* Private browsing: the app still works, it just won't remember. */ }
}

function loadDemo() {
  try {
    const saved = JSON.parse(localStorage.getItem(DEMO_STORE));
    if (saved?.version === 1) return saved;
  } catch { /* Fall through to fresh sample data. */ }
  // Start on a day that has begun for both people.
  return sampleState(['a', 'b'].map((p) => dateIn(TIME_ZONES[p].zone)).sort()[0]);
}

function pickDay() {
  const mine = todayFor(me);
  const theirs = todayFor(them());
  if (theirs >= mine) lookingBack = false;
  day = lookingBack ? theirs : mine;
}

const announce = (text) => { $('#announce').textContent = text; };

// ---------- Small pieces ----------

const icon = (path) => `<svg viewBox="0 0 24 24" aria-hidden="true">${path}</svg>`;
const ICONS = {
  settings: icon('<path d="M4 7h9m5 0h2M4 17h2m5 0h9"/><circle cx="15.5" cy="7" r="2.5"/><circle cx="8.5" cy="17" r="2.5"/>'),
  check: icon('<path d="m6 12.5 4 4 8-9"/>'),
  close: icon('<path d="m6 6 12 12M18 6 6 18"/>'),
  phone: icon('<path d="M6 4h3l1.5 4.5L8.5 10a12 12 0 0 0 5.5 5.5l1.5-2L20 15v3a2 2 0 0 1-2 2A14 14 0 0 1 4 6a2 2 0 0 1 2-2Z"/>'),
  sun: icon('<circle cx="12" cy="12" r="4"/><path d="M12 3v2m0 14v2M3 12h2m14 0h2M5.6 5.6 7 7m10 10 1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4"/>'),
  partly: icon('<path d="M9 4v1.5M4 9h1.5M5.5 5.5l1 1M12.5 5.5l-1 1M6.2 11.5A3.2 3.2 0 1 1 11.8 9M9.5 19h8a3.5 3.5 0 0 0 .3-7 5 5 0 0 0-9.5 1.2A3 3 0 0 0 9.5 19Z"/>'),
  cloud: icon('<path d="M7.5 18.5h9.5a4 4 0 0 0 .4-8A6 6 0 0 0 6 11.7a3.5 3.5 0 0 0 1.5 6.8Z"/>'),
  fog: icon('<path d="M4 8h12M8 12h12M4 16h12"/>'),
  rain: icon('<path d="M7.5 14.5H17a3.7 3.7 0 0 0 .4-7.3A6 6 0 0 0 6 8.2a3.2 3.2 0 0 0 1.5 6.3ZM8.5 18l-.8 2M12.5 18l-.8 2M16.5 18l-.8 2"/>'),
  snow: icon('<path d="M12 4v16M5 8l14 8M19 8 5 16"/>'),
  storm: icon('<path d="M7.5 14.5H17a3.7 3.7 0 0 0 .4-7.3A6 6 0 0 0 6 8.2a3.2 3.2 0 0 0 1.5 6.3ZM12.5 14l-2 3.5h3l-2 3.5"/>'),
  moon: icon('<path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10Z"/>'),
};

const label = (person) => (person === me ? LABELS.me : LABELS.them);
const tag = (person) => `<span class="who ${person}">${esc(label(person))}</span>`;

const relativeDay = (date) => {
  if (date === day) return lookingBack ? formatDay(date, { weekday: 'long' }) : 'Today';
  if (date === addDays(day, -1) && !lookingBack) return 'Yesterday';
  return formatDay(date, { weekday: 'short', month: 'short', day: 'numeric' });
};

function sky(hour) {
  if (hour >= 5 && hour < 8) return 'dawn';
  if (hour >= 8 && hour < 17) return 'day';
  if (hour >= 17 && hour < 20) return 'dusk';
  return 'night';
}

const timeIn = (zone) => new Intl.DateTimeFormat('en-US', { timeZone: zone, hour: 'numeric', minute: '2-digit' }).format(new Date());
const gapMinutes = () => offsetMinutes(zoneOf(them()).zone) - offsetMinutes(zoneOf(me).zone);

function gapText() {
  const gap = gapMinutes();
  if (!gap) return '';
  return `${formatMinutes(Math.abs(gap))} ${gap > 0 ? 'ahead' : 'behind'}`;
}

// ---------- Today screen ----------

function clockView(person) {
  const { city, zone } = zoneOf(person);
  const now = new Date();
  const time = timeIn(zone);
  const together = !gapMinutes(); // same time for both, so it's shown once, by the date
  const hour = Number(new Intl.DateTimeFormat('en-US', { timeZone: zone, hour: 'numeric', hourCycle: 'h23' }).format(now));
  const phase = sky(hour);
  const reading = state.weather?.[placeKey(person)];
  const weather = isUsable(reading) ? { ...reading, ...describe(reading.code) } : null;
  const light = weather ? weather.light : phase === 'dawn' || phase === 'day';
  const plainSky = !weather || weather.icon === 'clear' || (weather.icon === 'partly' && !light);
  const skyIcon = plainSky ? ICONS[light ? 'sun' : 'moon'] : ICONS[weather.icon];
  const grey = weather && !['clear', 'partly'].includes(weather.icon);
  const gap = person === me ? '' : gapText();
  return `<button class="clock ${phase} ${grey ? 'grey' : ''}" data-do="zone" data-person="${person}"
      aria-label="${esc(`${label(person)}: ${together ? '' : `${time} in `}${city}. ${weather ? `${weather.temp} degrees, ${weather.text}. ` : ''}${gap ? `${gap}. ` : ''}Change city`)}">
    <span class="clock-who">${esc(label(person))}${skyIcon}</span>
    ${together ? '' : `<span class="time">${time.replace(' ', ' <small>')}</small></span>`}
    ${together && weather ? `<span class="time">${weather.temp}°</span>` : ''}
    <span class="clock-city">${esc(city)}</span>
    ${weather ? `<span>${together ? '' : `${weather.temp}° `}${weather.text}</span>` : ''}
    ${gap ? `<span>${gap}</span>` : ''}
  </button>`;
}

const clocksView = () => clockView(me) + clockView(them());
const nowView = () => (gapMinutes() ? '' : `, ${timeIn(zoneOf(me).zone)}`);

// Redraws the clocks without losing keyboard focus.
function paintClocks() {
  const focused = $('#clocks').contains(document.activeElement) && document.activeElement.dataset.person;
  paint('clocks', 'now');
  if (focused) $(`#clocks [data-person="${focused}"]`).focus({ preventScroll: true });
}

const placeKey = (person) => String(placeOf(person));

// Quietly keeps the weather current. If it can't, the clocks still work.
let retryAfter = 0;

async function refreshWeather({ now = false } = {}) {
  if (!$('#clocks')) return;
  if (!now && Date.now() < retryAfter) return;
  const places = new Map(['a', 'b'].map((p) => [placeKey(p), placeOf(p)]));
  const readings = Object.fromEntries([...places.keys()].map((k) => [k, state.weather?.[k]]).filter(([, w]) => w));
  const due = [...places].filter(([key, place]) => place && !isFresh(readings[key]));
  if (!due.length) return;
  const results = await Promise.allSettled(due.map(([, place]) => fetchWeather(place, TEMPERATURE_UNIT)));
  const fetched = results.flatMap((r, i) => (r.status === 'fulfilled' ? [[due[i][0], r.value]] : []));
  // After a refusal, give the service a rest before asking again.
  retryAfter = fetched.length < due.length ? Date.now() + 10 * 60000 : 0;
  if (!fetched.length) return;
  state.weather = { ...readings, ...state.weather, ...Object.fromEntries(fetched) };
  save();
  paintClocks();
}

function dayNote() {
  const mine = todayFor(me);
  const theirs = todayFor(them());
  const name = (date) => formatDay(date, { weekday: 'long' });
  if (lookingBack) {
    return `<p class="note">You’re back on ${name(theirs)}, which is still open for both of you.
      <button class="link" data-do="look-back">Go to ${name(mine)}</button></p>`;
  }
  if (mine > theirs) {
    return `<p class="note">It’s already ${name(mine)} for you, so this is a fresh page. ${esc(LABELS.them)} is still on ${name(theirs)}.
      <button class="link" data-do="look-back">Finish ${name(theirs)}</button></p>`;
  }
  if (mine < theirs) return `<p class="note">It’s already ${name(theirs)} for ${esc(LABELS.them)}. You still have the rest of ${name(mine)}.</p>`;
  return '';
}

function streakView() {
  const openFrom = [todayFor('a'), todayFor('b')].sort()[0];
  const count = streak(state.days, day, openFrom);
  const both = bothShowedUp(state.days[day]);
  const week = Array.from({ length: 7 }, (_, i) => addDays(day, i - 6));
  const line = both ? 'You both showed up today.' : 'One small thing from each of you counts.';
  return `<div class="streak-text">
      <h2>${count ? `${count} ${count === 1 ? 'day' : 'days'} of showing up` : 'A fresh start'}</h2>
      <p>${lookingBack && both ? 'You both showed up.' : line}</p>
    </div>
    <ol class="week">${week.map((d) => {
    const done = bothShowedUp(state.days[d]);
    const status = done ? 'both showed up' : (d >= openFrom ? 'still open' : 'rest day');
    return `<li class="${done ? 'done' : ''}"><i></i><span aria-hidden="true">${formatDay(d, { weekday: 'narrow' })}</span>
        <span class="sr">${formatDay(d, { weekday: 'long' })}: ${status}</span></li>`;
  }).join('')}</ol>`;
}

function habitState(id) {
  const r = record();
  return { mine: r[me].done.includes(id), theirs: r[them()].done.includes(id) };
}

const habitLabel = (habit, { mine, theirs }) => `${habit.name}. You: ${mine ? 'done' : 'not yet'}. ${LABELS.them}: ${theirs ? 'done' : 'not yet'}.`;

function habitCount() {
  const list = habits();
  const both = list.filter((h) => { const s = habitState(h.id); return s.mine && s.theirs; }).length;
  return `${both} of ${list.length} done together`;
}

function habitsView() {
  return `<header><div><h2>Daily habits</h2><p id="habit-count">${habitCount()}</p></div>
      <button class="link" data-do="edit-habits">Edit</button></header>
    <div class="columns" aria-hidden="true">${tag(me)}${tag(them())}</div>
    <ul class="habits">${habits().map((habit) => {
    const s = habitState(habit.id);
    return `<li><button class="habit ${s.mine && s.theirs ? 'both' : ''}" data-do="habit" data-id="${habit.id}"
        aria-pressed="${s.mine}" aria-label="${esc(habitLabel(habit, s))}">
        <span class="habit-name">${esc(habit.name)}</span>
        <span class="capsule"><i class="half ${me} ${s.mine ? 'on' : ''}">${ICONS.check}</i><i class="half ${them()} ${s.theirs ? 'on' : ''}">${ICONS.check}</i></span>
      </button></li>`;
  }).join('')}</ul>`;
}

function questionView(reveal = false) {
  const r = record();
  const mine = r[me].answer;
  const theirs = r[them()].answer;
  const theirsIsIn = theirs || r[them()].answered;
  const head = `<header><div><p>Question of the day</p><h2 class="question">${esc(questionFor(day))}</h2></div></header>`;
  const answer = (person, text) => `<div class="answer ${person}">${tag(person)}<p>${esc(text)}</p></div>`;
  if (mine && theirs) {
    return `${head}<div class="answers ${reveal ? 'reveal' : ''}">${answer(me, mine)}${answer(them(), theirs)}</div>`;
  }
  if (mine && theirsIsIn) {
    return `${head}<div class="answers">${answer(me, mine)}
        <div class="answer sealed">${tag(them())}<p>${syncStatus === 'ok' ? 'They’ve answered too. Opening it now.' : 'They’ve answered too. It’ll open once you’re back online.'}</p></div></div>`;
  }
  if (mine && !editing) {
    // The other person's words are never put on the page before both answers are in.
    return `${head}<div class="answers">${answer(me, mine)}
        <div class="answer sealed">${tag(them())}<p>Not answered yet. You’ll both see it once they do.</p></div></div>
      <button class="link" data-do="edit-answer">Edit my answer</button>`;
  }
  return `${head}
    <p class="hint">${theirsIsIn ? `${esc(LABELS.them)} has answered. Add yours to open both.` : 'Neither answer shows until you’ve both written one.'}</p>
    <form data-form="answer">
      <label class="sr" for="answer">Your answer</label>
      <textarea id="answer" rows="3" maxlength="600" placeholder="Write whatever comes to mind">${esc(drafts[me + day] || '')}</textarea>
      <div class="row"><button class="primary" type="submit">Share my answer</button>
      ${editing ? '<button type="button" class="link" data-do="keep-answer">Keep as is</button>' : ''}</div>
    </form>`;
}

function sleepLevel(score) {
  if (score >= 85) return 'Optimal';
  if (score >= 70) return 'Good';
  if (score >= 60) return 'Fair';
  return 'Pay attention';
}

function sleepView() {
  if (live) {
    return `<header><div><h2>Last night’s sleep</h2><p>Oura is up next. Your real scores will show up here.</p></div></header>
      <div class="sleep">${[me, them()].map((p) => `<div class="sleeper ${p}">${tag(p)}<div class="ring empty"><svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="52"/></svg><span>Not yet</span></div></div>`).join('')}</div>`;
  }
  const minutes = (seconds) => formatMinutes(Math.round(seconds / 60));
  const one = (person) => {
    const s = sampleSleep(person, day);
    return `<div class="sleeper ${person}">
      ${tag(person)}
      <div class="ring" role="img" aria-label="Sleep score ${s.score} out of 100, ${sleepLevel(s.score)}">
        <svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="52" pathLength="100"/><circle class="value" cx="60" cy="60" r="52" pathLength="100" stroke-dasharray="${s.score} 100"/></svg>
        <strong>${s.score}</strong><span>${sleepLevel(s.score)}</span>
      </div>
      <dl><div><dt>Asleep</dt><dd>${minutes(s.total_sleep_duration)}</dd></div>
        <div><dt>Deep</dt><dd>${minutes(s.deep_sleep_duration)}</dd></div>
        <div><dt>REM</dt><dd>${minutes(s.rem_sleep_duration)}</dd></div></dl>
    </div>`;
  };
  return `<header><div><h2>Last night’s sleep</h2><p>Sample scores. Oura isn’t connected yet.</p></div></header>
    <div class="sleep">${one(me)}${one(them())}</div>`;
}

function callsView() {
  const calls = [...state.calls].sort((a, b) => b.date.localeCompare(a.date));
  const shown = showAllCalls ? calls : calls.slice(0, RECENT_CALLS);
  const talked = talkedOn(calls, day);
  const talkedText = lookingBack ? (talked ? 'You talked' : 'No call logged') : (talked ? 'You’ve talked today' : 'No call yet today');
  return `<header><div><h2>Calls</h2><p class="talked ${talked ? 'yes' : ''}">${talkedText}</p></div>
      <p class="total"><strong>${formatMinutes(weekTotal(calls, day, WEEK_STARTS_ON))}</strong> this week</p></header>
    ${shown.length ? `<ul class="calls">${shown.map((c) => `<li><button data-do="call" data-id="${esc(c.id)}">
        <span class="call-main"><span>${relativeDay(c.date)}</span>${c.note ? `<span class="call-note">${esc(c.note)}</span>` : ''}</span>
        <span class="call-length">${formatMinutes(c.minutes)}</span><span class="sr">Edit call</span></button></li>`).join('')}</ul>`
    : '<p class="hint">Your calls will show up here.</p>'}
    <div class="row"><button class="primary" data-do="call">${ICONS.phone}Log a call</button>
      ${calls.length > RECENT_CALLS ? `<button class="link" data-do="all-calls">${showAllCalls ? 'Show fewer' : `Show all ${calls.length}`}</button>` : ''}</div>`;
}

function syncView() {
  if (!live || syncStatus === 'ok') return '';
  if (live.pending()) return '<p class="note">Saved on this phone. It’ll sync when you’re back online.</p>';
  return '<p class="note">You’re offline, so this may be a little behind.</p>';
}

const SECTIONS = { sync: syncView, now: nowView, clocks: clocksView, note: dayNote, streak: streakView, habits: habitsView, question: questionView, sleep: sleepView, calls: callsView };

const painted = {}; // what each section last drew

const paint = (...names) => names.forEach((name) => {
  painted[name] = SECTIONS[name]();
  $(`#${name}`).innerHTML = painted[name];
});

// Leaves a section alone when nothing in it changed, so taps and animations aren't cut short.
const repaint = (...names) => paint(...names.filter((name) => SECTIONS[name]() !== painted[name]));

function render() {
  pickDay();
  editing = false;
  if (!live) visitFromPartner();
  app.innerHTML = `
    <header class="top"><div><p class="app-name">Daily Dose</p><h1>${formatDay(day, { weekday: 'long' })}<span>${formatDay(day, { month: 'long', day: 'numeric' })}<b id="now"></b></span></h1></div>
      <button class="icon-button" data-do="settings" aria-label="Settings">${ICONS.settings}</button></header>
    ${!live && me === 'b' ? '<p class="note">You’re seeing your partner’s phone. “You” is them here.</p>' : ''}
    <div id="sync"></div>
    <section id="clocks" class="clocks" aria-label="Local times"></section>
    <div id="note"></div>
    <section id="streak" class="card streak"></section>
    <section id="habits" class="card"></section>
    <section id="question" class="card"></section>
    <section id="sleep" class="card"></section>
    <section id="calls" class="card"></section>
    <p class="credit">Weather by <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo.com</a></p>`;
  paint(...Object.keys(SECTIONS));
  demo.hidden = Boolean(live);
  if (!live) demo.innerHTML = `<span>Demo as</span>${['a', 'b'].map((p) => `<button data-do="view-as" data-person="${p}" class="${p}" aria-pressed="${p === me}">${esc(p === 'a' ? LABELS.me : LABELS.them)}</button>`).join('')}`;
  save();
}

// ---------- Sheets ----------

let closeFocus; // where to put focus once a sheet closes

function openSheet(title, body) {
  const wasOpen = sheet.open;
  sheet.innerHTML = `<header><h2 id="sheet-title" tabindex="-1">${title}</h2>
    <button class="icon-button" data-do="close" aria-label="Close">${ICONS.close}</button></header>${body}`;
  if (!wasOpen) {
    const from = document.activeElement?.dataset;
    closeFocus = from?.do && Object.entries(from).map(([k, v]) => `[data-${k}="${CSS.escape(v)}"]`).join('');
    sheet.showModal();
  }
  sheet.scrollTop = 0;
  $('#sheet-title').focus(); // Avoids popping the keyboard open straight away.
}

function settingsSheet() {
  const theme = state.theme || 'auto';
  openSheet('Settings', `
    <fieldset class="segments"><legend>Appearance</legend>${['auto', 'light', 'dark'].map((t) => `<label><input type="radio" name="theme" value="${t}" ${t === theme ? 'checked' : ''}><span>${{ auto: 'Match phone', light: 'Light', dark: 'Dark' }[t]}</span></label>`).join('')}</fieldset>
    <ul class="menu">
      ${[me, them()].map((p) => `<li><button data-do="zone" data-person="${p}"><span>${p === me ? 'Your city' : `${esc(LABELS.them)}’s city`}</span><span>${esc(zoneOf(p).city)}</span></button></li>`).join('')}
      <li><button data-do="edit-habits"><span>Daily habits</span><span>${habits().length}</span></button></li>
      ${live ? `<li><button data-do="password"><span>Change password</span></button></li>
      <li><button data-do="sign-out" class="danger"><span>Sign out</span></button></li>`
    : `${CAN_SYNC ? '<li><button data-do="leave-demo"><span>Sign in and sync</span></button></li>' : ''}
      <li><button data-do="reset" class="danger"><span>Start over with sample data</span></button></li>`}
    </ul>
    <p class="hint">${live ? 'Only your two accounts can see what you add here.' : 'Everything you enter stays on this phone for now.'} Your two cities are used to look up the weather.</p>`);
}

const allZones = (() => {
  const known = new Set(CITIES.map(([, zone]) => zone));
  let zones = [];
  try { zones = Intl.supportedValuesOf('timeZone'); } catch { /* Older browser: the short list still works. */ }
  return [...CITIES, ...zones.filter((z) => z.includes('/') && !known.has(z)).map((z) => [z.split('/').slice(1).reverse().join(', ').replaceAll('_', ' '), z])];
})();

const plain = (text) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

function zoneOptions(person, query = '') {
  const q = plain(query.trim());
  const matches = q ? allZones.filter(([city, zone]) => plain(`${city} ${zone.replaceAll('_', ' ')}`).includes(q)).slice(0, 40) : CITIES;
  const current = zoneOf(person);
  const now = new Date();
  return matches.map(([city, zone]) => `<li><button data-do="set-zone" data-person="${person}" data-city="${esc(city)}" data-zone="${esc(zone)}"
      ${city === current.city && zone === current.zone ? 'aria-current="true"' : ''}><span>${esc(city)}</span>
      <span>${new Intl.DateTimeFormat('en-US', { timeZone: zone, hour: 'numeric', minute: '2-digit' }).format(now)}</span></button></li>`).join('')
    || '<li class="hint">No match. Try the biggest city nearby.</li>';
}

function zoneSheet(person) {
  openSheet(person === me ? 'Your city' : `${esc(LABELS.them)}’s city`, `
    <label class="sr" for="zone-search">Search cities</label>
    <input id="zone-search" type="search" placeholder="Search cities" autocomplete="off" data-person="${person}">
    <ul class="menu" id="zone-list">${zoneOptions(person)}</ul>`);
}

const habitField = (habit) => `<li><input name="habit" data-id="${esc(habit.id)}" value="${esc(habit.name)}" maxlength="40" aria-label="Habit name" placeholder="New habit" autocomplete="off">
  <button type="button" class="icon-button" data-do="remove-habit" aria-label="Remove habit">${ICONS.close}</button></li>`;

function habitsSheet() {
  openSheet('Daily habits', `<p class="hint">Pick ${MIN_HABITS} to ${MAX_HABITS}. You share the same list.</p>
    <form data-form="habits"><ul class="habit-fields">${habits().map(habitField).join('')}</ul>
    <button type="button" class="link" data-do="add-habit">Add a habit</button>
    <button class="primary wide" type="submit">Save habits</button></form>`);
  syncHabitButtons();
}

function syncHabitButtons() {
  const count = sheet.querySelectorAll('.habit-fields li').length;
  sheet.querySelector('[data-do="add-habit"]').disabled = count >= MAX_HABITS;
  sheet.querySelectorAll('[data-do="remove-habit"]').forEach((b) => { b.disabled = count <= MIN_HABITS; });
}

function callSheet(id) {
  const call = state.calls.find((c) => c.id === id);
  const latest = [day, call?.date || day].sort()[1];
  openSheet(call ? 'Edit call' : 'Log a call', `<form data-form="call" data-id="${esc(id || '')}">
    <label for="call-date">Date</label>
    <input id="call-date" type="date" required max="${latest}" value="${call?.date || day}">
    <label for="call-minutes">Length in minutes</label>
    <input id="call-minutes" type="number" inputmode="numeric" min="1" max="1440" step="1" required value="${call?.minutes || 30}">
    <div class="chips">${[15, 30, 45, 60, 90].map((m) => `<button type="button" data-do="minutes" data-minutes="${m}">${formatMinutes(m)}</button>`).join('')}</div>
    <label for="call-note">Note (optional)</label>
    <input id="call-note" type="text" maxlength="120" value="${esc(call?.note || '')}" placeholder="What did you talk about?" autocomplete="off">
    <button class="primary wide" type="submit">Save call</button>
    ${call ? `<button type="button" class="link danger" data-do="delete-call" data-id="${esc(id)}">Delete call</button>` : ''}</form>`);
}

function passwordSheet() {
  openSheet('Change password', `<form data-form="password">
    <label for="new-password">New password</label>
    <input id="new-password" type="password" minlength="8" required autocomplete="new-password">
    <p class="hint">At least 8 characters.</p>
    <p class="error" id="password-error" role="alert"></p>
    <button class="primary wide" type="submit">Save password</button></form>`);
}

// ---------- Actions ----------

// Passes a change on to the other phone. In the demo there's nobody to tell.
const share = (fn, args) => live?.send(fn, args);

function toggleHabit(button) {
  const { id } = button.dataset;
  const mine = record()[me];
  mine.done = mine.done.includes(id) ? mine.done.filter((x) => x !== id) : [...mine.done, id];
  const s = habitState(id);
  const both = s.mine && s.theirs;
  const habit = habits().find((h) => h.id === id);
  // Updated in place, not redrawn, so the capsule can animate shut.
  button.setAttribute('aria-pressed', s.mine);
  button.setAttribute('aria-label', habitLabel(habit, s));
  button.querySelector('.half').classList.toggle('on', s.mine);
  button.classList.add('tapped');
  button.classList.toggle('both', both);
  button.classList.toggle('celebrate', both);
  $('#habit-count').textContent = habitCount();
  painted.habits = habitsView();
  share('set_check', { p_day: day, p_habit: id, p_done: s.mine });
  if (both) announce(`You both did it: ${habit.name}`);
  paint('streak');
  save();
}

const ACTIONS = {
  habit: toggleHabit,
  'view-as': (el) => {
    me = el.dataset.person;
    lookingBack = false;
    render();
    $(`#demo [data-person="${me}"]`).focus({ preventScroll: true });
  },
  'look-back': () => { lookingBack = !lookingBack; render(); window.scrollTo(0, 0); },
  settings: settingsSheet,
  zone: (el) => zoneSheet(el.dataset.person),
  'set-zone': ({ dataset }) => {
    state.zones = { a: zoneOf('a'), b: zoneOf('b'), [dataset.person]: { city: dataset.city, zone: dataset.zone } };
    share('set_city', { p_side: dataset.person, p_city: dataset.city, p_zone: dataset.zone });
    render();
    sheet.close();
    refreshWeather({ now: true });
  },
  'edit-habits': habitsSheet,
  'add-habit': () => {
    const list = sheet.querySelector('.habit-fields');
    list.insertAdjacentHTML('beforeend', habitField({ id: `h${Date.now()}`, name: '' }));
    syncHabitButtons();
    list.lastElementChild.querySelector('input').focus();
  },
  'remove-habit': (el) => { el.closest('li').remove(); syncHabitButtons(); },
  call: (el) => callSheet(el.dataset.id),
  minutes: (el) => { $('#call-minutes').value = el.dataset.minutes; },
  'delete-call': (el) => {
    state.calls = state.calls.filter((c) => c.id !== el.dataset.id);
    share('delete_call', { p_id: el.dataset.id });
    save();
    paint('calls');
    sheet.close();
  },
  'all-calls': () => { showAllCalls = !showAllCalls; paint('calls'); $('[data-do="all-calls"]').focus({ preventScroll: true }); },
  'edit-answer': () => {
    drafts[me + day] = record()[me].answer;
    editing = true; // the saved answer stays put until a new one replaces it
    paint('question');
    $('#answer').focus();
  },
  'keep-answer': () => {
    editing = false;
    delete drafts[me + day];
    paint('question');
  },
  password: passwordSheet,
  'sign-out': async (el) => {
    if (live.pending() && !el.dataset.sure) {
      el.dataset.sure = 'yes';
      el.firstElementChild.textContent = 'Some changes haven’t synced yet. Tap again to sign out anyway';
      return;
    }
    sheet.close();
    await live.signOut();
  },
  'try-demo': startDemo,
  'unlinked-sign-out': () => live.signOut(),
  'leave-demo': () => window.location.reload(),
  reset: (el) => {
    if (!el.dataset.sure) {
      el.dataset.sure = 'yes';
      el.firstElementChild.textContent = 'Tap again to clear what you’ve added';
      return;
    }
    const { theme } = state;
    try { localStorage.removeItem(DEMO_STORE); } catch { /* nothing saved */ }
    Object.keys(drafts).forEach((k) => delete drafts[k]);
    state = { ...loadDemo(), theme };
    render();
    sheet.close();
    refreshWeather({ now: true });
  },
  close: () => sheet.close(),
};

const FORMS = {
  answer: () => {
    const text = $('#answer').value.trim();
    if (!text) { $('#answer').focus(); return; }
    record()[me].answer = text;
    delete drafts[me + day];
    editing = false;
    save();
    paint('streak', 'question');
    if (record()[them()].answer) $('#question').innerHTML = questionView(true);
    share('save_answer', { p_day: day, p_body: text });
    announce(record()[them()].answer ? 'Both answers are open.' : `Answer saved. Waiting for ${LABELS.them}.`);
  },
  habits: (form) => {
    const fields = [...form.querySelectorAll('[name="habit"]')];
    const empty = fields.find((f) => !f.value.trim());
    if (empty) { empty.focus(); return; }
    state.habits = fields.map((f) => ({ id: f.dataset.id, name: f.value.trim() }));
    share('save_habits', { p_habits: state.habits });
    save();
    paint('habits');
    sheet.close();
  },
  call: (form) => {
    const { id } = form.dataset;
    const call = {
      id: id || `c${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      date: $('#call-date').value,
      minutes: Number($('#call-minutes').value),
      note: $('#call-note').value.trim(),
    };
    state.calls = [call, ...state.calls.filter((c) => c.id !== id)];
    share('save_call', { p_id: call.id, p_day: call.date, p_minutes: call.minutes, p_note: call.note });
    save();
    paint('calls');
    sheet.close();
  },
  'sign-in': async (form) => {
    const button = form.querySelector('[type="submit"]');
    button.disabled = true;
    $('#sign-in-error').textContent = '';
    const { error } = await live.signIn($('#email').value.trim(), $('#password').value);
    if (!error) return; // the sign-in itself moves us on
    button.disabled = false;
    $('#sign-in-error').textContent = error.status === 400
      ? 'That email and password don’t match. Try again?' : 'Couldn’t reach Daily Dose. Check your connection and try again.';
  },
  password: async (form) => {
    const button = form.querySelector('[type="submit"]');
    button.disabled = true;
    const { error } = await live.setPassword($('#new-password').value);
    if (!error) { sheet.close(); announce('Password changed'); return; }
    button.disabled = false;
    $('#password-error').textContent = error.status ? error.message : 'Couldn’t save that. Check your connection and try again.';
  },
};

document.addEventListener('click', (event) => {
  if (event.target === sheet) {
    if (event.clientY < sheet.getBoundingClientRect().top) sheet.close(); // tapped outside
    return;
  }
  const el = event.target.closest('[data-do]');
  if (el && !el.disabled) ACTIONS[el.dataset.do](el);
});

document.addEventListener('submit', (event) => {
  event.preventDefault();
  FORMS[event.target.dataset.form]?.(event.target);
});

document.addEventListener('input', ({ target }) => {
  if (target.id === 'answer') drafts[me + day] = target.value;
  if (target.id === 'zone-search') $('#zone-list').innerHTML = zoneOptions(target.dataset.person, target.value);
  if (target.name === 'theme') { state.theme = target.value; save(); applyTheme(); }
});

sheet.addEventListener('close', () => {
  if (closeFocus) document.querySelector(`#app ${closeFocus}`)?.focus({ preventScroll: true });
  sheet.innerHTML = '';
});

// ---------- Theme and clock ----------

const darkQuery = matchMedia('(prefers-color-scheme: dark)');

function applyTheme() {
  const dark = state.theme === 'dark' || (state.theme !== 'light' && darkQuery.matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  $('meta[name="theme-color"]').content = dark ? '#15141b' : '#f7f6fa';
}

function tick() {
  if (!$('#clocks')) return;
  const shown = day;
  const typing = document.activeElement?.id === 'answer' || sheet.open;
  if (!typing) {
    pickDay();
    if (day !== shown) { render(); return; }
    paint('note');
  }
  paintClocks();
}

function scheduleTick() {
  setTimeout(() => { tick(); if (!document.hidden) { refreshWeather(); live?.sync(); } scheduleTick(); }, 60000 - (Date.now() % 60000) + 50);
}

// ---------- Syncing ----------

const message = (body) => {
  demo.hidden = true;
  app.innerHTML = `<div class="welcome"><img src="icons/icon-192.png" alt="" width="72" height="72"><h1>Daily Dose</h1>${body}</div>`;
};

function showSignIn() {
  if (sheet.open) sheet.close();
  message(`<form data-form="sign-in">
      <label for="email">Email</label>
      <input id="email" type="email" required autocomplete="username" autocapitalize="none">
      <label for="password">Password</label>
      <input id="password" type="password" required autocomplete="current-password">
      <p class="error" id="sign-in-error" role="alert"></p>
      <button class="primary wide" type="submit">Sign in</button>
    </form>
    <button class="link" data-do="try-demo">Look around with sample data</button>`);
}

// Brings in what the other phone (or the server) knows.
function takeIn(data) {
  const first = !$('#clocks');
  const bothDone = () => (first ? [] : habits().filter((h) => { const s = habitState(h.id); return s.mine && s.theirs; }).map((h) => h.id));
  const open = () => !first && Boolean(record()[me].answer && record()[them()].answer);
  const doneBefore = bothDone();
  const openBefore = open();
  const oldCities = JSON.stringify(state.zones);

  Object.assign(state, data);
  me = data.me;
  syncStatus = 'ok';
  save();

  const typing = document.activeElement?.id === 'answer';
  const shown = day;
  if (!typing && !sheet.open) pickDay();
  if (first || day !== shown) { render(); refreshWeather({ now: first }); return; }

  repaint(...Object.keys(SECTIONS).filter((name) => name !== 'clocks' && !(name === 'question' && typing && !open())));
  paintClocks();
  if (open() && !openBefore) {
    $('#question').innerHTML = questionView(true);
    announce('Both answers are open.');
  }
  bothDone().filter((id) => !doneBefore.includes(id)).forEach((id) => {
    $(`.habit[data-id="${CSS.escape(id)}"]`).classList.add('celebrate');
    announce(`You both did it: ${habits().find((h) => h.id === id).name}`);
  });
  if (oldCities !== JSON.stringify(state.zones)) refreshWeather({ now: true });
}

function startDemo() {
  live = null;
  me = 'a';
  state = loadDemo();
  applyTheme();
  render();
  refreshWeather();
}

async function startLive() {
  let saved;
  try { saved = JSON.parse(localStorage.getItem(LIVE_STORE)); } catch { /* fetched fresh below */ }
  state = saved?.me ? saved : { days: {}, calls: [] };
  applyTheme();
  await new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'vendor/supabase.js';
    script.onload = resolve;
    script.onerror = reject;
    document.head.append(script);
  });
  const mine = createLive(SUPABASE, {
    onData: (data) => { if (live) takeIn(data); },
    onSignedIn: () => { if (live && !$('#clocks')) message('<p class="hint">Getting your day…</p>'); },
    onSignedOut: () => {
      if (!live) return;
      try { localStorage.removeItem(LIVE_STORE); } catch { /* nothing saved */ }
      state = { days: {}, calls: [], theme: state.theme };
      showSignIn();
    },
    onStatus: (status) => {
      if (!live) return;
      syncStatus = status;
      if (status === 'unlinked') {
        message('<p class="hint">This account isn’t linked yet. Run <b>link-accounts.sql</b> in Supabase, then open the app again.</p><button class="link" data-do="unlinked-sign-out">Sign out</button>');
      } else if ($('#clocks')) repaint('sync');
      else if (status !== 'ok') message('<p class="hint">Can’t reach Daily Dose right now. It’ll keep trying.</p>');
    },
  });
  live = mine;
  if (saved?.me) { // show the last known day straight away, even offline
    me = saved.me;
    render();
    refreshWeather();
  }
}

if (CAN_SYNC) startLive().catch(() => message('<p class="hint">Something didn’t load. Close the app and open it again.</p>'));
else startDemo();

darkQuery.addEventListener('change', applyTheme);
scheduleTick();
window.addEventListener('online', () => live?.sync());
document.addEventListener('visibilitychange', () => { if (!document.hidden) { tick(); refreshWeather(); live?.sync(); } });
document.addEventListener('touchstart', () => {}, { passive: true }); // lets iPhone show pressed states

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
