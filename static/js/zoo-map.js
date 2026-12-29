/* YangBearZoo 首頁地圖：日夜切換、角色走動 */
(function () {
  'use strict';

  var root = document.documentElement;
  var KEY = 'zoo-mode';
  var stage = document.querySelector('.map-stage');
  if (!stage) return;

  var W = +stage.getAttribute('data-w');
  var H = +stage.getAttribute('data-h');
  var reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  /* ---------- 日夜切換 ---------- */
  function currentMode() {
    return root.getAttribute('data-mode') === 'night' ? 'night' : 'day';
  }
  function syncLamps() {
    var pressed = currentMode() === 'night' ? 'true' : 'false';
    var lamps = document.querySelectorAll('.lamp');
    for (var i = 0; i < lamps.length; i++) lamps[i].setAttribute('aria-pressed', pressed);
  }
  function toggleMode() {
    var next = currentMode() === 'night' ? 'day' : 'night';
    root.setAttribute('data-mode', next);
    try { localStorage.setItem(KEY, next); } catch (e) {}
    syncLamps();
  }
  var lamps = document.querySelectorAll('.lamp');
  for (var i = 0; i < lamps.length; i++) lamps[i].addEventListener('click', toggleMode);
  syncLamps();

  /* ---------- 路線工具 ---------- */
  function buildPath(pts, closed) {
    var p = pts.map(function (q) { return [q[0], q[1]]; });
    if (closed) p.push([p[0][0], p[0][1]]);
    var lens = [], total = 0;
    for (var k = 0; k < p.length - 1; k++) {
      var d = Math.hypot(p[k + 1][0] - p[k][0], p[k + 1][1] - p[k][1]);
      lens.push(d);
      total += d;
    }
    return { p: p, lens: lens, total: total };
  }
  function pointAt(path, s) {
    var k = 0;
    while (k < path.lens.length - 1 && s > path.lens[k]) { s -= path.lens[k]; k++; }
    var a = path.p[k], b = path.p[k + 1], L = path.lens[k] || 1;
    var t = Math.max(0, Math.min(1, s / L));
    return { x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t, dx: (b[0] - a[0]) / L, dy: (b[1] - a[1]) / L };
  }
  function nearestS(path, px, py) {
    var best = Infinity, bs = 0, acc = 0;
    for (var k = 0; k < path.lens.length; k++) {
      var a = path.p[k], b = path.p[k + 1], L = path.lens[k] || 1;
      var t = ((px - a[0]) * (b[0] - a[0]) + (py - a[1]) * (b[1] - a[1])) / (L * L);
      t = Math.max(0, Math.min(1, t));
      var qx = a[0] + (b[0] - a[0]) * t, qy = a[1] + (b[1] - a[1]) * t;
      var d = Math.hypot(px - qx, py - qy);
      if (d < best) { best = d; bs = acc + t * L; }
      acc += L;
    }
    return bs;
  }
  /* 原圖頭朝下：往下 0°、往右 -90°、往左 90°、往上 180° */
  function angleFor(dx, dy) {
    var deg = Math.atan2(-dx, dy) * 180 / Math.PI;
    deg = Math.round(deg / 90) * 90;
    if (deg === -180) deg = 180;
    return deg === 0 ? 0 : deg;
  }

  var zones = {};
  try { zones = JSON.parse(document.querySelector('.map-stage').getAttribute('data-zones')) || {}; } catch (e) {}

  /* ---------- 會走動的角色 ---------- */
  function makeMover(el) {
    var cfg = JSON.parse(el.getAttribute('data-move'));
    var ax = +el.getAttribute('data-ax');
    var ay = +el.getAttribute('data-ay');
    var ab = +el.getAttribute('data-ab');
    var w = +el.getAttribute('data-w');
    var h = +el.getAttribute('data-h');
    var sprite = el.querySelector('.sprite');
    var m = { el: el, show: el.getAttribute('data-show'), paused: false, step: function () {}, render: function () {} };
    var restX = +el.getAttribute('data-x') + ax;
    var restY = +el.getAttribute('data-y') + ay;

    sprite.style.transformOrigin = (ax / w * 100) + '% ' + (ay / h * 100) + '%';

    /* 把「有畫的部分的中心」放到 (cx, cy)，並對齊整個地圖像素 */
    var zoneNames = (el.getAttribute('data-hide-in') || '').split(/\s+/).filter(Boolean);
    var art = (el.getAttribute('data-art') || '0,0,0,0').split(',').map(Number);
    var curRot = 0;
    /* 身體有畫的範圍（轉 90 度時長寬對調），和隱藏區重疊夠多就消失（有點粗糙，是故意的） */
    function inZone(x, y) {
      var hw = (art[2] - art[0]) / 2, hh = (art[3] - art[1]) / 2;
      if (curRot === 90 || curRot === -90 || curRot === 270) { var tmp = hw; hw = hh; hh = tmp; }
      var cx = x + ax, cy = y + ay;
      var l = cx - hw, t = cy - hh, r = cx + hw, b = cy + hh;
      for (var i = 0; i < zoneNames.length; i++) {
        var z = zones[zoneNames[i]];
        if (!z) continue;
        var iw = Math.min(r, z.x + z.w) - Math.max(l, z.x);
        var ih = Math.min(b, z.y + z.h) - Math.max(t, z.y);
        if (iw <= 0 || ih <= 0) continue;
        var base = Math.min((r - l) * (b - t), z.w * z.h);
        if ((iw * ih) / base >= (z.cover || 0.5)) return true;
      }
      return false;
    }
    function place(cx, cy, zOverride) {
      var x = Math.round(cx - ax);
      var y = Math.round(cy - ay);
      if (zoneNames.length) el.style.visibility = inZone(x, y) ? 'hidden' : '';
      el.style.left = (x / W * 100).toFixed(4) + '%';
      el.style.top = (y / H * 100).toFixed(4) + '%';
      el.style.zIndex = zOverride != null ? zOverride : (y + ab);
    }

    if (cfg.type === 'loop' || cfg.type === 'pingpong') {
      var path = buildPath(cfg.path, cfg.type === 'loop');
      var s = nearestS(path, restX, restY);
      var dir = cfg.dir === -1 ? -1 : 1;
      var speed = cfg.speed || 12;
      var pause = cfg.pause || 0;
      var wait = 0;
      m.step = function (dt) {
        if (wait > 0) { wait -= dt; return; }
        s += dir * speed * dt;
        if (cfg.type === 'loop') {
          s = ((s % path.total) + path.total) % path.total;
        } else if (s >= path.total) {
          s = path.total; dir = -1; wait = pause;
        } else if (s <= 0) {
          s = 0; dir = 1; wait = pause;
        }
      };
      m.render = function () {
        var q = pointAt(path, s);
        if (cfg.face === 'rotate') curRot = angleFor(q.dx * dir, q.dy * dir);
        place(q.x, q.y);
        if (cfg.face === 'rotate') {
          sprite.style.transform = 'rotate(' + curRot + 'deg)';
        }
      };
    } else if (cfg.type === 'orbit') {
      var t = Math.PI / 2;
      var period = cfg.period || 10;
      var behindEl = cfg.behind ? document.getElementById('actor-' + cfg.behind) : null;
      var behindZ = behindEl ? +behindEl.getAttribute('data-z') : null;
      m.step = function (dt) { t += 2 * Math.PI * dt / period; };
      m.render = function () {
        var cx = cfg.center[0] + cfg.rx * Math.cos(t);
        var cy = cfg.center[1] - (Math.sin(t) < 0 && cfg.ry_down ? cfg.ry_down : cfg.ry) * Math.sin(t);
        var headingX = -cfg.rx * Math.sin(t);
        var y = Math.round(cy - ay);
        var z = y + ab;
        if (behindZ != null) z = Math.sin(t) > 0 ? behindZ - 1 : Math.max(z, behindZ + 1);
        place(cx, cy, z);
        sprite.style.transform = (cfg.mirror && headingX > 0) ? 'scaleX(-1)' : '';
      };
    }

    /* 滑鼠移上去、鍵盤選到時先停下來，比較好點 */
    var hit = el.querySelector('.hit');
    if (hit) {
      var stop = function () { m.paused = true; };
      var go = function () { m.paused = false; };
      hit.addEventListener('pointerenter', stop);
      hit.addEventListener('pointerleave', go);
      hit.addEventListener('focus', stop);
      hit.addEventListener('blur', go);
    }
    return m;
  }

  var movers = [];
  var els = document.querySelectorAll('.actor[data-move]');
  for (var j = 0; j < els.length; j++) {
    try { movers.push(makeMover(els[j])); } catch (e) { /* 設定寫錯時，這個角色就停在原位 */ }
  }
  for (var r = 0; r < movers.length; r++) movers[r].render();

  if (reduce || !movers.length) return;

  var last = performance.now();
  function frame(now) {
    var dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (!document.hidden) {
      var mode = currentMode();
      for (var k = 0; k < movers.length; k++) {
        var mv = movers[k];
        if (mv.paused) continue;
        if (mv.show !== 'both' && mv.show !== mode) continue;
        mv.step(dt);
        mv.render();
      }
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();

/* 從別頁按「回上頁」回來時，讓卡牌回到原位（瀏覽器可能保留點過的卡牌的焦點） */
window.addEventListener('pageshow', function () {
  var a = document.activeElement;
  if (a && a.closest && a.closest('.hand') && a.blur) a.blur();
  if (document.querySelector('.hand a:hover') === null) { /* 滑鼠不在牌上，不需要額外處理 */ }
});
