# bsauto

Scripts for cleaning up your own Instagram activity in bulk.

| Folder | What it does | How it runs |
|---|---|---|
| [`likes/`](likes/README.md) | Unlikes every post you've liked, 100 at a time, with a live counter | Paste into the Chrome console |
| [`reposts/`](reposts/README.md) | Undoes your reposts | Chrome console ([`RUNNING.md`](reposts/RUNNING.md)) or Playwright (Python) |

## Notes

- Everything runs as you, in your own logged-in browser. No passwords, cookies or tokens are stored in this repo.
- Instagram rate-limits bulk actions. The scripts slow down or pause when they see a warning, but if you're blocked, wait 24–48 hours.
- Never commit `reposts/ig_profile/` (your login session) or `progress.json`. `.gitignore` already excludes them.
