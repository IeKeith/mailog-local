# MaiLog Local

A score tracker for maimai DX that runs on your own computer. No account, no paid API,
no server. Your scores are saved as files on your machine.

Unofficial fan-made tool, not affiliated with SEGA.

## Setup

You need [Node.js](https://nodejs.org) 20 or newer and [Git](https://git-scm.com).

```
git clone https://github.com/IeKeith/mailog-local.git
cd mailog-local
npm install
npm start
```

`npm install` downloads Electron and takes about a minute. On Windows you can skip the
last two commands and double-click **Start MaiLog.bat** instead.

## First sync

1. Click **Sync** (bottom left).
2. A second window opens on the official maimai DX NET site. Log in there with your SEGA ID.
3. Wait for "Sync complete". Your scores are now saved locally.

Later syncs reuse the login, so it is one click.

- Playing the Japanese version? Change it in **Settings → Game version** before syncing.
- maimai DX NET allows one login at a time and closes for maintenance in the early
  morning (Japan time). If a sync fails for that reason, press Sync again later.

## Try it without an account

```
npm run demo
```

Opens the same app with a made-up player on a pretend site. On Windows:
**Start MaiLog (demo).bat**.

## What it does

| Screen | What you get |
|---|---|
| Home | Rating, new/old split, DX score, AP and SSS counts, rating trend, latest session |
| Rating & B50 | Best 35 old + best 15 new, closest rank-ups, unplayed charts that would enter your B50 |
| Your strengths | Skill profile from your own scores, lost points by note type, what suits you |
| Scores | Every chart, with filters, search and sorting |
| Stats | Rank / FC / AP / FDX / DX-star counts per level |
| Play history | Every track ever synced, by day; score changes per sync; sync log |
| Version plates | 極 / 将 / 神 / 舞舞 progress per version, with the charts still missing |
| Songs & constants | Constant table with your ranks, song list, per-song history |
| Share image | B50 as a PNG |
| Settings | Intl / Japan, "new" versions, backup export / import, forget login |

## Your data and privacy

- Saved in `%APPDATA%\MaiLog Local\data` on Windows (`~/.config/MaiLog Local` on Linux,
  `~/Library/Application Support/MaiLog Local` on macOS), as plain JSON. Nothing is stored
  in this folder, so updating with `git pull` never touches your scores.
- Your password is typed only on the official site. The app never sees or stores it.
- The app reads only your own pages, one at a time, after you log in.
- Back up or move your data from **Settings → Backup**.

## Troubleshooting

- **Sync reads nothing or wrong numbers:** the site layout may have changed. The raw pages
  of the latest sync are in the `debug` folder next to your data; open an issue with what
  you saw (do not post the files publicly, they contain your player name).
- **A chart shows no constant:** it is not in the song list yet. Use
  **Settings → Refresh song data**.

## Credits

Songs and constants: [arcade-songs](https://arcade-songs.zetaraku.dev) (zetaraku).
Page structure reference: [mai-tools](https://github.com/myjian/mai-tools).
maimai is a trademark of SEGA.

## Code layout

- `main.js` desktop shell, login window, sync steps
- `src/scraper.inpage.js` reads the official pages inside the login window
- `src/store.js` saved data and sync merging, `src/songdb.js` song data, `src/calc.js` rating maths
- `src/server.js` local server on 127.0.0.1, `src/mocknet.js` the demo site
- `ui/` the screens
- `npm test` runs the rating maths tests
