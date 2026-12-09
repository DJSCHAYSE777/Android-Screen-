/* Media-Hub UI-Logik. Spricht über window.Hub (Java-Bridge) mit Android.
   ES2015, kein ?. / ?? (alte WebView). DOM wird nur bei Änderungen angefasst. */
(function () {
  'use strict';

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

  function collapse(instant) {
    if (mini || miniBusy) return;
    mini = true;
    var card = $('player'), side = $('side');
    stop(animCard); stop(animSide);
    if (instant || !card.animate) {
      card.style.visibility = 'hidden'; side.className = 'side on'; leftShift(true); return;
    }
    miniBusy = true;
    var r = card.getBoundingClientRect(), dx = Math.round(window.innerWidth - r.right - window.innerWidth * 0.026);
    card.style.transformOrigin = '100% 50%';
    function T(x, sx, sy) { return 'translateX(' + x + 'px) scale(' + sx + ',' + sy + ')'; }
    animCard = card.animate([
      { transform: T(0, 1, 1), opacity: 1, offset: 0, easing: 'cubic-bezier(.55,0,.9,.45)' },
      { transform: T(dx, 1, 1), opacity: 1, offset: 0.36, easing: 'ease-out' },
      { transform: T(dx, 0.72, 1.05), opacity: 1, offset: 0.48, easing: 'ease-out' },
      { transform: T(dx - 26, 0.94, 0.99), opacity: 1, offset: 0.62, easing: 'cubic-bezier(.6,0,.4,1)' },
      { transform: T(dx, 0.16, 1.12), opacity: 1, offset: 0.86, easing: 'ease-in' },
      { transform: T(dx, 0.05, 1.18), opacity: 0, offset: 1 }
    ], { duration: 1150, fill: 'forwards' });
    side.className = 'side on';
    animSide = side.animate([
      { transform: 'scale(.35,.55)', opacity: 0, offset: 0 },
      { transform: 'scale(.35,.55)', opacity: 0, offset: 0.62 },
      { transform: 'scale(1.08,1.06)', opacity: 1, offset: 0.84, easing: 'ease-out' },
      { transform: 'scale(1,1)', opacity: 1, offset: 1 }
    ], { duration: 1500, fill: 'both' });
    setTimeout(function () { leftShift(true); }, 820);
    animCard.onfinish = function () { card.style.visibility = 'hidden'; miniBusy = false; };
  }

  function expand() {
    if (!mini || miniBusy) return;
    mini = false;
    var card = $('player'), side = $('side');
    stop(animCard); stop(animSide);
    leftShift(false);
    card.style.visibility = '';
    if (!card.animate) { side.className = 'side'; return; }
    miniBusy = true;
    var r = card.getBoundingClientRect(), dx = Math.round(window.innerWidth - r.right - window.innerWidth * 0.026);
    function T(x, sx, sy) { return 'translateX(' + x + 'px) scale(' + sx + ',' + sy + ')'; }
    animSide = side.animate([
      { transform: 'scale(1,1)', opacity: 1 },
      { transform: 'scale(1.1,.9)', opacity: 1, offset: 0.4 },
      { transform: 'scale(.3,1.1)', opacity: 0 }
    ], { duration: 420, fill: 'forwards', easing: 'ease-in' });
    animCard = card.animate([
      { transform: T(dx, 0.05, 1.18), opacity: 0, offset: 0 },
      { transform: T(dx, 0.05, 1.18), opacity: 0, offset: 0.2 },
      { transform: T(Math.round(dx * 0.35), 1.04, 0.97), opacity: 1, offset: 0.58, easing: 'cubic-bezier(.2,.8,.3,1)' },
      { transform: T(-22, 1, 1.01), opacity: 1, offset: 0.8, easing: 'ease-in-out' },
      { transform: T(0, 1, 1), opacity: 1, offset: 1 }
    ], { duration: 1000, fill: 'forwards', easing: 'cubic-bezier(.3,.6,.3,1)' });
    animCard.onfinish = function () { side.className = 'side'; stop(animSide); stop(animCard); animCard = null; miniBusy = false; };
  }

  function status() {
    var on = call('online') === true;
    cls($('status'), 'status', 'status' + (on ? ' on' : ''));
    txt('statusText', on ? 'Online' : 'Offline');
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
    loops.push(setInterval(status, 15000));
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
    var show = (u.state === 'available' || u.state === 'permission') ? '' : 'none';
    if (cache.uInst !== show) { cache.uInst = show; $('uInstall').style.display = show; }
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
    var hint = !p.perm ? 'Kamera-Zugriff fehlt – hier tippen und „Zulassen“ wählen.' : (p.error || (p.running ? 'Live-Bild der Kamera. Bewegung oder ein Gesicht halten den Bildschirm an.' : ''));
    txt('camHint', hint);
    if (p.running) { var f = call('camFrame'); if (f) $('camImg').src = f; }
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
    $('uCheck').addEventListener('click', function () { call('updateCheck'); setTimeout(updRender, 150); });
    $('uInstall').addEventListener('click', function () { call('updateInstall'); setTimeout(updRender, 150); });
    $('uReload').addEventListener('click', function () { location.replace(location.href.split('?')[0] + '?t=' + Date.now()); });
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
    buildDock(); initSettings(); tick(); weather(); media(); status();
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
      updateInfo: function () { return JSON.stringify({ version: '1.3', code: 4, remoteCode: 4, remoteName: '1.3', notes: '• Kamera-Standby\n• Neues Design', state: 'uptodate', error: '', lastCheck: Date.now() - 120000, auto: true, canInstall: true }); },
      updateCheck: function () {}, updateInstall: function () {}, setAutoUpdate: function () {},
      deviceInfo: function () { return JSON.stringify({ android: '8.0.0', model: 'SABRESD-MX6DQ', headset: false, inputs: ['Mikrofon · SABRESD-MX6DQ'], outputs: ['Lautsprecher · SABRESD-MX6DQ'], keys: ['Goodix Capacitive TouchScreen'] }); },
      presenceInfo: function () { return JSON.stringify({ enabled: en, perm: true, running: en, present: true, motion: Math.random() * 60 | 0, face: Math.random() > .5, hold: hold, error: '' }); },
      setPresence: function (v) { en = v; }, setHold: function (v) { hold = v; }, camFrame: function () { return ''; }, camPreviewOff: function () {},
      poke: function () {}, screen: function () {}, requestPerms: function () {},
      micTest: function () {}, micInfo: function () { return JSON.stringify({ state: 'idle', level: 0, peak: 0, error: '' }); }
    };
  }
})();
