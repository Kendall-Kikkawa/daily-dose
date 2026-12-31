// The easy-to-edit bits. Change the text here, save, and refresh.
// (Habits and time zones can also be changed inside the app.)

export const LABELS = { me: 'You', them: 'Partner' };

// 3 to 5 shared habits.
export const HABITS = [
  'Move a little',
  'Get outside',
  'Drink enough water',
  'Read a few pages',
];

// a = the "You" side of the demo switch, b = the "Partner" side.
export const TIME_ZONES = {
  a: { city: 'New York', zone: 'America/New_York' },
  b: { city: 'Los Angeles', zone: 'America/Los_Angeles' },
};

// 0 = weeks start on Sunday, 1 = Monday. Used for the weekly call total.
export const WEEK_STARTS_ON = 1;

// One question a day, in order, then back to the top.
export const QUESTIONS = [
  'What made you smile today?',
  'What’s one thing you’re looking forward to?',
  'What do you wish I’d been there for today?',
  'What’s a small thing you’re proud of this week?',
  'What should we cook next time we’re together?',
  'What song sounds like your day?',
  'What’s taking up the most room in your head?',
  'What’s a memory of us you came back to lately?',
  'What would make tomorrow a little easier?',
  'Where should we go for a slow weekend?',
];

// Shown first in the time zone picker. Every other zone is searchable.
export const CITIES = [
  ['Honolulu', 'Pacific/Honolulu'],
  ['Los Angeles', 'America/Los_Angeles'],
  ['San Francisco', 'America/Los_Angeles'],
  ['Seattle', 'America/Los_Angeles'],
  ['Denver', 'America/Denver'],
  ['Chicago', 'America/Chicago'],
  ['Austin', 'America/Chicago'],
  ['New York', 'America/New_York'],
  ['Boston', 'America/New_York'],
  ['Washington, DC', 'America/New_York'],
  ['Toronto', 'America/Toronto'],
  ['Mexico City', 'America/Mexico_City'],
  ['São Paulo', 'America/Sao_Paulo'],
  ['London', 'Europe/London'],
  ['Paris', 'Europe/Paris'],
  ['Berlin', 'Europe/Berlin'],
  ['Lagos', 'Africa/Lagos'],
  ['Nairobi', 'Africa/Nairobi'],
  ['Dubai', 'Asia/Dubai'],
  ['Mumbai', 'Asia/Kolkata'],
  ['Singapore', 'Asia/Singapore'],
  ['Hong Kong', 'Asia/Hong_Kong'],
  ['Manila', 'Asia/Manila'],
  ['Seoul', 'Asia/Seoul'],
  ['Tokyo', 'Asia/Tokyo'],
  ['Sydney', 'Australia/Sydney'],
  ['Auckland', 'Pacific/Auckland'],
];
