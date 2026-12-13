// Instagram repost remover: in-browser runner.
// Paste into the DevTools console on https://www.instagram.com/<you>/reposts/ , then click "Start".
// It opens a second window and undoes your reposts there one by one, so this tab never reloads.
// Safety: clicks only when YOUR badge (your profile picture) is on the post, never clicks twice,
// and stops on any Instagram warning, a login/challenge page, or 5 failures in a row.
(() => {
  if (window.__igr) { window.__igr.panel.style.display = 'block'; return 'runner already loaded'; }
  const USER = location.pathname.split('/').filter(Boolean)[0];
  const BADGE = 'svg[aria-label="Repost"][viewBox="0 0 22 22"]';
  const TOGGLE = 'svg[aria-label="Repost"][viewBox="0 0 24 24"]';
  const WARN = /try again later|action blocked|we restrict certain activity|we limit how often|suspicious activity|confirm it's you/i;
  const CFG = { minGap: 2500, maxGap: 5000, pauseEvery: 50, pauseMin: 90000, pauseMax: 150000, maxFails: 5 };

  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const rnd = (a, b) => a + Math.random() * (b - a);
  const fname = u => (u || '').split('?')[0].split('/').pop();
  const code = u => u.split('?')[0].split('/').filter(Boolean).pop();

  const R = window.__igr = {
    running: false, w: null, queue: [], fails: 0, session: 0, skipped: 0,
    removed: +(localStorage.igr_removed || 0),
    seen: new Set(JSON.parse(localStorage.igr_seen || '[]')),
  };

  const panel = R.panel = document.createElement('div');
  panel.style.cssText = 'position:fixed;top:12px;right:12px;z-index:2147483647;background:#111;color:#eee;' +
    'border:1px solid #444;border-radius:10px;padding:12px 14px;font:13px/1.45 system-ui,sans-serif;width:300px;' +
    'box-shadow:0 4px 20px rgba(0,0,0,.5)';
  panel.innerHTML = '<b>Repost remover</b><div id="igr-stats" style="margin:6px 0"></div>' +
    '<div id="igr-msg" style="color:#9cf;min-height:36px;word-break:break-all"></div>' +
    '<button id="igr-start" style="margin-top:8px;padding:6px 14px;background:#0a7;color:#fff;border:0;border-radius:6px;cursor:pointer">Start</button> ' +
    '<button id="igr-stop" style="margin-top:8px;padding:6px 14px;background:#a33;color:#fff;border:0;border-radius:6px;cursor:pointer">Stop</button>';
  document.body.appendChild(panel);
  const $ = id => panel.querySelector('#' + id);
  const ui = msg => {
    $('igr-stats').textContent = `Removed total: ${R.removed} · this run: ${R.session} · skipped: ${R.skipped}`;
    if (msg) { $('igr-msg').textContent = msg; console.log('[igr]', msg); }
  };
  const persist = () => {
    localStorage.igr_removed = R.removed;
    localStorage.igr_seen = JSON.stringify([...R.seen].slice(-30000));
  };

  function collect() {
    document.querySelectorAll('main a[href*="/p/"], main a[href*="/reel/"]').forEach(a => {
      const u = a.href.split('?')[0];
      if (!R.seen.has(u) && !R.queue.includes(u)) R.queue.push(u);
    });
  }
  async function refill() {
    for (let i = 0; i < 10 && R.queue.length < 5; i++) {
      collect();
      if (R.queue.length >= 5) break;
      window.scrollBy(0, 3000);
      await sleep(2000);
    }
    collect();
  }

  function mine(d) {
    const me = d.querySelector(`img[alt="${USER}'s profile picture"]`);
    if (!me) return null;
    return [...d.querySelectorAll(BADGE)].some(s => {
      let n = s;
      for (let i = 0; i < 4 && n; i++) { n = n.parentElement; const im = n && n.querySelector('img'); if (im) return fname(im.src) === fname(me.src); }
      return false;
    });
  }
  function bad(w) {
    try {
      if (/\/challenge|\/accounts\/login|\/suspended/.test(w.location.pathname)) return 'login/challenge page';
      if (WARN.test(w.document.body ? w.document.body.innerText : '')) return 'Instagram warning';
    } catch (e) {}
    return null;
  }
  async function load(w, url) {
    w.location.href = url;
    await sleep(1500);
    for (let i = 0; i < 30; i++) {
      try {
        const d = w.document;
        if (w.location.href.includes(code(url)) && d.readyState === 'complete' && d.querySelector(TOGGLE)) {
          await sleep(700);
          return d;
        }
      } catch (e) {}
      if (bad(w)) return null;
      await sleep(500);
    }
    return null;
  }
  async function undo(w, d) {
    const m = mine(d);
    if (m === null) return 'no avatar';
    if (!m) return 'not mine';
    const t = d.querySelector(TOGGLE);
    if (!t) return 'no toggle';
    (t.closest('[role=button],button') || t).click();
    for (let i = 0; i < 12; i++) {
      await sleep(600);
      if (bad(w)) return 'BLOCKED';
      if (mine(d) === false) return 'removed';
    }
    return 'unconfirmed';
  }

  async function run() {
    ui('Running…');
    while (R.running) {
      if (!R.w || R.w.closed) { ui('Worker window was closed. Stopped.'); break; }
      await refill();
      if (!R.queue.length) { ui('No more reposts found in the grid. Reload this page and Start again to double-check.'); break; }
      const url = R.queue.shift();
      R.seen.add(url);
      ui('Opening ' + url.replace('https://www.instagram.com', ''));
      const d = await load(R.w, url);
      const why = bad(R.w);
      if (why) { ui(`STOPPED: ${why}. Wait 24–48 h before starting again.`); break; }
      let res = d ? await undo(R.w, d) : 'load failed';
      if (res === 'BLOCKED') { ui('STOPPED: Instagram warning after a click. Wait 24–48 h before starting again.'); break; }
      if (res === 'removed') { R.removed++; R.session++; R.fails = 0; R.notMine = 0; }
      else if (res === 'not mine') { R.skipped++; R.fails = 0; R.notMine = (R.notMine || 0) + 1; }
      else { R.skipped++; R.fails++; }
      if ((R.notMine || 0) >= 15) {
        ui('STOPPED: 15 posts in a row not recognised as your reposts. If you changed your profile picture, reload and Start again.');
        break;
      }
      persist();
      ui(`${res}: ${url.replace('https://www.instagram.com', '')}`);
      if (R.fails >= CFG.maxFails) { ui(`STOPPED: ${R.fails} failures in a row (last: ${res}).`); break; }
      if (res === 'removed' && R.session % CFG.pauseEvery === 0) {
        const p = rnd(CFG.pauseMin, CFG.pauseMax);
        ui(`Short break (${Math.round(p / 1000)} s) after ${R.session} removals…`);
        await sleep(p);
      } else {
        await sleep(res === 'removed' ? rnd(CFG.minGap, CFG.maxGap) : 800);
      }
    }
    R.running = false;
    persist();
  }

  $('igr-start').onclick = () => {
    if (R.running) return;
    if (!R.w || R.w.closed) R.w = window.open('about:blank', 'igr_worker', 'width=900,height=800,left=60,top=60');
    if (!R.w) { ui('Pop-up blocked: allow pop-ups for instagram.com, then click Start again.'); return; }
    R.running = true; R.fails = 0;
    run();
  };
  $('igr-stop').onclick = () => { R.running = false; ui('Stopping after the current post…'); };
  ui('Ready. Click Start.');
  return 'runner loaded';
})();
