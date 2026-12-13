# Instagram bulk unlike (`insta-unlike.js`)

Unlikes every post you have ever liked, 100 at a time (Instagram's maximum per selection), from **Your activity → Likes**. It runs inside your normal Chrome, where you're already logged in, and needs nothing installed.

Speed: about 100 posts every 25 seconds.

## Start it

1. Open `https://www.instagram.com/your_activity/interactions/likes/`.
2. Optional: **Sort & filter → Oldest to newest → Apply**. Any order works.
3. Press **F12** → **Console**. If Chrome asks, type `allow pasting` and press Enter.
4. Paste the whole contents of `insta-unlike.js` and press Enter.

A **Bulk Unlike** panel appears in the top-right corner with:
- **Unliked**: the running total, saved in the browser so it carries over if you start again
- **Batches**: batches done in this run
- the current step, and a **STOP** button

## How it works

Each batch: click **Select** → tick up to 100 unticked posts (scrolling to load more) → **Unlike** → confirm **Unlike** in the "Unlike posts?" dialog → wait 4–8 s → repeat.

- It ticks only unticked checkboxes. Ticked ones have a blue icon, `rgb(74, 93, 249)`, so it never unticks one by mistake.
- If Instagram shows "Try again later" or "We limit how often…", it closes the message, waits 1 hour and carries on.
- When nothing is left to select, it shows `No more liked posts found. Finished!`.

## While it runs

- Keep the tab open and the PC awake. Reloading or closing the tab stops it. To carry on, paste the script again; the total carries over.
- Unliking is permanent.

## Settings

Near the top of the script:

| Setting | Default | Meaning |
|---|---|---|
| `BATCH_SIZE` | 100 | posts per batch (Instagram's max) |
| `CLICK_DELAY` | 40–90 ms | wait between checkbox clicks |
| `BATCH_COOLDOWN` | 4–8 s | pause between batches |
| `RATE_LIMIT_WAIT` | 1 h | wait after an Instagram rate-limit warning |
| `MAX_EMPTY_TRIES` | 6 | empty tries before deciding it's finished |

To reset the saved total: `localStorage.removeItem('__unlike_total')`

If it gets stuck on `Selecting… 0/100`, Instagram has changed its page. Update `getCheckboxes` and `isChecked` in the script; they look for `[aria-label="Toggle checkbox"]`.
