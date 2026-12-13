# Instagram repost remover

Slowly undoes your Instagram reposts with a real browser window, a few hundred per day, and picks up where it left off each day.

> **Faster option:** `ig_runner.js` runs inside your own Chrome and needs no setup. See [RUNNING.md](RUNNING.md).

## One-time setup

Run these from the `reposts` folder.

```powershell
pip install -r requirements.txt
python -m playwright install chromium
```

## Steps

1. **Inspect (changes nothing).** A browser opens; log in when asked, then press Enter in the terminal.
   ```powershell
   python remove_reposts.py --username YOUR_USERNAME --inspect
   ```
   If it prints `OK: found the 'reposted' button`, continue. If it prints `NOT FOUND`, Instagram has
   probably changed its page; look at the screenshot in `debug\` and update `REPOSTED_BADGE` /
   `REPOST_TOGGLE` near the top of the script.

2. **Dry run (clicks nothing).**
   ```powershell
   python remove_reposts.py --username YOUR_USERNAME --dry-run --limit 5
   ```

3. **Real run, once a day.**
   ```powershell
   python remove_reposts.py --username YOUR_USERNAME
   ```
   Start with `--limit 100` for the first few days, then go up to 300.

## Options

| Option | Default | Meaning |
|---|---|---|
| `--limit` | 300 | max removals per day |
| `--min-delay` / `--max-delay` | 8 / 20 s | random wait between removals |
| `--batch` | 25 | removals before a long break |
| `--break-min` / `--break-max` | 5 / 10 min | long break length |
| `--max-fail` | 5 | stop after this many failures in a row |

## Safety

- The repost button looks the same whether or not you've reposted, and posts also show badges for people you follow who reposted them. The script only clicks when **your own** badge (your profile picture) is on the post, and never clicks twice, so it can't add reposts.
- It stops at once if Instagram shows "Try again later", "action blocked" or a similar warning. If that happens, wait 24-48 hours and lower `--limit`.
- Ctrl+C stops it at any time; progress is saved in `progress.json`.
- `ig_profile\` holds your login session. Don't share or upload it.

## Run it daily automatically (optional)

```powershell
schtasks /Create /TN "IG Repost Remover" /SC DAILY /ST 11:00 /TR "python C:\path\to\bsauto\reposts\remove_reposts.py --username YOUR_USERNAME"
```
Your PC must be on and you must be logged in to Windows at that time, because a browser window opens.
