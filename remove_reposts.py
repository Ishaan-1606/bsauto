"""
Undo Instagram reposts slowly and safely, a daily batch at a time.

Usage (from D:\\automation):
    python remove_reposts.py --username YOUR_USERNAME --inspect     # first run: check selectors, changes nothing
    python remove_reposts.py --username YOUR_USERNAME --dry-run     # walk through, click nothing
    python remove_reposts.py --username YOUR_USERNAME               # real run, default 300/day

Your login is kept in ./ig_profile (a private browser profile). Progress is in ./progress.json.
"""

import argparse
import datetime as dt
import json
import random
import re
import sys
import time
from pathlib import Path

from playwright.sync_api import TimeoutError as PWTimeout
from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
PROFILE_DIR = HERE / "ig_profile"
PROGRESS_FILE = HERE / "progress.json"
LOG_FILE = HERE / "remove_reposts.log"
DEBUG_DIR = HERE / "debug"

# --- Selectors: Instagram changes its markup often. Adjust these if --inspect shows other labels. ---
# Checked against instagram.com on 2026-12-12:
# - Repost badges (an avatar with svg aria-label="Repost" viewBox="0 0 22 22") sit on the media for
#   YOU and for people you follow who reposted it. Yours is the one whose avatar image is your own
#   profile picture (img alt="<username>'s profile picture").
# - The toggle in the action row (next to like/comment) is svg aria-label="Repost" viewBox="0 0 24 24".
#   Its label never changes. Clicking it while YOUR badge is present undoes your repost; clicking it
#   when only someone else's badge is present REPOSTS the post. So we only click when our badge is there.
REPOSTED_BADGE = 'svg[aria-label="Repost"][viewBox="0 0 22 22"]'
REPOST_TOGGLE = 'svg[aria-label="Repost"][viewBox="0 0 24 24"]'

MY_BADGE_JS = """([badgeSel, username]) => {
  const fname = u => (u || '').split('?')[0].split('/').pop();
  const me = document.querySelector(`img[alt="${username}'s profile picture"]`);
  if (!me) return null;                       // can't identify our avatar: unknown
  const mine = fname(me.src);
  return [...document.querySelectorAll(badgeSel)].some(s => {
    let n = s;
    for (let i = 0; i < 4 && n; i++) {
      n = n.parentElement;
      const im = n && n.querySelector('img');
      if (im) return fname(im.src) === mine;
    }
    return false;
  });
}"""
# page text that means Instagram is rate-limiting us: stop immediately
BLOCK_TEXT = re.compile(
    r"try again later|action blocked|we restrict certain activity|"
    r"we limit how often|suspicious activity|confirm it's you",
    re.I,
)
POST_LINK = 'a[href*="/p/"], a[href*="/reel/"]'


def log(msg: str) -> None:
    line = f"[{dt.datetime.now():%Y-%m-%d %H:%M:%S}] {msg}"
    print(line, flush=True)
    with LOG_FILE.open("a", encoding="utf-8") as f:
        f.write(line + "\n")


def load_progress() -> dict:
    if PROGRESS_FILE.exists():
        return json.loads(PROGRESS_FILE.read_text(encoding="utf-8"))
    return {"done": [], "skipped": [], "per_day": {}}


def save_progress(p: dict) -> None:
    PROGRESS_FILE.write_text(json.dumps(p, indent=2), encoding="utf-8")


def sleep_range(lo: float, hi: float) -> None:
    time.sleep(random.uniform(lo, hi))


def blocked(page) -> bool:
    try:
        return bool(BLOCK_TEXT.search(page.inner_text("body", timeout=5000)))
    except PWTimeout:
        return False


def save_debug(page, name: str) -> None:
    DEBUG_DIR.mkdir(exist_ok=True)
    stamp = dt.datetime.now().strftime("%Y%m%d_%H%M%S")
    page.screenshot(path=str(DEBUG_DIR / f"{stamp}_{name}.png"), full_page=False)


def ensure_logged_in(page, username: str) -> None:
    page.goto(f"https://www.instagram.com/{username}/reposts/", wait_until="domcontentloaded")
    time.sleep(4)
    if "/accounts/login" in page.url or page.locator('input[name="password"]').count():
        print("\n>>> Log in to Instagram in the browser window that just opened.")
        print(">>> When you can see your profile, come back here and press Enter.")
        input()
        page.goto(f"https://www.instagram.com/{username}/reposts/", wait_until="domcontentloaded")
        time.sleep(4)


def labels_on_page(page) -> list[str]:
    return page.eval_on_selector_all(
        "svg[aria-label], [role=button][aria-label], button[aria-label]",
        "els => [...new Set(els.map(e => e.getAttribute('aria-label')))]",
    )


def next_repost_url(page, username: str, seen: set[str], max_scrolls: int = 15) -> str | None:
    page.goto(f"https://www.instagram.com/{username}/reposts/", wait_until="domcontentloaded")
    sleep_range(3, 5)
    for _ in range(max_scrolls):
        hrefs = page.eval_on_selector_all(POST_LINK, "els => els.map(e => e.href)")
        for h in hrefs:
            url = h.split("?")[0]
            if url not in seen:
                return url
        page.mouse.wheel(0, 2500)
        sleep_range(2, 4)
    return None


USERNAME = ""  # set in main()


def is_mine_reposted(page):
    """True if your own repost badge is on the post, False if not, None if we can't tell."""
    return page.evaluate(MY_BADGE_JS, [REPOSTED_BADGE, USERNAME])


def find_reposted_button(page):
    """Return the repost toggle only if YOU have reposted this post, else None."""
    if is_mine_reposted(page) is not True:
        return None
    toggle = page.locator(REPOST_TOGGLE)
    return toggle.first if toggle.count() else None


def undo_repost(page, dry_run: bool) -> str:
    """Returns 'removed', 'not_reposted', 'unknown' or 'blocked'."""
    mine = is_mine_reposted(page)
    if mine is None:
        return "unknown"
    if mine is False:
        return "not_reposted"
    btn = find_reposted_button(page)
    if btn is None:
        return "unknown"
    if dry_run:
        return "removed"
    btn.click()
    # your badge can take a few seconds to disappear; never click twice (that would re-repost)
    for _ in range(8):
        sleep_range(1, 1.5)
        if blocked(page):
            return "blocked"
        if is_mine_reposted(page) is False:
            return "removed"
    return "unknown"


def inspect(page, username: str) -> None:
    url = next_repost_url(page, username, set())
    if not url:
        log("Inspect: no posts found on the Reposts tab. Is the username right, and are you logged in?")
        save_debug(page, "inspect_grid")
        return
    page.goto(url, wait_until="domcontentloaded")
    sleep_range(3, 5)
    save_debug(page, "inspect_post")
    labels = labels_on_page(page)
    log(f"Inspect: opened {url}")
    log("aria-labels on this page:\n  " + "\n  ".join(l for l in labels if l))
    btn = find_reposted_button(page)
    if btn:
        log("OK: found the 'reposted' button. The script should work; try --dry-run next.")
    else:
        log("NOT FOUND: no 'you reposted' badge on this post. Instagram may have changed its markup; "
            "check the screenshot in ./debug and update REPOSTED_BADGE / REPOST_TOGGLE at the top of the script.")


def main() -> None:
    ap = argparse.ArgumentParser(description="Slowly undo Instagram reposts.")
    ap.add_argument("--username", required=True, help="your Instagram username (no @)")
    ap.add_argument("--limit", type=int, default=300, help="max removals per day (default 300)")
    ap.add_argument("--min-delay", type=float, default=8, help="min seconds between removals")
    ap.add_argument("--max-delay", type=float, default=20, help="max seconds between removals")
    ap.add_argument("--batch", type=int, default=25, help="removals before a long break")
    ap.add_argument("--break-min", type=float, default=5, help="long break length, min minutes")
    ap.add_argument("--break-max", type=float, default=10, help="long break length, max minutes")
    ap.add_argument("--dry-run", action="store_true", help="click nothing, just walk through")
    ap.add_argument("--inspect", action="store_true", help="open one repost and print its button labels")
    ap.add_argument("--max-fail", type=int, default=5, help="stop after this many failures in a row")
    args = ap.parse_args()
    global USERNAME
    USERNAME = args.username.lstrip("@")

    progress = load_progress()
    today = dt.date.today().isoformat()
    done_today = progress["per_day"].get(today, 0)
    if not args.inspect and not args.dry_run and done_today >= args.limit:
        log(f"Already removed {done_today} today (limit {args.limit}). Run again tomorrow.")
        return

    with sync_playwright() as pw:
        ctx = pw.chromium.launch_persistent_context(
            str(PROFILE_DIR), headless=False, viewport={"width": 1280, "height": 900}
        )
        page = ctx.pages[0] if ctx.pages else ctx.new_page()
        try:
            ensure_logged_in(page, args.username)
            if args.inspect:
                inspect(page, args.username)
                return

            seen = set(progress["done"]) | set(progress["skipped"])
            fails = 0
            session = 0
            mode = "DRY RUN" if args.dry_run else "LIVE"
            log(f"Start ({mode}). Removed today so far: {done_today}/{args.limit}. "
                f"Total removed: {len(progress['done'])}.")

            while done_today < args.limit:
                url = next_repost_url(page, args.username, seen)
                if not url:
                    log("No more reposts found. All done, or the grid didn't load; check the browser.")
                    break
                if blocked(page):
                    log("Instagram is showing a limit/warning. Stopping. Wait at least a day.")
                    save_debug(page, "blocked")
                    break

                page.goto(url, wait_until="domcontentloaded")
                sleep_range(3, 6)
                result = undo_repost(page, args.dry_run)
                seen.add(url)

                if result == "blocked":
                    log(f"BLOCKED after clicking on {url}. Stopping now; wait at least 24-48 hours.")
                    save_debug(page, "blocked")
                    break
                if result == "removed":
                    fails = 0
                    session += 1
                    if not args.dry_run:
                        done_today += 1
                        progress["done"].append(url)
                        progress["per_day"][today] = done_today
                        save_progress(progress)
                    log(f"{'Would remove' if args.dry_run else 'Removed'} #{done_today if not args.dry_run else session}: {url}")
                else:
                    fails += 1
                    progress["skipped"].append(url)
                    save_progress(progress)
                    save_debug(page, f"skip_{result}")
                    log(f"Skipped ({result}): {url}")
                    if fails >= args.max_fail:
                        log(f"{fails} failures in a row. Stopping. Run --inspect to check the selectors.")
                        break

                if session and session % args.batch == 0 and done_today < args.limit:
                    mins = random.uniform(args.break_min, args.break_max)
                    log(f"Batch break: {mins:.1f} minutes.")
                    time.sleep(mins * 60)
                else:
                    sleep_range(args.min_delay, args.max_delay)

            log(f"Session over. Removed today: {done_today}/{args.limit}. "
                f"Total removed: {len(progress['done'])}.")
        except KeyboardInterrupt:
            log("Stopped by you (Ctrl+C). Progress is saved.")
        finally:
            ctx.close()


if __name__ == "__main__":
    sys.exit(main())
