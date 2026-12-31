# daily-dose
Project for my partner and I to share and track our daily activities

This is a clickable first version with made-up data, apart from live weather. There is no sign-in, no syncing between phones and no Oura connection yet. Anything you enter stays on the phone you entered it on.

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

Then open http://localhost:8080. There is nothing to install or build. `npm test` checks the date, streak and call total rules.

## What's where
| File | What it holds |
| --- | --- |
| `config.js` | The easy-to-edit bits |
| `sample-data.js` | Made-up activity, sleep and answers |
| `weather.js` | Live weather from [Open-Meteo](https://open-meteo.com/) |
| `logic.js` | Date, streak and total rules |
| `app.js`, `styles.css` | The screen and its look |
| `manifest.webmanifest`, `sw.js`, `icons/` | Home Screen install and offline opening |

The font is [Figtree](https://github.com/erikdkennedy/figtree), under the Open Font License in `fonts/`.
