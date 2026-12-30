# CRICSCORE PRO

A premium dark-theme, mobile-first **Cricket Scoring & Analytics PWA** built for GitHub Pages with zero backend required.

## Project Structure

```text
cricket-score-counter/
├── index.html              # Semantic app shell (mobile bottom nav + desktop sidebar)
├── manifest.webmanifest    # Installable PWA manifest
├── sw.js                   # Offline service worker
├── firebase.rules.json     # Secure Firebase RTDB rules (public read, scorer-token write)
├── icons/
│   └── icon.svg            # App icon & favicon
├── css/
│   └── styles.css          # Dark (#080B0A / #101713 / #18221C) + Emerald (#22C55E) design system
└── js/
    ├── engine.js           # Centralized scoring engine (legal-ball overs, undo/redo, maidens, partnerships, commentary)
    ├── storage.js          # IndexedDB + localStorage dual persistence with v1/v2 auto-migration
    ├── charts.js           # 7 offline-ready analytics charts + interactive Wagon Wheel SVG
    ├── export.js           # PDF Scorecard/Summary (jsPDF + print fallback), PNG image export, QR code
    ├── sync.js             # Firebase RTDB live broadcast + read-only spectator SSE + #match= snapshots
    └── app.js              # Full UI controller for all 9 views
```

## Features

- **Dashboard**: Quick KPIs (Matches, Runs, Wickets, Favourites), Continue Match, Favourite/Recent Teams, Recent Matches.
- **Advanced Live Scoring**: Huge touch buttons (`0`–`6`, `Wicket` with dismissal type, `Wide`, `No-Ball`, `Bye`, `Leg-Bye`, `Penalty +5`, `Undo`, `Redo`), live `CRR`/`RRR`/`Target`, batter & bowler cards, recent 6 balls circular indicators, Free Hit badge, optional Shot Zone wagon wheel tagging.
- **Centralized Scoring Engine**: Stores overs internally as integer `legalBalls` (never decimals), recalculates all stats from structured delivery records, preserves v1/v2 localStorage data automatically.
- **Professional Scorecard**: Separate 1st / 2nd / All Players tabs with Batting (`R, B, 4s, 6s, SR, dismissal`), Bowling (`O, M, R, W, Econ`), Extras breakdown, Fall of Wickets, Partnerships with contribution bars, Yet-to-bat players, Player of the Match selector.
- **Ball-by-Ball Commentary**: Auto-generated chronological feed with inline manual editing.
- **Analytics (7 Charts) & Wagon Wheel**: Runs per over, Batter runs, Boundary distribution, Bowling economy, Partnership comparison, Fall of wickets timeline, RRR progression, and interactive Wagon Wheel.
- **PDF, PNG & Print Export**: Scorecard PDF, Summary PDF, Shareable PNG card, and print stylesheet.
- **Live Match Sharing**: Instant `#match=` snapshot links + Firebase RTDB real-time spectator mode + QR code + secure `firebase.rules.json`.
- **Match History & Offline PWA**: Search/filter/reopen/delete, JSON Backup/Restore, IndexedDB storage, Service Worker offline shell, Dark/Light theme, Sound & Haptic toggles.

## Firebase Live Sync Setup (Optional)

1. Create a free Firebase Realtime Database project.
2. Paste the contents of `firebase.rules.json` into your **Realtime Database → Rules** tab and publish.
3. Open **Live Share** inside CRICSCORE PRO, paste your `https://<project>.firebaseio.com` URL, and tap **Start Live Broadcast**.
4. Share the generated `?live=...&db=...` link or scan the QR code — spectators are read-only.

## GitHub Pages Deployment

Push the repository files to `main` on GitHub and enable **Settings → Pages → Deploy from branch (`main`, `/`)**.
Live URL: `https://dakshprajapati444-tech.github.io/cricket-score-counter/`
