// Records a narrated demo video of MedEvidence against a running server.
//
//   node record.js story1            record and build ../<story file>.mp4
//   DRY=1 node record.js story1      run every step without recording, to check the live answers
//
// Env: URL (default http://127.0.0.1:3001/, a local server started with an empty DEMO_PASSWORD),
//      VOICE (Kokoro: am_michael), SPEED (Kokoro, default 1.0), TTS=say to use macOS voices,
//      MODELS / PYTHON (Kokoro model folder and a Python with kokoro-onnx; default: the biomcp-rust copies),
//      FF (how much faster the waits for Claude play, default 6), CHROME (a Chromium binary).
//
// How it works: Playwright drives the real page while Chrome's screencast saves every frame with its time.
// Each narration line is rendered once with Kokoro (or macOS `say`) and placed on the audio track at the
// moment its caption appeared. While Claude researches, the video is sped up under a badge. ffmpeg builds the MP4.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), cp = require('child_process'), crypto = require('crypto');
const { speech } = require('./speech');

const STORY = process.argv[2] || 'story1';
const story = require(`./scenes/${STORY}.js`);
const DRY = !!process.env.DRY;
const URL = process.env.URL || 'http://127.0.0.1:3001/';                 // a server with a Claude key
const NOKEY_URL = process.env.NOKEY_URL || 'http://127.0.0.1:3002/';   // the same app with no Claude key
const URLS = { key: URL, nokey: NOKEY_URL };
const WORK = path.join(__dirname, 'work', STORY);
const OUT = path.join(__dirname, '..', story.file);
const W = 1600, H = 900, SCALE = 1.2;   // 1600x900 CSS pixels rendered at 1920x1080
const sleep = ms => new Promise(r => setTimeout(r, DRY ? Math.min(ms, 50) : ms));
const sh = (cmd, args) => cp.execFileSync(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'] }).toString();

// Chromium that Playwright downloaded earlier (any version); else Playwright's own default.
function findChrome() {
  if (process.env.CHROME) return process.env.CHROME;
  const base = path.join(process.env.HOME, 'Library/Caches/ms-playwright');
  const dirs = fs.existsSync(base) ? fs.readdirSync(base).filter(d => /^chromium-\d+$/.test(d)).sort().reverse() : [];
  for (const d of dirs) {
    const p = path.join(base, d, 'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing');
    if (fs.existsSync(p)) return p;
  }
  return undefined;
}

// ---------- narration ----------
const BIOMCP = path.join(__dirname, '..', '..', '..', 'biomcp-rust');
const MODELS = process.env.MODELS || (fs.existsSync(path.join(__dirname, 'models')) ? path.join(__dirname, 'models') : path.join(BIOMCP, 'demoVideos', 'recorder', 'models'));
const PY = process.env.PYTHON || path.join(BIOMCP, '.venv', 'bin', 'python');
const KOKORO = fs.existsSync(path.join(MODELS, 'kokoro-v1.0.onnx')) && fs.existsSync(PY) && process.env.TTS !== 'say';
const VOICE_ID = process.env.VOICE || (KOKORO ? 'am_michael' : 'Aman');
const RATE = process.env.RATE || '172';
const lines = () => [
  ...story.intro.beats.map(b => b.say),
  ...story.scenes.flatMap(s => s.beats.flatMap(b => [b.say, ...(b.during || []), ...(b.then || [])])),
  ...story.outro.bullets.map(b => b.say), story.outro.end,
].filter(Boolean);
const wavFor = text => {
  const key = crypto.createHash('sha1').update(`${KOKORO ? 'kokoro' : 'say'}|${VOICE_ID}|${KOKORO ? (process.env.SPEED || '1.0') : RATE}|${speech(text)}`).digest('hex').slice(0, 12);
  return path.join(WORK, 'tts', key + '.wav');
};
function renderNarration(texts) {
  const todo = [...new Set(texts)].filter(t => !fs.existsSync(wavFor(t)));
  if (KOKORO && todo.length) {
    const list = path.join(WORK, 'tts', 'lines.tsv');
    fs.writeFileSync(list, todo.map(t => `${wavFor(t)}\t${speech(t).replace(/\s+/g, ' ')}`).join('\n'));
    cp.execFileSync(PY, [path.join(__dirname, 'kokoro_tts.py'), path.join(MODELS, 'kokoro-v1.0.onnx'), path.join(MODELS, 'voices-v1.0.bin'),
      VOICE_ID, process.env.SPEED || '1.0', list], { stdio: ['ignore', 'ignore', 'inherit'] });
  } else {
    for (const t of todo) {
      const wav = wavFor(t), aiff = wav.replace(/\.wav$/, '.aiff');
      sh('say', ['-v', VOICE_ID, '-r', RATE, '-o', aiff, speech(t)]);
      sh('ffmpeg', ['-y', '-v', 'error', '-i', aiff, '-ar', '48000', '-ac', '1', '-c:a', 'pcm_s16le', wav]);
      fs.unlinkSync(aiff);
    }
  }
  const out = new Map();
  for (const t of texts) {
    const wav = wavFor(t);
    out.set(t, { wav, dur: parseFloat(sh('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', wav])) });
  }
  return out;
}

// ---------- overlay injected into the page ----------
const OVERLAY_CSS = `
  ::-webkit-scrollbar { display: none; }
  #dv-caption { position: fixed; left: 50%; bottom: 112px; transform: translate(-50%, 12px); z-index: 2147483000;
    max-width: 1160px; width: max-content; padding: 14px 26px; border-radius: 16px; opacity: 0;
    background: rgba(4, 20, 24, .9); color: #fff; font: 500 24px/1.38 -apple-system, 'SF Pro Display', 'Segoe UI', sans-serif;
    border: 1px solid rgba(94, 234, 212, .25); box-shadow: 0 18px 50px rgba(0,0,0,.4); backdrop-filter: blur(8px);
    transition: opacity .35s, transform .35s; text-align: center; }
  #dv-caption.on { opacity: 1; transform: translate(-50%, 0); }
  #dv-caption.biz { background: linear-gradient(135deg, rgba(120, 72, 6, .95), rgba(146, 64, 14, .95)); border-color: rgba(253, 230, 138, .4); }
  #dv-caption .tag { display: block; font-size: 13px; letter-spacing: .14em; text-transform: uppercase; color: #fcd34d; margin-bottom: 4px; font-weight: 700; }
  #dv-step { position: fixed; top: 74px; right: 22px; z-index: 2147483000; display: flex; gap: 10px; align-items: center;
    padding: 9px 18px 9px 10px; border-radius: 999px; background: rgba(4, 20, 24, .9); color: #fff; opacity: 0;
    border: 1px solid rgba(94, 234, 212, .25); font: 600 17px -apple-system, 'SF Pro Display', sans-serif; box-shadow: 0 10px 30px rgba(0,0,0,.3); transition: opacity .4s; }
  #dv-step.on { opacity: 1; }
  #dv-step .n { background: linear-gradient(135deg, #14b8a6, #059669); border-radius: 999px; padding: 4px 12px; font-size: 14px; letter-spacing: .06em; }
  #dv-cursor { position: fixed; left: 0; top: 0; z-index: 2147483600; width: 30px; height: 30px; pointer-events: none; opacity: 0;
    transition: left .75s cubic-bezier(.4,.0,.2,1), top .75s cubic-bezier(.4,.0,.2,1), opacity .3s; filter: drop-shadow(0 3px 6px rgba(0,0,0,.35)); }
  #dv-cursor.on { opacity: 1; }
  .dv-ripple { position: fixed; z-index: 2147483500; width: 18px; height: 18px; margin: -9px 0 0 -9px; border-radius: 50%;
    border: 3px solid #f59e0b; pointer-events: none; animation: dvrip .7s ease-out forwards; }
  @keyframes dvrip { to { transform: scale(3.6); opacity: 0; } }
  .dv-hl { outline: 3px solid #f59e0b !important; outline-offset: 5px; border-radius: 8px; animation: dvpulse 1.6s ease-in-out 3; }
  @keyframes dvpulse { 0%,100% { box-shadow: 0 0 0 0 rgba(245,158,11,.0); } 50% { box-shadow: 0 0 0 10px rgba(245,158,11,.28); } }
  #dv-card { position: fixed; inset: 0; z-index: 2147483400; display: flex; flex-direction: column; justify-content: center;
    padding: 0 140px; color: #fff; opacity: 0; pointer-events: none; transition: opacity .9s;
    background: radial-gradient(1100px 650px at 85% 0%, rgba(45, 212, 191, .28), transparent 60%),
      radial-gradient(900px 600px at 0% 100%, rgba(16, 185, 129, .18), transparent 60%), linear-gradient(180deg, #061015, #0a1f24);
    font-family: -apple-system, 'SF Pro Display', 'Segoe UI', sans-serif; }
  #dv-card.on { opacity: 1; }
  #dv-card .kicker { font-size: 18px; letter-spacing: .18em; text-transform: uppercase; color: #5eead4; font-weight: 700; margin-bottom: 22px; }
  #dv-card h1 { font: 500 60px/1.08 'Newsreader Variable', Georgia, serif; margin: 0 0 30px; letter-spacing: -.02em; }
  #dv-card h1 em { background: linear-gradient(100deg, #5eead4, #a7f3d0 45%, #fde68a); -webkit-background-clip: text; background-clip: text; color: transparent; }
  #dv-card .q { font-size: 25px; line-height: 1.5; max-width: 1150px; padding: 20px 28px; border-left: 5px solid #fcd34d;
    background: rgba(255,255,255,.05); border-radius: 0 14px 14px 0; font-style: italic; color: rgba(255,255,255,.88); }
  #dv-card .arc { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 34px; }
  #dv-card .arc span { padding: 8px 16px; border-radius: 999px; background: rgba(94, 234, 212, .12); border: 1px solid rgba(94, 234, 212, .3);
    font-size: 17px; font-weight: 600; opacity: 0; transform: translateY(8px); transition: all .5s; }
  #dv-card .arc span.on { opacity: 1; transform: none; }
  #dv-card .arc i { opacity: 0; font-style: normal; align-self: center; transition: opacity .8s; }
  #dv-card .arc.on i { opacity: .55; }
  #dv-card .foot { position: absolute; bottom: 42px; left: 140px; right: 140px; display: flex; justify-content: space-between; font-size: 16px; color: rgba(255,255,255,.6); }
  #dv-card ul { list-style: none; padding: 0; margin: 0; }
  #dv-card li { font-size: 27px; line-height: 1.4; margin: 0 0 18px; padding-left: 46px; position: relative; opacity: 0; transform: translateX(-12px); transition: all .55s; }
  #dv-card li.on { opacity: 1; transform: none; }
  #dv-card li::before { content: '✓'; position: absolute; left: 0; top: 2px; width: 30px; height: 30px; border-radius: 50%;
    background: #5eead4; color: #062a2a; font-size: 18px; font-weight: 800; display: flex; align-items: center; justify-content: center; }
  #dv-card .end { margin-top: 30px; font-size: 30px; font-weight: 700; color: #fde68a; opacity: 0; transition: opacity .8s; }
  #dv-card .end.on { opacity: 1; }
  #dv-card .cols { display: grid; grid-template-columns: 1fr 1fr; gap: 28px; margin-top: 6px; }
  #dv-card .col { border-radius: 18px; padding: 26px 30px; background: rgba(255,255,255,.04); border: 1px solid rgba(255,255,255,.12);
    opacity: 0; transform: translateY(10px); transition: all .6s; }
  #dv-card .col.on { opacity: 1; transform: none; }
  #dv-card .col.ai { background: rgba(94,234,212,.08); border-color: rgba(94,234,212,.45); box-shadow: 0 0 60px -20px rgba(45,212,191,.5); }
  #dv-card .col h3 { margin: 0 0 4px; font-size: 26px; } #dv-card .col .sub { font-size: 16px; color: rgba(255,255,255,.55); margin-bottom: 16px; }
  #dv-card .col div.i { font-size: 21px; line-height: 1.35; margin: 10px 0; padding-left: 30px; position: relative; color: rgba(255,255,255,.85); }
  #dv-card .col div.i::before { content: '–'; position: absolute; left: 4px; color: rgba(255,255,255,.4); }
  #dv-card .col.ai div.i::before { content: '✓'; color: #5eead4; font-weight: 800; }
  #dv-ff { position: fixed; top: 74px; left: 50%; transform: translateX(-50%); z-index: 2147483000; padding: 8px 18px; border-radius: 999px;
    background: rgba(4, 20, 24, .9); color: #fde68a; font: 700 16px -apple-system, sans-serif; letter-spacing: .04em; opacity: 0; transition: opacity .3s; }
  #dv-ff.on { opacity: 1; }
`;
const CURSOR_SVG = `<svg viewBox="0 0 24 24" width="30" height="30"><path d="M4 2 L4 20 L9 15.5 L12.5 22.5 L15.5 21 L12 14 L19 14 Z" fill="#fff" stroke="#111" stroke-width="1.4" stroke-linejoin="round"/></svg>`;

async function injectOverlay(page) {
  await page.evaluate(({ css, svg }) => {
    if (document.getElementById('dv-caption')) return;
    const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
    for (const id of ['dv-caption', 'dv-step', 'dv-cursor', 'dv-card', 'dv-ff']) {
      const d = document.createElement('div'); d.id = id; document.body.appendChild(d);
    }
    const c = document.getElementById('dv-cursor'); c.innerHTML = svg;
    c.style.left = (innerWidth * .62) + 'px'; c.style.top = (innerHeight * .55) + 'px';

    const root = () => document.querySelector('main') || document.getElementById('root');
    // Smallest visible element whose text contains `t` (a CSS selector if it starts with . # or [).
    window.dvFind = (t, scope) => {
      const base = scope || (t.startsWith('@') ? document.getElementById('root') : root()) || document.body;
      t = t.replace(/^@/, '');
      if (/^[.#\[]/.test(t)) return base.querySelector(t);
      const tl = t.toLowerCase();
      if (tl.includes('&')) {
        const parts = tl.split('&').map(x => x.trim());
        const els = [...base.querySelectorAll('p, li, h2, h3, div')].filter(e => e.getClientRects().length && parts.every(p => e.innerText.toLowerCase().includes(p)));
        return els.sort((a, b) => a.innerText.length - b.innerText.length)[0] || null;
      }
      const walker = document.createTreeWalker(base, NodeFilter.SHOW_TEXT);
      let n;
      while ((n = walker.nextNode())) {
        if (!n.textContent.toLowerCase().includes(tl)) continue;
        let el = n.parentElement;
        while (el && el !== base && getComputedStyle(el).display === 'inline') el = el.parentElement;
        if (el && el.getClientRects().length) return el;
      }
      const els = [...base.querySelectorAll('*')].filter(e => e.innerText && e.innerText.toLowerCase().includes(tl) && e.getClientRects().length);
      return els.sort((a, b) => a.innerText.length - b.innerText.length)[0] || null;
    };
    window.dvScrollTo = (el, offset = 120) => {
      if (!el) return;
      const r = el.getBoundingClientRect(), room = innerHeight - 260;
      const top = r.height < room - offset ? scrollY + r.top - Math.max(offset, (room - r.height) * .35) : scrollY + r.top - offset;
      scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
    };
    window.dvHL = t => {
      document.querySelectorAll('.dv-hl').forEach(e => e.classList.remove('dv-hl'));
      const el = dvFind(t); if (!el) return false;
      dvScrollTo(el); setTimeout(() => el.classList.add('dv-hl'), 650); return true;
    };
    window.dvPoint = (target, click) => {
      const el = typeof target === 'string' ? (document.querySelector(target) || dvFind(target)) : target;
      if (!el) return false;
      const r = el.getBoundingClientRect(), x = r.left + Math.min(r.width / 2, 160), y = r.top + r.height / 2;
      c.classList.add('on'); c.style.left = (x - 4) + 'px'; c.style.top = (y - 2) + 'px';
      if (click) setTimeout(() => { const rp = document.createElement('div'); rp.className = 'dv-ripple'; rp.style.left = x + 'px'; rp.style.top = y + 'px'; document.body.appendChild(rp); setTimeout(() => rp.remove(), 800); }, 780);
      return true;
    };
    window.dvText = () => (root() || document.body).innerText;
    window.dvRunning = () => [...document.querySelectorAll('button')].some(b => b.textContent.trim() === 'Stop');
    window.dvDone = () => !dvRunning() && /confidence|declined to answer|Something went wrong|Try again/i.test(document.body.innerText);
  }, { css: OVERLAY_CSS, svg: CURSOR_SVG });
}

// ---------- main ----------
(async () => {
  fs.mkdirSync(path.join(WORK, 'tts'), { recursive: true });
  const audio = new Map();
  if (!DRY) {
    console.log(`Rendering narration with ${KOKORO ? 'Kokoro' : 'macOS say'}, voice ${VOICE_ID} ...`);
    for (const [t, a] of renderNarration(lines())) audio.set(t, a);
    console.log(`  ${audio.size} lines, ${[...audio.values()].reduce((s, a) => s + a.dur, 0).toFixed(0)} s of speech`);
  }

  const browser = await chromium.launch({ executablePath: findChrome() });
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: SCALE });
  await ctx.addInitScript(theme => { try { localStorage.setItem('me-theme', theme); } catch {} }, story.theme || 'dark');
  const page = await ctx.newPage();
  await page.goto(URLS[story.start || 'key'], { waitUntil: 'networkidle' });
  await page.waitForTimeout(1500);
  await injectOverlay(page);

  const frames = [], framesDir = path.join(WORK, 'frames');
  let cdp;
  if (!DRY) {
    fs.rmSync(framesDir, { recursive: true, force: true }); fs.mkdirSync(framesDir, { recursive: true });
    cdp = await ctx.newCDPSession(page);
    cdp.on('Page.screencastFrame', async f => {
      const t = Date.now() / 1000, file = path.join(framesDir, String(frames.length).padStart(6, '0') + '.jpg');
      frames.push({ file, t });
      fs.writeFileSync(file, Buffer.from(f.data, 'base64'));
      cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {});
    });
  }

  const events = [], gaps = [], problems = [];
  let pill = null;
  const setPill = p => page.evaluate(p => { const s = document.getElementById('dv-step'); s.innerHTML = p; s.classList.add('on'); }, p);
  async function goTo(which, card) {
    await page.goto(URLS[which], { waitUntil: 'networkidle' });
    await injectOverlay(page);
    if (card) await page.evaluate(html => { const c = document.getElementById('dv-card'); c.style.transition = 'none'; c.innerHTML = html; c.classList.add('on'); c.querySelectorAll('.col').forEach(x => x.classList.add('on')); c.offsetHeight; c.style.transition = ''; }, card);
    if (pill) await setPill(pill);
    await page.waitForTimeout(400);
  }
  async function say(beat) {
    const text = beat.say;
    if (!text) return;
    await page.evaluate(({ text, biz }) => {
      const c = document.getElementById('dv-caption');
      c.className = biz ? 'biz' : '';
      c.innerHTML = (biz ? '<span class="tag">Why it matters</span>' : '') + text.replace(/&/g, '&amp;').replace(/</g, '&lt;');
      requestAnimationFrame(() => c.classList.add('on'));
    }, { text, biz: !!beat.biz });
    if (DRY) return;
    const a = audio.get(text);
    events.push({ wav: a.wav, t: Date.now() / 1000 + 0.12 });
    await sleep(a.dur * 1000 + 160);
  }
  const captionOff = () => page.evaluate(() => document.getElementById('dv-caption').classList.remove('on'));
  async function check(beat) {
    if (!beat.expect) return;
    const txt = (await page.evaluate(() => dvText())).toLowerCase();
    for (const e of beat.expect) {
      const any = [].concat(e);
      if (!any.some(x => txt.includes(x.toLowerCase()))) problems.push(`${beat.ask || beat.say}: missing "${any.join('" or "')}"`);
    }
  }

  async function doBeat(beat) {
    if (beat.ask) {
      // Type the question, send it, narrate over the live research trace, then wait (sped up) for the checked answer.
      const typing = (async () => {
        const box = page.locator('textarea[aria-label="Your question"]').first();
        await box.scrollIntoViewIfNeeded();
        await page.evaluate(() => dvPoint(document.querySelector('textarea[aria-label="Your question"]'), true));
        await sleep(850);
        await box.click();
        await box.fill('');
        await box.type(beat.ask, { delay: DRY ? 0 : 22 });
        await sleep(350);
        await page.evaluate(() => { dvPoint(document.querySelector('button[aria-label="Ask"]'), true); });
        await sleep(800);
        await page.evaluate(() => setTimeout(() => document.getElementById('dv-cursor').classList.remove('on'), 300));
        await box.press('Enter');
        await sleep(400);
        await page.evaluate(() => scrollTo({ top: 0, behavior: 'smooth' }));
      })();
      await Promise.all([typing, say(beat)]);
      await page.waitForFunction(() => dvRunning() || dvDone(), null, { timeout: 30000 }).catch(() => {});
      for (const d of beat.during || []) { await say({ say: d }); await sleep(250); }
      const tWait = Date.now() / 1000;
      const pending = !(await page.evaluate(() => dvDone()));
      if (pending && !DRY) await page.evaluate(() => { const f = document.getElementById('dv-ff'); f.textContent = '⏩  Sped up while Claude researches, writes and checks'; f.classList.add('on'); });
      await captionOff();
      // Follow the answer while it streams.
      const follow = setInterval(() => page.evaluate(() => {
        const a = document.querySelector('main article'); if (a && dvRunning()) { const r = a.getBoundingClientRect(); if (r.bottom > innerHeight - 140) scrollBy({ top: Math.min(260, r.bottom - innerHeight + 200), behavior: 'smooth' }); }
      }).catch(() => {}), 1500);
      await page.waitForFunction(() => dvDone(), null, { timeout: 300000, polling: 300 });
      clearInterval(follow);
      const tDone = Date.now() / 1000;
      if (pending && tDone - tWait > 1.2) gaps.push([tWait + 0.4, tDone - 0.3]);
      await page.evaluate(() => document.getElementById('dv-ff').classList.remove('on'));
      await sleep(600);
      await page.evaluate(() => { const a = document.querySelector('main article') || document.querySelector('main'); dvScrollTo(a, 90); });
      await sleep(1200);
      fs.writeFileSync(path.join(WORK, `answer-${beat.id || 'q'}.txt`), await page.evaluate(() => dvText()));
      await check(beat);
    } else if (beat.cite) {
      // Open the citation card for the first citation in the block that mentions `cite`.
      const opts = [].concat(beat.cite);
      const ok = await page.evaluate(opts => {
        for (const t of opts) {
          const block = dvFind(t);
          const chip = block && (block.closest('p, li') || block).querySelector('button[aria-label^="Source S"]');
          if (chip) { dvScrollTo(chip, 260); window.__dvChip = chip; return true; }
        }
        return false;
      }, opts);
      if (!ok) { problems.push(`citation not found near: ${opts.join(' | ')}`); await say(beat); return; }
      await sleep(800);
      await page.evaluate(() => dvPoint(window.__dvChip, true));
      await sleep(900);
      await page.evaluate(() => { document.getElementById('dv-cursor').classList.remove('on'); window.__dvChip.click(); });
      await sleep(900);
      await say(beat);
      for (const d of beat.then || []) await say({ say: d });
      if (!beat.keep) { await page.keyboard.press('Escape'); await sleep(500); }
    } else if (beat.hl) {
      let ok = false;
      for (const t of [].concat(beat.hl)) { if ((ok = await page.evaluate(t => dvHL(t), t))) break; }
      if (!ok) problems.push(`highlight text not found: ${[].concat(beat.hl).join(' | ')}`);
      await sleep(900);
      await say(beat);
    } else if (beat.card) {
      // A full-screen card between parts: a title, or a two-column comparison.
      const C = beat.card;
      await captionOff();
      await page.evaluate(C => {
        const c = document.getElementById('dv-card');
        const col = (x, cls) => `<div class="col ${cls}"><h3>${x.title}</h3><div class="sub">${x.sub || ''}</div>${x.items.map(i => `<div class="i">${i}</div>`).join('')}</div>`;
        c.innerHTML = `<div class="kicker">${C.kicker}</div><h1>${C.title}</h1>` +
          (C.compare ? `<div class="cols">${col(C.compare.left, '')}${col(C.compare.right, 'ai')}</div>` : (C.text ? `<div class="q">${C.text}</div>` : ''));
        c.classList.add('on');
        c.querySelectorAll('.col').forEach((x, k) => setTimeout(() => x.classList.add('on'), 700 + 1600 * k));
      }, C);
      await sleep(1200);
      await say(beat);
      for (const d of beat.then || []) await say({ say: d });
      await captionOff();
      if (beat.goto) await goTo(beat.goto, await page.evaluate(() => document.getElementById('dv-card').innerHTML));
      await sleep(500);
      await page.evaluate(() => document.getElementById('dv-card').classList.remove('on'));
      await sleep(1000);
    } else if (beat.gate) {
      // On the server with no Claude key: ask a question and show that the app asks for a key instead of answering.
      const box = page.locator('textarea[aria-label="Your question"]').first();
      await page.evaluate(() => { scrollTo({ top: 0, behavior: 'smooth' }); dvPoint(document.querySelector('textarea[aria-label="Your question"]'), true); });
      await sleep(900);
      await box.click(); await box.fill('');
      await Promise.all([(async () => {
        await box.type(beat.gate, { delay: DRY ? 0 : 22 });
        await sleep(300);
        await page.evaluate(() => document.getElementById('dv-cursor').classList.remove('on'));
        await box.press('Enter');
        await page.waitForFunction(() => /Unlock the demo/.test(document.body.innerText), null, { timeout: 15000 }).catch(() => problems.push('key prompt did not appear'));
      })(), say(beat)]);
      await sleep(400);
      for (const d of beat.then || []) await say({ say: d });
      await page.evaluate(() => { const b = document.querySelector('form button[aria-label="Close"]'); if (b) { dvPoint(b, true); setTimeout(() => b.click(), 850); } });
      await sleep(1500);
      await page.evaluate(() => document.getElementById('dv-cursor').classList.remove('on'));
    } else if (beat.explore) {
      // Search one source directly on the Explore page (no Claude): pick the source, type, search, show the results.
      const E = beat.explore;
      await captionOff();
      await page.evaluate(name => {
        const b = [...document.querySelectorAll('main button, #root button')].find(x => x.textContent.includes(name) && x.closest('.grid'));
        if (b) { scrollTo({ top: 0, behavior: 'smooth' }); dvPoint(b, true); setTimeout(() => b.click(), 850); }
      }, E.tool);
      await page.waitForTimeout(DRY ? 1200 : 1400);
      const input = page.locator('form input').first();
      await page.evaluate(() => dvPoint(document.querySelector('form input'), true));
      await sleep(800);
      await input.click();
      await input.fill('');
      const typing = (async () => {
        await input.type(E.q, { delay: DRY ? 0 : 40 });
        if (E.country) { const c = page.locator('form input').nth(1); await c.click(); await c.type(E.country, { delay: DRY ? 0 : 60 }); }
        await sleep(300);
        await page.evaluate(() => { const b = document.querySelector('form button'); dvPoint(b, true); });
        await sleep(800);
        await page.evaluate(() => { document.getElementById('dv-cursor').classList.remove('on'); document.querySelector('form button').click(); });
        await page.waitForFunction(() => /\d+ results|No results/i.test(document.body.innerText), null, { timeout: 90000, polling: 250 });
        await sleep(500);
        await page.evaluate(() => { const r = [...document.querySelectorAll('div')].find(d => /^\d+ results$/i.test(d.textContent.trim())); dvScrollTo(r || document.querySelector('form'), 110); });
        await sleep(900);
      })();
      await Promise.all([typing, say(beat)]);
      if (E.open) {
        await page.evaluate(() => { const d = document.querySelector('details'); if (d) { d.open = true; dvScrollTo(d, 110); setTimeout(() => d.querySelector('summary').classList.add('dv-hl'), 600); } });
        await sleep(1000);
      }
      for (const d of beat.then || []) {
        if (E.scrollMore) await page.evaluate(() => scrollBy({ top: 380, behavior: 'smooth' }));
        await say({ say: d });
      }
      await check(beat);
    } else if (beat.nav) {
      await captionOff();
      await page.evaluate(label => {
        scrollTo({ top: 0, behavior: 'smooth' });
        const b = [...document.querySelectorAll('header nav button')].find(x => x.textContent.trim() === label);
        if (b) { dvPoint(b, true); setTimeout(() => b.click(), 900); }
      }, beat.nav);
      await page.waitForTimeout(DRY ? 1500 : 2200);
      await say(beat);
    } else if (beat.scroll != null) {
      await page.evaluate(y => scrollTo({ top: y, behavior: 'smooth' }), beat.scroll);
      await sleep(900);
      await say(beat);
    } else {
      await say(beat);
    }
    await sleep(260);
  }

  if (!DRY) await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 90, maxWidth: 1920, maxHeight: 1080, everyNthFrame: 1 });
  await sleep(300);

  // ---- intro card ----
  const I = story.intro;
  await page.evaluate(I => {
    const c = document.getElementById('dv-card');
    c.innerHTML = `<div class="kicker">${I.kicker}</div><h1>${I.title}</h1><div class="q">${I.question}</div>
      <div class="arc">${I.arc.map((a, i) => `${i ? '<i>→</i>' : ''}<span>${a}</span>`).join('')}</div>
      <div class="foot"><span>Live sources · PubMed · FDA labels · FAERS · ClinicalTrials.gov · Guidelines · WHO · RxNorm</span><span>Every answer live, no slides</span></div>`;
    c.classList.add('on');
  }, I);
  await sleep(1400);
  for (let i = 0; i < I.beats.length; i++) {
    if (i === I.beats.length - 1) await page.evaluate(() => { document.querySelector('#dv-card .arc').classList.add('on'); document.querySelectorAll('#dv-card .arc span').forEach((s, k) => setTimeout(() => s.classList.add('on'), 140 * k)); });
    await say(I.beats[i]); await sleep(300);
  }
  await captionOff();
  await sleep(600);
  await page.evaluate(() => document.getElementById('dv-card').classList.remove('on'));
  await sleep(1100);

  // ---- steps ----
  const total = Math.max(...story.scenes.map(s => s.step || 0));
  const scenes = process.env.SCENES ? story.scenes.slice(0, +process.env.SCENES) : story.scenes;
  for (const sc of scenes) {
    const tag = sc.tag || (sc.step ? `${story.label} · STEP ${sc.step} / ${total}` : story.label);
    pill = `<span class="n">${tag.toUpperCase()}</span><span>${sc.title}</span>`;
    await setPill(pill);
    for (const b of sc.beats) await doBeat(b);
    await sleep(450);
    if (DRY) console.log(`  ${sc.step ? 'step ' + sc.step : 'intro'}: ${sc.title}`);
  }
  await captionOff();
  await page.evaluate(() => { document.getElementById('dv-step').classList.remove('on'); document.getElementById('dv-cursor').classList.remove('on'); });

  // ---- closing card ----
  const O = story.outro;
  await page.evaluate(O => {
    const c = document.getElementById('dv-card');
    c.innerHTML = `<div class="kicker">${O.title}</div><ul>${O.bullets.map(b => `<li>${b.text}</li>`).join('')}</ul><div class="end">${O.end}</div>
      <div class="foot"><span>MedEvidence · cited, checked answers from the medical literature</span><span>medicalmcp.vercel.app</span></div>`;
    c.classList.add('on');
  }, O);
  await sleep(1300);
  for (let i = 0; i < O.bullets.length; i++) {
    await page.evaluate(i => document.querySelectorAll('#dv-card li')[i].classList.add('on'), i);
    await sleep(350);
    await say(O.bullets[i]); await sleep(250);
  }
  await page.evaluate(() => document.querySelector('#dv-card .end').classList.add('on'));
  await sleep(500);
  await say({ say: O.end });
  await captionOff();
  await sleep(2600);

  if (DRY) {
    await browser.close();
    console.log(problems.length ? 'PROBLEMS:\n  ' + problems.join('\n  ') : 'Dry run OK: every step found what the narration points at.');
    console.log(`Answers saved in ${WORK}`);
    return;
  }
  await cdp.send('Page.stopScreencast');
  const tEnd = Date.now() / 1000;
  await browser.close();
  if (problems.length) console.log('Warnings:\n  ' + problems.join('\n  '));

  // ---- build the video ----
  const FF = +(process.env.FF || 6);
  const warp = t => t - gaps.reduce((s, [a, b]) => s + Math.max(0, Math.min(t, b) - a) * (1 - 1 / FF), 0);
  const t0 = warp(frames[0].t), total_s = warp(tEnd) - t0;
  if (gaps.length) console.log(`Sped up ${gaps.length} wait(s) for Claude: ${gaps.map(([a, b]) => (b - a).toFixed(1) + 's').join(', ')} at ${FF}x`);
  const list = frames.map((f, i) => `file '${f.file}'\nduration ${Math.max(0.001, warp(i + 1 < frames.length ? frames[i + 1].t : tEnd) - warp(f.t)).toFixed(4)}`).join('\n')
    + `\nfile '${frames[frames.length - 1].file}'\n`;
  fs.writeFileSync(path.join(WORK, 'frames.txt'), list);

  // Narration track at the WAVs' own rate, each line placed where its caption appeared.
  const first = fs.readFileSync(events[0].wav), SR = first.readUInt32LE(24);
  const buf = new Int16Array(Math.ceil(total_s * SR) + SR);
  for (const e of events) {
    const pcm = fs.readFileSync(e.wav), data = pcm.indexOf('data'), start = Math.round((warp(e.t) - t0) * SR);
    const bytes = pcm.subarray(data + 8, data + 8 + (pcm.readUInt32LE(data + 4) & ~1));
    const samples = new Int16Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length));
    for (let i = 0; i < samples.length && start + i < buf.length; i++) buf[start + i] = samples[i];
  }
  const raw = path.join(WORK, 'narration.raw');
  fs.writeFileSync(raw, Buffer.from(buf.buffer));
  console.log(`Encoding ${frames.length} frames, ${total_s.toFixed(0)} s ...`);
  sh('ffmpeg', ['-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', path.join(WORK, 'frames.txt'),
    '-f', 's16le', '-ar', String(SR), '-ac', '1', '-i', raw,
    '-vf', 'scale=1920:1080:flags=lanczos,format=yuv420p', '-fps_mode', 'cfr', '-r', '30',
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '20', '-profile:v', 'high',
    '-af', 'highpass=f=70,loudnorm=I=-16:TP=-1.5:LRA=11', '-c:a', 'aac', '-b:a', '160k', '-ar', '48000',
    '-t', total_s.toFixed(2), '-movflags', '+faststart', OUT]);
  const mb = (fs.statSync(OUT).size / 1e6).toFixed(1);
  console.log(`Done: ${OUT} (${Math.floor(total_s / 60)}:${String(Math.round(total_s % 60)).padStart(2, '0')}, ${mb} MB)`);
})().catch(e => { console.error(e); process.exit(1); });
