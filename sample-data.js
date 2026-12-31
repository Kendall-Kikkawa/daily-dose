// Made-up data so the first version feels lived in. Nothing here is real.
import { addDays, dayNumber } from './logic.js';

const PARTNER_ANSWERS = {
  'What made you smile today?': 'A dog on the train wearing a tiny raincoat. I almost missed my stop.',
  'What’s one thing you’re looking forward to?': 'Our next Sunday with nowhere to be.',
  'What do you wish I’d been there for today?': 'The sunset on my walk home. It went fully pink.',
  'What’s a small thing you’re proud of this week?': 'I finally sent that email I kept putting off.',
  'What should we cook next time we’re together?': 'Dumplings, from scratch, badly.',
  'What song sounds like your day?': 'Something slow with a lot of piano.',
  'What’s taking up the most room in your head?': 'Work, mostly. Talking about it later would help.',
  'What’s a memory of us you came back to lately?': 'Getting lost and finding that noodle place.',
  'What would make tomorrow a little easier?': 'A good morning text before my first meeting.',
  'Where should we go for a slow weekend?': 'Somewhere with a porch and bad reception.',
};

export const emptyDay = () => ({ a: { done: [], answer: '' }, b: { done: [], answer: '' } });

// What Partner has "already done", so there is something to respond to.
export const sampleVisit = (question) => ({ done: ['h1', 'h2'], answer: PARTNER_ANSWERS[question] || '' });

export function sampleState(today) {
  const days = { [today]: emptyDay() };
  days[today].a.done = ['h1'];
  for (let i = 1; i <= 13; i += 1) {
    const missed = i === 4 || i >= 12;
    days[addDays(today, -i)] = {
      a: { done: missed ? [] : ['h1', 'h3'], answer: '' },
      b: { done: ['h2', 'h3'], answer: '' },
    };
  }
  return {
    version: 1,
    days,
    calls: [
      { id: 's1', date: addDays(today, -1), minutes: 42, note: 'Caught up while making dinner' },
      { id: 's2', date: addDays(today, -3), minutes: 18, note: '' },
      { id: 's3', date: addDays(today, -5), minutes: 75, note: 'Watched a movie together' },
      { id: 's4', date: addDays(today, -8), minutes: 30, note: 'Planned the next visit' },
    ],
  };
}

// Field names match the Oura API so real data can slot in later.
// Durations are in seconds, as Oura sends them.
export function sampleSleep(person, day) {
  const n = dayNumber(day) * 7 + (person === 'a' ? 3 : 31);
  const score = 66 + ((n * 13) % 27);
  const total = 21600 + ((score - 66) * 270) + ((n % 5) * 240);
  return {
    score,
    total_sleep_duration: total,
    deep_sleep_duration: Math.round(total * (0.15 + (n % 4) / 100)),
    rem_sleep_duration: Math.round(total * (0.2 + (n % 5) / 100)),
  };
}
