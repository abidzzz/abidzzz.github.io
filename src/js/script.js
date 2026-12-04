const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- Theme ---------- */
(function () {
  const btn = $('#theme'), root = document.documentElement, meta = $('meta[name="theme-color"]');
  function apply(t) {
    root.dataset.theme = t;
    btn.setAttribute('aria-label', t === 'dark' ? 'Switch to light theme' : 'Switch to dark theme');
    if (meta) meta.content = t === 'dark' ? '#1e1e2e' : '#eff1f5';
  }
  apply(root.dataset.theme || 'dark');
  btn.addEventListener('click', () => {
    const t = root.dataset.theme === 'dark' ? 'light' : 'dark';
    apply(t);
    try { localStorage.setItem('theme', t); } catch (e) {}
  });
  window.__toggleTheme = () => btn.click();
})();

/* ---------- Terminal ---------- */
(function () {
  const out = $('#term-out'), form = $('#term-form'), input = $('#cmd');
  const intro = $$('.ln', out);

  // Type out the intro once. Content stays in the DOM for no-JS / reduced motion.
  if (!reduce) {
    intro.forEach(l => l.classList.add('pending'));
    const typed = new Map($$('.ln.cmd .t', out).map(t => [t, t.textContent]));
    typed.forEach((_, t) => (t.textContent = ''));
    (async function play() {
      const sleep = ms => new Promise(r => setTimeout(r, ms));
      await sleep(500);
      for (const l of intro) {
        l.classList.remove('pending');
        const t = $('.t', l);
        if (t && typed.has(t)) {
          for (const ch of typed.get(t)) { t.textContent += ch; await sleep(38); }
          await sleep(260);
        } else await sleep(160);
      }
    })();
  }

  const go = id => { const el = document.getElementById(id); if (el) el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' }); };
  const open = url => window.open(url, '_blank', 'noopener');
  const commands = {
    help: () => ['commands:', '  about  wins  stack  projects  contact', '  github  linkedin  itch  email', '  theme  clear  whoami'],
    whoami: () => ['Abid Ullah · Computer Engineering @ AURAK'],
    about: () => (go('about'), ['→ ./about']),
    wins: () => (go('achievements'), ['→ ./wins']),
    stack: () => (go('stack'), ['→ ./stack']),
    projects: () => (go('projects'), ['→ ./projects']),
    contact: () => (go('contact'), ['→ ./contact']),
    github: () => (open('https://github.com/abidzzz'), ['opening github.com/abidzzz …']),
    linkedin: () => (open('https://www.linkedin.com/in/abidxz/'), ['opening linkedin …']),
    itch: () => (open('https://abidzzz.itch.io/'), ['opening abidzzz.itch.io …']),
    email: () => (location.href = 'mailto:abidu0329@gmail.com', ['abidu0329@gmail.com']),
    theme: () => (window.__toggleTheme(), ['theme toggled']),
    clear: () => { out.innerHTML = ''; return []; },
    ls: () => ['about/  wins/  stack/  projects/  contact/'],
    sudo: () => ['nice try.']
  };

  function print(text, cls) {
    const p = document.createElement('p');
    p.className = 'ln ' + cls;
    if (cls === 'cmd') p.innerHTML = '<span class="ps">$</span> ';
    p.append(document.createTextNode(text));
    out.append(p);
    out.scrollTop = out.scrollHeight;
  }

  form.addEventListener('submit', e => {
    e.preventDefault();
    const raw = input.value.trim();
    input.value = '';
    if (!raw) return;
    print(raw, 'cmd');
    const name = raw.split(/\s+/)[0].toLowerCase();
    const fn = commands[name];
    if (!fn) return print(`command not found: ${name}. try 'help'`, 'out err');
    fn().forEach(line => print(line, 'out'));
  });
})();

/* ---------- Nav highlight ---------- */
(function () {
  const links = $$('.nav-links a');
  const spy = new IntersectionObserver(entries => {
    entries.forEach(e => {
      if (e.isIntersecting) links.forEach(a => a.classList.toggle('active', a.hash === '#' + e.target.id));
    });
  }, { rootMargin: '-45% 0px -50% 0px' });
  $$('header[id], section[id], footer[id]').forEach(s => spy.observe(s));
})();

/* ---------- Project filters + card behaviour ---------- */
(function () {
  const chips = $$('.chip'), cards = $$('.project-box');
  chips.forEach(chip => chip.addEventListener('click', () => {
    chips.forEach(c => {
      c.classList.toggle('active', c === chip);
      c.setAttribute('aria-pressed', c === chip ? 'true' : 'false');
    });
    cards.forEach(card => {
      const show = chip.dataset.f === 'all' || card.dataset.cat.split(' ').includes(chip.dataset.f);
      card.classList.toggle('hide', !show);
    });
  }));
  cards.forEach(card => {
    card.addEventListener('pointermove', e => {
      const r = card.getBoundingClientRect();
      card.style.setProperty('--mx', (e.clientX - r.left) + 'px');
      card.style.setProperty('--my', (e.clientY - r.top) + 'px');
    });
    const a = $('.links a', card);
    if (!a) return;
    card.classList.add('clickable');
    card.addEventListener('click', e => { if (!e.target.closest('a')) window.open(a.href, '_blank', 'noopener'); });
  });
})();

/* ---------- Background: spotlight + repelling dots (canvas) ---------- */
(function () {
  const cv = document.createElement('canvas');
  const ctx = cv.getContext('2d');
  if (!ctx) return;
  cv.id = 'bg';
  cv.setAttribute('aria-hidden', 'true');
  document.body.prepend(cv);
  document.documentElement.classList.add('canvas-bg');

  const interactive = !reduce && matchMedia('(hover: hover) and (pointer: fine)').matches;
  const GAP = 28, R = 175, PUSH = 24;
  let W, H, dpr, n, hx, hy, ox, oy, c;
  const m = { x: -9999, y: -9999, on: false, g: 0 };
  let running = false;

  const rgb = hex => { hex = hex.trim().replace('#', ''); return [0, 2, 4].map(i => parseInt(hex.substr(i, 2), 16)).join(','); };
  function readColors() {
    const s = getComputedStyle(document.documentElement);
    c = { dot: rgb(s.getPropertyValue('--surface')), hi: rgb(s.getPropertyValue('--mauve')) };
  }
  function resize() {
    dpr = Math.min(devicePixelRatio || 1, 2);
    W = innerWidth; H = innerHeight;
    cv.width = W * dpr; cv.height = H * dpr;
    cv.style.width = W + 'px'; cv.style.height = H + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const cols = Math.ceil(W / GAP) + 1, rows = Math.ceil(H / GAP) + 1;
    n = cols * rows;
    hx = new Float32Array(n); hy = new Float32Array(n); ox = new Float32Array(n); oy = new Float32Array(n);
    for (let r = 0, k = 0; r < rows; r++) for (let q = 0; q < cols; q++, k++) { hx[k] = q * GAP + GAP / 2; hy[k] = r * GAP + GAP / 2; }
    frame();
  }

  function frame() {
    ctx.clearRect(0, 0, W, H);
    const target = m.on ? 1 : 0;
    m.g += (target - m.g) * 0.12;
    if (Math.abs(target - m.g) < 0.01) m.g = target;
    let active = m.g !== target;
    // Effect lives in the hero only: fades out as you scroll so reading stays calm
    const eff = m.g * Math.max(0, 1 - scrollY / (H * 0.6));

    if (eff > 0) {
      const g = ctx.createRadialGradient(m.x, m.y, 0, m.x, m.y, 340);
      g.addColorStop(0, `rgba(${c.hi},${0.15 * eff})`);
      g.addColorStop(0.35, `rgba(${c.hi},${0.06 * eff})`);
      g.addColorStop(1, `rgba(${c.hi},0)`);
      ctx.fillStyle = g; ctx.fillRect(m.x - 340, m.y - 340, 680, 680);
    }

    ctx.fillStyle = `rgba(${c.dot},1)`;
    ctx.beginPath();
    const near = [];
    for (let k = 0; k < n; k++) {
      let tx = 0, ty = 0, f = 0;
      if (eff > 0) {
        const dx = hx[k] - m.x, dy = hy[k] - m.y, d2 = dx * dx + dy * dy;
        if (d2 < R * R) {
          const d = Math.sqrt(d2) || 1;
          f = 1 - d / R;
          const push = f * f * PUSH * eff;
          tx = dx / d * push; ty = dy / d * push;
        }
      }
      ox[k] += (tx - ox[k]) * 0.16; oy[k] += (ty - oy[k]) * 0.16;
      if (Math.abs(tx - ox[k]) > 0.03 || Math.abs(ty - oy[k]) > 0.03) active = true;
      else { ox[k] = tx; oy[k] = ty; }
      const x = hx[k] + ox[k], y = hy[k] + oy[k];
      if (f > 0.02) near.push(x, y, f * eff);
      else { ctx.moveTo(x + 1, y); ctx.arc(x, y, 1, 0, 6.2832); }
    }
    ctx.fill();
    for (let i = 0; i < near.length; i += 3) {
      const f = near[i + 2];
      ctx.fillStyle = `rgba(${c.hi},${0.3 + 0.7 * f})`;
      ctx.beginPath(); ctx.arc(near[i], near[i + 1], 1 + 1.8 * f, 0, 6.2832); ctx.fill();
    }
    if (active) requestAnimationFrame(frame); else running = false;
  }
  const wake = () => { if (!running) { running = true; requestAnimationFrame(frame); } };

  readColors(); resize();
  addEventListener('resize', resize);
  new MutationObserver(() => { readColors(); frame(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  if (interactive) {
    addEventListener('pointermove', e => { m.x = e.clientX; m.y = e.clientY; m.on = true; wake(); }, { passive: true });
    addEventListener('scroll', () => { if (m.g) wake(); }, { passive: true });
    document.documentElement.addEventListener('mouseleave', () => { m.on = false; wake(); });
  }
})();
