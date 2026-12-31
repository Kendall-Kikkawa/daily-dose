// The easy-to-edit bits. Change the text here, save, and refresh.
// (Habits and time zones can also be changed inside the app.)

export const LABELS = { me: 'You', them: 'Partner' };

// Turns on real syncing. Both values come from Supabase: Project Settings > API Keys.
// They are safe to share publicly. The secret key is not, so never put that one here.
// While these are empty, the app runs on sample data.
export const SUPABASE = { url: '', publishableKey: '' };

// 3 to 5 shared habits. Once syncing is on, edit habits in the app instead.
export const HABITS = [
  'Move a little',
  'Get outside',
  'Drink enough water',
  'Read a few pages',
];

// Use a city from the list at the bottom to get its weather.
// a = the "You" side of the demo switch, b = the "Partner" side.
export const TIME_ZONES = {
  a: { city: 'Los Angeles', zone: 'America/Los_Angeles' },
  b: { city: 'San Jose', zone: 'America/Los_Angeles' },
};

export const TEMPERATURE_UNIT = 'fahrenheit'; // or 'celsius'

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

// Shown first in the city picker, with map positions for the weather. Every
// other time zone is searchable too, just without weather.
export const CITIES = [
  ['Honolulu', 'Pacific/Honolulu', [21.31, -157.86]],
  ['Los Angeles', 'America/Los_Angeles', [34.05, -118.24]],
  ['San Diego', 'America/Los_Angeles', [32.72, -117.16]],
  ['San Jose', 'America/Los_Angeles', [37.34, -121.89]],
  ['San Francisco', 'America/Los_Angeles', [37.77, -122.42]],
  ['Seattle', 'America/Los_Angeles', [47.61, -122.33]],
  ['Denver', 'America/Denver', [39.74, -104.99]],
  ['Chicago', 'America/Chicago', [41.88, -87.63]],
  ['Austin', 'America/Chicago', [30.27, -97.74]],
  ['New York', 'America/New_York', [40.71, -74.01]],
  ['Boston', 'America/New_York', [42.36, -71.06]],
  ['Washington, DC', 'America/New_York', [38.91, -77.04]],
  ['Toronto', 'America/Toronto', [43.65, -79.38]],
  ['Mexico City', 'America/Mexico_City', [19.43, -99.13]],
  ['São Paulo', 'America/Sao_Paulo', [-23.55, -46.63]],
  ['London', 'Europe/London', [51.51, -0.13]],
  ['Paris', 'Europe/Paris', [48.86, 2.35]],
  ['Berlin', 'Europe/Berlin', [52.52, 13.41]],
  ['Lagos', 'Africa/Lagos', [6.52, 3.38]],
  ['Nairobi', 'Africa/Nairobi', [-1.29, 36.82]],
  ['Dubai', 'Asia/Dubai', [25.2, 55.27]],
  ['Mumbai', 'Asia/Kolkata', [19.08, 72.88]],
  ['Singapore', 'Asia/Singapore', [1.35, 103.82]],
  ['Hong Kong', 'Asia/Hong_Kong', [22.32, 114.17]],
  ['Manila', 'Asia/Manila', [14.6, 120.98]],
  ['Seoul', 'Asia/Seoul', [37.57, 126.98]],
  ['Tokyo', 'Asia/Tokyo', [35.68, 139.69]],
  ['Sydney', 'Australia/Sydney', [-33.87, 151.21]],
  ['Auckland', 'Pacific/Auckland', [-36.85, 174.76]],
];
