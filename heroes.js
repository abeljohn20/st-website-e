// Hero options: five design elements for the white hero, switched from a bar at the bottom of the screen
// (or keys 1-5, or ?hero=3 in the address). Each option is a function that draws into .hero-bg and returns
// a function that takes it away again. Styles are in heroes.css.
(function () {
  var hero = document.querySelector('.hero'), bg = hero && hero.querySelector('.hero-bg'), frame = hero && hero.querySelector('.frame');
  if (!bg || !frame) return;
  var NS = 'http://www.w3.org/2000/svg';
  var still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var NAMES = ['Track lanes', 'Dots that assemble', 'Arches', 'Logo curve', 'Pace line'];
  var W = 0, H = 0, fl = 0, fr = 0, wide = false;

  function el(name, attrs, parent) {
    var e = document.createElementNS(NS, name);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  function svg(cls) { return el('svg', { 'class': 'ho-svg ' + (cls || ''), width: W, height: H, viewBox: '0 0 ' + W + ' ' + H }, bg); }
  function ease(v) { v = v < 0 ? 0 : v > 1 ? 1 : v; return v * v * (3 - 2 * v); }
  function measure() {
    var b = bg.getBoundingClientRect(), f = frame.getBoundingClientRect();
    W = Math.round(b.width); H = Math.round(b.height);
    fl = Math.round(f.left - b.left); fr = Math.round(f.right - b.left);
    wide = window.innerWidth >= 1280;                           // the frame lines are only drawn from this width up
  }

  /* 1. Track lanes: hairlines that bend over the headline like the curve of a running track and come down as
     straight lanes. On wide screens the innermost lane IS the page's frame line: it carries on down the page. */
  function lanes() {
    var s = svg(), n = W < 700 ? 4 : 6, g = W < 700 ? 9 : W < 1280 ? 14 : 22;
    var cx = (fl + fr) / 2, half = wide ? (fr - fl) / 2 - 0.5 : W / 2 - (n - 1) * g - 6;
    var bend = Math.min(H - 40, wide ? 340 : 280), top = wide ? 26 : 16, d2 = '';
    for (var k = 0; k < n; k++) {
      var rx = half + k * g, ry = bend - top + k * 5;
      var d = 'M' + (cx - rx) + ' ' + H + 'L' + (cx - rx) + ' ' + bend + 'A' + rx + ' ' + ry + ' 0 0 1 ' + (cx + rx) + ' ' + bend + 'L' + (cx + rx) + ' ' + H;
      el('path', { d: d, pathLength: 1, 'class': 'ho-draw', style: '--k:' + k + ';opacity:' + (1 - k * 0.13) }, s);
      if (k === 2) d2 = d;
    }
    if (!still) el('path', { d: d2, pathLength: 1, 'class': 'ho-run' }, s);      // one runner, a short dark dash going round lane three
    hero.style.setProperty('--bend', bend + 'px');
    return function () { hero.style.removeProperty('--bend'); };
  }

  /* 2. Dots that assemble: the runner on the track, made of loose dots. The runner is the photo's runner (version A's
     hero photo, as the tone map in stadium-map.js: dots land where he is dark), not a drawing; the lane lines of the
     track are laid out as rows of dots. The stadium's columns and arches are not shown (removed at the user's request);
     the stadium picture is still used to size and place the runner as he stands in the photo. As you scroll, every dot
     leaves the picture and takes its place in a plain even grid, and the rest of the grid's dots grow in around them. */
  var maps = null;
  function loadMaps(done) {
    if (maps) return done();
    var a = new Image(), b = new Image(), left = 2;
    function ok() { if (!--left) { maps = { stadium: a, runner: b }; done(); } }
    a.onload = b.onload = ok;
    a.src = window.STADIUM_MAP; b.src = window.STADIUM_RUNNER.src;
  }
  function dots() {
    var cv = document.createElement('canvas');
    cv.className = 'ho-canvas ho-fade';
    bg.appendChild(cv);
    var dpr = Math.min(window.devicePixelRatio || 1, 2), g = cv.getContext('2d');
    cv.width = W * dpr; cv.height = H * dpr; cv.style.width = W + 'px'; cv.style.height = H + 'px';
    var GAP = W < 700 ? 7 : 8;        // the grid the dots end up in
    var Q = 2;                        // the picture is read every Q pixels
    var BEHIND = 0.6;                 // dots behind the text are drawn at this share of the others' opacity
    var TRACK = 0.70;                 // the track starts this far down the picture (the foot of the columns)
    var LANES = [14, 34, 60, 92, 130, 174, 224];      // the lane lines: how far below the foot of the columns each one is at the middle of the screen (they spread out as they come nearer)
    var FINISH = 0.30;                // where the finish line crosses the far lane, as a share of half the picture's width to the right of the middle
    var START = 0.36;                 // the same for the first start mark, to the left
    var GRAIN = 520;                  // square pixels of track to one dot of surface scatter
    var LANE_STEP = 4.5;              // gap between the dots of a lane line
    var TRACK_ROAM = 0.2;             // lane dots wander this share of the others' distance, so the lines stay lines
    var ROAM = 9;                     // how far a dot wanders from its place in the picture, CSS pixels
    var RUNNER_SIZE = 1.3;            // the runner's size against the photo's own scale (1 = as he stands in the photo); his feet stay where they are
    var RUNNER_AREA = 4.5;             // square pixels of the runner's darkest tone to one dot: many small dots, so his outline and limbs are sharp
    var RUNNER_TONE = 1.5;            // how strongly his lighter parts get fewer dots: this is what shows the modelling of the body, not just a silhouette
    var RUNNER_ROAM = 0.06;           // his dots wander this share of the others' distance, so the detail holds
    var RUNNER_DOT = 0.78;            // the size of his dots against the others'
    var RUNNER_INK = 2.3;             // and their opacity against the others'
    var FEET = 0.88, CROWN = 0.28, CROWN_PAD = 36, FOCUS = 0.279, ASP = 640 / 360;      // how the picture sits in the hero: as stadium.js (version C), but laid lower on the product window so more of the track shows above it
    var raf = 0, alive = true, list = [], words = [];
    // 0 on the text (each line of the headline and subtext), rising to 1 a little way off. Dots are NOT cleared from behind the text
    // (that erased the runner, who stands there): the ones behind it are only drawn fainter
    function open(x, y) {
      var best = 1e9;
      for (var i = 0; i < words.length; i++) {
        var w = words[i], dx = x < w[0] ? w[0] - x : x > w[2] ? x - w[2] : 0, dy = y < w[1] ? w[1] - y : y > w[3] ? y - w[3] : 0, d = dx * dx + dy * dy;
        if (d < best) best = d;
      }
      return ease(Math.sqrt(best) / 30);
    }

    function build() {
      var br = bg.getBoundingClientRect(), win = hero.querySelector('.dm-win');
      var top = win ? win.getBoundingClientRect().top - br.top : 0.86 * H;       // top edge of the product window: the track is laid on it
      if (top > 0.9 * H || top < 0.3 * H) top = 0.86 * H;
      var dH = Math.min(Math.max(H, W / ASP), (top - CROWN_PAD) / (FEET - CROWN)), dW = dH * ASP;
      var offX = dW <= W ? (W - dW) / 2 : Math.min(0, Math.max(W - dW, W / 2 - FOCUS * dW)), offY = Math.min(0, top - FEET * dH);
      var w = Math.ceil(W / Q), h = Math.ceil(H / Q), c = document.createElement('canvas');
      c.width = w; c.height = h;
      var k = c.getContext('2d', { willReadFrequently: true });
      k.imageSmoothingQuality = 'high';
      function read(draw) { k.fillStyle = '#FFFFFF'; k.fillRect(0, 0, w, h); draw(); return k.getImageData(0, 0, w, h).data; }
      // the runner: the size he is against this stadium, standing on the same line of the track, in the middle of the screen
      var B = window.STADIUM_RUNNER.box, k2 = Math.min(RUNNER_SIZE, 0.92 * W / ((B[2] - B[0]) * dW)), pw = k2 * dW, ph = k2 * dH;      // never wider than the screen
      var runW = (B[2] - B[0]) * pw, S = (B[3] - B[1]) * ph, runTop = Math.min(offY + B[3] * dH, top - 3) - S - 30, runX = (W - runW) / 2;
      var rd = read(function () { k.drawImage(maps.runner, (runX - B[0] * pw) / Q, (runTop - B[1] * ph) / Q, pw / Q, ph / Q); });
      // where the lines of the headline and subtext are
      words = [];
      Array.prototype.forEach.call(hero.querySelectorAll('h1, .hero-sub'), function (elx) {
        var tw = document.createTreeWalker(elx, NodeFilter.SHOW_TEXT), nd, rg = document.createRange();
        while ((nd = tw.nextNode())) {
          rg.selectNodeContents(nd);
          Array.prototype.forEach.call(rg.getClientRects(), function (q) { if (q.width > 1) words.push([q.left - br.left - 14, q.top - br.top - 6, q.right - br.left + 14, q.bottom - br.top + 6]); });
        }
      });
      var side = Math.min(0.09 * dW, 3 * Math.max(0, offX)), end = Math.min(H, offY + dH), from = Math.min(0.72 * H, end - 80);
      // how many dots each spot of the picture is owed
      var wt = new Float32Array(w * h), sum = 0, n, x, y;
      for (y = 0, n = 0; y < h; y++) for (x = 0; x < w; x++, n++) {
        var X = (x + 0.5) * Q, Y = (y + 0.5) * Q;
        var fade = ease(Y / 32) * ease((end - Y) / (end - from));
        if (side > 0) fade *= ease((X - offX) / side) * ease((offX + dW - X) / side);       // a picture narrower than the screen fades out at its sides
        var rn = 1 - rd[n * 4] / 255; rn = rn < 0.3 ? 0 : rn - 0.12;      // nothing from the soft halo around him: his edge is a clean cut
        sum += (wt[n] = Math.pow(Math.min(1, rn / 0.88), RUNNER_TONE) * fade);                    // the runner only: the columns and arches were taken out at the user's request
      }
      // the track. The photo's track is wet ground with pale lines: as loose dots it is only blotches. So the ground is left
      // empty and the lane lines are laid out as rows of dots, bowed the way the photo's are (the far bend is highest in the
      // middle and comes down towards you at the sides). The runner stands on them.
      var cols = Math.ceil(W / GAP), rows = Math.ceil(H / GAP), N = cols * rows, pts = [], acc = 0, i;
      var foot = offY + TRACK * dH, cxm = W / 2, half = dW / 2, K = LANES.length;
      // a place on the track: kf counts lane lines from the far one (0) to the near one, fractions fall between lines
      function depth(kf) { var a = Math.min(K - 2, Math.max(0, Math.floor(kf))); return LANES[a] + (LANES[a + 1] - LANES[a]) * (kf - a); }
      function laneY(kf, x) { var d = depth(kf), uu = (x - cxm) / half; return foot + d + (0.55 * d + 12) * uu * uu; }
      // a line that crosses the lanes, like a finish line: it leans outwards as it comes nearer, as lines on the ground do
      function crossX(u0, kf) { return cxm + u0 * half * (1 + 0.1 * kf); }
      function add(x, y, jit) {
        if (y > H - 6 || x < -4 || x > W + 4) return;
        var lf = ease((H - y) / 150);                                  // thins out towards the bottom of the hero
        if (side > 0) lf *= ease((x - offX) / side) * ease((offX + dW - x) / side);
        var rp = Math.min(w * h - 1, Math.max(0, ((y / Q) | 0) * w + ((x / Q) | 0)));
        if (Math.random() > lf || rd[rp * 4] < 200) return;            // not through the runner
        pts.push({ x: x + (Math.random() - 0.5) * jit, y: y + (Math.random() - 0.5) * jit, tr: true });
      }
      // dots at even gaps along a path given as fn(t) -> [x, y], t from t0 to t1
      function along(fn, t0, t1, gap, jit) {
        var prev = fn(t0), carry = gap, steps = 600;
        for (var q2 = 1; q2 <= steps; q2++) {
          var pt = fn(t0 + (t1 - t0) * q2 / steps), seg = Math.sqrt((pt[0] - prev[0]) * (pt[0] - prev[0]) + (pt[1] - prev[1]) * (pt[1] - prev[1]));
          carry += seg; prev = pt;
          while (carry >= gap) { carry -= gap; add(pt[0], pt[1], jit); }
        }
      }
      // 1 the lane lines; the far and near edges of the track are double
      for (var L = 0; L < K; L++) {
        (function (L) {
          along(function (t) { return [t, laneY(L, t)]; }, -4, W + 4, LANE_STEP, 0.8);
          if (L === 0) along(function (t) { return [t, laneY(0, t) - 4]; }, -4, W + 4, LANE_STEP, 0.8);
          if (L === K - 1) along(function (t) { return [t, laneY(L, t) + 6]; }, -4, W + 4, LANE_STEP, 0.8);
        })(L);
      }
      // 2 the finish line, ahead of the runner: three rows of dots across every lane
      [FINISH, FINISH + 0.006, FINISH + 0.012].forEach(function (u0) {
        along(function (t) { return [crossX(u0, t), laneY(t, crossX(u0, t))]; }, 0, K - 1, 3.2, 0.5);
      });
      // (lane numbers in dot-matrix figures were tried here: at this size they were unreadable smudges, so they are left out)
      // 3 staggered start marks behind the runner: a short bar across each lane, each one further round the bend
      for (L = 0; L < K - 1; L++) {
        (function (L) {
          var u0 = -(START + L * 0.045);
          along(function (t) { return [crossX(u0, t), laneY(t, crossX(u0, t))]; }, L + 0.08, L + 0.92, 3.2, 0.5);
        })(L);
      }
      // 4 the surface: a light scatter of dots between the lines, denser close to each line, so the lanes read as ground
      var grains = Math.round(W * (depth(K - 1) - depth(0)) / GRAIN);
      for (var gq = 0; gq < grains; gq++) {
        var gx2 = Math.random() * W, gk = Math.random() * (K - 1), near = Math.abs(gk - Math.round(gk));
        if (Math.random() < near * 1.6) continue;
        add(gx2, laneY(gk, gx2), 0);
      }
      // deal the rest of the dots out over the picture: in all, one for every place in the final grid
      var per = RUNNER_AREA / (Q * Q);                             // one dot for every RUNNER_AREA square pixels of solid runner
      for (n = 0; n < wt.length && pts.length < N; n++) {
        acc += wt[n];
        while (acc >= per && pts.length < N) { acc -= per; pts.push({ x: ((n % w) + Math.random()) * Q, y: (((n / w) | 0) + Math.random()) * Q, tr: false, run: true }); }
      }
      // give each dot of the picture a place in the final grid: the place it is standing on, or the nearest free one
      var taken = new Uint8Array(cols * rows);
      function place(px, py) {
        var c0 = Math.min(cols - 1, Math.max(0, (px / GAP) | 0)), r0 = Math.min(rows - 1, Math.max(0, (py / GAP) | 0));
        for (var d = 0; d < Math.max(cols, rows); d++) {
          for (var rr = r0 - d; rr <= r0 + d; rr++) {
            if (rr < 0 || rr >= rows) continue;
            var edge = rr === r0 - d || rr === r0 + d;
            for (var cc = c0 - d; cc <= c0 + d; cc += edge ? 1 : Math.max(1, 2 * d)) {
              if (cc < 0 || cc >= cols || taken[rr * cols + cc]) continue;
              taken[rr * cols + cc] = 1;
              return rr * cols + cc;
            }
          }
        }
        return -1;
      }
      list = [];
      for (i = 0; i < pts.length; i++) {
        var at = place(pts[i].x, pts[i].y);
        if (at < 0) break;
        list.push({ sx: pts[i].x, sy: pts[i].y, gx: ((at % cols) + 0.5) * GAP, gy: (((at / cols) | 0) + 0.5) * GAP, lag: Math.random(), roam: pts[i].tr ? TRACK_ROAM : pts[i].run ? RUNNER_ROAM : 1, run: !!pts[i].run, spare: false, ph: Math.random() * 6.28, f1: 0.35 + Math.random() * 0.5, f2: 0.25 + Math.random() * 0.45 });
      }
      // every other place in the grid gets a dot that is not part of the picture: it is not there at rest, and grows in
      // where it stands as the picture comes apart
      for (i = 0; i < taken.length; i++) {
        if (taken[i]) continue;
        var sx0 = ((i % cols) + 0.5) * GAP, sy0 = (((i / cols) | 0) + 0.5) * GAP;
        list.push({ sx: sx0, sy: sy0, gx: sx0, gy: sy0, lag: Math.random(), roam: 0, spare: true, ph: 0, f1: 0, f2: 0 });
      }
    }
    function draw(now) {
      raf = 0;
      if (!alive) return;
      var p = Math.min(1, window.scrollY / (H * 0.55)), t = still ? 0 : now / 1000;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, W, H);
      var back = new Path2D(), front = new Path2D(), rback = new Path2D(), rfront = new Path2D();      // dots behind the text, and the rest; the runner's own dots apart
      for (var i = 0; i < list.length; i++) {
        var o = list[i], q = ease(p * 1.5 - o.lag * 0.5), x = o.sx + (o.gx - o.sx) * q, y = o.sy + (o.gy - o.sy) * q;
        if (y < -2 || y > H + 2) continue;
        var rad = (1.15 - 0.3 * q) * (1 - q * (1 - ease((H - y) / 160 + 0.15))) * (o.spare ? q : 1);      // as a grid: gone by the bottom
        if (q < 1 && !still) {                                      // each dot wanders freely around its place in the picture, on its own slow path
          var am = (1 - q) * ROAM * o.roam;
          x += am * (0.62 * Math.sin(t * o.f1 + o.ph) + 0.38 * Math.sin(t * o.f2 + o.ph * 2.3 + o.sy * 0.012));
          y += am * (0.62 * Math.cos(t * o.f2 + o.ph * 1.7) + 0.38 * Math.sin(t * o.f1 * 0.7 + o.ph * 3.1 + o.sx * 0.012));
        }
        if (rad < 0.2) continue;
        var hid = open(x, y) < 0.35, pth = o.run ? (hid ? rback : rfront) : (hid ? back : front);
        if (o.run) rad *= RUNNER_DOT + (1 - RUNNER_DOT) * q;
        pth.moveTo(x + rad, y); pth.arc(x, y, rad, 0, 6.2832);
      }
      var al = 0.26 - 0.06 * ease(p);                             // a light grey picture, fainter still as a grid
      g.fillStyle = '#141414';
      g.globalAlpha = al; g.fill(front);
      g.globalAlpha = al * BEHIND; g.fill(back);
      var ral = al * (RUNNER_INK + (1 - RUNNER_INK) * ease(p * 1.4));      // his dots are stronger as a figure, the same as the rest once in the grid
      g.globalAlpha = ral; g.fill(rfront);
      g.globalAlpha = ral * BEHIND; g.fill(rback);
      if (!still && p < 1 && window.scrollY < H) raf = requestAnimationFrame(draw);
    }
    function kick() { if (!raf) raf = requestAnimationFrame(draw); }
    loadMaps(function () {
      if (!alive) return;
      build();
      window.addEventListener('scroll', kick, { passive: true });
      kick();
    });
    return function () { alive = false; cancelAnimationFrame(raf); window.removeEventListener('scroll', kick); };
  }

  /* 3. Arches: the colonnade, as line. One large arch holds the headline and comes down as the frame of the product
     window; smaller arches stand either side of it and fade away. */
  function arches() {
    var s = svg(), defs = el('defs', {}, s), gr = el('linearGradient', { id: 'ho-arch-g', x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
    el('stop', { offset: 0, 'stop-color': '#F4F3F0' }, gr); el('stop', { offset: 0.7, 'stop-color': '#FFFFFF', 'stop-opacity': 0 }, gr);
    var x0 = wide ? fl + 0.5 : 8.5, x1 = wide ? fr - 0.5 : W - 8.5, spring = Math.min(H - 40, wide ? 330 : 250), apex = wide ? 24 : 14;
    function arch(a, b, sp, top) { var rx = (b - a) / 2; return 'M' + a + ' ' + H + 'L' + a + ' ' + sp + 'A' + rx + ' ' + (sp - top) + ' 0 0 1 ' + b + ' ' + sp + 'L' + b + ' ' + H; }
    el('path', { d: arch(x0, x1, spring, apex) + 'Z', 'class': 'ho-arch-fill ho-fade' }, s);
    el('path', { d: arch(x0, x1, spring, apex), pathLength: 1, 'class': 'ho-draw' }, s);
    el('path', { d: arch(x0 + 14, x1 - 14, spring, apex + 14), pathLength: 1, 'class': 'ho-draw ho-arch-in', style: '--k:1' }, s);
    var aw = 132, sp2 = Math.min(spring, 260);
    for (var i = 1; i <= 4 && x0 - i * aw > -aw; i++) {
      var op = Math.max(0, 1 - (i - 1) * 0.27);
      el('path', { d: arch(x0 - i * aw, x0 - (i - 1) * aw, sp2, sp2 - aw / 2), pathLength: 1, 'class': 'ho-draw', style: '--k:' + (i + 1) + ';opacity:' + op }, s);
      el('path', { d: arch(x1 + (i - 1) * aw, x1 + i * aw, sp2, sp2 - aw / 2), pathLength: 1, 'class': 'ho-draw', style: '--k:' + (i + 1) + ';opacity:' + op }, s);
    }
    hero.style.setProperty('--bend', spring + 'px');
    return function () { hero.style.removeProperty('--bend'); };
  }

  /* 4. Logo curve: the Stamina mark, very large and in outline, behind the hero. It drifts a little as you scroll. */
  function logo() {
    var src = document.querySelector('.brand svg'), s = svg('ho-logo');
    var w = Math.min(W * 0.86, 1180), sc = w / 21.781, top = wide ? 34 : 24;
    var grp = el('g', {}, s), inner = el('g', { transform: 'translate(' + (W / 2 - w / 2) + ' ' + top + ') scale(' + sc + ')' }, grp);
    Array.prototype.forEach.call(src.querySelectorAll('path'), function (p, i) {
      el('path', { d: p.getAttribute('d'), pathLength: 1, 'class': 'ho-draw', style: '--k:' + i * 3 }, inner);
    });
    function drift() { grp.setAttribute('transform', 'translate(0 ' + (-window.scrollY * 0.08).toFixed(1) + ')'); }
    if (!still) window.addEventListener('scroll', drift, { passive: true });
    return function () { window.removeEventListener('scroll', drift); };
  }

  /* 5. Pace line: one line runs down the page like a runner's path. It comes in over the headline, goes down one side
     of the page, and crosses to the other side at the top of each section. It is drawn as you scroll, with a dot at
     its head. It stops before the last sections. */
  function pace() {
    var s = el('svg', { 'class': 'ho-pace' }, document.body), path = el('path', {}, s), head = el('circle', { r: 3.5 }, s);
    var secs = Array.prototype.slice.call(document.querySelectorAll('main > section')), tops = [], sy = window.scrollY;
    for (var i = 0; i < secs.length; i++) {
      var stop = secs[i].classList.contains('cta') || secs[i].classList.contains('stick');
      tops.push(Math.round(secs[i].getBoundingClientRect().top + sy) + 0.5);
      if (stop) break;
    }
    var f = frame.getBoundingClientRect(), xl = wide ? Math.round(f.left) - 28.5 : 9.5, xr = wide ? Math.round(f.right) + 28.5 : window.innerWidth - 9.5, r = wide ? 36 : 18;
    var y0 = tops[0] + (wide ? 34 : 20), d = 'M-10 ' + y0 + 'L' + (xr - r) + ' ' + y0 + 'Q' + xr + ' ' + y0 + ' ' + xr + ' ' + (y0 + r), right = true;
    for (var j = 1; j < tops.length; j++) {
      var y = tops[j], x = right ? xr : xl, nx = right ? xl : xr, dir = right ? -1 : 1;
      if (j === tops.length - 1) { d += 'L' + x + ' ' + y; break; }                      // ends where the last sections begin
      d += 'L' + x + ' ' + (y - r) + 'Q' + x + ' ' + y + ' ' + (x + dir * r) + ' ' + y + 'L' + (nx - dir * r) + ' ' + y + 'Q' + nx + ' ' + y + ' ' + nx + ' ' + (y + r);
      right = !right;
    }
    path.setAttribute('d', d);
    s.style.height = (tops[tops.length - 1] + 4) + 'px';
    var total = path.getTotalLength(), STEP = 12, ys = [];
    for (var l = 0; l <= total; l += STEP) ys.push(path.getPointAtLength(l).y);
    path.style.strokeDasharray = total + ' ' + total;
    var cur = 0, raf = 0, alive = true;
    function want() {                                             // how much of the line is above 62% of the way down the screen
      var lim = window.scrollY + window.innerHeight * 0.62, a = 0, b = ys.length - 1;
      while (a < b) { var m = (a + b + 1) >> 1; if (ys[m] <= lim) a = m; else b = m - 1; }
      return Math.min(total, a * STEP);
    }
    function tick() {
      raf = 0;
      if (!alive) return;
      var w = want();
      cur = still ? w : cur + (w - cur) * 0.12;
      if (Math.abs(w - cur) < 0.6) cur = w;
      path.style.strokeDashoffset = total - cur;
      var pt = path.getPointAtLength(cur);
      head.setAttribute('cx', pt.x); head.setAttribute('cy', pt.y);
      if (cur !== w) raf = requestAnimationFrame(tick);
    }
    function kick() { if (!raf) raf = requestAnimationFrame(tick); }
    window.addEventListener('scroll', kick, { passive: true });
    path.style.strokeDashoffset = total;
    kick();
    return function () { alive = false; cancelAnimationFrame(raf); window.removeEventListener('scroll', kick); s.remove(); };
  }

  var OPTIONS = [lanes, dots, arches, logo, pace], cur = 0, undo = null, bar;
  function show(n) {
    if (undo) undo();
    while (bg.firstChild) bg.removeChild(bg.firstChild);
    for (var i = 1; i <= OPTIONS.length; i++) hero.classList.toggle('ho-' + i, i === n);
    cur = n;
    measure();
    undo = OPTIONS[n - 1]();
    Array.prototype.forEach.call(bar.querySelectorAll('button'), function (b) { b.setAttribute('aria-pressed', String(+b.dataset.o === n)); });
    try { localStorage.setItem('hero-option', n); } catch (e) {}
  }

  bar = document.createElement('div');
  bar.className = 'ho-switch';
  bar.setAttribute('role', 'group');
  bar.setAttribute('aria-label', 'Hero options');
  bar.innerHTML = '<span>Hero</span>' + NAMES.map(function (nm, i) { return '<button type="button" data-o="' + (i + 1) + '" aria-label="Option ' + (i + 1) + ': ' + nm + '"><b>' + (i + 1) + '</b><i>' + nm + '</i></button>'; }).join('');
  document.body.appendChild(bar);
  bar.addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) show(+b.dataset.o); });
  document.addEventListener('keydown', function (e) {
    if (e.metaKey || e.ctrlKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    if (e.key >= '1' && e.key <= '5') show(+e.key);
  });
  var rt = 0, lw = window.innerWidth;
  window.addEventListener('resize', function () {
    if (window.innerWidth === lw) return;                         // a phone's address bar hiding is not a resize worth redrawing for
    lw = window.innerWidth;
    clearTimeout(rt); rt = setTimeout(function () { show(cur); }, 150);
  });
  var first = +(new URLSearchParams(location.search).get('hero')) || 0;
  if (!first) { try { first = +localStorage.getItem('hero-option') || 0; } catch (e) {} }
  function start() { show(first >= 1 && first <= 5 ? first : 1); }
  if (document.readyState === 'complete') start(); else window.addEventListener('load', start);
})();
