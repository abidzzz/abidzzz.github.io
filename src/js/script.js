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
    help: () => ['commands:', '  about  wins  stack  projects  contact', '  github  linkedin  itch  email', '  theme  clear  whoami  history', '  snake  neofetch  hire', "  (there are secrets too. tab completes, ↑ recalls)"],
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
    sudo: () => ['abid is not in the sudoers file. This incident will be reported.'],
    rm: () => ["rm: cannot remove '/': nice try."],
    vim: () => ['you are now stuck in vim. jk, you escaped. rare.'],
    exit: () => ['logout... just kidding, stay a while.'],
    history: () => past.map((c, i) => `  ${i + 1}  ${c}`),
    neofetch: () => ['abid@aurak', '----------', 'OS: Computer Engineering @ AURAK', 'Shell: python · js · c++', 'Editor: whatever compiles', 'Uptime: still shipping'],
    hire: () => think(['good call. → abidu0329@gmail.com']),
    snake: () => (snake(), [])
  };
  const past = [];
  let at = 0;

  // Claude Code style spinner, then the answer
  function think(lines) {
    const verbs = ['Pondering', 'Noodling', 'Percolating', 'Compiling vibes'];
    const p = print('', 'out think');
    let i = 0;
    const id = setInterval(() => {
      p.textContent = `${'·✢✳✻✽'[i % 5]} ${verbs[(i / 6 | 0) % verbs.length]}…`;
      if (++i > 18) { clearInterval(id); p.remove(); lines.forEach(l => print(l, 'out')); }
    }, 110);
    return [];
  }

  function snake() {
    const term = out.closest('.term'), W = 24, H = 16, S = 20;
    const box = document.createElement('div');
    box.className = 'snake';
    box.innerHTML = `<p></p><canvas width="${W * S}" height="${H * S}" tabindex="0" aria-label="Snake game. Arrows or WASD to move, Q to quit."></canvas><button type="button">quit (q)</button>`;
    term.classList.add('playing');
    term.append(box);
    const [info, cv, quit] = box.children, g = cv.getContext('2d');
    const keys = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1], arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] };
    const SPEED = matchMedia('(pointer: coarse)').matches ? 180 : 120; // ms per step, slower on touch
    let queue = [];
    let body, dir, food, score, dead, id, best = 0;
    try { best = +localStorage.getItem('snake') || 0; } catch (e) {}
    const hit = (x, y) => body.some(c => c[0] === x && c[1] === y);
    const place = () => { do food = [Math.random() * W | 0, Math.random() * H | 0]; while (hit(...food)); };
    let prev, at0 = 0, raf, boom = 0, bits = [], crash;
    cv.width = W * S * 2; cv.height = H * S * 2; g.scale(2, 2); // sharp on retina
    const mid = ([x, y]) => [x * S + S / 2, y * S + S / 2];
    // move p toward q the short way, so crossing an edge doesn't sweep across the board
    const lerp = (p, q, t) => p.map((v, i) => {
      const size = (i ? H : W) * S;
      let d = q[i] - v;
      if (Math.abs(d) > size / 2) d -= Math.sign(d) * size;
      return (v + d * t + size) % size;
    });
    const disc = ([x, y], r, color) => { g.fillStyle = color; g.beginPath(); g.arc(x, y, r, 0, 6.2832); g.fill(); };
    function paint() {
      const now = performance.now(), t = dead ? 1 : Math.min(1, (now - at0) / SPEED), n = body.length;
      const head = lerp(mid(prev[0]), mid(body[0]), t);
      const tail = lerp(mid(prev[n - 1] || prev[n - 2]), mid(body[n - 1]), t);
      const path = [head, ...prev.slice(0, n - 1).map(mid), tail];
      g.clearRect(0, 0, W * S, H * S);
      for (let x = 0; x < W; x++) for (let y = 0; y < H; y++) { // dots swell near the head, like the page background
        const p = mid([x, y]), f = Math.max(0, 1 - Math.hypot(p[0] - head[0], p[1] - head[1]) / 70);
        disc(p, 1.2 + 1.6 * f, f ? `rgba(203,166,247,${0.25 + 0.6 * f})` : '#45475a');
      }
      const glow = Math.sin(now / 220);
      disc(mid(food), 9 + 2 * glow, 'rgba(243,139,168,.2)');
      disc(mid(food), 5, '#f38ba8');
      if (dead) return wreck(now);
      for (let i = path.length - 1; i > 0; i--) { // many overlapping discs = one even taper
        for (let j = 0; j < 10; j++) {
          const k = 1 - (i - j / 10) / (path.length - 1);
          disc(lerp(path[i], path[i - 1], j / 10), 3.5 + 4 * k, `hsl(${215 + 52 * k} 84% ${80 - 4 * k}%)`);
        }
      }
      disc(head, 7.5, '#cba6f7');
    }
    function explode() {
      boom = performance.now();
      bits = body.flatMap(c => Array.from({ length: 7 }, () => {
        const a = Math.random() * 6.2832, v = 30 + Math.random() * 130;
        return { p: mid(c), vx: Math.cos(a) * v, vy: Math.sin(a) * v };
      }));
      if (!reduce) cv.animate([0, -9, 8, -6, 4, -2, 0].map(x => ({ transform: `translateX(${x}px)` })), 600);
    }
    // 0-1.8s: frozen snake blinks at the crash spot. Then it breaks apart slowly. Then GAME OVER.
    function wreck(now) {
      const age = (now - boom) / 1000, blink = (age * 3 | 0) % 2 === 0, [cx, cy] = mid(crash);
      if (age < 1.8) body.forEach(c => disc(mid(c), 7, '#cba6f7'));
      else {
        const t = (age - 1.8) * 0.45, left = Math.max(0, 1 - t);
        for (const b of bits) disc([b.p[0] + b.vx * t, b.p[1] + b.vy * t], 4 * left, '#cba6f7');
      }
      g.strokeStyle = '#f38ba8'; g.lineWidth = 3;
      g.strokeRect(cx - 11, cy - 11, 22, 22);
      if (blink) disc([cx, cy], 8, '#f38ba8');
      if (age < 2.4) return;
      const top = cy > H * S / 2 ? H * S * 0.28 : H * S * 0.68; // keep the text off the crash spot
      const text = (str, y, size, color) => {
        g.font = `${size}px "Press Start 2P",monospace`; g.fillStyle = color; g.fillText(str, W * S / 2, y);
      };
      g.textAlign = 'center';
      text('GAME OVER', top + 3, 28, '#11111b');
      text('GAME OVER', top, 28, '#f38ba8');
      text(`SCORE ${String(score).padStart(4, '0')}`, top + 34, 12, '#f9e2af');
      if (blink) text('TAP OR PRESS R', top + 60, 10, '#cdd6f4');
    }
    const loop = () => { paint(); raf = requestAnimationFrame(loop); };
    function draw() {
      info.textContent = dead ? `game over · score ${score} · tap board or press r to retry` : `score ${score} · best ${best} · swipe or arrows`;
    }
    function reset() { body = [[5, 8], [4, 8], [3, 8]]; dir = [1, 0]; queue = []; score = 0; dead = false; prev = body.slice(); place(); draw(); }
    function step() {
      if (dead) return;
      dir = queue.shift() || dir;
      const before = body.slice();
      const x = (body[0][0] + dir[0] + W) % W, y = (body[0][1] + dir[1] + H) % H; // walls loop
      const eat = x === food[0] && y === food[1];
      if (!eat) var tail = body.pop();
      if (hit(x, y)) { if (tail) body.push(tail); dead = true; prev = body.slice(); crash = [x, y]; explode(); return draw(); }
      body.unshift([x, y]);
      prev = before; at0 = performance.now();
      if (eat) {
        best = Math.max(best, ++score);
        try { localStorage.setItem('snake', best); } catch (e) {}
        place();
      }
      draw();
    }
    const play = () => { clearInterval(id); id = setInterval(step, SPEED); };
    const turn = d => { // remembers two quick turns instead of dropping the first
      const last = queue[queue.length - 1] || dir;
      if (queue.length < 2 && Math.abs(d[0]) !== Math.abs(last[0])) queue.push(d);
    };
    function end() {
      clearInterval(id); cancelAnimationFrame(raf); box.remove(); term.classList.remove('playing');
      print(`snake exited. score ${score}`, 'out'); input.focus({ preventScroll: true });
    }
    box.addEventListener('keydown', e => {
      const k = e.key.toLowerCase();
      if (k === 'q' || k === 'escape') { e.preventDefault(); end(); }
      else if (k === 'r' && dead) reset();
      else if (keys[k]) { e.preventDefault(); turn(keys[k]); }
    });
    let sx = null, sy;
    cv.addEventListener('pointerdown', e => { sx = e.clientX; sy = e.clientY; cv.focus(); if (dead) reset(); });
    cv.addEventListener('pointermove', e => { // turn mid-swipe, don't wait for the finger to lift
      if (sx === null) return;
      const dx = e.clientX - sx, dy = e.clientY - sy;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 14) return;
      turn(Math.abs(dx) > Math.abs(dy) ? [Math.sign(dx), 0] : [0, Math.sign(dy)]);
      sx = e.clientX; sy = e.clientY;
    });
    ['pointerup', 'pointercancel'].forEach(t => cv.addEventListener(t, () => (sx = null)));
    cv.addEventListener('focus', play);
    cv.addEventListener('blur', () => clearInterval(id)); // pause when you click away
    quit.addEventListener('click', end);
    reset(); loop(); cv.focus({ preventScroll: true });
  }

  input.addEventListener('keydown', e => {
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      at = Math.max(0, Math.min(past.length, at + (e.key === 'ArrowUp' ? -1 : 1)));
      input.value = past[at] || '';
    } else if (e.key === 'Tab' && input.value && !e.shiftKey) {
      const m = Object.keys(commands).filter(c => c.startsWith(input.value));
      if (m.length === 1 && m[0] !== input.value) { e.preventDefault(); input.value = m[0]; }
    } else if (e.ctrlKey && e.key === 'l') { e.preventDefault(); commands.clear(); }
  });

  function print(text, cls) {
    const p = document.createElement('p');
    p.className = 'ln ' + cls;
    if (cls === 'cmd') p.innerHTML = '<span class="ps">$</span> ';
    p.append(document.createTextNode(text));
    out.append(p);
    out.scrollTop = out.scrollHeight;
    return p;
  }

  form.addEventListener('submit', e => {
    e.preventDefault();
    const raw = input.value.trim();
    input.value = '';
    if (!raw) return;
    print(raw, 'cmd');
    at = past.push(raw);
    const name = raw.split(/\s+/)[0].toLowerCase();
    const fn = Object.hasOwn(commands, name) && commands[name];
    if (!fn) return print(`bash: ${name}: command not found (try 'help')`, 'out err');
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
