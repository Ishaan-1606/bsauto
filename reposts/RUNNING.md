# Running guide: in-browser repost remover (`ig_runner.js`)

This is the fast way: it runs inside your normal Chrome, where you're already logged in, and needs nothing installed.
It removes roughly one repost every 3–5 seconds, with a 1.5–2.5 minute break after every 50.

## Start it

1. In Chrome, log in to Instagram and open `https://www.instagram.com/YOUR_USERNAME/reposts/`.
2. Allow pop-ups for instagram.com: click the pop-up icon at the right of the address bar → **Always allow**.
3. Press **F12** → **Console** tab. If Chrome asks, type `allow pasting` and press Enter.
4. Paste the whole contents of `ig_runner.js` and press Enter. A **Repost remover** panel appears in the top-right corner.
5. Click **Start**. A second, smaller window (the "worker") opens and starts going through your reposts.

The panel shows `Removed total · this run · skipped` and the last thing it did.

## While it runs

- Keep **both** the Reposts tab and the worker window open. You can minimise them, but don't close or reload them.
- Keep the PC awake (Settings → System → Power → Screen and sleep → *Never* while plugged in).
- If it seems frozen, check the panel: after every 50 removals it takes a short break.
- Click **Stop** to pause. Progress is saved in the browser, so running it again skips posts it has already handled.

## If it stops

| Panel message | What to do |
|---|---|
| `Worker window was closed` | Click **Start** again. |
| Tab was reloaded or closed (no panel) | Repeat steps 3–5. The total carries over. |
| `STOPPED: Instagram warning` / `login/challenge page` | Instagram is rate-limiting you. Wait 24–48 h, then start again. |
| `15 posts in a row not recognised as your reposts` | Usually after changing your profile picture. Reload the Reposts page and start again. |
| `5 failures in a row` | Usually a slow connection or an Instagram page change. Reload and start again; if it keeps happening, the selectors at the top of `ig_runner.js` need updating. |
| `No more reposts found in the grid` | Reload the page and start once more to double-check. Then it's finished. |

## Safety

- It only clicks the repost button when **your own** profile picture is on the post's repost badge. Posts that only friends reposted are skipped. It never clicks the same post twice, so it can't add reposts.
- It stops immediately on any Instagram warning, login or challenge page.
- To reset the saved progress, run this in the console on instagram.com:
  `localStorage.removeItem('igr_removed'); localStorage.removeItem('igr_seen')`

## Settings

Near the top of `ig_runner.js`:

```js
const CFG = { minGap: 2500, maxGap: 5000, pauseEvery: 50, pauseMin: 90000, pauseMax: 150000, maxFails: 5 };
```

Gaps are in milliseconds. If Instagram starts warning you, make the gaps and pauses bigger.

## Other scripts here

- `remove_reposts.py`: a slower, Playwright-based version for scheduled daily runs. See [`README.md`](README.md).
- [`../likes/insta-unlike.js`](../likes/insta-unlike.js): bulk-unlikes posts from *Your activity → Likes*. See [`../likes/README.md`](../likes/README.md).
