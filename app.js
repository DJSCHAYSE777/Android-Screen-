/* Media-Hub UI-Logik. Spricht über window.Hub (Java-Bridge) mit Android.
   ES2015, kein ?. / ?? (alte WebView). DOM wird nur bei Änderungen angefasst. */
(function () {
  'use strict';

  // Alte WebView: Animationen dürfen nie die Logik abbrechen
  if (Element.prototype.animate) {
    var _anim = Element.prototype.animate;
    Element.prototype.animate = function (k, o) {
      try { return _anim.call(this, k, o); }
      catch (e) { var self = this; var fake = { cancel: function () {}, onfinish: null }; setTimeout(function () { if (fake.onfinish) fake.onfinish(); }, (o && o.duration) || 0); return fake; }
    };
  }

  // ---------- Bridge (mit Vorschau-Attrappe für den Browser) ----------
  var H = window.Hub || makeMock();
  function call(name) {
    try { var a = Array.prototype.slice.call(arguments, 1); return H[name].apply(H, a); }
    catch (e) { return null; }
  }
  function json(s, fb) { try { return s ? JSON.parse(s) : fb; } catch (e) { return fb; } }

  var $ = function (id) { return document.getElementById(id); };
  var each = function (sel, fn) { Array.prototype.forEach.call(document.querySelectorAll(sel), fn); };
  var DAYS = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
  var MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];

  // Nur schreiben, wenn sich etwas ändert (spart Layout-Arbeit)
  var cache = {};
  function txt(id, v) { if (cache[id] !== v) { cache[id] = v; $(id).textContent = v; } }
  function cls(el, k, v) { var key = 'c:' + (el.id || k); if (cache[key] !== v) { cache[key] = v; el.className = v; } }
  function scaleX(id, f) {
    f = Math.max(0, Math.min(1, f)); var v = 'scaleX(' + f.toFixed(3) + ')';
    if (cache['s:' + id] !== v) { cache['s:' + id] = v; $(id).style.transform = v; }
  }

  // ---------- Dock ----------
  var DOCK = [
    { label: 'Musik', pkgs: ['com.spotify.music'],
      svg: '<svg viewBox="0 0 24 24"><path d="M9 17.5V6.2a1 1 0 0 1 .8-1l9-2A1 1 0 0 1 20 4.2v11.3a3 3 0 1 1-2-2.8V8.1l-7 1.6v7.8a3 3 0 1 1-2-2.8z"/></svg>' },
    { label: 'Videos', pkgs: ['org.videolan.vlc'],
      svg: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="3.5" fill="none" stroke-width="2"/><path d="M10 9.3v5.4c0 .4.4.6.7.4l4.4-2.7a.5.5 0 0 0 0-.8l-4.4-2.7c-.3-.2-.7 0-.7.4z"/></svg>' },
    { label: 'Dateien', pkgs: ['com.android.documentsui', 'com.android.documentsui.files'],
      svg: '<svg viewBox="0 0 24 24"><path d="M3 7.5A2.5 2.5 0 0 1 5.5 5h3.6l2 2h7.4A2.5 2.5 0 0 1 21 9.5v7A2.5 2.5 0 0 1 18.5 19h-13A2.5 2.5 0 0 1 3 16.5z"/></svg>' },
    { label: 'Apps', action: 'drawer',
      svg: '<svg viewBox="0 0 24 24"><circle cx="6" cy="6" r="2"/><circle cx="12" cy="6" r="2"/><circle cx="18" cy="6" r="2"/><circle cx="6" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="18" cy="12" r="2"/><circle cx="6" cy="18" r="2"/><circle cx="12" cy="18" r="2"/><circle cx="18" cy="18" r="2"/></svg>' },
    { label: 'Steuerung', action: 'cc',
      svg: '<svg viewBox="0 0 24 24"><path d="M4 7h9M17 7h3M4 17h3M11 17h9" fill="none" stroke-width="2" stroke-linecap="round"/><circle cx="15" cy="7" r="2.4" fill="none" stroke-width="2"/><circle cx="9" cy="17" r="2.4" fill="none" stroke-width="2"/></svg>' },
    { label: 'Einstellungen', action: 'set',
      svg: '<svg viewBox="0 0 24 24"><path d="M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zm8.4 5-.1-3 2-1.6-2-3.4-2.4.9a8 8 0 0 0-2.6-1.5L14.9 2h-4l-.4 2.9a8 8 0 0 0-2.6 1.5l-2.4-.9-2 3.4 2 1.6a8 8 0 0 0 0 3l-2 1.6 2 3.4 2.4-.9c.8.6 1.6 1.1 2.6 1.5l.4 2.9h4l.4-2.9c1-.4 1.8-.9 2.6-1.5l2.4.9 2-3.4z"/></svg>' }
  ];

  function buildDock() {
    var d = $('dock'); d.innerHTML = '';
    DOCK.forEach(function (it) {
      var b = document.createElement('button'); b.className = 'app';
      b.innerHTML = '<div class="icon">' + it.svg + '</div><div class="label">' + it.label + '</div>';
      b.addEventListener('click', function () {
        if (it.action) return openSheet(it.action);
        launchFirst(it.pkgs, it.label);
      });
      d.appendChild(b);
    });
  }
  function launchFirst(pkgs, label) {
    for (var i = 0; i < pkgs.length; i++) { if (call('launch', pkgs[i]) === true) return; }
    toast(label + ' ist nicht installiert');
  }

  var appsLoaded = false;
  function loadApps() {
    if (appsLoaded) return;
    appsLoaded = true;
    var list = json(call('apps'), []), g = $('grid'), frag = document.createDocumentFragment();
    g.innerHTML = '';
    list.forEach(function (a) {
      if (a.pkg === 'de.maxmakes.hub') return;
      var b = document.createElement('button'); b.className = 'app';
      b.innerHTML = '<div class="icon" style="background-image:url(' + a.icon + ')"></div><div class="label"></div>';
      b.lastChild.textContent = a.label;
      b.addEventListener('click', function () { closeSheets(); call('launch', a.pkg); });
      frag.appendChild(b);
    });
    g.appendChild(frag);
  }

  // ---------- Uhr ----------
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function tick() {
    var d = new Date();
    txt('clock', pad(d.getHours()) + ':' + pad(d.getMinutes()));
    txt('date', DAYS[d.getDay()] + ', ' + d.getDate() + '. ' + MONTHS[d.getMonth()]);
  }

  // ---------- Wetter (Open-Meteo, ohne Schlüssel) ----------
  var LAT = 49.97, LON = 9.15; // Aschaffenburg
  var WMO = { 0: 'Klar', 1: 'Überwiegend klar', 2: 'Teils bewölkt', 3: 'Bewölkt', 45: 'Nebel', 48: 'Nebel', 51: 'Niesel', 53: 'Niesel', 55: 'Niesel',
    61: 'Regen', 63: 'Regen', 65: 'Starker Regen', 71: 'Schnee', 73: 'Schnee', 75: 'Starker Schnee', 80: 'Schauer', 81: 'Schauer', 82: 'Starke Schauer', 95: 'Gewitter', 96: 'Gewitter', 99: 'Gewitter' };
  function wIcon(c) {
    if (c === 0 || c === 1) return '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4.5"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" fill="none" stroke-width="1.8" stroke-linecap="round"/></svg>';
    if (c >= 51 && c <= 82) return '<svg viewBox="0 0 24 24"><path d="M7 15.5a4.5 4.5 0 0 1 .4-9 6 6 0 0 1 11.2 2A3.5 3.5 0 0 1 18 15.5z"/><path d="M9 18l-1 2.5M13 18l-1 2.5M17 18l-1 2.5" fill="none" stroke-width="1.8" stroke-linecap="round"/></svg>';
    return '<svg viewBox="0 0 24 24"><path d="M7 18a5 5 0 0 1 .5-10 6.5 6.5 0 0 1 12 2.3A4 4 0 0 1 19 18z"/></svg>';
  }
  function weather() {
    if (!window.fetch) return;
    fetch('https://api.open-meteo.com/v1/forecast?latitude=' + LAT + '&longitude=' + LON + '&current_weather=true&timezone=Europe%2FBerlin')
      .then(function (r) { return r.json(); })
      .then(function (j) {
        var c = j.current_weather; if (!c) return;
        $('weather').innerHTML = wIcon(c.weathercode) + '<span class="temp">' + Math.round(c.temperature) + '°</span><span class="desc">' + (WMO[c.weathercode] || '') + '</span>';
      }).catch(function () {});
  }

  // ---------- Medien ----------
  var lastArtKey = null, playing = null;
  var PLAY = '<path d="M8 5.3v13.4c0 .5.6.9 1 .6l10.4-6.7a.7.7 0 0 0 0-1.2L9 4.7c-.4-.3-1 0-1 .6z"/>';
  var PAUSE = '<rect x="6.5" y="5" width="4" height="14" rx="1.2"/><rect x="13.5" y="5" width="4" height="14" rx="1.2"/>';
  var SRC = { 'com.spotify.music': 'Spotify', 'org.videolan.vlc': 'VLC' };
  function fmt(ms) { ms = Math.max(0, ms | 0); var s = Math.floor(ms / 1000); return Math.floor(s / 60) + ':' + pad(s % 60); }

  function media() {
    var m = json(call('media'), null);
    if (!m) return;
    var grant = m.access === false ? 'block' : 'none';
    if (cache.grant !== grant) { cache.grant = grant; $('grant').style.display = grant; }
    var has = !!m.title, p = !!m.playing;
    if (p !== playing) {
      playing = p;
      cls($('player'), 'player', 'card' + (p ? '' : ' paused'));
      $('ppIcon').innerHTML = p ? PAUSE : PLAY;
    }
    txt('source', has ? ('Jetzt läuft · ' + (SRC[m.pkg] || m.app || '')) : 'Jetzt läuft');
    txt('title', has ? m.title : 'Nichts wird abgespielt');
    txt('artist', has ? (m.artist || m.album || '') : (m.access === false ? 'Erlaube den Zugriff, damit Titel hier erscheinen' : 'Tippe auf Musik, um Spotify zu starten'));
    var dur = m.duration || 0, pos = m.position || 0;
    scaleX('fill', dur > 0 ? pos / dur : 0);
    txt('tPos', fmt(pos)); txt('tDur', dur > 0 ? '-' + fmt(dur - pos) : '0:00');
    if (m.artKey !== lastArtKey) {
      lastArtKey = m.artKey;
      var url = m.artKey ? call('art') : '', a = $('art'), sa = $('sideArt');
      if (url) { a.className = 'art'; sa.className = 'side-art'; a.style.backgroundImage = sa.style.backgroundImage = 'url(' + url + ')'; }
      else { a.className = 'art empty'; sa.className = 'side-art empty'; a.style.backgroundImage = sa.style.backgroundImage = ''; }
    }
    miniLogic(p);
  }

  // ---------- Mini-Player: Karte prallt an die Wand und fließt zur Seitenleiste ----------
  var mini = false, miniBusy = false, idleSince = 0, firstMedia = true, forceOpenUntil = 0;
  var MINI_AFTER = 4000;
  var animCard = null, animSide = null;

  function miniLogic(p) {
    var now = Date.now();
    if (p) { idleSince = 0; if (mini) expand(); }
    else {
      if (!idleSince) idleSince = now;
      if (!mini && (firstMedia || (now - idleSince > MINI_AFTER && now > forceOpenUntil))) collapse(firstMedia);
    }
    firstMedia = false;
  }

  function leftShift(on) {
    var l = document.querySelector('.left'), c = $('clock');
    if (!on) { l.style.transform = ''; return; }
    var r = c.getBoundingClientRect();
    l.style.transform = 'translateX(' + Math.round((window.innerWidth - r.width) / 2 - r.left) + 'px)';
  }

  function stop(a) { if (a) { try { a.cancel(); } catch (e) {} } }

  // ---------- Flüssig-Engine: Metaballs auf kleinem Canvas (billig, sieht nach Flüssigkeit aus) ----------
  var LQ = { cv: null, ctx: null, img: null, W: 256, H: 150, S: 4, balls: [], run: false, t0: 0, last: 0, script: null, col: [225, 216, 200] };

  function lqInit() {
    if (LQ.cv) return;
    var cv = document.createElement('canvas');
    LQ.S = Math.max(3, Math.round(window.innerWidth / 256));
    LQ.W = Math.ceil(window.innerWidth / LQ.S); LQ.H = Math.ceil(window.innerHeight / LQ.S);
    cv.width = LQ.W; cv.height = LQ.H; cv.id = 'liquid';
    $('app').insertBefore(cv, $('dock'));
    LQ.cv = cv; LQ.ctx = cv.getContext('2d'); LQ.img = LQ.ctx.createImageData(LQ.W, LQ.H);
  }

  function lqBall(x, y, r) {
    return { x: x / LQ.S, y: y / LQ.S, vx: 0, vy: 0, r: r / LQ.S, tr: r / LQ.S, tx: x / LQ.S, ty: y / LQ.S, k: 90, d: 11, free: false, delay: 0 };
  }

  function lqStep(dt) {
    var wall = LQ.wall;
    LQ.balls.forEach(function (b) {
      if (b.delay > 0) { b.delay -= dt; return; }
      if (b.free) { b.vy += 260 * dt; }                       // Tropfen: Schwerkraft
      else { b.vx += (b.k * (b.tx - b.x) - b.d * b.vx) * dt; b.vy += (b.k * (b.ty - b.y) - b.d * b.vy) * dt; }
      b.x += b.vx * dt; b.y += b.vy * dt;
      b.r += (b.tr - b.r) * Math.min(1, dt * 7);
      if (wall && b.x + b.r * 0.45 > wall) {                  // Aufprall an der Wand → Splash
        b.x = wall - b.r * 0.45;
        if (b.vx > 0) {
          var hit = b.vx;
          b.vx = -hit * 0.28;
          b.vy += (b.sign || 1) * (hit * 0.75 + 20);
          if (LQ.onSplash && !LQ.splashed) { LQ.splashed = true; LQ.onSplash(hit); }
        }
      }
    });
  }

  function lqRender() {
    var W = LQ.W, H = LQ.H, d = LQ.img.data, balls = LQ.balls, n = balls.length, c = LQ.col;
    var x0 = W, y0 = H, x1 = 0, y1 = 0, i, b;
    for (i = 0; i < n; i++) {
      b = balls[i]; var m = b.r * 2.2;
      if (b.x - m < x0) x0 = b.x - m; if (b.y - m < y0) y0 = b.y - m;
      if (b.x + m > x1) x1 = b.x + m; if (b.y + m > y1) y1 = b.y + m;
    }
    x0 = Math.max(0, x0 | 0); y0 = Math.max(0, y0 | 0); x1 = Math.min(W, Math.ceil(x1)); y1 = Math.min(H, Math.ceil(y1));
    var pb = LQ.bbox;
    if (pb) for (var yy = pb[1]; yy < pb[3]; yy++) for (var xx = pb[0]; xx < pb[2]; xx++) d[(yy * W + xx) * 4 + 3] = 0;
    var bx = new Float32Array(n), by = new Float32Array(n), br = new Float32Array(n);
    for (i = 0; i < n; i++) { bx[i] = balls[i].x; by[i] = balls[i].y; br[i] = balls[i].r * balls[i].r; }
    for (var y = y0; y < y1; y++) {
      var row = y * W;
      for (var x = x0; x < x1; x++) {
        var f = 0;
        for (i = 0; i < n; i++) { var dx = x - bx[i], dy = y - by[i]; f += br[i] / (dx * dx + dy * dy + 0.5); }
        var p = (row + x) * 4;
        if (f > 0.75) {
          var al = (f - 0.75) * 5; if (al > 1) al = 1;
          d[p] = c[0]; d[p + 1] = c[1]; d[p + 2] = c[2]; d[p + 3] = al * 255;
        } else d[p + 3] = 0;
      }
    }
    LQ.bbox = [x0, y0, x1, y1];
    LQ.ctx.putImageData(LQ.img, 0, 0);
  }

  function lqFrame(now) {
    if (!LQ.run) return;
    var dt = Math.min(0.033, (now - LQ.last) / 1000); LQ.last = now;
    var t = now - LQ.t0;
    while (LQ.script.length && LQ.script[0].at <= t) LQ.script.shift().fn();
    var steps = 2; for (var s = 0; s < steps; s++) lqStep(dt / steps);
    lqRender();
    requestAnimationFrame(lqFrame);
  }

  function lqPlay(balls, script) {
    lqInit();
    LQ.balls = balls; LQ.script = script; LQ.splashed = false; LQ.onSplash = null; LQ.wall = 0; LQ.bbox = [0, 0, LQ.W, LQ.H];
    LQ.cv.style.opacity = 1; LQ.cv.style.transition = 'none';
    LQ.run = true; LQ.t0 = LQ.last = performance.now();
    requestAnimationFrame(lqFrame);
  }
  function lqFadeOut(ms) {
    LQ.cv.style.transition = 'opacity ' + ms + 'ms ease'; LQ.cv.style.opacity = 0;
    setTimeout(function () { LQ.run = false; LQ.ctx.clearRect(0, 0, LQ.W, LQ.H); LQ.bbox = null; }, ms + 30);
  }

  function rectOf(el) { return el.getBoundingClientRect(); }
  function columnTargets(sr, n) {
    var out = [], S = LQ.S, rr = sr.width * 0.5;
    for (var i = 0; i < n; i++) {
      var f = n === 1 ? .5 : i / (n - 1);
      out.push({ x: (sr.left + sr.width / 2) / S, y: (sr.top + rr * 0.9 + f * (sr.height - rr * 1.8)) / S, r: rr * 0.62 / S });
    }
    return out;
  }

  // Karte → Tropfen → klatscht an die Wand → wird zur Seitenleiste
  function collapse(instant) {
    if (mini || miniBusy) return;
    mini = true;
    var card = $('player'), side = $('side');
    if (instant || !card.animate) { card.style.visibility = 'hidden'; side.className = 'side on'; leftShift(true); return; }
    miniBusy = true;
    lqInit();
    var cr = rectOf(card), sr = rectOf(side), cx = cr.left + cr.width / 2, cy = cr.top + cr.height / 2;
    var balls = [], N = 11, i;
    for (i = 0; i < N; i++) {
      var a = i / N * Math.PI * 2, b = lqBall(cx + Math.cos(a) * cr.width * 0.28, cy + Math.sin(a) * cr.height * 0.28, cr.height * 0.2);
      b.sign = i % 2 ? 1 : -1; b.k = 70; b.d = 9; balls.push(b);
    }
    var drops = [];
    for (i = 0; i < 4; i++) { var dr = lqBall(cx, cy, cr.height * 0.08); dr.tr = 0; drops.push(dr); balls.push(dr); }
    card.style.transformOrigin = '50% 50%';
    animCard = card.animate([{ transform: 'scale(1)', opacity: 1 }, { transform: 'scale(.55,.5)', opacity: 0 }], { duration: 260, easing: 'cubic-bezier(.5,0,.7,.4)', fill: 'forwards' });
    var main = balls.slice(0, N), S = LQ.S, wallPx = sr.right - sr.width * 0.12;
    var col = columnTargets(sr, N);
    lqPlay(balls, [
      { at: 0, fn: function () { main.forEach(function (b) { b.tx = cx / S; b.ty = cy / S; b.tr = cr.height * 0.17 / S; }); } },
      { at: 260, fn: function () {
        LQ.wall = wallPx / S;
        main.forEach(function (b, j) {               // los! hintere Tropfen starten später → Schweif
          b.delay = j * 0.022; b.k = 55; b.d = 4;
          b.tx = (wallPx + 60) / S; b.ty = cy / S + (j % 3 - 1) * 4; b.tr = cr.height * (0.13 + (j % 3) * 0.02) / S;
        });
        LQ.onSplash = function (hit) {
          drops.forEach(function (d, j) {               // Spritzer fliegen weg und fallen zurück
            d.x = LQ.wall - 3; d.y = cy / S + (j - 1.5) * 6; d.free = true; d.tr = cr.height * (0.05 + (j % 2) * 0.025) / S;
            d.vx = -(70 + j * 35); d.vy = -(90 + (j % 2) * 70) * (j < 2 ? 1 : 0.4);
          });
        };
      } },
      { at: 820, fn: function () {
        main.forEach(function (b, j) { b.k = 85; b.d = 8; b.tx = col[j].x; b.ty = col[j].y; b.tr = col[j].r; });
      } },
      { at: 1050, fn: function () {
        drops.forEach(function (d, j) { d.free = false; d.k = 60; d.d = 8; d.tx = col[(j * 3) % N].x; d.ty = col[(j * 3) % N].y; d.tr = 0; });
      } },
      { at: 1500, fn: function () {
        side.className = 'side on';
        animSide = side.animate([{ opacity: 0, transform: 'scale(.96,1)' }, { opacity: 1, transform: 'scale(1)' }], { duration: 380, easing: 'ease-out' });
        card.style.visibility = 'hidden'; stop(animCard);
        lqFadeOut(420);
        setTimeout(function () { miniBusy = false; }, 450);
      } }
    ]);
    setTimeout(function () { leftShift(true); }, 700);
  }

  // Seitenleiste zerfließt → Strom nach links → Karte taucht aus dem Tropfen auf
  function expand() {
    if (!mini || miniBusy) return;
    mini = false;
    var card = $('player'), side = $('side');
    stop(animCard); stop(animSide);
    leftShift(false);
    if (!card.animate) { card.style.visibility = ''; side.className = 'side'; return; }
    miniBusy = true;
    lqInit();
    var cr = rectOf(card), sr = rectOf(side), cx = cr.left + cr.width / 2, cy = cr.top + cr.height / 2, S = LQ.S;
    var N = 11, col = columnTargets(sr, N), balls = [];
    for (var i = 0; i < N; i++) { var b = lqBall(col[i].x * S, col[i].y * S, col[i].r * S); b.k = 60; b.d = 7; balls.push(b); }
    side.className = 'side';
    lqPlay(balls, [
      { at: 60, fn: function () {
        balls.forEach(function (b, j) {               // von der Mitte der Leiste aus losfließen
          var mid = Math.abs(j - (N - 1) / 2);
          b.delay = mid * 0.03; b.k = 70; b.d = 7;
          b.tx = cx / S + (j % 3 - 1) * 6; b.ty = cy / S + ((j / N) - 0.5) * 10; b.tr = cr.height * 0.19 / S;
        });
      } },
      { at: 620, fn: function () {
        card.style.visibility = '';
        card.style.transformOrigin = '50% 50%';
        animCard = card.animate([
          { transform: 'scale(.5,.45)', opacity: 0 },
          { transform: 'scale(1.04,1.03)', opacity: 1, offset: 0.6 },
          { transform: 'scale(.99,1)', opacity: 1, offset: 0.82 },
          { transform: 'scale(1)', opacity: 1 }
        ], { duration: 560, easing: 'cubic-bezier(.2,.8,.3,1)' });
        balls.forEach(function (b) { b.tr = cr.height * 0.3 / S; });
        lqFadeOut(300);
        setTimeout(function () { miniBusy = false; stop(animCard); animCard = null; }, 600);
      } }
    ]);
  }


  // ---------- Sheets ----------
  var openId = null;
  function openSheet(id) {
    if (id === 'drawer') loadApps();
    if (id === 'cc') syncSliders();
    if (id === 'set') setOpen();
    openId = id;
    $(id).className = 'sheet open';
  }
  function closeSheets() {
    if (openId === 'set') setClose();
    openId = null;
    ['drawer', 'cc', 'set'].forEach(function (id) { $(id).className = 'sheet'; });
  }
  window.hubBack = function () { closeSheets(); wake(); };

  // ---------- Schieberegler (vertikal ziehen) ----------
  function slider(tileId, fillId, getter, setter) {
    var t = $(tileId), f = $(fillId), last = -1, raf = 0, pend = 0;
    function show(v) { f.style.transform = 'scaleY(' + (v / 100) + ')'; }
    function setFromY(y) {
      var r = t.getBoundingClientRect();
      var v = Math.round(Math.max(0, Math.min(1, (r.bottom - y) / r.height)) * 100);
      show(v); pend = v;
      if (!raf) raf = requestAnimationFrame(function () { raf = 0; if (pend !== last) { last = pend; setter(pend); } });
    }
    t.addEventListener('touchstart', function (e) { setFromY(e.touches[0].clientY); e.preventDefault(); });
    t.addEventListener('touchmove', function (e) { setFromY(e.touches[0].clientY); e.preventDefault(); });
    t.addEventListener('mousedown', function (e) {
      setFromY(e.clientY);
      function mv(ev) { setFromY(ev.clientY); }
      function up() { document.removeEventListener('mousemove', mv); document.removeEventListener('mouseup', up); }
      document.addEventListener('mousemove', mv); document.addEventListener('mouseup', up);
    });
    return function () { var v = getter(); show(v == null ? 50 : v); };
  }
  var syncVol, syncBri;
  function syncSliders() { syncVol(); syncBri(); }

  // ---------- Bildschirm aus/an (Röhren-TV-Effekt) ----------
  var screenState = 'on', screenTimer = 0, idle = 0, IDLE_MIN = 3;
  var OFF_MS = 950, ON_MS = 800;

  function sleep() {
    if (screenState !== 'on') return;
    screenState = 'goingOff';
    document.body.className = 'anim going-off';
    clearTimeout(screenTimer);
    screenTimer = setTimeout(function () {
      screenState = 'off';
      document.body.className = 'off';
      call('screen', false);
      stopLoops();
    }, OFF_MS);
  }

  function wake() {
    idle = 0;
    if (screenState === 'on' || screenState === 'waking') return;
    clearTimeout(screenTimer);
    call('screen', true);
    screenState = 'waking';
    document.body.className = 'anim waking';
    startLoops(); tick(); media();
    screenTimer = setTimeout(function () {
      screenState = 'on';
      document.body.className = '';
    }, ON_MS);
  }

  window.hubPresence = function (present) {
    if (present) wake();
    else if (!(openId === 'set' && pane === 'pCam')) sleep();
  };

  // Tippen auf den dunklen Bildschirm weckt ihn – ohne dass der Tipp etwas auslöst
  function swallow(e) {
    idle = 0;
    if (screenState === 'on') return;
    e.preventDefault(); e.stopPropagation();
    if (screenState === 'off' || screenState === 'goingOff') { call('poke'); wake(); }
  }
  ['touchstart', 'mousedown', 'click'].forEach(function (ev) { document.addEventListener(ev, swallow, true); });

  // ---------- Schleifen ----------
  var loops = [];
  function startLoops() {
    if (loops.length) return;
    loops.push(setInterval(tick, 5000));
    loops.push(setInterval(media, 1000));
  }
  function stopLoops() { loops.forEach(clearInterval); loops = []; }

  // Ohne Kamera: klassischer Standby nach x Minuten ohne Berührung
  setInterval(function () {
    if (screenState !== 'on') return;
    var p = json(call('presenceInfo'), {});
    if (p.running) { idle = 0; return; }
    if (++idle >= IDLE_MIN * 6 && !playing) sleep();
  }, 10000);

  // ---------- Einstellungen ----------
  var pane = 'pUpd', setTimer = 0;
  var STATES = { idle: 'Noch nicht geprüft', checking: 'Prüfe …', uptodate: 'Aktuell', available: 'Update verfügbar',
    downloading: 'Lädt herunter …', installing: 'Bitte „Installieren“ tippen', error: 'Fehler', permission: 'Erlaubnis nötig – „Zulassen“ aktivieren, dann nochmal' };
  var MIC = { idle: 'Bereit', recording: 'Nimmt auf … sprich was', playing: 'Spielt ab …', done: 'Fertig', error: 'Fehler' };

  function setOpen() { renderPane(); clearInterval(setTimer); setTimer = setInterval(renderPane, 400); }
  function setClose() { clearInterval(setTimer); call('camPreviewOff'); }
  function renderPane() {
    if (pane === 'pUpd') updRender();
    else if (pane === 'pCam') camRender();
    else if (pane === 'pDev') micRender();
  }

  function ago(t) {
    if (!t) return 'nie';
    var m = Math.round((Date.now() - t) / 60000);
    return m < 1 ? 'gerade eben' : m < 60 ? 'vor ' + m + ' Min' : 'vor ' + Math.round(m / 60) + ' Std';
  }
  function updRender() {
    var u = json(call('updateInfo'), null);
    if (!u) { txt('uState', 'Nicht verfügbar'); return; }
    txt('uMine', u.version + ' (' + u.code + ')');
    txt('uRemote', u.remoteCode ? (u.remoteName + ' (' + u.remoteCode + ')') : '–');
    txt('uState', (STATES[u.state] || u.state) + (u.state === 'error' && u.error ? ': ' + u.error : ''));
    txt('uLast', ago(u.lastCheck));
    txt('uNotes', u.notes || '');
    cls($('uAuto'), 'uAuto', 'switch' + (u.auto ? ' on' : ''));
  }

  function camRender() {
    var p = json(call('presenceInfo'), null);
    if (!p) return;
    cls($('pEnable'), 'pEnable', 'switch' + (p.enabled ? ' on' : ''));
    each('#holdSeg button', function (b) { b.className = +b.getAttribute('data-v') === p.hold ? 'on' : ''; });
    scaleX('camMotion', p.motion / 100);
    txt('camFace', p.face ? 'Erkannt' : 'Keins');
    txt('camBadge', !p.running ? 'Aus' : p.present ? 'Person da' : 'Niemand da');
    cls($('pCam'), 'pCam', 'pane on' + (p.enabled ? '' : ' cam-off'));
    var hint = !p.enabled ? 'Kamera ist komplett aus. Der Bildschirm geht nach 3 Min. ohne Berührung aus.' : !p.perm ? 'Kamera-Zugriff fehlt – hier tippen und „Zulassen“ wählen.' : (p.error || (p.running ? 'Live-Bild der Kamera. Bewegung oder ein Gesicht halten den Bildschirm an.' : ''));
    txt('camHint', hint);
    if (p.running) { var f = call('camFrame'); if (f) $('camImg').src = f; }
  }

  // ---------- Ein-Knopf-Update: Knopf verwandelt sich ins Popup ----------
  var updTimer = 0, updFrom = null, updPhase = '', shown = 0, updStart = 0;
  function updSet(cl, title, sub) {
    $('upd').className = 'upd on ready ' + cl;
    txt('updTitle', title); txt('updSub', sub);
  }
  function updBar(f) {
    shown = Math.max(shown, f);
    $('updFill').style.transform = 'scaleX(' + shown.toFixed(3) + ')';
    txt('updPct', Math.round(shown * 100) + ' %');
  }
  function flipFrom(el, card) {
    var a = el.getBoundingClientRect(), b = card.getBoundingClientRect();
    var sx = a.width / b.width, sy = a.height / b.height;
    var dx = (a.left + a.width / 2) - (b.left + b.width / 2), dy = (a.top + a.height / 2) - (b.top + b.height / 2);
    return 'translate(' + dx + 'px,' + dy + 'px) scale(' + sx + ',' + sy + ')';
  }
  function runUpdate(btn) {
    if (updPhase) return;
    updPhase = 'check'; shown = 0; updStart = Date.now();
    var u = $('upd'), card = $('updCard');
    u.className = 'upd on indet';
    $('updFill').style.transform = '';
    txt('updTitle', 'Suche nach Updates'); txt('updSub', 'Einen Moment …'); txt('updPct', '');
    updFrom = btn;
    if (card.animate) {
      card.animate([
        { transform: flipFrom(btn, card), offset: 0 },
        { transform: 'translate(0,0) scale(1.04,.97)', offset: 0.7 },
        { transform: 'none', offset: 1 }
      ], { duration: 620, easing: 'cubic-bezier(.2,.9,.3,1)' });
    }
    setTimeout(function () { u.className = 'upd on ready indet'; }, 260);
    call('updateCheck');
    clearInterval(updTimer);
    updTimer = setInterval(updPoll, 200);
  }
  function updPoll() {
    var u = json(call('updateInfo'), null);
    if (Date.now() - updStart < 900) return;            // Spannung: kurz suchen lassen
    if (!u) return uiRefresh();
    if (u.state === 'checking' || u.state === 'idle') return;
    if (u.state === 'uptodate') return uiRefresh();
    if (u.state === 'error') { clearInterval(updTimer); updPhase = 'fail'; updSet('fail closable', 'Hat nicht geklappt', u.error || 'Kein Internet?'); return; }
    if (u.state === 'permission') { clearInterval(updTimer); updPhase = 'fail'; updSet('fail closable', 'Einmal erlauben', '„Unbekannte Apps“ für den Hub zulassen, dann nochmal tippen'); return; }
    if (u.state === 'available' && updPhase === 'check') {
      updPhase = 'dl'; call('updateInstall');
      updSet('indet', 'Version ' + u.remoteName + ' gefunden', 'Wird geladen …');
      return;
    }
    if (u.state === 'downloading') {
      if (u.progress >= 0) { updSet('', 'Lade Version ' + u.remoteName, (u.notes || '').split('\n')[0]); updBar(u.progress / 100); }
      return;
    }
    if (u.state === 'installing') {
      clearInterval(updTimer); updPhase = 'inst';
      updSet('done closable', 'Bereit', 'Tippe gleich auf „Installieren“'); updBar(1);
    }
  }
  function uiRefresh() {
    clearInterval(updTimer); updPhase = 'ui';
    updSet('', 'Alles aktuell', 'Oberfläche wird aufgefrischt …');
    updBar(0.15);
    setTimeout(function () { updBar(0.6); }, 250);
    setTimeout(function () { updBar(1); $('upd').className = 'upd on ready done'; }, 700);
    setTimeout(function () {
      var card = $('updCard');
      if (card.animate) card.animate([{ transform: 'scale(1)', opacity: 1 }, { transform: 'scale(1.06,.9)', opacity: 1, offset: .3 }, { transform: 'scale(.02,.02)', opacity: 0 }],
        { duration: 520, easing: 'cubic-bezier(.6,0,.4,1)', fill: 'forwards' });
      document.body.className = 'anim going-off';
    }, 1700);
    setTimeout(function () { location.replace(location.href.split('?')[0] + '?t=' + Date.now()); }, 2500);
  }
  function closeUpd() {
    clearInterval(updTimer);
    var u = $('upd'), card = $('updCard'), btn = updFrom;
    function end() { u.className = 'upd'; updPhase = ''; }
    if (card.animate && btn) {
      card.animate([{ transform: 'none', opacity: 1 }, { transform: flipFrom(btn, card), opacity: 0 }],
        { duration: 420, easing: 'cubic-bezier(.6,0,.4,1)' }).onfinish = end;
      u.className = 'upd on';
    } else end();
  }

  var micRun = false;
  function micRender() {
    var m = json(call('micInfo'), null);
    if (!m) { txt('micState', 'Nicht verfügbar'); return; }
    txt('micState', (MIC[m.state] || m.state) + (m.state === 'done' ? ' · Spitze ' + m.peak + ' %' : '') + (m.error ? ': ' + m.error : ''));
    scaleX('micLevel', m.level / 100);
    micRun = m.state === 'recording' || m.state === 'playing';
  }

  function li(label, val) { return '<div class="row"><span>' + label + '</span><b>' + val + '</b></div>'; }
  function escH(t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function devRender() {
    var d = json(call('deviceInfo'), null), h = '';
    if (!d) { $('devInfo').innerHTML = li('Info', 'Nicht verfügbar'); return; }
    h += li('Android', escH(d.android)) + li('Modell', escH(d.model));
    h += li('Kopfhörer eingesteckt', d.headset ? 'Ja' : 'Nein');
    h += '<div class="row head"><span>Audio-Eingänge</span></div>';
    (d.inputs.length ? d.inputs : ['keine gefunden']).forEach(function (x) { h += li('', escH(x)); });
    h += '<div class="row head"><span>Audio-Ausgänge</span></div>';
    (d.outputs.length ? d.outputs : ['keine gefunden']).forEach(function (x) { h += li('', escH(x)); });
    h += '<div class="row head"><span>Eingabegeräte</span></div>';
    d.keys.forEach(function (x) { h += li('', escH(x)); });
    $('devInfo').innerHTML = h;
  }

  var keyLog = [];
  function onKey(e) {
    if (openId !== 'set' || pane !== 'pKeys') return;
    var name = e.key && e.key !== 'Unidentified' ? e.key : ('Code ' + e.keyCode);
    $('keyLast').textContent = name;
    $('keySub').textContent = 'keyCode ' + e.keyCode;
    keyLog.unshift(name + ' · ' + e.keyCode); keyLog = keyLog.slice(0, 6);
    $('keyLog').innerHTML = keyLog.map(function (k) { return li('', escH(k)); }).join('');
  }

  function initSettings() {
    each('.nav', function (b) {
      b.addEventListener('click', function () {
        each('.nav', function (x) { x.className = 'nav'; });
        each('.pane', function (x) { x.className = 'pane'; });
        b.className = 'nav on';
        if (pane === 'pCam') call('camPreviewOff');
        pane = b.getAttribute('data-pane');
        $(pane).className = 'pane on';
        if (pane === 'pDev') devRender();
        renderPane();
      });
    });
    $('uGo').addEventListener('click', function () { runUpdate($('uGo')); });
    $('updClose').addEventListener('click', closeUpd);
    $('uAuto').addEventListener('click', function () { call('setAutoUpdate', $('uAuto').className.indexOf(' on') < 0); updRender(); });
    $('pEnable').addEventListener('click', function () { call('setPresence', $('pEnable').className.indexOf(' on') < 0); camRender(); });
    each('#holdSeg button', function (b) {
      b.addEventListener('click', function () { call('setHold', +b.getAttribute('data-v')); camRender(); });
    });
    $('camHint').addEventListener('click', function () { call('requestPerms'); });
    $('micBtn').addEventListener('click', function () { if (!micRun) call('micTest'); });
    $('devRefresh').addEventListener('click', devRender);
    document.addEventListener('keydown', onKey);
  }

  function toast(msg) {
    var t = $('toast'); t.textContent = msg; t.className = 'toast show';
    clearTimeout(toast.h); toast.h = setTimeout(function () { t.className = 'toast'; }, 2400);
  }

  // ---------- Start ----------
  document.addEventListener('DOMContentLoaded', function () {
    buildDock(); initSettings(); tick(); weather(); media();
    syncVol = slider('volTile', 'volFill', function () { return call('getVolume'); }, function (v) { call('setVolume', v); });
    syncBri = slider('briTile', 'briFill', function () { return call('getBrightness'); }, function (v) { call('setBrightness', v); });
    each('.ctl', function (b) {
      b.addEventListener('click', function () { call('mediaCmd', b.getAttribute('data-cmd')); setTimeout(media, 250); });
    });
    each('[data-close]', function (b) { b.addEventListener('click', closeSheets); });
    each('[data-settings]', function (b) {
      b.addEventListener('click', function () { closeSheets(); call('openSettings', b.getAttribute('data-settings')); });
    });
    $('grant').addEventListener('click', function () { call('requestMediaAccess'); });
    $('sidePlay').addEventListener('click', function (e) {
      e.stopPropagation();
      var m = json(call('media'), {});
      if (m.title) { call('mediaCmd', 'play'); setTimeout(media, 300); }
      else launchFirst(['com.spotify.music'], 'Spotify');
    });
    $('side').addEventListener('click', function () { forceOpenUntil = Date.now() + 8000; idleSince = Date.now(); expand(); });
    $('sleepBtn').addEventListener('click', function () { closeSheets(); setTimeout(sleep, 300); });
    $('clock').addEventListener('click', sleep);
    startLoops();
    setInterval(weather, 30 * 60 * 1000);
  });

  // ---------- Vorschau-Attrappe (nur im Browser) ----------
  function makeMock() {
    var pos = 62000, on = true, vol = 60, bri = 70, hold = 10, en = true;
    var art = (function () {
      var c = document.createElement('canvas'); c.width = c.height = 300; var x = c.getContext('2d');
      var g = x.createLinearGradient(0, 0, 300, 300); g.addColorStop(0, '#f2994a'); g.addColorStop(1, '#b8326b');
      x.fillStyle = g; x.fillRect(0, 0, 300, 300);
      x.fillStyle = 'rgba(255,255,255,.85)'; x.beginPath(); x.arc(150, 150, 70, 0, 7); x.fill();
      x.fillStyle = '#b8326b'; x.beginPath(); x.arc(150, 150, 14, 0, 7); x.fill();
      return c.toDataURL('image/jpeg');
    })();
    return {
      media: function () { if (on) pos += 1000; return JSON.stringify({ access: true, playing: on, title: 'Sommerabend', artist: 'Die Lichter', album: 'Halbzeit', duration: 214000, position: pos, pkg: 'com.spotify.music', artKey: 'a1' }); },
      art: function () { return art; },
      mediaCmd: function (c) { if (c === 'toggle') on = !on; if (c === 'play') on = true; },
      apps: function () { return JSON.stringify([]); },
      launch: function () { return false; },
      getVolume: function () { return vol; }, setVolume: function (v) { vol = v; },
      getBrightness: function () { return bri; }, setBrightness: function (v) { bri = v; },
      online: function () { return true; }, openSettings: function () {}, requestMediaAccess: function () {},
      updateInfo: function () {
        var st = 'idle', pr = -1, t = Date.now() - (window.__u || 0);
        if (window.__u) { st = t < 1200 ? 'checking' : window.__dl ? (t < 1500 ? 'available' : t < 5500 ? 'downloading' : 'installing') : 'uptodate'; pr = Math.min(100, Math.max(0, (t - 1500) / 40)) | 0; }
        return JSON.stringify({ version: '1.3', code: 4, remoteCode: 5, remoteName: '1.4', notes: '• Ein-Knopf-Update\n• Neues Design', state: st, error: '', lastCheck: Date.now() - 120000, auto: true, canInstall: true, progress: pr });
      },
      updateCheck: function () { window.__u = Date.now(); }, updateInstall: function () {}, setAutoUpdate: function () {},
      deviceInfo: function () { return JSON.stringify({ android: '8.0.0', model: 'SABRESD-MX6DQ', headset: false, inputs: ['Mikrofon · SABRESD-MX6DQ'], outputs: ['Lautsprecher · SABRESD-MX6DQ'], keys: ['Goodix Capacitive TouchScreen'] }); },
      presenceInfo: function () { return JSON.stringify({ enabled: en, perm: true, running: en, present: true, motion: Math.random() * 60 | 0, face: Math.random() > .5, hold: hold, error: '' }); },
      setPresence: function (v) { en = v; }, setHold: function (v) { hold = v; }, camFrame: function () { return ''; }, camPreviewOff: function () {},
      poke: function () {}, screen: function () {}, requestPerms: function () {},
      micTest: function () {}, micInfo: function () { return JSON.stringify({ state: 'idle', level: 0, peak: 0, error: '' }); }
    };
  }
})();
