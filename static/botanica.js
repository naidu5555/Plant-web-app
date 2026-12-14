/* Plant Care "Botanica" theme: procedural animated plant art (2D canvas), fireflies, light rays, dock magnify, glow-follow.
   Purely cosmetic. Optional: put your own AI-generated clip at static/video/bg_loop.mp4 and it plays behind everything. */
(function () {
  var NAT = window.PC_THEME === 'natural';
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var body = document.body; body.classList.add('bt');
  var path = location.pathname; body.classList.add(path === '/' ? 'bt-home' : path.indexOf('/diagnose') === 0 ? 'bt-diag' : 'bt-page');

  var wrap = document.createElement('div'); wrap.className = 'bt-bg'; wrap.setAttribute('aria-hidden', 'true');
  wrap.innerHTML = '<div class="bt-rays"></div><canvas id="bt-far"></canvas><canvas id="bt-near"></canvas>';
  body.insertBefore(wrap, body.firstChild);

  /* optional user-supplied AI video (silently ignored when the file is not there) */
  try { fetch('/static/video/bg_loop.mp4', { method: 'HEAD' }).then(function (r) {
    if (!r.ok) return; var v = document.createElement('video'); v.className = 'bt-video'; v.src = '/static/video/bg_loop.mp4';
    v.muted = true; v.loop = true; v.autoplay = true; v.playsInline = true; wrap.insertBefore(v, wrap.firstChild); v.play().catch(function () {}); body.classList.add('bt-has-video'); }).catch(function () {}); } catch (e) {}

  var far = document.getElementById('bt-far'), near = document.getElementById('bt-near');
  var fx = far.getContext('2d'), nx = near.getContext('2d'), W = 0, H = 0, DPR = Math.min(window.devicePixelRatio || 1, 2);
  var seed = 7; function rnd() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }
  var mouse = { x: .5, y: .5 };

  /* ---- generative plants: recursive branches with leaves, grown over time, swaying with wind ---- */
  function Plant(x, y, ang, len, hue, depth, delay) { this.x = x; this.y = y; this.ang = ang; this.len = len; this.hue = hue; this.depth = depth; this.delay = delay; this.build(); }
  Plant.prototype.build = function () {
    var segs = [], leaves = [];
    (function grow(x, y, a, l, d, t0, w) {
      if (d === 0 || l < 7) return;
      var bend = (rnd() - .5) * .5, n = 6, pts = [[x, y]], cx = x, cy = y, ca = a;
      for (var i = 0; i < n; i++) { ca += bend / n + (rnd() - .5) * .08; cx += Math.cos(ca) * l / n; cy += Math.sin(ca) * l / n; pts.push([cx, cy]); }
      segs.push({ pts: pts, w: w, t0: t0, d: d });
      var life = t0 + .12;
      var k = d > 2 ? 3 : 4;
      for (var j = 1; j <= k; j++) { var p = pts[Math.min(n, j + 1)]; var side = j % 2 ? 1 : -1;
        leaves.push({ x: p[0], y: p[1], a: ca + side * (.9 + rnd() * .5), s: 9 + rnd() * 14 + d * 2, t0: t0 + .06 * j, ph: rnd() * 6.28 }); }
      grow(cx, cy, ca - .45 - rnd() * .3, l * .74, d - 1, life, w * .7); grow(cx, cy, ca + .45 + rnd() * .3, l * .72, d - 1, life + .03, w * .7);
      if (d > 2) grow(pts[3][0], pts[3][1], a + (rnd() > .5 ? 1 : -1) * (.7 + rnd() * .4), l * .5, d - 2, t0 + .1, w * .6);
    })(this.x, this.y, this.ang, this.len, this.depth, 0, 3 + this.depth * .8);
    this.segs = segs; this.leaves = leaves;
  };
  var plants = [];
  function layout() {
    W = innerWidth; H = innerHeight; [far, near].forEach(function (c) { c.width = W * DPR; c.height = H * DPR; });
    fx.setTransform(DPR, 0, 0, DPR, 0, 0); nx.setTransform(DPR, 0, 0, DPR, 0, 0);
    seed = 11; plants = []; var s = Math.min(1.25, Math.max(.55, Math.min(W, H) / 800)), M = W < 700;
    /* near layer (sharp, bright), far layer (blurred, dim) */
    var spec = [[.02, 1.02, -1.25, 190, 150, 1, 5, 0], [.1, 1.03, -1.5, 150, 175, 1, 5, .3], [.98, 1.02, -1.9, 200, 280, 1, 5, .15], [.9, 1.03, -1.65, 150, 195, 1, 5, .45],
      [-.01, .45, -.25, 110, 150, 1, 4, .6], [1.01, .3, 3.35, 120, 255, 1, 4, .75], [.5, 1.04, -1.57, 130, 120, 0, 5, .2], [.3, 1.03, -1.7, 110, 180, 0, 4, .5], [.72, 1.03, -1.45, 120, 270, 0, 4, .35]];
    spec.forEach(function (p) { if (M && p[0] > .15 && p[0] < .85) return; plants.push(Object.assign(new Plant(p[0] * W, p[1] * H, p[2], p[3] * s, NAT ? [95, 110, 125, 85, 140, 100, 118, 92, 130][plants.length % 9] : p[4], p[6], p[7]), { layer: p[5] })); });
  }
  /* fireflies / pollen */
  var flies = []; for (var i = 0; i < 46; i++) flies.push({ x: Math.random(), y: Math.random(), r: .6 + Math.random() * 2.2, sp: .02 + Math.random() * .06, ph: Math.random() * 6.28, h: window.PC_THEME === 'natural' ? [48, 55, 60, 90, 45][i % 5] : [140, 160, 190, 280, 45][i % 5] });

  function leaf(c, x, y, a, s, hue, g, glow) {
    c.save(); c.translate(x, y); c.rotate(a); c.scale(g, g);
    var gr = c.createLinearGradient(0, 0, s, 0); if (NAT) { gr.addColorStop(0, 'hsla(' + hue + ',48%,24%,.96)'); gr.addColorStop(1, 'hsla(' + (hue - 12) + ',55%,48%,.96)'); glow = glow * .25; } else { gr.addColorStop(0, 'hsla(' + hue + ',75%,38%,.95)'); gr.addColorStop(1, 'hsla(' + (hue + 35) + ',90%,66%,.95)'); }
    c.fillStyle = gr; c.shadowColor = NAT ? 'rgba(10,30,10,.5)' : 'hsla(' + (hue + 20) + ',100%,65%,.85)'; c.shadowBlur = glow;
    c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(s * .25, -s * .5, s * .8, -s * .45, s, 0); c.bezierCurveTo(s * .8, s * .45, s * .25, s * .5, 0, 0); c.fill();
    c.shadowBlur = 0; c.strokeStyle = 'rgba(255,255,255,.28)'; c.lineWidth = .8; c.beginPath(); c.moveTo(0, 0); c.lineTo(s * .92, 0); c.stroke(); c.restore();
  }
  function ease(t) { t = Math.max(0, Math.min(1, t)); return 1 - Math.pow(1 - t, 3); }

  function draw(t) {
    fx.clearRect(0, 0, W, H); nx.clearRect(0, 0, W, H);
    var mx = (mouse.x - .5) * 18, my = (mouse.y - .5) * 10;
    plants.forEach(function (p) {
      var c = p.layer ? nx : fx, glow = p.layer ? 14 : 4, grow = ease((t - p.delay) / 3.4), sway = Math.sin(t * .6 + p.x * .01) * .035 + mx * .0016;
      c.save(); c.translate(mx * (p.layer ? 1 : .4), my * (p.layer ? 1 : .4));
      c.lineCap = 'round';
      p.segs.forEach(function (s) {
        var g = ease((grow * 1.9) - s.t0 * 1.5); if (g <= 0) return; var n = Math.max(1, Math.floor(g * (s.pts.length - 1)));
        c.strokeStyle = NAT ? 'hsla(' + (30 + s.d * 5) + ',35%,' + (22 + s.d * 4) + '%,.95)' : 'hsla(' + (p.hue - 10 + s.d * 6) + ',65%,' + (34 + s.d * 5) + '%,.95)'; c.lineWidth = s.w; c.shadowColor = NAT ? 'rgba(0,0,0,0)' : 'hsla(' + (p.hue + 20) + ',100%,60%,.6)'; c.shadowBlur = NAT ? 0 : glow * .6;
        c.beginPath(); for (var i = 0; i <= n; i++) { var q = s.pts[i], k = (Math.abs(q[1] - p.y) / 260); var ox = Math.sin(t * .9 + i * .5 + p.x) * k * 6 + sway * (q[1] - p.y) * -.6 * 0 + Math.sin(t * .6 + p.x * .01) * k * 14;
          i ? c.lineTo(q[0] + ox, q[1]) : c.moveTo(q[0] + ox, q[1]); } c.stroke();
      });
      c.shadowBlur = 0;
      p.leaves.forEach(function (l) { var g = ease((grow * 1.9) - l.t0 * 1.5); if (g <= 0) return; var k = Math.abs(l.y - p.y) / 260, ox = Math.sin(t * .6 + p.x * .01) * k * 14 + Math.sin(t * .9 + l.ph) * k * 3;
        leaf(c, l.x + ox, l.y, l.a + Math.sin(t * 1.1 + l.ph) * .12, l.s, p.hue + (l.ph * 6 | 0) % 30, g, glow); });
      c.restore();
    });
    flies.forEach(function (f) { var x = ((f.x + Math.sin(t * f.sp + f.ph) * .05) * W + mx * 2), y = ((f.y - (t * f.sp * .08) % 1 + 1) % 1) * H, a = .35 + .65 * Math.abs(Math.sin(t * .8 + f.ph));
      var r = f.r * 5; var gr = nx.createRadialGradient(x, y, 0, x, y, r * 3); gr.addColorStop(0, 'hsla(' + f.h + ',100%,80%,' + a + ')'); gr.addColorStop(1, 'hsla(' + f.h + ',100%,60%,0)');
      nx.fillStyle = gr; nx.beginPath(); nx.arc(x, y, r * 3, 0, 6.3); nx.fill(); });
  }
  layout(); var rt; addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(layout, 150); });
  addEventListener('pointermove', function (e) { mouse.x = e.clientX / innerWidth; mouse.y = e.clientY / innerHeight;
    var g = e.target.closest && e.target.closest('.glass'); if (g) { var r = g.getBoundingClientRect(); g.style.setProperty('--mx', (e.clientX - r.left) + 'px'); g.style.setProperty('--my', (e.clientY - r.top) + 'px'); } });
  window.BT = { frame: function (t) { draw(t); } };
  var t0 = performance.now();
  if (reduce || window.BT_NOLOOP) draw(9); else (function loop(n) { draw((n - t0) / 1000); requestAnimationFrame(loop); })(t0);

  /* ---- 3D tilt on cards (re-uses CSS vars) ---- */
  var sel = '.hero,.quick a,.plant,.item,.rem,.tip,.topic,.card-result';
  document.addEventListener('pointermove', function (e) { if (e.pointerType === 'touch') return; var el = e.target.closest && e.target.closest(sel);
    document.querySelectorAll('.tilt').forEach(function (o) { if (o !== el) { o.classList.remove('tilt'); o.style.setProperty('--rx', '0deg'); o.style.setProperty('--ry', '0deg'); o.style.setProperty('--lift', '0px'); } });
    if (!el) return; var r = el.getBoundingClientRect(), px = (e.clientX - r.left) / r.width - .5, py = (e.clientY - r.top) / r.height - .5, big = r.width > 500 ? .45 : 1;
    el.classList.add('tilt'); el.style.setProperty('--ry', (px * 12 * big).toFixed(2) + 'deg'); el.style.setProperty('--rx', (-py * 12 * big).toFixed(2) + 'deg'); el.style.setProperty('--lift', '-4px'); });

  /* ---- dock magnify ---- */
  var dock = document.querySelector('.nav');
  if (dock) { var items = [].slice.call(dock.querySelectorAll('a'));
    dock.addEventListener('pointermove', function (e) { items.forEach(function (a) { var r = a.getBoundingClientRect(), d = Math.abs(e.clientX - (r.left + r.width / 2)); a.style.setProperty('--dl', Math.max(0, 1 - d / 110).toFixed(2)); }); });
    dock.addEventListener('pointerleave', function () { items.forEach(function (a) { a.style.setProperty('--dl', 0); }); }); }

  /* ---- hero chips (home only) ---- */
  var hero = document.querySelector('.hero');
  if (hero && path === '/') { var ch = document.createElement('div'); ch.className = 'bt-chips';
    ch.innerHTML = '<span>&#9889; Results in milliseconds</span><span>&#128274; Photos never leave this PC</span><span>&#127807; 94 plant conditions</span><span>&#128246; Works offline</span>';
    hero.insertAdjacentElement('afterend', ch); }
})();
