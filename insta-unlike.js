/*
 * Instagram bulk-unlike script (paste into the browser DevTools console)
 *
 * BEFORE PASTING:
 *   1. Open https://www.instagram.com/your_activity/interactions/likes/
 *   2. Sort & filter -> "Oldest to newest" -> Apply (optional, any order works)
 *   3. Press F12 -> Console tab -> paste this whole file -> Enter
 *      (Chrome may ask you to type "allow pasting" first)
 *
 * A panel appears in the top-right with a live counter and a STOP button.
 * Unliking is permanent. Instagram rate-limits bulk actions: if the counter
 * stops going up or you see "Try again later", stop and resume in a few hours.
 */
(async () => {
  // ---------- settings ----------
  const BATCH_SIZE = 100;           // Instagram's max per selection
  const CLICK_DELAY = [40, 90];     // ms between checkbox clicks
  const BATCH_COOLDOWN = [4000, 8000]; // ms pause between batches (helps avoid rate limits)
  const RATE_LIMIT_WAIT = 60 * 60 * 1000; // wait 1h when Instagram rate-limits, then resume
  const MAX_EMPTY_TRIES = 6;        // stop after this many tries with nothing to select

  // ---------- helpers ----------
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const rand = ([a, b]) => a + Math.random() * (b - a);
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };
  const byText = (text, root = document) =>
    [...root.querySelectorAll('span, div, button, [role="button"]')].filter(
      (el) => el.childElementCount === 0 && el.textContent.trim() === text && visible(el)
    );
  const clickEl = (el) => {
    const target = el.closest('[role="button"], button') || el;
    target.click();
  };
  async function waitFor(fn, timeout = 10000, step = 250) {
    const t0 = Date.now();
    while (Date.now() - t0 < timeout) {
      const v = fn();
      if (v && (!Array.isArray(v) || v.length)) return v;
      await sleep(step);
    }
    return null;
  }
  // Unchecked selection circles in the grid
  // Checked boxes have a blue icon (rgb(74, 93, 249)); unchecked are grey.
  const clickedSet = new WeakSet();
  const isChecked = (el) => {
    const icon = el.querySelector('[style*="mask"]');
    return !!icon && /74,\s*93,\s*249/.test(icon.getAttribute('style') || '');
  };
  const getCheckboxes = () =>
    [...document.querySelectorAll('[aria-label="Toggle checkbox"]')]
      .filter((el) => visible(el) && !isChecked(el) && !clickedSet.has(el));
  const scrollGrid = () => {
    const box = getCheckboxes()[0];
    let el = box;
    while (el && el !== document.body) {
      if (el.scrollHeight > el.clientHeight + 10 &&
          /(auto|scroll)/.test(getComputedStyle(el).overflowY)) {
        el.scrollTop = el.scrollHeight;
        return;
      }
      el = el.parentElement;
    }
    window.scrollTo(0, document.body.scrollHeight);
  };

  // ---------- counter panel ----------
  document.getElementById('__unlike_panel')?.remove();
  const panel = document.createElement('div');
  panel.id = '__unlike_panel';
  panel.style.cssText =
    'position:fixed;top:16px;right:16px;z-index:999999;background:#111;color:#fff;' +
    'font:14px system-ui,sans-serif;padding:14px 16px;border-radius:12px;' +
    'box-shadow:0 4px 20px rgba(0,0,0,.5);min-width:220px;border:1px solid #333';
  panel.innerHTML = `
    <div style="font-weight:700;margin-bottom:6px">Bulk Unlike</div>
    <div>Unliked: <b id="__u_count" style="font-size:22px;color:#4ade80">0</b></div>
    <div>Batches: <span id="__u_batches">0</span></div>
    <div style="margin-top:4px;color:#aaa;font-size:12px" id="__u_status">Starting…</div>
    <button id="__u_stop" style="margin-top:10px;width:100%;padding:6px;border:0;
      border-radius:8px;background:#ef4444;color:#fff;font-weight:700;cursor:pointer">STOP</button>`;
  document.body.appendChild(panel);
  let stopped = false;
  panel.querySelector('#__u_stop').onclick = () => { stopped = true; status('Stopping after this step…'); };
  const status = (s) => { panel.querySelector('#__u_status').textContent = s; window.__unlikeStatus = s; console.log('[unlike]', s); };

  let total = +(localStorage.__unlike_total || 0), batches = 0, emptyTries = 0;
  const updateCounter = () => {
    panel.querySelector('#__u_count').textContent = total;
    panel.querySelector('#__u_batches').textContent = batches;
  };

  // ---------- main loop ----------
  while (!stopped) {
    // 1. Enter selection mode
    status('Clicking "Select"…');
    if (byText('Cancel')[0] && !byText('Select')[0]) { clickEl(byText('Cancel')[0]); await sleep(1500); }
    const selectBtn = await waitFor(() => byText('Select')[0], 15000);
    if (!selectBtn) { status('Could not find "Select" button. Done or page changed.'); break; }
    clickEl(selectBtn);
    await sleep(1200);

    // 2. Tick up to BATCH_SIZE posts
    let selected = 0, noNew = 0;
    while (selected < BATCH_SIZE && !stopped) {
      const boxes = getCheckboxes();
      if (!boxes.length) {
        if (++noNew > 3) break;
        scrollGrid();
        await sleep(1500);
        continue;
      }
      noNew = 0;
      for (const b of boxes) {
        if (selected >= BATCH_SIZE || stopped) break;
        clickedSet.add(b);
        clickEl(b);
        selected++;
        status(`Selecting… ${selected}/${BATCH_SIZE}`);
        await sleep(rand(CLICK_DELAY));
      }
      if (selected < BATCH_SIZE) { scrollGrid(); await sleep(1500); }
    }

    if (stopped) break;
    if (selected === 0) {
      if (++emptyTries >= MAX_EMPTY_TRIES) { status('No more liked posts found. Finished!'); break; }
      status('Nothing to select, reloading list…');
      byText('Cancel')[0] && clickEl(byText('Cancel')[0]);
      await sleep(4000);
      continue;
    }
    emptyTries = 0;

    // Read Instagram's own "N selected" count if available
    const selText = [...document.querySelectorAll('span, div')]
      .map((e) => e.childElementCount === 0 && e.textContent.trim())
      .find((t) => t && /^\d+\s+selected$/.test(t));
    const confirmedCount = selText ? parseInt(selText, 10) : selected;

    // 3. Click "Unlike" in the bottom bar
    status(`Unliking ${confirmedCount} posts…`);
    const unlikeBar = await waitFor(() => byText('Unlike').slice(-1)[0], 8000);
    if (!unlikeBar) { status('Could not find the "Unlike" button. Stopping.'); break; }
    clickEl(unlikeBar);

    // 4. Confirm in the "Unlike posts?" dialog
    const confirmBtn = await waitFor(() => {
      const dlg = document.querySelector('[role="dialog"]');
      const inDialog = dlg ? byText('Unlike', dlg) : [];
      if (inDialog.length) return inDialog[0];
      const all = byText('Unlike');
      return all.length > 1 ? all[all.length - 1] : null; // dialog button appears after bar button
    }, 8000);
    if (!confirmBtn) { status('Confirm dialog did not appear. Stopping.'); break; }
    clickEl(confirmBtn);

    total += confirmedCount;
    batches++;
    localStorage.__unlike_total = total;
    window.__unlikeState = { total, batches, last: Date.now() };
    updateCounter();
    status(`Batch ${batches} done. Cooling down…`);

    // 5. Wait for the list to refresh and pause before next batch
    await sleep(rand(BATCH_COOLDOWN));
    if (byText('Try again later').length || byText("We limit how often you can do certain things on Instagram to protect our community.").length) {
      status('Rate-limited by Instagram. Waiting 1h, then resuming…');
      const ok = [...document.querySelectorAll('[role="dialog"] [role="button"], [role="dialog"] button')].find((b) => /^(OK|Close)$/i.test(b.textContent.trim()));
      ok && ok.click();
      const until = Date.now() + RATE_LIMIT_WAIT;
      while (Date.now() < until && !stopped) await sleep(5000);
    }
  }

  updateCounter();
  if (stopped) status(`Stopped. Total unliked: ${total}`);
  console.log(`[unlike] FINISHED. Total unliked: ${total} in ${batches} batches.`);
})();
