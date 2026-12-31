# daily-dose
Project for my partner and I to share and track our daily activities

The app syncs between two phones once Supabase is set up. Until then it runs on made-up data, apart from live weather, and anything you enter stays on that phone. Oura isn't connected yet.

To turn on syncing, follow [supabase/README.md](supabase/README.md).

## Change the basics
Habits, cities, light or dark mode and calls can all be changed in the app. To change the starting habits, cities, daily questions or the day your week starts, edit `config.js`. The two pill colors are at the top of `styles.css`.

## How it decides things
- **Showing up:** checking one habit or answering the question. The streak counts days you both did.
- **Missing a day:** one missed day is forgiven. Two in a row start a new streak.
- **Same time zone:** the time shows once, next to the date. If your zones differ, each of you gets a clock.
- **Different dates:** each person's day follows their own clock. If one of you is already on tomorrow, you can still go back and finish the day that's open for the other.

## Run it on a computer
```bash
npm start
```

Then open http://localhost:8080. There is nothing to build. To run the checks, use `npm install` once and then `npm test`.

## What's where
| File | What it holds |
| --- | --- |
| `config.js` | The easy-to-edit bits |
| `sample-data.js` | Made-up activity, sleep and answers |
| `weather.js` | Live weather from [Open-Meteo](https://open-meteo.com/) |
| `live.js` | Syncing, sign-in and offline changes |
| `supabase/` | Database setup and who can see what |
| `logic.js` | Date, streak and total rules |
| `app.js`, `styles.css` | The screen and its look |
| `manifest.webmanifest`, `sw.js`, `icons/` | Home Screen install and offline opening |

The font is [Figtree](https://github.com/erikdkennedy/figtree), under the Open Font License in `fonts/`. `vendor/supabase.js` is an unmodified copy of [supabase-js](https://github.com/supabase/supabase-js) 2.121.0, under the MIT License.
