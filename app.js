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
  var UI_BUILD = '2026-12-29 17:43';   // wird beim Veröffentlichen gestempelt
  var H = window.Hub || makeMock();
  function call(name) {
    try { var a = Array.prototype.slice.call(arguments, 1); return H[name].apply(H, a); }
    catch (e) { return null; }
  }
  function store(k, def) { try { var v = localStorage.getItem('hub.' + k); return v == null ? def : JSON.parse(v); } catch (e) { return def; } }
  function save(k, v) { try { localStorage.setItem('hub.' + k, JSON.stringify(v)); } catch (e) {} }
  // ---------- Funktionen an/aus ----------
  var FEAT = { weather: true, sidebar: false, center: true, autoOff: true, crt: true, bob: true, wotd: true };
  var THEME = store('theme', 'light');   // light | dark | auto | red | green
  if (!store('apple1', false)) { save('apple1', true); save('homeStyle', 'classic'); }
  if (!store('wkLook', false)) { save('wkLook', true); THEME = 'red'; save('theme', 'red'); }   // einmalig: Werkstatt-Look wie am PC
  if (!store('glas1', false)) { save('glas1', true); THEME = 'glas'; save('theme', 'glas'); }   // einmalig: neuer Glas-Look (monochrom)
  (function () { var f = store('feat', {}); for (var k in f) if (FEAT.hasOwnProperty(k)) FEAT[k] = f[k]; })();
  function featApply() {
    CSSV = {}; RGBV = {};
    var h = [];
    if (!FEAT.crt) h.push('nocrt');
    if (!FEAT.bob) h.push('nobob');
    if (!FEAT.weather) h.push('nowx');
    if (isDark()) h.push('dark');
    if (THEME === 'red' || THEME === 'green') h.push('px', 'px-' + THEME);
    if (store('tft', true)) h.push('tft');
    if (THEME === 'glas') h.push('gl');
    if (THEME === 'glas') h.push('tw' + store('tw', 2));
    if (!store('fxOn', true)) h.push('nofx');   // Farbtemperatur gegen den Blaustich
    document.documentElement.className = h.join(' ');
  }
  function isPx() { return THEME === 'red' || THEME === 'green'; }   // Werkstatt-Look wie am PC
  function isDark() {
    if (THEME === 'dark' || THEME === 'red' || THEME === 'glas') return true;
    if (THEME === 'green') return false;
    if (THEME !== 'auto') return false;
    var now = new Date(), rise = 7 * 60, set = 18 * 60;
    try { if (WX) { rise = +WX.daily.sunrise[0].slice(11, 13) * 60 + +WX.daily.sunrise[0].slice(14, 16); set = +WX.daily.sunset[0].slice(11, 13) * 60 + +WX.daily.sunset[0].slice(14, 16); } } catch (e) {}
    var m = now.getHours() * 60 + now.getMinutes();
    return m < rise || m >= set;
  }
  // Theme-Wechsel: eine Welle in der neuen Farbe rollt vom Finger aus über den Bildschirm
  function setTheme(t, x, y) {
    var was = isDark(), wasT = THEME; THEME = t; save('theme', t);
    var will = isDark();
    var pxChange = (wasT === 'red' || wasT === 'green' || t === 'red' || t === 'green') && wasT !== t;
    if (was === will && !pxChange) { featApply(); return; }
    var w = document.createElement('div'), R = Math.hypot(window.innerWidth, window.innerHeight);
    w.className = 'theme-wave';
    w.style.background = t === 'glas' ? '#18191b' : t === 'red' ? '#0c0303' : t === 'green' ? '#cee9d0' : will ? '#16140f' : '#ebe4d7';
    if (t === 'red' || t === 'green') w.className += ' px-wave';
    w.style.left = (x - R) + 'px'; w.style.top = (y - R) + 'px'; w.style.width = w.style.height = (R * 2) + 'px';
    document.body.appendChild(w);
    var a = w.animate([{ transform: 'scale(0)' }, { transform: 'scale(1)' }], { duration: 560, easing: 'cubic-bezier(.5,0,.3,1)', fill: 'forwards' });
    setTimeout(function () {
      featApply(); homeClockRefresh(); fxInit();
      w.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 420, easing: 'ease-out', fill: 'forwards' });
      setTimeout(function () { if (w.parentNode) w.parentNode.removeChild(w); }, 450);
    }, 560);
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
    { label: 'YouTube', pkgs: ['org.schabi.newpipe'], install: { file: 'apps/newpipe.apk', name: 'YouTube' },
      svg: '<svg viewBox="0 0 24 24"><rect x="2.5" y="5" width="19" height="14" rx="4.5"/><path d="M10 9.2v5.6c0 .4.4.6.7.4l4.6-2.8a.5.5 0 0 0 0-.8l-4.6-2.8c-.3-.2-.7 0-.7.4z" fill="var(--s2)"/></svg>' },
    { label: 'SoundCloud', pkgs: ['org.schabi.newpipe'], install: { file: 'apps/newpipe.apk', name: 'NewPipe (YouTube & SoundCloud)' }, hint: 'sc',
      svg: '<svg viewBox="0 0 24 24"><path d="M2 15.5v-2M4.5 17v-5M7 17V10M9.5 17V8.5M12 17V7.5" fill="none" stroke-width="1.8" stroke-linecap="round"/><path d="M14 17V7.6a5 5 0 0 1 6.7 4.1A2.7 2.7 0 0 1 20.3 17z"/></svg>' },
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
        if (it.install && call('hasApp', it.pkgs[0]) === false) return askInstall(it.install, b);
        if (it.hint === 'sc' && !store('scHint', false)) return scHint(b, it);
        launchFirst(it.pkgs, it.label);
      });
      d.appendChild(b);
    });
  }
  var APPDESC = { 'Musik': 'Spotify', 'YouTube': 'Videos über NewPipe', 'SoundCloud': 'Musik über NewPipe', 'Dateien': 'Stick, Speicher, Downloads',
    'Apps': 'Alle installierten Apps', 'Steuerung': 'Helligkeit & Lautstärke', 'Einstellungen': 'Alles am Hub einstellen' };
  function buildApps() {
    var g = $('appGrid'); if (!g) return; g.innerHTML = '';
    DOCK.forEach(function (it, k) {
      var b = document.createElement('button'); b.className = 'atile' + (it.action === 'set' ? ' set' : '');
      b.style.animationDelay = (k * .04).toFixed(2) + 's';
      b.innerHTML = '<span class="at-ic">' + it.svg + '</span><span class="at-n">' + escH(it.label) + '</span><span class="at-d">' + escH(APPDESC[it.label] || '') + '</span>';
      b.addEventListener('click', function () { appClick(it, b); });
      g.appendChild(b);
    });
  }
  function appClick(it, b) {
    if (it.action) return openSheet(it.action);
    if (it.install && call('hasApp', it.pkgs[0]) === false) return askInstall(it.install, b);
    if (it.hint === 'sc' && !store('scHint', false)) return scHint(b, it);
    launchFirst(it.pkgs, it.label);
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
    frag.appendChild(crawlerTile());
    list.forEach(function (a) {
      if (a.pkg === 'de.maxmakes.hub') return;
      var b = document.createElement('button'); b.className = 'app';
      b.innerHTML = '<div class="icon"></div><div class="label"></div>';
      (function (ic) { tone(a.icon, 96, function (t) { ic.style.backgroundImage = 'url(' + t + ')'; }, true); })(b.firstChild);
      b.lastChild.textContent = a.label;
      b.addEventListener('click', function () { closeSheets(); call('launch', a.pkg); });
      frag.appendChild(b);
    });
    g.appendChild(frag);
  }

  // ---------- Crawler: Fahrdaten vom Spiel auf dem PC ----------
  // Der PC liefert die Seite selbst aus (http, Port 8090). Dort gibt es "Zum Hub", das ruft Hub.uiReload auf.
  // Ist der PC nicht erreichbar, lädt die App von selbst wieder den Hub. Dann fragt die Kachel beim nächsten Mal nach der Adresse.
  // Mit Hub.probe (App) merkt der Hub selbst, wann das Spiel startet, und öffnet die Seite. Nur beim Wechsel von aus auf an,
  // sonst käme man mit "Zum Hub" nicht zurück, solange das Spiel läuft.
  var CR = { ip: '', ask: Date.now() - store('crTry', 0) < 4 * 60000, on: false };
  function crawlerAuto() { return !!(window.Hub && H.probe); }
  function crawlerWatch() {
    var ip = store('crIp', '');
    // In einer anderen App oder bei offenem Fenster wird gewartet, der Start zählt dann danach.
    if (H.gameOpen || !crawlerAuto() || document.hidden || openId || updPhase || !crawlerValid(ip)) return;
    call('probe', ip);
  }
  window.hubProbed = function (on) {
    if (H.gameOpen) return;                         // ab App 1.58 fragt und öffnet die App selbst
    var was = store('crOn', false);
    CR.on = on === true;
    if (CR.on && !was && store('crAuto', true)) {
      if (document.hidden || openId || updPhase) return;
      call('screen', true); call('poke');
      return crawlerGo(store('crIp', ''));
    }
    if (CR.on !== was) save('crOn', CR.on);
  };
  function crawlerTile() {
    var b = document.createElement('button'); b.className = 'app';
    b.innerHTML = '<div class="icon cr-ic"><svg viewBox="0 0 24 24"><path d="M3 13.5l2-4h4l2-3.5h5l2.5 4.5 2.5 1v3z"/><circle cx="6.5" cy="16.5" r="3.6"/><circle cx="17.5" cy="16.5" r="3.6"/><circle class="cr-hub" cx="6.5" cy="16.5" r="1.4"/><circle class="cr-hub" cx="17.5" cy="16.5" r="1.4"/></svg></div><div class="label">' + (H.gameOpen ? '3D Chaos' : 'Crawler') + '</div>';
    b.addEventListener('click', function () {
      if (H.gameOpen) { closeSheets(); nativeSync(); return call('gameOpen'); }
      if (crawlerValid(store('crIp', '')) && (crawlerAuto() ? CR.on : !CR.ask)) return crawlerGo(store('crIp', ''));
      closeSheets(); crawlerOpen();
    });
    return b;
  }
  function crawlerValid(ip) {
    var p = String(ip).split('.');
    return p.length === 4 && p.every(function (n) { return /^\d{1,3}$/.test(n) && +n < 256; });
  }
  function crawlerGo(ip) {
    save('crIp', ip); save('crTry', Date.now()); save('crOn', true); CR.ask = true;
    // Native Oberfläche liegt sonst über der Seite → die Fahrdaten wären unsichtbar (z. B. beim Selbststart aus dem Schoner)
    if (NATIVE) { NAT_COVER = false; call('nativeState', false, -1); }
    toast('Verbinde mit dem Spiel …');
    location.href = 'http://' + ip + ':8090/';
  }
  function crawlerOpen() {
    // Der Anfang der Adresse ist im Heimnetz meist derselbe wie bei Lampe oder Drucker.
    var cfg = json(call('getConfig'), {}) || {}, known = (cfg.lamps || []).concat(cfg.printers || []).filter(function (o) { return crawlerValid(o.ip); })[0];
    CR.ip = store('crIp', '') || (known ? known.ip.replace(/\d+$/, '') : '192.168.');
    $('crAuto').style.display = crawlerAuto() ? '' : 'none';
    crawlerShow(); openSheet('crawler');
  }
  function crawlerShow() {
    $('crIp').textContent = CR.ip || ' ';
    $('crAutoSw').className = 'switch' + (store('crAuto', true) ? ' on' : '');
    $('crGo').className = 'close cr-go' + (crawlerValid(CR.ip) ? '' : ' off');
  }
  function crawlerInit() {
    if (H.gameSeed) call('gameSeed', String(store('crIp', '')), !!store('crAuto', true));
    var pad = $('crPad');
    ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', '⌫'].forEach(function (k) {
      var b = document.createElement('button'); b.textContent = k;
      if (k === '⌫') b.setAttribute('aria-label', 'Löschen');
      b.addEventListener('click', function () { CR.ip = k === '⌫' ? CR.ip.slice(0, -1) : (CR.ip + k).slice(0, 15); crawlerShow(); });
      pad.appendChild(b);
    });
    $('crGo').addEventListener('click', function () { if (crawlerValid(CR.ip)) crawlerGo(CR.ip); });
    $('crAuto').addEventListener('click', function () { save('crAuto', !store('crAuto', true)); crawlerShow(); });
    setTimeout(crawlerWatch, 1500); setInterval(crawlerWatch, 5000);
  }

  // ---------- Uhr ----------
  function kw(d) {   // ISO-Kalenderwoche
    var t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())), day = t.getUTCDay() || 7;
    t.setUTCDate(t.getUTCDate() + 4 - day);
    return Math.ceil(((t - Date.UTC(t.getUTCFullYear(), 0, 1)) / 864e5 + 1) / 7);
  }
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  var homeClock = null, homeMin = '';
  function homeClockStart() {
    var host = $('clock');
    if (homeClock) homeClock.kill();
    host.className = 'clock st-' + HOME_STYLE;
    homeClock = CLOCKS[HOME_STYLE](host); homeMin = '';
    if (HOME) HOME.sec = -1;
    tick();
  }
  function homeClockRefresh() { homeClockStart(); if (isPx() && mini) expand(); }   // Farbe neu lesen
  function tick() {
    var d = new Date();
    var hm = pad(d.getHours()) + pad(d.getMinutes());
    if (homeClock && hm !== homeMin) { var first = !homeMin; homeMin = hm; homeClock.set(hm.slice(0, 2), hm.slice(2), !first); }
    if (THEME === 'auto' && isDark() !== (document.documentElement.className.indexOf('dark') >= 0)) featApply();
    txt('date', isPx() ? (DAYS[d.getDay()].slice(0, 2) + ' ' + d.getDate() + '. ' + MONTHS[d.getMonth()].slice(0, 3) + '  ·  KW ' + kw(d)).toUpperCase()
                       : DAYS[d.getDay()] + ', ' + d.getDate() + '. ' + MONTHS[d.getMonth()]);
  }

  // ---------- Wetter (Open-Meteo, ohne Schlüssel) · Gailbach ----------
  var LAT = 49.96, LON = 9.20, PLACE = 'Gailbach';
  var WMO = { 0: 'Klar', 1: 'Überwiegend klar', 2: 'Teils bewölkt', 3: 'Bewölkt', 45: 'Nebel', 48: 'Raureif-Nebel', 51: 'Leichter Niesel', 53: 'Niesel', 55: 'Starker Niesel',
    56: 'Gefrierender Niesel', 57: 'Gefrierender Niesel', 61: 'Leichter Regen', 63: 'Regen', 65: 'Starker Regen', 66: 'Glatteisregen', 67: 'Glatteisregen',
    71: 'Leichter Schnee', 73: 'Schnee', 75: 'Starker Schnee', 77: 'Schneegriesel', 80: 'Schauer', 81: 'Schauer', 82: 'Starke Schauer', 85: 'Schneeschauer', 86: 'Schneeschauer',
    95: 'Gewitter', 96: 'Gewitter mit Hagel', 99: 'Gewitter mit Hagel' };
  var SUN = '<circle cx="12" cy="12" r="4.3"/><g class="rays"><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" fill="none" stroke-width="1.8" stroke-linecap="round"/></g>';
  var MOON = '<path d="M19 14.5A7.5 7.5 0 1 1 9.5 5a6 6 0 0 0 9.5 9.5z"/>';
  var CLOUD = '<path class="cl" d="M7 18a5 5 0 0 1 .5-10 6.5 6.5 0 0 1 12 2.3A4 4 0 0 1 19 18z"/>';
  function wKind(c) {
    if (c === 0 || c === 1) return 'sun';
    if (c === 2) return 'part';
    if (c === 45 || c === 48) return 'fog';
    if (c >= 71 && c <= 77 || c === 85 || c === 86) return 'snow';
    if (c >= 95) return 'storm';
    if (c >= 51) return 'rain';
    return 'cloud';
  }
  function wIcon(c, night) {
    var k = wKind(c), inner;
    if (k === 'sun') inner = night ? MOON : SUN;
    else if (k === 'part') inner = '<g transform="translate(-3 -3) scale(.7)">' + (night ? MOON : SUN) + '</g>' + '<path class="cl" d="M8 20a4.2 4.2 0 0 1 .4-8.4 5.4 5.4 0 0 1 10 1.9A3.3 3.3 0 0 1 18.3 20z"/>';
    else if (k === 'fog') inner = '<path d="M4 9h16M6 13h12M4 17h16" fill="none" stroke-width="2" stroke-linecap="round"/>';
    else if (k === 'rain') inner = '<path class="cl" d="M7 15a4.5 4.5 0 0 1 .4-9 6 6 0 0 1 11.2 2A3.5 3.5 0 0 1 18 15z"/><g class="drops"><path d="M9 17.5l-1 2.5M13 17.5l-1 2.5M17 17.5l-1 2.5" fill="none" stroke-width="1.8" stroke-linecap="round"/></g>';
    else if (k === 'snow') inner = '<path class="cl" d="M7 15a4.5 4.5 0 0 1 .4-9 6 6 0 0 1 11.2 2A3.5 3.5 0 0 1 18 15z"/><g class="drops"><circle cx="9" cy="19" r="1.1"/><circle cx="13" cy="20.5" r="1.1"/><circle cx="17" cy="19" r="1.1"/></g>';
    else if (k === 'storm') inner = '<path class="cl" d="M7 15a4.5 4.5 0 0 1 .4-9 6 6 0 0 1 11.2 2A3.5 3.5 0 0 1 18 15z"/><path class="bolt" d="M12.5 14l-2.5 4h3l-1.5 4 4-5.5h-3l1.5-2.5z"/>';
    else inner = CLOUD;
    return '<svg viewBox="0 0 24 24" class="wi wi-' + k + '">' + inner + '</svg>';
  }
  var WX = null;
  function weather() {
    if (!window.fetch) return;
    fetch('https://api.open-meteo.com/v1/forecast?latitude=' + LAT + '&longitude=' + LON +
      '&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m,is_day' +
      '&hourly=temperature_2m,weather_code,precipitation_probability,is_day' +
      '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset' +
      '&timezone=Europe%2FBerlin&forecast_days=7')
      .then(function (r) { return r.json(); })
      .then(function (j) { if (j && j.current) { WX = j; wxTile(); wxRender(); safe('Effekte', fxInit); safe('Wetter-Effekt', wxFx); if (NATIVE) call('nativeWx', JSON.stringify(j)); } })
      .catch(function () {});
  }
  window.__setWx = function (j) { WX = j; wxTile(); wxRender(); fxInit(); wxFx(); };
  function wxTile() {
    var c = WX.current, d = WX.daily;
    $('wtIco').innerHTML = wIcon(c.weather_code, !c.is_day);
    txt('wtTemp', Math.round(c.temperature_2m) + '°');
    txt('wtDesc', WMO[c.weather_code] || '');
    txt('wtHL', 'H ' + Math.round(d.temperature_2m_max[0]) + '°  T ' + Math.round(d.temperature_2m_min[0]) + '°');
  }
  var WD = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
  function hm(iso) { return iso ? iso.slice(11, 16) : '–'; }
  function wxRender(animate) {
    if (!WX) { txt('wxNow', '–'); return; }
    var c = WX.current, d = WX.daily, h = WX.hourly;
    $('wxIco').innerHTML = wIcon(c.weather_code, !c.is_day);
    txt('wxNow', Math.round(c.temperature_2m) + '°');
    txt('wxDesc', WMO[c.weather_code] || '');
    txt('wxFeel', 'Gefühlt ' + Math.round(c.apparent_temperature) + '°  ·  Wind ' + Math.round(c.wind_speed_10m) + ' km/h  ·  Feuchte ' + c.relative_humidity_2m + ' %');
    txt('wxSun', 'Sonne ' + hm(d.sunrise[0]) + ' – ' + hm(d.sunset[0]));
    // Stunden: ab jetzt 12 Stunden
    var now = Date.now(), start = 0;
    for (var i = 0; i < h.time.length; i++) { if (new Date(h.time[i]).getTime() >= now - 3600000) { start = i; break; } }
    var hh = '';
    for (i = start; i < Math.min(start + 13, h.time.length); i++) {
      hh += '<div class="hr"><div class="hr-t">' + (i === start ? 'Jetzt' : h.time[i].slice(11, 13)) + '</div>' + wIcon(h.weather_code[i], !h.is_day[i]) +
        '<div class="hr-v">' + Math.round(h.temperature_2m[i]) + '°</div><div class="hr-p">' + (h.precipitation_probability[i] >= 20 ? h.precipitation_probability[i] + ' %' : '') + '</div></div>';
    }
    $('wxHours').innerHTML = hh;
    // Tage mit Temperatur-Spanne
    var lo = Math.min.apply(null, d.temperature_2m_min), hi = Math.max.apply(null, d.temperature_2m_max), span = Math.max(1, hi - lo), dh = '';
    for (i = 0; i < d.time.length; i++) {
      var dt = new Date(d.time[i] + 'T12:00:00'), a = (d.temperature_2m_min[i] - lo) / span, b = (d.temperature_2m_max[i] - lo) / span;
      dh += '<div class="day"><div class="day-n">' + (i === 0 ? 'Heute' : WD[dt.getDay()]) + '</div>' +
        wIcon(d.weather_code[i], false) + '<div class="day-p">' + (d.precipitation_probability_max[i] >= 20 ? d.precipitation_probability_max[i] + ' %' : '') + '</div>' +
        '<div class="day-lo">' + Math.round(d.temperature_2m_min[i]) + '°</div>' +
        '<div class="range"><div class="range-f" style="left:' + (a * 100).toFixed(1) + '%;width:' + ((b - a) * 100).toFixed(1) + '%;-webkit-animation-delay:' + (i * 45) + 'ms;animation-delay:' + (i * 45) + 'ms"></div></div>' +
        '<div class="day-hi">' + Math.round(d.temperature_2m_max[i]) + '°</div></div>';
    }
    $('wxDays').innerHTML = dh;
    wxBuilt = true;
  }
  var wxBuilt = false;
  // Kachel wächst zur Wetter-Ansicht (nur transform/opacity → GPU), Inhalt ist schon fertig gebaut
  function openWx() {
    var tile = $('wtile'), sh = $('wx');
    if (!wxBuilt) wxRender();
    openId = 'wx';
    if (THEME === 'glas') { sh.className = 'sheet wx open'; if (!WX) weather(); return; }   // nur weich einblenden – kein Zoomen, kein Nachladen
    sh.className = 'sheet wx open';
    if (sh.animate) {
      var a = tile.getBoundingClientRect(), b = sh.getBoundingClientRect();
      sh.style.transformOrigin = '0 0';
      sh.animate([
        { transform: 'translate(' + Math.round(a.left - b.left) + 'px,' + Math.round(a.top - b.top) + 'px) scale(' + (a.width / b.width).toFixed(3) + ',' + (a.height / b.height).toFixed(3) + ')', opacity: 0 },
        { transform: 'translate(0px,0px) scale(1,1)', opacity: 1 }
      ], { duration: 460, easing: 'cubic-bezier(.2,.85,.25,1)' });
    }
    setTimeout(function () { if (openId === 'wx') sh.className = 'sheet wx open enter'; }, 260);
    if (!WX) weather();
  }

  // ---------- Medien ----------
  var lastArtKey = null, playing = null;
  var PLAY = '<path d="M8 5.3v13.4c0 .5.6.9 1 .6l10.4-6.7a.7.7 0 0 0 0-1.2L9 4.7c-.4-.3-1 0-1 .6z"/>';
  var PAUSE = '<rect x="6.5" y="5" width="4" height="14" rx="1.2"/><rect x="13.5" y="5" width="4" height="14" rx="1.2"/>';
  var SRC = { 'com.spotify.music': 'Spotify', 'org.videolan.vlc': 'VLC' };
  // Bild einmalig monochrom-beige einfärben (statt teurer CSS-Filter bei jedem Frame)
  function tone(url, size, cb, png) {
    var img = new Image();
    img.onload = function () {
      try {
        var w = Math.min(size, img.width || size), h = Math.round(w * (img.height || size) / (img.width || size));
        var c = document.createElement('canvas'); c.width = w; c.height = h;
        var x = c.getContext('2d'); x.drawImage(img, 0, 0, w, h);
        var d = x.getImageData(0, 0, w, h), p = d.data;
        for (var i = 0; i < p.length; i += 4) {
          var l = p[i] * 0.3 + p[i + 1] * 0.59 + p[i + 2] * 0.11;
          p[i] = Math.min(255, l * 0.96 + 18); p[i + 1] = Math.min(255, l * 0.9 + 14); p[i + 2] = Math.min(255, l * 0.78 + 8);
        }
        x.putImageData(d, 0, 0);
        cb(png ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', 0.88));
      } catch (e) { cb(url); }
    };
    img.onerror = function () { cb(url); };
    img.src = url;
  }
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
      if (url) tone(url, 300, function (t) { a.className = 'art'; sa.className = 'side-art'; a.style.backgroundImage = sa.style.backgroundImage = 'url(' + t + ')'; });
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

  // Uhr, Datum und Wetter rücken dynamisch zusammen, wenn die Karte weg ist
  function leftShift(on) {
    return;   // neue Startseite: feste Kacheln
    var els = [$('clock'), $('date'), $('wtile')];
    if (!FEAT.center || isPx()) on = false;   // Werkstatt-Look: feste Kacheln wie am PC
    if (!on) { els.forEach(function (e) { e.style.transform = ''; }); return; }
    var side = $('side').getBoundingClientRect(), cx = FEAT.sidebar ? side.left / 2 : window.innerWidth / 2;
    var top = $('clock').getBoundingClientRect().top, bot = $('wtile').getBoundingClientRect().bottom;
    var availBottom = $('dock').getBoundingClientRect().top;
    var dy = Math.round((availBottom - (bot - top)) / 2 - top - window.innerHeight * 0.02);
    var big = 1.7;
    els.forEach(function (e, i) {
      var r = e.getBoundingClientRect(), s = i === 0 ? big : 1;
      var extra = i === 0 ? 0 : (r.height * 0 + $('clock').getBoundingClientRect().height * (big - 1));
      var dx = Math.round(cx - (r.left + r.width * s / 2));
      e.style.transform = 'translate(' + dx + 'px,' + Math.round(dy + extra) + 'px) scale(' + s + ')';
    });
  }

  function stop(a) { if (a) { try { a.cancel(); } catch (e) {} } }
  function T(x, sx, sy) { return 'translateX(' + x + 'px) scale(' + sx + ',' + sy + ')'; }
  function wallDx(card) { var r = card.getBoundingClientRect(), sr = $('side').getBoundingClientRect(); return Math.round(sr.right - r.right); }

  // Karte gleitet sanft an die Wand, schmiegt sich an und fließt zur Seitenleiste
  function collapse(instant) {
    return;   // keine Musik-Karte mehr auf der Startseite
    if (mini || miniBusy) return;
    if (isPx()) return;                        // Werkstatt-Look: Medien-Kachel bleibt stehen
    mini = true;
    var card = $('player'), side = $('side');
    stop(animCard); stop(animSide);
    if (instant || !card.animate) { card.style.visibility = 'hidden'; side.className = FEAT.sidebar ? 'side on' : 'side'; leftShift(true); return; }
    miniBusy = true;
    var dx = wallDx(card);
    card.style.transformOrigin = '100% 50%';
    animCard = card.animate([
      { transform: T(0, 1, 1), opacity: 1, offset: 0, easing: 'cubic-bezier(.65,0,.35,1)' },
      { transform: T(dx, 1, 1), opacity: 1, offset: 0.42, easing: 'cubic-bezier(.3,.6,.4,1)' },
      { transform: T(dx, 0.84, 1.015), opacity: 1, offset: 0.58, easing: 'cubic-bezier(.5,0,.3,1)' },
      { transform: T(dx, 0.07, 1.06), opacity: 0, offset: 1 }
    ], { duration: 1400, fill: 'forwards' });
    if (FEAT.sidebar) side.className = 'side on';
    animSide = !FEAT.sidebar ? null : side.animate([
      { transform: 'scale(.15,.92)', opacity: 0, offset: 0 },
      { transform: 'scale(.15,.92)', opacity: 0, offset: 0.6, easing: 'cubic-bezier(.25,.7,.3,1)' },
      { transform: 'scale(1,1)', opacity: 1, offset: 1 }
    ], { duration: 1650, fill: 'both' });
    setTimeout(function () { leftShift(true); }, 650);
    setTimeout(function () { card.style.visibility = 'hidden'; miniBusy = false; }, 1650);
  }

  // Seitenleiste wird dünn, Karte wächst aus der Wand und gleitet zurück
  function expand() {
    if (!mini || miniBusy) return;
    mini = false;
    var card = $('player'), side = $('side');
    stop(animCard); stop(animSide);
    leftShift(false);
    card.style.visibility = '';
    if (!card.animate) { side.className = 'side'; return; }
    miniBusy = true;
    var dx = wallDx(card);
    card.style.transformOrigin = '100% 50%';
    animSide = !FEAT.sidebar ? null : side.animate([
      { transform: 'scale(1,1)', opacity: 1, easing: 'cubic-bezier(.5,0,.6,1)' },
      { transform: 'scale(.15,.92)', opacity: 0 }
    ], { duration: 420, fill: 'forwards' });
    animCard = card.animate([
      { transform: T(dx, 0.07, 1.06), opacity: 0, offset: 0 },
      { transform: T(dx, 0.07, 1.06), opacity: 0, offset: 0.18, easing: 'cubic-bezier(.3,.6,.3,1)' },
      { transform: T(dx, 1, 1), opacity: 1, offset: 0.55, easing: 'cubic-bezier(.45,0,.2,1)' },
      { transform: T(0, 1, 1), opacity: 1, offset: 1 }
    ], { duration: 1250, fill: 'forwards' });
    setTimeout(function () { side.className = 'side'; stop(animSide); stop(animCard); animCard = null; miniBusy = false; }, 1260);
  }

  // ---------- Sheets ----------
  var openId = null;
  function openSheet(id) {
    if (id === 'drawer') loadApps();
    if (id === 'cc') syncSliders();
    if (id === 'set') { setOverview(true); setOpen(); }
    fxPause(true);
    if (id === 'tm') { tmRender(); alRender(); clearInterval(TM.ui); TM.ui = setInterval(function () { tmRender(); alRender(); }, 250); }
    openId = id;
    $(id).className = 'sheet open';
  }
  function closeSheets() {
    if (openId === 'set') setClose();
    if (openId === 'tm') clearInterval(TM.ui);
    fxPause(false);
    openId = null;
    ['drawer', 'cc', 'set', 'tm', 'crawler'].forEach(function (id) { $(id).className = 'sheet'; });
    $('wx').className = 'sheet wx';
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

  // ---------- Bildschirm aus/an (Röhren-TV-Effekt) + Bildschirmschoner ----------
  var screenState = 'on', screenTimer = 0, lastTouch = Date.now();
  var OFF_MS = 950, ON_MS = 800;
  var SAVER = { sec: store('saverSec', 10), mode: store('saverMode', 'black') };   // mode: black | clock
  var driftTimer = 0;

  function sleep() {
    if (screenState !== 'on') return;
    screenState = 'goingOff';
    clearTimeout(screenTimer);
    var nat = NATIVE && NAT_COVER;                 // native Oberfläche liegt darüber: keine unsichtbare Röhren-Animation, sofort sperren
    if (!nat) document.body.className = 'anim going-off';
    else nativeSync();
    screenTimer = setTimeout(function () {
      screenState = 'off';
      stopLoops();
      if (SAVER.mode === 'clock' && NATIVE) { document.body.className = 'off'; nativeSync(); }   // Schoner zeichnet die native Oberfläche
      else if (SAVER.mode === 'clock') { document.body.className = 'off saver'; saverStart(); }
      else { document.body.className = 'off'; call('screen', false); }
    }, nat && SAVER.mode === 'clock' ? 0 : OFF_MS);
  }

  function wake() {
    lastTouch = Date.now();
    if (screenState === 'on' || screenState === 'waking') return;
    clearTimeout(screenTimer);
    saverStop();
    call('screen', true);
    screenState = 'waking';
    var nat = NATIVE && NAT_COVER;
    document.body.className = nat ? '' : 'anim waking';
    if (nat) nativeSync();                         // sofort entsperren statt auf den nächsten Takt zu warten
    startLoops(); tick(); media();
    screenTimer = setTimeout(function () {
      screenState = 'on';
      document.body.className = '';
    }, nat ? 0 : ON_MS);
  }

  // ================= Uhren für den Bildschirmschoner =================
  // 5×7-Ziffern für Punktmatrix und ASCII
  var F57 = ['01110100011001110101110011000101110', '00100011000010000100001000010001110', '01110100010000100010001000100011111',
    '11111000100010000010000011000101110', '00010001100101010010111110001000010', '11111100001111000001000011000101110',
    '00110010001000011110100011000101110', '11111000010001000100010000100001000', '01110100011000101110100011000101110',
    '01110100011000101111000010001001100'];
  var COLS = 25;  // 5 + 1 + 5 + 1 + 1(:) + 1 + 5 + 1 + 5
  var DX = [0, 6, 14, 20];
  function litCells(hh, mm) {
    var digs = [hh[0], hh[1], mm[0], mm[1]], out = [];
    for (var d = 0; d < 4; d++) {
      var f = F57[+digs[d]];
      for (var i = 0; i < 35; i++) if (f[i] === '1') out.push({ d: d, c: DX[d] + i % 5, r: (i / 5) | 0 });
    }
    out.push({ d: -1, c: 12, r: 2 }, { d: -1, c: 12, r: 4 });
    return out;
  }
  function easeIO(t) { return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  var INK = 'rgba(235,228,215,', INK_A = .62;

  // --- Punktmatrix: LED-Punkte fliegen von der alten zur neuen Ziffer ---
  function clockMatrix(el) {
    var cv = document.createElement('canvas'), x = cv.getContext('2d'), dots = [], raf = 0, cell = 10, W = 0, H = 0, cur = null;
    el.appendChild(cv);
    var K = 2, LIT = INK, LA = INK_A;
    function size() {
      W = el.clientWidth; cell = W / COLS; H = Math.round(cell * 7);
      cv.width = W * K; cv.height = H * K; cv.style.width = W + 'px'; cv.style.height = H + 'px';
      x.setTransform(K, 0, 0, K, 0, 0);
      var m = (getComputedStyle(el).color || '').match(/[\d.]+/g);
      if (m && m.length >= 3) { LIT = 'rgba(' + m[0] + ',' + m[1] + ',' + m[2] + ','; LA = m.length > 3 ? +m[3] : 1; }
    }
    function px(c) { return (c + .5) * cell; }
    function draw(now) {
      x.clearRect(0, 0, W, H);
      var r = cell * .36, i, d;
      x.fillStyle = LIT + (LA * .1).toFixed(3) + ')';
      for (var cc = 0; cc < COLS; cc++) for (var rr = 0; rr < 7; rr++) { if (cc === 5 || cc === 11 || cc === 13 || cc === 19) continue; x.beginPath(); x.arc(px(cc), px(rr), r, 0, 6.3); x.fill(); }
      var busy = false;
      for (i = 0; i < dots.length; i++) {
        d = dots[i];
        var t = Math.max(0, Math.min(1, (now - d.t0) / d.dur)), e = easeIO(t);
        if (t < 1) busy = true;
        var X = d.x0 + (d.x1 - d.x0) * e + Math.sin(e * Math.PI) * d.arc, Y = d.y0 + (d.y1 - d.y0) * e - Math.sin(e * Math.PI) * d.arc * .6;
        var a = d.a0 + (d.a1 - d.a0) * e;
        if (a <= 0.01) continue;
        x.fillStyle = LIT + (LA * a).toFixed(3) + ')';
        x.beginPath(); x.arc(X, Y, r * (d.s0 + (d.s1 - d.s0) * e), 0, 6.3); x.fill();
      }
      if (busy) raf = requestAnimationFrame(draw);
      else { raf = 0; dots = dots.filter(function (q) { return q.a1 > 0; }); }
    }
    function set(hh, mm, anim) {
      if (!W) size();
      var next = litCells(hh, mm), now = performance.now();
      if (!cur || !anim) {
        dots = next.map(function (q) { return { x0: px(q.c), y0: px(q.r), x1: px(q.c), y1: px(q.r), a0: 1, a1: 1, s0: 1, s1: 1, arc: 0, t0: now, dur: 1, d: q.d }; });
      } else {
        var keep = [], changed = {};
        for (var k = 0; k < 4; k++) changed[k] = (hh + mm)[k] !== cur[k];
        var oldBy = {}, newBy = {};
        dots.forEach(function (q) { if (q.a1 > 0) { if (q.d >= 0 && changed[q.d]) (oldBy[q.d] = oldBy[q.d] || []).push(q); else keep.push(q); } });
        next.forEach(function (q) { if (q.d >= 0 && changed[q.d]) (newBy[q.d] = newBy[q.d] || []).push(q); });
        Object.keys(newBy).forEach(function (dk) {
          var olds = (oldBy[dk] || []).slice().sort(function () { return Math.random() - .5; }), news = newBy[dk];
          news.forEach(function (q, i) {
            var o = olds[i], delay = Math.random() * 380;
            if (o) keep.push({ x0: o.x1, y0: o.y1, x1: px(q.c), y1: px(q.r), a0: 1, a1: 1, s0: 1, s1: 1, arc: (Math.random() - .5) * cell * 6, t0: now + delay, dur: 1100, d: q.d });
            else keep.push({ x0: px(q.c) + (Math.random() - .5) * cell * 10, y0: px(q.r) - cell * (4 + Math.random() * 6), x1: px(q.c), y1: px(q.r), a0: 0, a1: 1, s0: .2, s1: 1, arc: 0, t0: now + 300 + delay, dur: 1000, d: q.d });
          });
          olds.slice(news.length).forEach(function (o) {     // übrige Punkte zerstieben
            keep.push({ x0: o.x1, y0: o.y1, x1: o.x1 + (Math.random() - .5) * cell * 8, y1: o.y1 + cell * (3 + Math.random() * 5), a0: 1, a1: 0, s0: 1, s1: .2, arc: 0, t0: now + Math.random() * 250, dur: 900, d: -2 });
          });
        });
        dots = keep;
      }
      cur = hh + mm;
      if (!raf) raf = requestAnimationFrame(draw);
    }
    return { set: set, kill: function () { cancelAnimationFrame(raf); el.innerHTML = ''; } };
  }

  // --- ASCII: Zeichen rattern wild durch und rasten dann ein ---
  function clockAscii(el) {
    var pre = document.createElement('pre'), cur = null, grid = null, settle = null, timer = 0, glitch = 0;
    var NOISE = '#$%&*+=?@01<>/\\|{}[]~^';
    pre.className = 'ascii'; el.appendChild(pre);
    function cellsFor(hh, mm) {
      var g = []; for (var r = 0; r < 7; r++) { g.push([]); for (var c = 0; c < COLS; c++) g[r].push(0); }
      litCells(hh, mm).forEach(function (q) { g[q.r][q.c] = 1; });
      return g;
    }
    function fit() { var w = el.clientWidth; pre.style.fontSize = (w / (COLS * 2 * 0.6)).toFixed(1) + 'px'; }
    function render(now) {
      var out = '', busy = false;
      for (var r = 0; r < 7; r++) {
        for (var c = 0; c < COLS; c++) {
          var s = settle && settle[r][c];
          if (s && now < s) { busy = true; out += NOISE[(Math.random() * NOISE.length) | 0] + NOISE[(Math.random() * NOISE.length) | 0]; }
          else out += grid[r][c] ? '##' : '  ';
        }
        out += '\n';
      }
      pre.textContent = out;
      return busy;
    }
    function loop() {
      if (render(performance.now())) timer = setTimeout(loop, 55);
      else { timer = 0; settle = null; }
    }
    function set(hh, mm, anim) {
      if (!pre.style.fontSize) fit();
      var g = cellsFor(hh, mm), now = performance.now();
      if (anim && grid) {
        settle = [];
        for (var r = 0; r < 7; r++) {
          settle.push([]);
          for (var c = 0; c < COLS; c++) settle[r].push((grid[r][c] || g[r][c]) && grid[r][c] !== g[r][c] || ((grid[r][c] || g[r][c]) && Math.random() < .12) ? now + 150 + Math.random() * 900 : 0);
        }
      }
      grid = g; cur = hh + mm;
      if (!timer) loop();
    }
    // ab und zu ein kleiner Glitch
    glitch = setInterval(function () {
      if (!grid || timer) return;
      var now = performance.now(); settle = [];
      for (var r = 0; r < 7; r++) { settle.push([]); for (var c = 0; c < COLS; c++) settle[r].push(grid[r][c] && Math.random() < .06 ? now + 120 + Math.random() * 200 : 0); }
      loop();
    }, 4200);
    return { set: set, kill: function () { clearTimeout(timer); clearInterval(glitch); el.innerHTML = ''; } };
  }

  // --- Fallblatt: Blätter klappen in 3D um wie am Bahnhof ---
  function clockFlap(el) {
    var wrap = document.createElement('div'), flaps = [], cur = null;
    wrap.className = 'flaps';
    for (var i = 0; i < 4; i++) {
      if (i === 2) { var col = document.createElement('div'); col.className = 'flap-colon'; col.innerHTML = '<i></i><i></i>'; wrap.appendChild(col); }
      var f = document.createElement('div'); f.className = 'flap';
      f.innerHTML = '<div class="h top"><span>0</span></div><div class="h bot"><span>0</span></div><div class="h ftop"><span>0</span></div><div class="h fbot"><span>0</span></div>';
      wrap.appendChild(f); flaps.push(f);
    }
    el.appendChild(wrap);
    function fit() { wrap.style.fontSize = (el.clientWidth / 6.2).toFixed(1) + 'px'; }
    function q(f, s) { return f.querySelector('.' + s + ' span'); }
    function set(hh, mm, anim) {
      if (!wrap.style.fontSize) fit();
      var v = hh + mm;
      flaps.forEach(function (f, i) {
        var n = v[i], o = cur ? cur[i] : n;
        if (!anim || n === o) { q(f, 'top').textContent = q(f, 'bot').textContent = q(f, 'ftop').textContent = q(f, 'fbot').textContent = n; f.className = 'flap'; return; }
        q(f, 'top').textContent = n; q(f, 'ftop').textContent = o; q(f, 'fbot').textContent = n; q(f, 'bot').textContent = o;
        f.className = 'flap'; void f.offsetWidth;
        setTimeout(function () { f.className = 'flap go'; }, i * 90);
        setTimeout(function () { q(f, 'bot').textContent = n; }, i * 90 + 620);
      });
      cur = v;
    }
    return { set: set, kill: function () { el.innerHTML = ''; } };
  }

  // --- Klassisch ---
  function clockClassic(el) {
    var d = document.createElement('div'); d.className = 'classic'; el.appendChild(d);
    return { set: function (hh, mm, anim) {
      d.textContent = hh + ':' + mm;
      d.style.fontSize = (el.clientWidth / 3.1).toFixed(1) + 'px';
      if (anim && d.animate) d.animate([{ opacity: .2, letterSpacing: '.1em' }, { opacity: 1, letterSpacing: '-0.05em' }], { duration: 900, easing: 'cubic-bezier(.2,.8,.2,1)' });
    }, kill: function () { el.innerHTML = ''; } };
  }

  var CLOCKS = { classic: clockClassic, matrix: clockMatrix, ascii: clockAscii, flap: clockFlap };
  var STYLES = [['classic', 'Klassisch'], ['matrix', 'Punktmatrix'], ['ascii', 'ASCII'], ['flap', 'Fallblatt']];
  SAVER.style = store('saverStyle', 'matrix');
  if (!store('glasSaver', false)) { save('glasSaver', true); if (THEME === 'glas') { SAVER.style = 'classic'; save('saverStyle', 'classic'); } }   // einmalig: ruhige Uhr zum Glas-Look
  var HOME_STYLE = store('homeStyle', 'classic');

  // ---------- Bildschirmschoner ----------
  var svClock = null, svMin = '', svTimer = 0;
  function hhmm() { var d = new Date(); return [pad(d.getHours()), pad(d.getMinutes())]; }
  function saverTick() {
    var t = hhmm(), d = new Date();
    if (t[0] + t[1] !== svMin) { var first = !svMin; svMin = t[0] + t[1]; svClock.set(t[0], t[1], !first); }
    txt('svDate', DAYS[d.getDay()] + ', ' + d.getDate() + '. ' + MONTHS[d.getMonth()]);
    txt('svWx', WX ? Math.round(WX.current.temperature_2m) + '°  ·  ' + (WMO[WX.current.weather_code] || '') : '');
    var h = d.getHours(), night = h >= 22 || h < 6, sv = $('saver');   // nachts gedimmt
    if (sv.classList.contains('night') !== night) sv.classList.toggle('night', night);
  }
  function saverDrift() {
    var x = (Math.random() * 2 - 1) * window.innerWidth * 0.08, y = (Math.random() * 2 - 1) * window.innerHeight * 0.1;
    $('svBox').style.transform = 'translate(' + Math.round(x) + 'px,' + Math.round(y) + 'px)';
  }
  function saverStart() {
    var host = $('svClock');
    if (svClock) svClock.kill();
    host.className = 'sv-clock st-' + SAVER.style;
    svClock = CLOCKS[SAVER.style](host); svMin = '';
    saverTick(); $('svBox').style.transform = '';
    clearInterval(driftTimer); clearInterval(svTimer);
    svTimer = setInterval(saverTick, 1000);
    driftTimer = setInterval(saverDrift, 25000);
    setTimeout(saverDrift, 2500);
  }
  if (!window.Hub) window.__hub = { rot: function () { rotStep(true); }, saver: function () { screenState = 'off'; document.body.className = 'off saver'; saverStart(); } };   // nur Browser-Vorschau
  function saverStop() { clearInterval(driftTimer); clearInterval(svTimer); if (svClock) { svClock.kill(); svClock = null; } }

  // Vorschau in den Einstellungen: jede Uhr zeigt alle 3,5 s ihren Effekt (Startseite + Schoner)
  var prev = [], prevTimer = 0, prevMin = 0;
  function previewGrid(gridId, cur, onPick, light) {
    var host = $(gridId); host.innerHTML = '';
    STYLES.forEach(function (st) {
      var b = document.createElement('button'); b.className = 'stile' + (cur === st[0] ? ' on' : '');
      b.innerHTML = '<div class="stile-screen' + (light ? ' light' : '') + '"><div class="stile-clock st-' + st[0] + '"></div></div><div class="stile-name">' + st[1] + '</div>';
      host.appendChild(b);
      b.addEventListener('click', function () {
        Array.prototype.forEach.call(host.querySelectorAll('.stile'), function (x) { x.className = 'stile'; });
        b.className = 'stile on pick'; onPick(st[0]);
      });
      prev.push(CLOCKS[st[0]](b.querySelector('.stile-clock')));
    });
  }
  function previewStart() {
    previewStop();
    previewGrid('styleGridHome', HOME_STYLE, function (k) { HOME_STYLE = k; save('homeStyle', k); homeClockStart(); }, true);
    previewGrid('styleGrid', SAVER.style, function (k) { SAVER.style = k; save('saverStyle', k); SAVER.mode = 'clock'; save('saverMode', 'clock'); }, false);
    var t = hhmm(); prevMin = +t[1];
    prev.forEach(function (c) { c.set(t[0], t[1], false); });
    prevTimer = setInterval(function () {
      prevMin = (prevMin + 1) % 60; var h = hhmm()[0];
      prev.forEach(function (c, i) { setTimeout(function () { c.set(h, pad(prevMin), true); }, (i % 4) * 140); });
    }, 3500);
  }
  function previewStop() { clearInterval(prevTimer); prev.forEach(function (c) { c.kill(); }); prev = []; }

  window.hubPresence = function (present) {
    if (present) wake();
    else if (FEAT.autoOff && !(openId === 'set' && (pane === 'pCam' || pane === 'pScr'))) sleep();
  };

  // Tippen auf den dunklen Bildschirm weckt ihn – ohne dass der Tipp etwas auslöst
  function swallow(e) {
    lastTouch = Date.now();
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
    var mn = 0;
    loops.push(setInterval(function () { if (!NAT_COVER || (++mn % 4) === 0) media(); }, 1000));   // unter der nativen Oberfläche reicht alle 4 s
  }
  function stopLoops() { loops.forEach(clearInterval); loops = []; }

  // Ohne Kamera: sekundengenau nach x Sekunden ohne Berührung
  var camRunning = false;
  var CAMP = {};
  var CAMPN = 0;
  setInterval(function () {   // auf der Startseite jede Sekunde (für den Schoner-Countdown), sonst alle 3 s
    if (!(PG.page === 0 && screenState === 'on') && (++CAMPN % 3)) return;
    var p = json(call('presenceInfo'), {}); p._t = Date.now(); CAMP = p;
    var r = !!p.running; if (r !== camRunning) { camRunning = r; if (PG.page === 0) gbarTick(); }
    saverCd();
  }, 1000);
  // Countdown bis zum Bildschirmschoner (oben rechts neben dem roten Kamera-Punkt)
  function saverCd() {
    var el = $('gCd'); if (!el || PG.page !== 0 || pgBusy()) return;
    var left;
    if (camRunning && CAMP.hold) left = CAMP.hold * 1000 - (CAMP.seenAgo || 0) - (Date.now() - (CAMP._t || Date.now()));
    else if (FEAT.autoOff && !playing) left = SAVER.sec * 1000 - (Date.now() - lastTouch);
    else left = -1;
    var t = left < 0 && !(camRunning || FEAT.autoOff) ? '' : left < 0 ? '0:00' : (Math.floor(left / 60000) + ':' + pad(Math.floor(left / 1000) % 60));
    if (playing && !camRunning) t = '♪';
    if (el.textContent !== t) el.textContent = t;
  }
  setInterval(function () {
    if (screenState !== 'on' || camRunning || playing || !FEAT.autoOff) return;
    if (openId === 'set' && pane === 'pScr') return;
    if (Date.now() - lastTouch >= SAVER.sec * 1000) sleep();
  }, 500);

  // ---------- Funktionen-Seite ----------
  var FEAT_JS = ['weather', 'sidebar', 'center', 'autoOff', 'crt', 'bob', 'wotd'];
  function featRender() {
    if ($('tftOn')) $('tftOn').className = 'switch' + (store('tft', true) ? ' on' : '');
    each('#twSeg button', function (b) { b.className = +b.getAttribute('data-v') === store('tw', 2) ? 'on' : ''; });
    $('fxOn').className = 'switch' + (store('fxOn', true) ? ' on' : '');
    $('natOn').className = 'switch' + (store('nativeUi', true) ? ' on' : '') + (window.Hub && call('nativeAvailable') === true ? '' : ' dim');
    $('fastPg').className = 'switch' + (store('fastPg', false) ? ' on' : '');
    FEAT_JS.forEach(function (k) { cls($('f_' + k), 'f_' + k, 'switch' + (FEAT[k] ? ' on' : '')); });
    var p = json(call('presenceInfo'), {}), u = json(call('updateInfo'), {});
    cls($('f_cam'), 'f_cam', 'switch' + (p.enabled ? ' on' : ''));
    cls($('f_face'), 'f_face', 'switch' + (p.faceOn !== false ? ' on' : '') + (p.enabled ? '' : ' dim'));
    cls($('f_motion'), 'f_motion', 'switch' + (p.motionOn !== false ? ' on' : '') + (p.enabled ? '' : ' dim'));
    each('#sensSeg button', function (b) { b.className = +b.getAttribute('data-v') === (p.sens == null ? 1 : p.sens) ? 'on' : ''; });
    cls($('f_upd'), 'f_upd', 'switch' + (u.auto ? ' on' : ''));
    each('#themeSeg button', function (b) { b.className = b.getAttribute('data-v') === THEME ? 'on' : ''; });
    each('#fxSeg button', function (b) { b.className = b.getAttribute('data-v') === FX.mode ? 'on' : ''; });
    txt('featHint', p.enabled && p.faceOn === false && p.motionOn === false ? 'Gesicht und Bewegung sind beide aus – die Kamera sieht dann niemanden und der Bildschirm geht nach der eingestellten Zeit aus.' : '');
  }
  function initFeat() {
    FEAT_JS.forEach(function (k) {
      $('f_' + k).addEventListener('click', function () {
        FEAT[k] = !FEAT[k]; save('feat', FEAT); featApply(); featRender();
        if (k === 'center') leftShift(mini);
        if (k === 'sidebar' && mini) { $('side').className = FEAT.sidebar ? 'side on' : 'side'; leftShift(true); }
      });
    });
    each('#themeSeg button', function (b) {
      b.addEventListener('click', function (e) {
        var r = b.getBoundingClientRect();
        setTheme(b.getAttribute('data-v'), r.left + r.width / 2, r.top + r.height / 2);
        featRender();
      });
    });
    $('wotdNow').addEventListener('click', function () { closeSheets(); setTimeout(showWotd, 400); });
    $('book').addEventListener('click', function () {
      var b = $('book'); b.className = 'book open';
      setTimeout(showWotd, 260); setTimeout(bookState, 600);
    });
    bookState(); setInterval(bookState, 60000);
    $('wotdOk').addEventListener('click', hideWotd);
    $('f_cam').addEventListener('click', function () { var p = json(call('presenceInfo'), {}); call('setPresence', !p.enabled); setTimeout(featRender, 150); });
    $('f_face').addEventListener('click', function () { var p = json(call('presenceInfo'), {}); call('setFace', p.faceOn === false); setTimeout(featRender, 100); });
    $('f_motion').addEventListener('click', function () { var p = json(call('presenceInfo'), {}); call('setMotion', p.motionOn === false); setTimeout(featRender, 100); });
    each('#sensSeg button', function (b) { b.addEventListener('click', function () { call('setMotionSens', +b.getAttribute('data-v')); setTimeout(featRender, 100); }); });
    $('f_upd').addEventListener('click', function () { var u = json(call('updateInfo'), {}); call('setAutoUpdate', !u.auto); setTimeout(featRender, 100); });
  }

  // Seltene Fremdwörter: [Wort, Wortart, Herkunft, Bedeutung, Beispiel]
  var WORDS = [
    ['Defenestration', 'Substantiv', 'lat. fenestra „Fenster“', 'Der Sturz oder Wurf aus dem Fenster.', 'Der Prager Fenstersturz gilt als berühmteste Defenestration der Geschichte.'],
    ['Petrichor', 'Substantiv', 'griech. pétra „Stein“ + ichór', 'Der erdige Geruch, wenn Regen auf trockenen Boden fällt.', 'Nach dem Gewitter lag Petrichor über dem ganzen Hof.'],
    ['Apophänie', 'Substantiv', 'griech. apophaínein „sichtbar machen“', 'Die Neigung, in zufälligen Dingen bedeutungsvolle Muster zu sehen.', 'Dass er im Kaffeesatz eine Botschaft las, war reine Apophänie.'],
    ['Lethologika', 'Substantiv', 'griech. léthe „Vergessen“ + lógos „Wort“', 'Wenn einem ein Wort partout nicht einfällt, obwohl man es kennt.', 'Mitten im Satz überfiel sie die Lethologika – das Wort lag ihr auf der Zunge.'],
    ['Tmesis', 'Substantiv', 'griech. tmésis „Zerschneiden“', 'Die Trennung eines zusammengesetzten Wortes durch Einschub.', '„Wo ich auch hingehe“ statt „wohin ich auch gehe“ ist eine Tmesis.'],
    ['Hendiadyoin', 'Substantiv', 'griech. „eins durch zwei“', 'Ein Begriff, der durch zwei gleichwertige Wörter ausgedrückt wird.', '„Grund und Boden“ oder „Hab und Gut“ sind klassische Hendiadyoine.'],
    ['Hapax legomenon', 'Substantiv', 'griech. „einmal Gesagtes“', 'Ein Wort, das in einem Text oder einer Sprache nur ein einziges Mal belegt ist.', 'Das rätselhafte Wort im alten Manuskript ist ein Hapax legomenon.'],
    ['Palimpsest', 'Substantiv', 'griech. pálin „wieder“ + psén „abschaben“', 'Ein Schriftstück, dessen alter Text abgeschabt und neu beschrieben wurde.', 'Unter UV-Licht wurde der ursprüngliche Text des Palimpsests sichtbar.'],
    ['Kryptomnesie', 'Substantiv', 'griech. kryptós „verborgen“ + mnéme „Gedächtnis“', 'Eine vergessene Erinnerung, die man unbewusst für eine eigene neue Idee hält.', 'Sein „neuer“ Song war Kryptomnesie – er hatte die Melodie als Kind gehört.'],
    ['apotropäisch', 'Adjektiv', 'griech. apotrépein „abwenden“', 'Unheil abwehrend.', 'Die Fratzen an der Kirche hatten eine apotropäische Wirkung.'],
    ['Kenotaph', 'Substantiv', 'griech. kenós „leer“ + táphos „Grab“', 'Ein Grabmal für jemanden, der woanders begraben oder verschollen ist.', 'Für die auf See gebliebenen Fischer errichtete das Dorf ein Kenotaph.'],
    ['Sinekure', 'Substantiv', 'lat. sine cura „ohne Sorge“', 'Ein gut bezahltes Amt fast ohne Arbeit.', 'Der Beiratsposten war eine reine Sinekure.'],
    ['Zeugma', 'Substantiv', 'griech. „Verbindung“', 'Ein Wort bezieht sich auf mehrere Satzteile, die eigentlich nicht zusammenpassen.', '„Er hob den Blick und die Stimmung“ ist ein Zeugma.'],
    ['Agnotologie', 'Substantiv', 'griech. ágnosis „Nichtwissen“', 'Die Lehre davon, wie Unwissen gezielt erzeugt und verbreitet wird.', 'Gestreute Zweifel an Studien sind ein Lehrbuchfall der Agnotologie.'],
    ['Akrasie', 'Substantiv', 'griech. akrasía „Unbeherrschtheit“', 'Gegen die eigene bessere Einsicht handeln – Willensschwäche.', 'Das dritte Stück Torte war pure Akrasie.'],
    ['Aporie', 'Substantiv', 'griech. aporía „Ratlosigkeit“', 'Eine scheinbar ausweglose Lage, in der sich ein Problem nicht lösen lässt.', 'Die Diskussion endete in einer Aporie.'],
    ['Ataraxie', 'Substantiv', 'griech. ataraxía „Unerschütterlichkeit“', 'Völlige Seelenruhe und Gelassenheit.', 'Selbst im Stau bewahrte sie stoische Ataraxie.'],
    ['Chrestomathie', 'Substantiv', 'griech. chrestós „nützlich“ + manthánein „lernen“', 'Eine Sammlung ausgewählter Textstellen zum Lernen.', 'Im Seminar arbeiteten wir mit einer Chrestomathie mittelhochdeutscher Texte.'],
    ['Eidetik', 'Substantiv', 'griech. eidos „Bild“', 'Die Fähigkeit, Gesehenes fast fotografisch genau im Gedächtnis zu behalten.', 'Dank Eidetik konnte er die Seite noch Tage später auswendig wiedergeben.'],
    ['Fanfaronade', 'Substantiv', 'frz. fanfaron „Prahler“', 'Großsprecherei, Prahlerei.', 'Seine Ankündigung entpuppte sich als leere Fanfaronade.'],
    ['Gerontokratie', 'Substantiv', 'griech. géron „Greis“ + krátos „Macht“', 'Die Herrschaft der Alten.', 'Im Verein herrschte eine regelrechte Gerontokratie.'],
    ['Inkunabel', 'Substantiv', 'lat. incunabula „Windeln, Wiege“', 'Ein Buch, das vor dem Jahr 1501 gedruckt wurde – ein „Wiegendruck“.', 'Die Bibliothek besitzt drei wertvolle Inkunabeln.'],
    ['Jeremiade', 'Substantiv', 'nach dem Propheten Jeremia', 'Ein langes, wehleidiges Klagelied.', 'Nach der Niederlage folgte eine Jeremiade über den Schiedsrichter.'],
    ['Kakistokratie', 'Substantiv', 'griech. kákistos „der Schlechteste“', 'Die Herrschaft der Unfähigsten.', 'Der Kommentator sprach spöttisch von einer Kakistokratie.'],
    ['Konfabulation', 'Substantiv', 'lat. confabulari „plaudern“', 'Gedächtnislücken werden unbewusst mit Erfundenem gefüllt.', 'Seine Kindheitsgeschichte war zum Teil Konfabulation.'],
    ['lukullisch', 'Adjektiv', 'nach dem Feldherrn Lucullus', 'Üppig und erlesen, besonders beim Essen.', 'Zum Jubiläum gab es ein lukullisches Buffet.'],
    ['Mäeutik', 'Substantiv', 'griech. maieutiké „Hebammenkunst“', 'Die sokratische Methode, Wissen durch geschicktes Fragen „herauszuholen“.', 'Der Lehrer setzte auf Mäeutik statt auf Frontalunterricht.'],
    ['makkaronisch', 'Adjektiv', 'ital. maccheroni', 'In einer komischen Mischsprache aus zwei Sprachen verfasst.', 'Das Gedicht war makkaronisch: halb Latein, halb Deutsch.'],
    ['Malapropismus', 'Substantiv', 'nach der Bühnenfigur Mrs. Malaprop', 'Die komische Verwechslung ähnlich klingender Wörter.', '„Das ist mir Jacke wie Hose … äh, Wurst wie Hose“ – ein schöner Malapropismus.'],
    ['numinos', 'Adjektiv', 'lat. numen „göttlicher Wille“', 'Göttlich, schauervoll und anziehend zugleich.', 'Im leeren Dom lag eine numinose Stille.'],
    ['Ochlokratie', 'Substantiv', 'griech. óchlos „Volksmenge“', 'Die Herrschaft des Pöbels.', 'Aristoteles warnte vor dem Abgleiten der Demokratie in die Ochlokratie.'],
    ['Paralipse', 'Substantiv', 'griech. paráleipsis „Unterlassung“', 'Etwas betonen, indem man vorgibt, es nicht zu erwähnen.', '„Von seinen Schulden will ich gar nicht erst reden“ ist eine Paralipse.'],
    ['Paronomasie', 'Substantiv', 'griech. „Wortumbildung“', 'Ein Wortspiel mit ähnlich klingenden Wörtern.', '„Eile mit Weile“ lebt von der Paronomasie.'],
    ['Peripetie', 'Substantiv', 'griech. peripéteia „plötzlicher Umschwung“', 'Der entscheidende Wendepunkt, besonders im Drama.', 'Mit dem Brief kommt die Peripetie des Stücks.'],
    ['Philippika', 'Substantiv', 'nach den Reden des Demosthenes gegen Philipp', 'Eine heftige Strafrede.', 'Der Chef hielt eine Philippika über Pünktlichkeit.'],
    ['Quisquilien', 'Substantiv', 'lat. quisquiliae „Abfall“', 'Belanglose Kleinigkeiten.', 'Lass uns nicht über Quisquilien streiten.'],
    ['Rabulistik', 'Substantiv', 'lat. rabula „Rechtsverdreher“', 'Spitzfindiges Wortverdrehen, um recht zu behalten.', 'Mit Rabulistik kam der Anwalt diesmal nicht durch.'],
    ['Schibboleth', 'Substantiv', 'hebr. „Ähre“', 'Ein Erkennungszeichen, an dem man Zugehörige einer Gruppe erkennt.', 'Für Franken ist das richtige Aussprechen von „Schäufele“ ein Schibboleth.'],
    ['Serendipität', 'Substantiv', 'nach dem Märchen „Die drei Prinzen von Serendip“', 'Eine zufällige, glückliche Entdeckung, nach der man gar nicht gesucht hat.', 'Das Penicillin verdanken wir purer Serendipität.'],
    ['Solipsismus', 'Substantiv', 'lat. solus „allein“ + ipse „selbst“', 'Die Auffassung, nur das eigene Ich existiere wirklich.', 'Sein Weltbild grenzte an Solipsismus.'],
    ['Stentorstimme', 'Substantiv', 'nach dem Herold Stentor bei Homer', 'Eine gewaltig laute Stimme.', 'Mit Stentorstimme rief er die Mannschaft zusammen.'],
    ['Sykophant', 'Substantiv', 'griech. sykophántes „Verleumder“', 'Ein Verleumder oder Denunziant.', 'Am Hof wimmelte es von Sykophanten.'],
    ['Thaumaturg', 'Substantiv', 'griech. thaumatourgós „Wundertäter“', 'Ein Wundertäter.', 'Der Mechaniker galt in der Werkstatt als Thaumaturg.'],
    ['Usurpator', 'Substantiv', 'lat. usurpare „sich aneignen“', 'Jemand, der die Macht unrechtmäßig an sich reißt.', 'Der Usurpator ließ sich selbst zum Kaiser krönen.'],
    ['Vademekum', 'Substantiv', 'lat. vade mecum „geh mit mir“', 'Ein handliches Nachschlagebuch für unterwegs.', 'Das kleine Heft ist sein Vademekum für Schaltpläne.'],
    ['Xenoglossie', 'Substantiv', 'griech. xénos „fremd“ + glóssa „Sprache“', 'Das angebliche Sprechen einer Sprache, die man nie gelernt hat.', 'Der Fall von Xenoglossie entpuppte sich als Schwindel.'],
    ['Adiaphora', 'Substantiv (Plural)', 'griech. adiáphoros „nicht unterschieden“', 'Dinge, die moralisch weder gut noch schlecht sind.', 'Für die Stoiker war Reichtum ein Adiaphoron.'],
    ['Anagnorisis', 'Substantiv', 'griech. „Wiedererkennung“', 'Der Moment im Drama, in dem eine Figur die Wahrheit erkennt.', 'In der Anagnorisis erkennt Ödipus, wer er wirklich ist.'],
    ['Antonomasie', 'Substantiv', 'griech. „Umbenennung“', 'Ein Name wird durch eine Umschreibung ersetzt – oder umgekehrt.', '„Der Korse“ für Napoleon ist eine Antonomasie.'],
    ['Bathos', 'Substantiv', 'griech. báthos „Tiefe“', 'Der unfreiwillig komische Absturz vom Erhabenen ins Banale.', 'Die feierliche Rede endete im Bathos: „… und der Kaffee ist alle.“'],
    ['Charivari', 'Substantiv', 'frz. charivari „Katzenmusik“', 'Ein lautes Durcheinander.', 'Auf dem Schulhof herrschte ein einziges Charivari.'],
    ['Desiderat', 'Substantiv', 'lat. desideratum „das Gewünschte“', 'Etwas Fehlendes, das dringend gebraucht wird.', 'Eine gute Anleitung ist hier ein echtes Desiderat.'],
    ['Diatribe', 'Substantiv', 'griech. diatribé „Zeitvertreib, Abhandlung“', 'Eine bissige Schmährede oder Streitschrift.', 'Der Kritiker veröffentlichte eine Diatribe gegen den Film.'],
    ['Epanalepse', 'Substantiv', 'griech. „Wiederaufnahme“', 'Die Wiederholung eines Wortes oder Satzteils zur Betonung.', '„Ich will, ich will, ich will!“ ist eine Epanalepse.'],
    ['eskamotieren', 'Verb', 'frz. escamoter „wegzaubern“', 'Etwas geschickt verschwinden lassen.', 'Der Zauberer eskamotierte die Münze vor allen Augen.'],
    ['exkulpieren', 'Verb', 'lat. ex + culpa „Schuld“', 'Jemanden von Schuld befreien, entlasten.', 'Das Video exkulpierte den Angeklagten.'],
    ['Gravamen', 'Substantiv', 'lat. „Last, Beschwerde“', 'Eine förmliche Beschwerde.', 'Die Mieter trugen ihr Gravamen beim Vermieter vor.'],
    ['Hypokorismus', 'Substantiv', 'griech. hypokorízesthai „Kosenamen geben“', 'Ein Kose- oder Verkleinerungsname.', '„Hansi“ ist ein Hypokorismus von Hans.'],
    ['Kalamität', 'Substantiv', 'lat. calamitas „Unglück“', 'Eine missliche, peinliche Lage.', 'Ohne Schlüssel vor der Tür – welche Kalamität!'],
    ['Kassiber', 'Substantiv', 'jidd. kessaw „Schreiben“', 'Eine heimlich geschmuggelte Nachricht, besonders aus dem Gefängnis.', 'Der Kassiber war im Buchrücken versteckt.'],
    ['Logorrhö', 'Substantiv', 'griech. lógos „Wort“ + rhein „fließen“', 'Unstillbarer Redefluss, Geschwätzigkeit.', 'Nach drei Espresso verfiel er in Logorrhö.'],
    ['Marginalie', 'Substantiv', 'lat. margo „Rand“', 'Eine Randbemerkung.', 'Die Marginalien im Buch stammen von seinem Großvater.'],
    ['Onomastik', 'Substantiv', 'griech. ónoma „Name“', 'Die Wissenschaft von den Eigennamen.', 'Die Onomastik erklärt, woher der Ortsname Gailbach stammt.'],
    ['Paraphe', 'Substantiv', 'frz. paraphe „Namenszug“', 'Ein abgekürzter Namenszug, ein Kürzel als Unterschrift.', 'Jede Seite des Vertrags trägt seine Paraphe.'],
    ['perorieren', 'Verb', 'lat. perorare „zu Ende reden“', 'Lang und laut, oft wichtigtuerisch reden.', 'Er perorierte eine halbe Stunde über Grillkohle.'],
    ['Prolepse', 'Substantiv', 'griech. prólepsis „Vorwegnahme“', 'Die Vorwegnahme eines späteren Ereignisses in einer Erzählung.', 'Schon im ersten Kapitel deutet eine Prolepse das Ende an.'],
    ['schwadronieren', 'Verb', 'von Schwadron (Reiterschar)', 'Wortreich und prahlerisch daherreden.', 'Am Stammtisch schwadronierte er über Politik.'],
    ['Soupçon', 'Substantiv', 'frz. „Verdacht, Hauch“', 'Ein Hauch, eine winzige Spur.', 'Die Soße braucht nur einen Soupçon Muskat.'],
    ['Tergiversation', 'Substantiv', 'lat. tergiversari „den Rücken kehren“', 'Ausflüchte, ausweichendes Hinhalten.', 'Genug der Tergiversation – ja oder nein?'],
    ['Uchronie', 'Substantiv', 'griech. ou „nicht“ + chrónos „Zeit“', 'Eine erfundene Alternativgeschichte („Was wäre, wenn …“).', 'Der Roman ist eine Uchronie, in der Rom nie untergegangen ist.'],
    ['Vexierbild', 'Substantiv', 'lat. vexare „quälen, necken“', 'Ein Suchbild, in dem eine Figur versteckt ist.', 'Erst nach Minuten fand er die Katze im Vexierbild.'],
    ['Zirkumlokution', 'Substantiv', 'lat. circumlocutio „Umschreibung“', 'Eine umständliche Umschreibung statt des direkten Wortes.', '„Das Örtchen, das man aufsucht“ – eine typische Zirkumlokution.'],
    ['Anakoluth', 'Substantiv', 'griech. anakólouthos „nicht folgerichtig“', 'Ein Satz, der grammatisch anders endet, als er begonnen hat.', '„Wer das liest – also ich finde das gut.“ ist ein Anakoluth.'],
    ['Litotes', 'Substantiv', 'griech. litótes „Schlichtheit“', 'Eine Hervorhebung durch Verneinung des Gegenteils.', '„Nicht schlecht!“ ist eine Litotes für „sehr gut“.'],
    ['Synekdoche', 'Substantiv', 'griech. „Mitverstehen“', 'Ein Teil steht für das Ganze – oder umgekehrt.', '„Ein Dach über dem Kopf“ meint mit Synekdoche ein ganzes Haus.'],
    ['Katachrese', 'Substantiv', 'griech. katáchresis „Missbrauch“', 'Ein schiefer Bildbruch durch unpassend kombinierte Metaphern.', '„Das Fass zum Überlaufen bringen und den Vogel abschießen“ ist eine Katachrese.'],
    ['Hagiographie', 'Substantiv', 'griech. hágios „heilig“ + gráphein „schreiben“', 'Eine Heiligenbeschreibung – oder eine übertrieben beschönigende Biografie.', 'Die Firmenchronik liest sich wie eine Hagiographie des Gründers.'],
    ['Epigone', 'Substantiv', 'griech. epígonos „Nachgeborener“', 'Ein unschöpferischer Nachahmer eines großen Vorbilds.', 'Nach dem Hit kamen dutzende Epigonen.'],
    ['Sophisterei', 'Substantiv', 'griech. sophistés „Weisheitslehrer“', 'Spitzfindige, haarspalterische Argumentation.', 'Das ist doch reine Sophisterei!'],
    ['Phosphen', 'Substantiv', 'griech. phós „Licht“ + phaínein „zeigen“', 'Lichtpunkte, die man sieht, ohne dass Licht ins Auge fällt – etwa beim Augenreiben.', 'Beim Augenreiben tanzten bunte Phosphene.'],
    ['hypnagog', 'Adjektiv', 'griech. hýpnos „Schlaf“ + agogós „führend“', 'Zum Einschlafen gehörend, im Halbschlaf auftretend.', 'Kurz vorm Einschlafen hörte er hypnagoge Stimmen.'],
    ['Sesquipedalismus', 'Substantiv', 'lat. sesquipedalis „anderthalb Fuß lang“', 'Die Vorliebe für extrem lange Wörter.', 'Behördensprache leidet unter chronischem Sesquipedalismus.'],
    ['Apokope', 'Substantiv', 'griech. apokopé „Abschneiden“', 'Der Wegfall eines Lauts am Wortende.', '„Ich hab“ statt „ich habe“ ist eine Apokope.'],
    ['Deixis', 'Substantiv', 'griech. deíxis „das Zeigen“', 'Der Bezug auf Ort, Zeit oder Person durch Zeigewörter wie „hier“ oder „jetzt“.', '„Komm mal her!“ funktioniert nur durch Deixis.'],
    ['Eklektizismus', 'Substantiv', 'griech. eklégein „auswählen“', 'Das Zusammenstellen von Elementen aus verschiedenen Stilen oder Lehren.', 'Die Einrichtung war ein charmanter Eklektizismus.'],
    ['Heuristik', 'Substantiv', 'griech. heurískein „finden“', 'Faustregeln und Methoden, um mit wenig Wissen zu brauchbaren Lösungen zu kommen.', 'Seine Heuristik: Wenn es brummt, erst mal die Sicherung prüfen.'],
    ['Teleologie', 'Substantiv', 'griech. télos „Ziel“', 'Die Lehre, dass Dinge auf einen Zweck oder ein Ziel ausgerichtet sind.', 'Die Frage „Wozu hat die Giraffe einen langen Hals?“ ist teleologisch gedacht.'],
    ['Bonmot', 'Substantiv', 'frz. „gutes Wort“', 'Eine treffende, geistreiche Bemerkung.', 'Mit einem Bonmot rettete er die angespannte Runde.'],
    ['Krethi und Plethi', 'Redewendung', 'hebr. Namen der Leibwache Davids', 'Alle möglichen Leute, jedermann (abwertend).', 'Zur Eröffnung kamen Krethi und Plethi.'],
    ['Panegyrikos', 'Substantiv', 'griech. „Festrede“', 'Eine überschwängliche Lobrede.', 'Die Abschiedsrede geriet zum Panegyrikos.']
  ];

  // ---------- Fremdwort des Tages (08:45) ----------
  var WOTD_H = 8, WOTD_M = 45;
  function dayKey(d) { return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
  function wordOfDay(d) {
    var day = Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(2026, 0, 1)) / 86400000);
    var i = ((day * 37) % WORDS.length + WORDS.length) % WORDS.length;
    return { w: WORDS[i], n: i + 1 };
  }
  var wotdTimer = 0;
  function showWotd() {
    var d = new Date(), o = wordOfDay(d), w = o.w, p = $('wotd'), card = $('wotdCard');
    save('wotdDay', dayKey(d));
    txt('wotdDate', 'Fremdwort des Tages · ' + d.getDate() + '. ' + MONTHS[d.getMonth()]);
    txt('wotdType', w[1] + '  ·  ' + w[2]);
    txt('wotdMean', w[3]);
    txt('wotdEx', '„' + w[4] + '“');
    txt('wotdNum', 'Nr. ' + o.n + ' von ' + WORDS.length);
    p.className = 'wotd on';
    // Wort entschlüsselt sich Buchstabe für Buchstabe
    var target = w[0], el = $('wotdWord'), t0 = performance.now(), NOISE = 'ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÜabcdefghijklmnopqrstuvwxyzäöü';
    var settle = []; for (var i = 0; i < target.length; i++) settle.push(500 + i * 70 + Math.random() * 220);
    clearInterval(wotdTimer);
    wotdTimer = setInterval(function () {
      var t = performance.now() - t0, out = '', done = true;
      for (var j = 0; j < target.length; j++) {
        if (t >= settle[j] || target[j] === ' ') out += target[j];
        else { done = false; out += NOISE[(Math.random() * NOISE.length) | 0]; }
      }
      el.textContent = out;
      if (done) { clearInterval(wotdTimer); p.className = 'wotd on done'; }
    }, 45);
  }
  // Punkt am Buch, solange das heutige Wort noch nicht angesehen wurde
  function bookState() {
    var b = $('book'); if (!b) return;
    b.className = 'book' + (store('wotdDay', '') !== dayKey(new Date()) ? ' new' : '');
  }
  function hideWotd() {
    clearInterval(wotdTimer);
    var p = $('wotd'), card = $('wotdCard');
    p.className = 'wotd on out';
    setTimeout(function () { p.className = 'wotd'; }, 650);
  }
  setInterval(function () {
    if (!FEAT.wotd) return;
    var d = new Date(), m = d.getHours() * 60 + d.getMinutes();
    if (m < WOTD_H * 60 + WOTD_M || d.getHours() >= 12) return;
    if (store('wotdDay', '') === dayKey(d) || $('wotd').className.indexOf('on') >= 0) return;
    if (screenState !== 'on') { call('poke'); wake(); setTimeout(showWotd, 1000); }
    else showWotd();
  }, 15000);

  // ---------- Wetter-Effekte: Regen & Schnee ----------
  // Performance: Die Tropfen werden EINMAL in ein Kachelbild gemalt. Danach verschieben sich nur zwei
  // Ebenen per CSS-transform → läuft komplett auf der Grafikeinheit, kein Neuzeichnen pro Frame.
  var FX = { mode: store('fxMode', 'auto'), kind: '', dark: null };
  function fxKind() {
    if (FX.mode === 'off') return '';
    if (FX.mode === 'rain' || FX.mode === 'snow') return FX.mode;
    if (!WX) return '';
    var k = wKind(WX.current.weather_code);
    return k === 'rain' ? 'rain' : k === 'storm' ? 'storm' : k === 'snow' ? 'snow' : '';
  }
  function fxTile(kind, seed, dark) {
    var S = 256, c = document.createElement('canvas'); c.width = c.height = S;
    var x = c.getContext('2d'), col = dark ? '235,228,215' : '42,37,30', r = seed;
    function rnd() { r = (r * 9301 + 49297) % 233280; return r / 233280; }
    if (kind === 'snow') {
      for (var i = 0; i < 18; i++) {
        x.fillStyle = 'rgba(' + col + ',' + (.18 + rnd() * .3).toFixed(2) + ')';
        var sx = rnd() * S, sy = rnd() * S, sr = 1.2 + rnd() * 2.4;
        for (var ex = -S; ex <= S; ex += S) for (var ey = -S; ey <= S; ey += S) { x.beginPath(); x.arc(sx + ex, sy + ey, sr, 0, 6.3); x.fill(); }
      }
    } else {
      x.lineWidth = 1.2; x.lineCap = 'round';
      for (var j = 0; j < (kind === 'storm' ? 13 : 8); j++) {
        var px = rnd() * S, py = rnd() * S, l = 26 + rnd() * 30;
        var a = (.07 + rnd() * .12).toFixed(2);
        for (var dx = -S; dx <= S; dx += S) for (var dy = -S; dy <= S; dy += S) {   // über die Kanten → nahtlos
          var g = x.createLinearGradient(0, py + dy, 0, py + dy + l);
          g.addColorStop(0, 'rgba(' + col + ',0)'); g.addColorStop(1, 'rgba(' + col + ',' + a + ')');
          x.strokeStyle = g; x.beginPath(); x.moveTo(px + dx, py + dy); x.lineTo(px + dx - l * .1, py + dy + l); x.stroke();
        }
      }
    }
    return c.toDataURL('image/png');
  }
  // Statische, winzige Tröpfchen auf der „Scheibe“ – einmal gemalt, bewegt sich nie
  function fxWet(dark) {
    var S = 300, c = document.createElement('canvas'); c.width = c.height = S;
    var x = c.getContext('2d'), col = dark ? '235,228,215' : '42,37,30';
    for (var i = 0; i < 26; i++) {
      x.fillStyle = 'rgba(' + col + ',' + (.05 + Math.random() * .08).toFixed(2) + ')';
      x.beginPath(); x.arc(Math.random() * S, Math.random() * S, .6 + Math.random() * 1.6, 0, 6.3); x.fill();
    }
    return c.toDataURL('image/png');
  }
  function fxInit() {
    var k = fxKind(), dark = document.documentElement.className.indexOf('dark') >= 0, host = $('fx');
    if (k === FX.kind && dark === FX.dark) return;
    FX.kind = k; FX.dark = dark;
    host.className = k ? 'fx fx-' + k : 'fx';
    if (!k) { host.innerHTML = ''; return; }
    if (k === 'snow') {
      host.innerHTML = '<div class="fxl l1"></div><div class="fxl l2"></div>';
      var l = host.querySelectorAll('.fxl');
      l[0].style.backgroundImage = 'url(' + fxTile(k, 7, dark) + ')';
      l[1].style.backgroundImage = 'url(' + fxTile(k, 91, dark) + ')';
      return;
    }
    // Regen: wenige Tropfen, die wie an einer Scheibe herunterlaufen (je ein kleines GPU-Element)
    var n = k === 'storm' ? 11 : 7, html = '<div class="wet"></div>';
    for (var i = 0; i < n; i++) {
      var x = (3 + (i + .5) / n * 92 + (Math.random() - .5) * 6).toFixed(1), dur = (7 + Math.random() * 7).toFixed(1), del = (-Math.random() * 14).toFixed(1);
      var sc = (.75 + Math.random() * .6).toFixed(2), path = i % 3 === 0 ? 'runB' : 'runA';
      html += '<i class="drop" style="left:' + x + '%;-webkit-animation:' + path + ' ' + dur + 's ' + del + 's infinite;animation:' + path + ' ' + dur + 's ' + del + 's infinite;"><b style="transform:scale(' + sc + ')"></b></i>';
    }
    if (k === 'storm') html += '<div class="fx-flash"></div>';
    host.innerHTML = html;
    host.querySelector('.wet').style.backgroundImage = 'url(' + fxWet(dark) + ')';
  }
  function fxPause(p) { var h = $('fx'); if (h && h.className) h.className = h.className.replace(' paused', '') + (p ? ' paused' : ''); }

  // ---------- Timer & Wecker ----------
  var TM = { set: store('tmSet', 300), end: store('tmEnd', 0), left: 0, ui: 0 };
  var AL = { h: store('alH', 7), m: store('alM', 0), on: store('alOn', false), last: '' };
  var ARC = 276.46, audio = null, beepT = 0;
  function tmLeft() { return TM.end ? Math.max(0, TM.end - Date.now()) : (TM.left || TM.set * 1000); }
  function mmss(ms) { var s = Math.ceil(ms / 1000), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); s = s % 60; return (h ? h + ':' + pad(m) : m) + ':' + pad(s); }
  function tmRender() {
    var left = tmLeft(), run = TM.end || TM.left, total = run ? (TM.total || TM.set * 1000) : 3600000, f = Math.max(0.0001, Math.min(1, left / total));
    $('tmArc').style.strokeDashoffset = (ARC * (1 - f)).toFixed(2);
    $('tmKnob').style.transform = 'rotate(' + (f * 360).toFixed(1) + 'deg)';
    txt('tmBig', mmss(left));
    txt('tmSub', TM.end ? 'läuft …' : TM.left ? 'pausiert' : 'Ring drehen zum Einstellen');
    txt('tmGo', TM.end ? 'Pause' : TM.left ? 'Weiter' : 'Start');
    $('tm').className = 'sheet open' + (TM.end || TM.left ? ' tm-running' : '');
  }
  function pillRender() {
    var p = $('tpill');
    if (TM.end) { txt('tpillTxt', mmss(tmLeft())); if (p.className !== 'tpill on') p.className = 'tpill on'; }
    else if (p.className !== 'tpill') p.className = 'tpill';
  }
  function tmStart() {
    unlockAudio();
    if (TM.end) { TM.left = tmLeft(); TM.end = 0; }
    else { if (!TM.left) TM.total = TM.set * 1000; TM.end = Date.now() + (TM.left || TM.set * 1000); TM.left = 0; }
    save('tmEnd', TM.end); save('tmTotal', TM.total || 0); tmRender(); pillRender();
  }
  function tmReset() { TM.end = 0; TM.left = 0; save('tmEnd', 0); tmRender(); pillRender(); }
  function setTm(sec) { if (TM.end || TM.left) return; TM.set = Math.max(10, Math.min(5940, sec)); save('tmSet', TM.set); tmRender(); }
  function unlockAudio() {
    try { if (!audio) audio = new (window.AudioContext || window.webkitAudioContext)(); if (audio.state === 'suspended') audio.resume(); } catch (e) {}
  }
  function beep() {
    if (!audio) return;
    var t = audio.currentTime;
    [0, .18, .36].forEach(function (d, i) {
      var o = audio.createOscillator(), g = audio.createGain();
      o.type = 'sine'; o.frequency.value = i === 2 ? 1320 : 880;
      g.gain.setValueAtTime(0, t + d); g.gain.linearRampToValueAtTime(.35, t + d + .02); g.gain.exponentialRampToValueAtTime(.001, t + d + .16);
      o.connect(g); g.connect(audio.destination); o.start(t + d); o.stop(t + d + .18);
    });
  }
  function ring(title, sub) {
    if (screenState !== 'on') { call('poke'); wake(); }
    txt('ringTitle', title); txt('ringSub', sub);
    $('ring').className = 'ring on';
    unlockAudio(); beep(); clearInterval(beepT); beepT = setInterval(beep, 1400);
  }
  function ringOff() { clearInterval(beepT); $('ring').className = 'ring'; }
  function alRender() {
    txt('alH', pad(AL.h)); txt('alM', pad(AL.m));
    cls($('alOn'), 'alOn', 'switch' + (AL.on ? ' on' : ''));
    var now = new Date(), t = new Date(now); t.setHours(AL.h, AL.m, 0, 0); if (t <= now) t.setDate(t.getDate() + 1);
    var mins = Math.round((t - now) / 60000);
    txt('alInfo', AL.on ? 'klingelt in ' + (mins >= 60 ? Math.floor(mins / 60) + ' Std ' : '') + (mins % 60) + ' Min' : '');
  }
  setInterval(function () {
    if (TM.end && Date.now() >= TM.end) { TM.end = 0; TM.left = 0; save('tmEnd', 0); pillRender(); if (openId === 'tm') tmRender(); ring('Zeit ist um', mmss(TM.total || TM.set * 1000) + ' Timer'); }
    else pillRender();
    if (AL.on) {
      var d = new Date(), k = dayKey(d) + ' ' + AL.h + ':' + AL.m;
      if (d.getHours() === AL.h && d.getMinutes() === AL.m && AL.last !== k) { AL.last = k; ring('Guten Morgen', 'Wecker ' + pad(AL.h) + ':' + pad(AL.m)); }
    }
  }, 1000);
  function initTimer() {
    TM.total = store('tmTotal', 0);
    if (TM.end && TM.end < Date.now()) { TM.end = 0; save('tmEnd', 0); }
    $('tbtn').addEventListener('click', function () { unlockAudio(); openSheet('tm'); });
    $('tpill').addEventListener('click', function () { openSheet('tm'); });
    $('tmGo').addEventListener('click', tmStart);
    $('tmReset').addEventListener('click', tmReset);
    each('#tmChips button', function (b) { b.addEventListener('click', function () { setTm(+b.getAttribute('data-m') * 60); }); });
    // Ring drehen: Winkel = Minuten (eine Runde = 60 Min)
    var r = $('tmRing');
    function fromXY(x, y) {
      if (TM.end || TM.left) return;
      var b = r.getBoundingClientRect(), a = Math.atan2(x - (b.left + b.width / 2), -(y - (b.top + b.height / 2)));
      var m = Math.round(((a + Math.PI * 2) % (Math.PI * 2)) / (Math.PI * 2) * 60) || 60;
      setTm(m * 60);
    }
    r.addEventListener('touchstart', function (e) { fromXY(e.touches[0].clientX, e.touches[0].clientY); e.preventDefault(); });
    r.addEventListener('touchmove', function (e) { fromXY(e.touches[0].clientX, e.touches[0].clientY); e.preventDefault(); });
    r.addEventListener('mousedown', function (e) {
      fromXY(e.clientX, e.clientY);
      function mv(ev) { fromXY(ev.clientX, ev.clientY); }
      function up() { document.removeEventListener('mousemove', mv); document.removeEventListener('mouseup', up); }
      document.addEventListener('mousemove', mv); document.addEventListener('mouseup', up);
    });
    each('[data-al]', function (b) {
      b.addEventListener('click', function () {
        var k = b.getAttribute('data-al');
        if (k === 'h+') AL.h = (AL.h + 1) % 24; if (k === 'h-') AL.h = (AL.h + 23) % 24;
        if (k === 'm+') AL.m = (AL.m + 5) % 60; if (k === 'm-') AL.m = (AL.m + 55) % 60;
        save('alH', AL.h); save('alM', AL.m); alRender();
      });
    });
    $('alOn').addEventListener('click', function () { AL.on = !AL.on; save('alOn', AL.on); unlockAudio(); alRender(); });
    $('ringOff').addEventListener('click', ringOff);
    each('#fxSeg button', function (b) {
      b.addEventListener('click', function () { FX.mode = b.getAttribute('data-v'); save('fxMode', FX.mode); FX.kind = 'x'; fxInit(); featRender(); });
    });
    pillRender();
  }

  // ---------- Bildschirmschoner-Einstellungen ----------
  var T_MIN = 5, T_MAX = 900;
  function fmtSec(v) { return v < 60 ? v + ' s' : Math.floor(v / 60) + ':' + pad(v % 60) + ' min'; }
  function secToP(v) { return Math.sqrt((v - T_MIN) / (T_MAX - T_MIN)); }
  function pToSec(p) { return Math.round(T_MIN + (T_MAX - T_MIN) * p * p); }
  var saveT = 0;
  function setSaverSec(v, fromDrag) {
    v = Math.max(T_MIN, Math.min(T_MAX, v));
    if (v === SAVER.sec && !fromDrag) return;
    var up = v > SAVER.sec;
    SAVER.sec = v;
    var el = $('tVal');
    el.textContent = fmtSec(v);
    if (el.animate) el.animate([{ transform: 'translateY(' + (up ? '-' : '') + '0.6vh)', opacity: .5 }, { transform: 'translateY(0)', opacity: 1 }], { duration: 220, easing: 'cubic-bezier(.2,.8,.3,1)' });
    scrRenderTrack();
    clearTimeout(saveT);
    saveT = setTimeout(function () { save('saverSec', SAVER.sec); call('setHold', SAVER.sec); }, 250);
    scrHint();
  }
  function scrRenderTrack() {
    var p = secToP(SAVER.sec);
    $('tFill').style.transform = 'scaleX(' + p.toFixed(4) + ')';
    $('tKnob').style.transform = 'translateX(' + ($('tTrack').clientWidth * p).toFixed(1) + 'px)';
  }
  function scrHint() {
    var cam = json(call('presenceInfo'), {}).running;
    txt('tHint', cam ? 'Geht ' + fmtSec(SAVER.sec) + ' nachdem niemand mehr vor der Kamera ist aus.'
                     : 'Geht nach ' + fmtSec(SAVER.sec) + ' ohne Berührung aus (Kamera ist aus). Läuft Musik, bleibt er an.');
  }
  function scrRender() {
    $('tVal').textContent = fmtSec(SAVER.sec);
    scrRenderTrack(); scrHint();
    each('#modeSeg button', function (b) { b.className = b.getAttribute('data-v') === SAVER.mode ? 'on' : ''; });
  }
  function initSaver() {
    call('setHold', SAVER.sec);
    var t = $('tTrack');
    function fromX(x) { var r = t.getBoundingClientRect(); setSaverSec(pToSec(Math.max(0, Math.min(1, (x - r.left) / r.width))), true); }
    t.addEventListener('touchstart', function (e) { fromX(e.touches[0].clientX); e.preventDefault(); });
    t.addEventListener('touchmove', function (e) { fromX(e.touches[0].clientX); e.preventDefault(); });
    t.addEventListener('mousedown', function (e) {
      fromX(e.clientX);
      function mv(ev) { fromX(ev.clientX); }
      function up() { document.removeEventListener('mousemove', mv); document.removeEventListener('mouseup', up); }
      document.addEventListener('mousemove', mv); document.addEventListener('mouseup', up);
    });
    // +/- : antippen = 1 s, gedrückt halten = immer schneller
    [['tMinus', -1], ['tPlus', 1]].forEach(function (d) {
      var b = $(d[0]), rep = 0, n = 0;
      function go() { setSaverSec(SAVER.sec + d[1] * (n > 25 ? 10 : n > 10 ? 5 : 1)); n++; rep = setTimeout(go, n < 3 ? 380 : 90); }
      function end() { clearTimeout(rep); n = 0; }
      b.addEventListener('touchstart', function (e) { e.preventDefault(); go(); });
      b.addEventListener('mousedown', go);
      ['touchend', 'touchcancel', 'mouseup', 'mouseleave'].forEach(function (ev) { b.addEventListener(ev, end); });
    });
    each('#modeSeg button', function (b) {
      b.addEventListener('click', function () { SAVER.mode = b.getAttribute('data-v'); save('saverMode', SAVER.mode); scrRender(); });
    });
    $('tTest').addEventListener('click', function () { closeSheets(); setTimeout(sleep, 350); });
    $('tTest2').addEventListener('click', function () { SAVER.mode = 'clock'; save('saverMode', 'clock'); closeSheets(); setTimeout(sleep, 350); });
  }

  // ---------- Einstellungen ----------
  var pane = 'pUpd', setTimer = 0;
  var STATES = { idle: 'Noch nicht geprüft', checking: 'Prüfe …', uptodate: 'Aktuell', available: 'Update verfügbar',
    downloading: 'Lädt herunter …', installing: 'Bitte „Installieren“ tippen', error: 'Fehler', permission: 'Erlaubnis nötig – „Zulassen“ aktivieren, dann nochmal' };
  var MIC = { idle: 'Bereit', recording: 'Nimmt auf … sprich was', playing: 'Spielt ab …', done: 'Fertig', error: 'Fehler' };

  var scrShown = false;
  function setOpen() { renderPane(); clearInterval(setTimer); setTimer = setInterval(renderPane, 400); }
  function setClose() { clearInterval(setTimer); call('camPreviewOff'); previewStop(); }
  function renderPane() {
    if (pane === 'pUpd') updRender();
    else if (pane === 'pCam') camRender();
    else if (pane === 'pDev') micRender();
    else if (pane === 'pScr' && !scrShown) { scrShown = true; scrRender(); }
    else if (pane === 'pClock' && !scrShown) { scrShown = true; previewStart(); }
    else if (pane === 'pFeat') featRender();
    else if (pane === 'pDevs' && !scrShown) { scrShown = true; devsRender(); }
    else if (pane === 'pAuto' && !scrShown) { scrShown = true; autoRender(); }
    tileRows($(pane));
  }

  function ago(t) {
    if (!t) return 'nie';
    var m = Math.round((Date.now() - t) / 60000);
    return m < 1 ? 'gerade eben' : m < 60 ? 'vor ' + m + ' Min' : 'vor ' + Math.round(m / 60) + ' Std';
  }
  function buildLabel(b) {   // '2026-12-11 23:40' → '11.12. 23:40'
    var m = /^\d{4}-(\d\d)-(\d\d) (\d\d:\d\d)/.exec(b || '');
    return m ? m[2] + '.' + m[1] + '. ' + m[3] : (b || '–');
  }
  // Ein Blick genügt: Was läuft, ist es aktuell, was passiert beim Tippen?
  function updStatus(u) {
    if (!u) return { k: 'off', head: 'Nicht verfügbar', sub: '', btn: 'Neu laden' };
    var g = json(call('guardInfo'), null);
    if (g && g.safe) return { k: 'warn', head: 'Sicherer Modus', sub: 'Nach mehreren Abstürzen läuft die eingebaute Oberfläche. Tippen startet wieder normal.', btn: 'Normal starten', safe: true };
    var appNew = u.remoteCode > u.code, uiNew = u.remoteUi && u.remoteUi !== UI_BUILD;
    if (u.state === 'checking') return { k: 'busy', head: 'Prüfe …', sub: 'Einen Moment', btn: 'Jetzt aktualisieren' };
    if (u.source === 'offline') return { k: 'warn', head: 'Offline-Kopie aktiv', sub: 'Kein Internet beim Start – das aktuelle Design kommt automatisch, sobald Netz da ist', btn: 'Online-Design laden' };
    if (u.sig && u.sig.indexOf('ungültig') >= 0) return { k: 'warn', head: 'Unterschrift ungültig', sub: 'Neues Design wurde abgelehnt – der letzte geprüfte Stand läuft weiter', btn: 'Nochmal prüfen' };
    if (u.state === 'error') return { k: 'warn', head: 'Prüfen hat nicht geklappt', sub: u.error || 'Internet prüfen', btn: 'Nochmal versuchen' };
    if (appNew) return { k: 'new', head: 'App ' + u.remoteName + ' ist da', sub: 'Tippen → lädt → einmal „Installieren“', btn: 'Jetzt aktualisieren' };
    if (uiNew) return { k: 'new', head: 'Neues Design ist da', sub: 'Tippen → lädt in 2 Sekunden', btn: 'Jetzt aktualisieren' };
    if (!u.lastCheck) return { k: 'busy', head: 'Noch nicht geprüft', sub: 'Tippen zum Prüfen', btn: 'Jetzt prüfen' };
    return { k: 'ok', head: 'Alles aktuell', sub: u.sig ? 'Neues kommt automatisch · Unterschrift geprüft' : 'Neues kommt automatisch', btn: 'Nochmal prüfen' };
  }
  function updRender() {
    var u = json(call('updateInfo'), null), st = updStatus(u);
    cls($('uHero'), 'uHero', 'uhero ' + st.k);
    txt('uHead', st.head); txt('uSub', st.sub); txt('uGoTxt', st.btn);
    if (!u) return;
    txt('uMine', u.version + (u.remoteCode > u.code ? '  →  ' + u.remoteName : ''));
    txt('uUi', buildLabel(UI_BUILD) + (u.source === 'offline' ? ' · offline' : ' · online') + (u.remoteUi && u.remoteUi !== UI_BUILD ? '  →  ' + buildLabel(u.remoteUi) : ''));
    txt('uLast', ago(u.lastCheck));
    txt('uNotes', u.notes || '');
    cls($('uAuto'), 'uAuto', 'switch' + (u.auto ? ' on' : ''));
  }

  function camRender() {
    var p = json(call('presenceInfo'), null);
    if (!p) return;
    cls($('pEnable'), 'pEnable', 'switch' + (p.enabled ? ' on' : ''));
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
    clearInterval(updTimer);
    var u = json(call('updateInfo'), null) || {};
    if (u.source === 'offline' || (u.remoteUi && u.remoteUi !== UI_BUILD)) { uiReload(); return; }
    updPhase = 'fail'; updBar(1);
    updSet('done closable', 'Alles aktuell', 'App ' + (u.version || '') + ' · Design vom ' + buildLabel(UI_BUILD));
    setTimeout(function () { if (updPhase === 'fail') closeUpd(); }, 2600);
  }
  function uiReload() {
    updPhase = 'ui';
    updSet('', 'Oberfläche wird geladen', 'Gleich geht\'s weiter …');
    updBar(0.15);
    setTimeout(function () { updBar(0.6); }, 250);
    setTimeout(function () { updBar(1); $('upd').className = 'upd on ready done'; }, 700);
    setTimeout(function () {
      var card = $('updCard');
      if (card.animate) card.animate([{ transform: 'scale(1)', opacity: 1 }, { transform: 'scale(1.06,.9)', opacity: 1, offset: .3 }, { transform: 'scale(.02,.02)', opacity: 0 }],
        { duration: 520, easing: 'cubic-bezier(.6,0,.4,1)', fill: 'forwards' });
      document.body.className = 'anim going-off';
    }, 1700);
    setTimeout(uiGo, 2500);
  }
  // Online-Design frisch laden: über die App (inkl. Offline-Rückfall), im Browser per Reload
  function uiGo() {
    save('justUpdated', UI_BUILD);
    if (window.Hub && H.uiReload) call('uiReload');
    else location.replace(location.href.split('?')[0] + '?t=' + Date.now());
  }
  // Automatik: neues Design laden, sobald niemand am Bildschirm tippt
  function uiWatch() {
    var u = json(call('updateInfo'), null);
    if (!u || !u.auto) return;
    var want = (u.remoteUi && u.remoteUi !== UI_BUILD) || u.source === 'offline';
    if (!want || updPhase || openId) return;
    if (screenState === 'on' && Date.now() - lastTouch < 45000) return;
    var key = 'uiTry:' + (u.remoteUi || 'off'), last = store(key, 0);
    if (Date.now() - last < 10 * 60000) return;      // nicht in Schleife laden, falls GitHub noch nachhängt
    save(key, Date.now());
    if (screenState === 'on') { document.body.className = 'anim going-off'; setTimeout(uiGo, 700); } else uiGo();
  }
  function uiHello() {
    call('uiReady', UI_BUILD);
    var was = store('justUpdated', '');
    if (was) { save('justUpdated', ''); var u = json(call('updateInfo'), null) || {}; setTimeout(function () { toast('✓ Aktualisiert · Design vom ' + buildLabel(UI_BUILD) + (u.source === 'offline' ? ' (offline)' : '')); }, 900); }
    setInterval(function () { safe('Auto-Update', uiWatch); }, 60000);
    setInterval(function () { call('beat'); }, 5000);   // Lebenszeichen für den Wächter
  }

  function closeUpd() {
    clearInterval(updTimer);
    var u = $('upd'), card = $('updCard'), btn = updFrom;
    function end() { u.className = 'upd'; updPhase = ''; pendingApp = null; pendingLaunch = null; }
    if (card.animate && btn) {
      card.animate([{ transform: 'none', opacity: 1 }, { transform: flipFrom(btn, card), opacity: 0 }],
        { duration: 420, easing: 'cubic-bezier(.6,0,.4,1)' }).onfinish = end;
      u.className = 'upd on';
    } else end();
  }

  function askInstall(inst, btn) {
    if (!window.Hub || !H.installApp) { toast('Erst den Hub aktualisieren (Einstellungen → Updates)'); return; }
    if (updPhase) return;
    updPhase = 'askapp'; updFrom = btn; shown = 0;
    var u = $('upd'), card = $('updCard');
    u.className = 'upd on ready ask';
    txt('updTitle', inst.name + ' installieren?'); txt('updSub', 'Wird direkt aus deinem Online-Ordner geladen.');
    $('updDo').textContent = 'Installieren';
    if (card.animate) card.animate([{ transform: flipFrom(btn, card) }, { transform: 'translate(0,0) scale(1.04,.97)', offset: .7 }, { transform: 'none' }], { duration: 620, easing: 'cubic-bezier(.2,.9,.3,1)' });
    pendingApp = inst;
  }
  var pendingApp = null, pendingLaunch = null;
  // Einmaliger Hinweis: SoundCloud läuft in NewPipe über den Dienst-Wechsel
  function scHint(btn, it) {
    if (updPhase) return;
    updPhase = 'askapp'; updFrom = btn;
    var u = $('upd'), card = $('updCard');
    u.className = 'upd on ready ask';
    txt('updTitle', 'SoundCloud in NewPipe');
    txt('updSub', 'Einmalig: In NewPipe links das Menü ☰ öffnen und oben „SoundCloud“ wählen. Zurück zu YouTube geht genauso.');
    $('updDo').textContent = 'Verstanden, öffnen';
    if (card.animate) card.animate([{ transform: flipFrom(btn, card) }, { transform: 'translate(0,0) scale(1.04,.97)', offset: .7 }, { transform: 'none' }], { duration: 620, easing: 'cubic-bezier(.2,.9,.3,1)' });
    pendingLaunch = it;
  }
  function startAppInstall() {
    var inst = pendingApp; pendingApp = null;
    updPhase = 'dl'; updStart = Date.now() - 1000;
    updSet('indet', inst.name + ' wird geladen', 'Einen Moment …');
    call('installApp', inst.file);
    clearInterval(updTimer);
    updTimer = setInterval(function () {
      var u = json(call('updateInfo'), null); if (!u) return;
      if (u.state === 'downloading') { if (u.progress >= 0) { updSet('', inst.name + ' wird geladen', 'Fast geschafft …'); updBar(u.progress / 100); } }
      else if (u.state === 'installing') { clearInterval(updTimer); updPhase = 'inst'; updSet('done closable', 'Bereit', 'Tippe gleich auf „Installieren“'); updBar(1); }
      else if (u.state === 'error') { clearInterval(updTimer); updPhase = 'fail'; updSet('fail closable', 'Hat nicht geklappt', u.error || 'Kein Internet?'); }
      else if (u.state === 'permission') { clearInterval(updTimer); updPhase = 'fail'; updSet('fail closable', 'Einmal erlauben', '„Unbekannte Apps“ für den Hub zulassen, dann nochmal tippen'); }
    }, 200);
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
    var g = json(call('guardInfo'), null);
    $('guardLog').textContent = g && g.log ? g.log : 'Noch keine Einträge';
    var d = json(call('deviceInfo'), null), h = '';
    if (!d) { $('devInfo').innerHTML = li('Info', 'Nicht verfügbar'); return; }
    h += li('Android', escH(d.android)) + li('Modell', escH(d.model));
    if (d.display) h += li('Bildschirm', escH(d.display));
    h += li('Seitenwechsel (zuletzt)', escH(FPS.last || store('fpsLast', '') || 'noch nicht gemessen'));
    if (d.fbBits) h += li('Farbtiefe (Framebuffer)', escH(d.fbBits) + ' Bit');
    if (d.fbMode) h += li('Anzeigemodus', escH(d.fbMode));
    if (d.fbName || d.fbDev) h += li('Display-Treiber', escH((d.fbName || '') + (d.fbDev ? ' · ' + d.fbDev : '')));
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
        setOverview(false, b);
        if (pane === 'pCam') call('camPreviewOff');
        pane = b.getAttribute('data-pane'); scrShown = false; if (pane !== 'pClock') previewStop();
        $(pane).className = 'pane on';
        if (pane === 'pDev') devRender();
        renderPane();
      });
    });
    $('uGo').addEventListener('click', function () {
      var g = json(call('guardInfo'), null);
      if (g && g.safe) { call('leaveSafeMode'); return; }
      runUpdate($('uGo'));
    });
    $('updClose').addEventListener('click', closeUpd);
    $('updLater').addEventListener('click', closeUpd);
    $('updDo').addEventListener('click', function () {
      if (pendingLaunch) { var it = pendingLaunch; pendingLaunch = null; save('scHint', true); closeUpd(); setTimeout(function () { launchFirst(it.pkgs, it.label); }, 300); return; }
      if (pendingApp) startAppInstall(); else uiReload();
    });
    $('uAuto').addEventListener('click', function () { call('setAutoUpdate', $('uAuto').className.indexOf(' on') < 0); updRender(); });
    $('pEnable').addEventListener('click', function () { call('setPresence', $('pEnable').className.indexOf(' on') < 0); camRender(); });
    $('camHint').addEventListener('click', function () { call('requestPerms'); });
    $('micBtn').addEventListener('click', function () { if (!micRun) call('micTest'); });
    $('devRefresh').addEventListener('click', devRender);
    document.addEventListener('keydown', onKey);
  }

  // ---------- Einstellungen: erst Übersicht mit großen Kacheln, dann die Seite ----------
  var NAVINFO = {
    pUpd: ['Neue Version, automatisch aktualisieren', '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>'],
    pFeat: ['Design, Startseite, Effekte', '<rect x="4" y="4" width="7" height="7"/><rect x="13" y="4" width="7" height="7"/><rect x="4" y="13" width="7" height="7"/><rect x="13" y="13" width="7" height="7"/>'],
    pScr: ['Ausschalten, Bildschirmschoner', '<rect x="3" y="5" width="18" height="12"/><path d="M9 20h6"/>'],
    pClock: ['Uhr-Stil für Start & Schoner', '<circle cx="12" cy="12" r="8"/><path d="M12 7v5l3 2"/>'],
    pCam: ['Anwesenheit per Kamera', '<rect x="3" y="7" width="18" height="12"/><circle cx="12" cy="13" r="3.5"/><path d="M8 7l1.5-3h5L16 7"/>'],
    pAuto: ['Lampen bei Anwesenheit, Drucker', '<path d="M12 3v3M5 6l2 2M19 6l-2 2"/><path d="M8 14a4 4 0 1 1 8 0c0 2-2 3-2 5h-4c0-2-2-3-2-5z"/>'],
    pDevs: ['Steckdosen, Drucker, Freischalten', '<rect x="5" y="4" width="14" height="16"/><circle cx="10" cy="11" r="1"/><circle cx="14" cy="11" r="1"/><path d="M10 16h4"/>'],
    pDev: ['Mikrofon, Infos, Protokoll', '<rect x="6" y="6" width="12" height="12"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/>'],
    pKeys: ['USB-Tasten testen', '<rect x="3" y="7" width="18" height="10"/><path d="M7 11h1M11 11h1M15 11h1M8 14h8"/>']
  };
  function setNavTiles() {
    each('.set-nav .nav', function (b) {
      if (b.__tile) return; b.__tile = true;
      var k = b.getAttribute('data-pane'), inf = NAVINFO[k] || ['', ''], name = b.textContent;
      b.setAttribute('data-name', name);
      b.innerHTML = '<svg class="nav-ic" viewBox="0 0 24 24">' + inf[1] + '</svg><span class="nav-name">' + escH(name) + '</span><span class="nav-desc">' + escH(inf[0]) + '</span>';
    });
  }
  function setOverview(on, btn) {
    setNavTiles();
    var el = $('set');
    if (on) { document.body.classList.add('set-ov'); txt('setTitle', 'Einstellungen'); }
    else { document.body.classList.remove('set-ov'); if (btn) { txt('setTitle', btn.getAttribute('data-name')); decode($('setTitle'), 300); } }
  }

  // ======================================================================
  //  STARTSEITE „LEITSTAND“: Uhr, Wetter, Drucker, Licht, Ticker
  // ======================================================================
  var HOME = { t: 0, sec: -1, tickTxt: '' };
  function homeTick() {
    if (pgBusy()) return;
    var d = new Date(), s = d.getSeconds();
    if (s !== HOME.sec) {
      HOME.sec = s;
      txt('hSecL', DAYS[d.getDay()] + ', ' + d.getDate() + '. ' + MONTHS[d.getMonth()]);
      var bar = $('hSec');
      if (s === 0) { bar.style.transition = 'none'; bar.style.transform = 'scaleX(0)'; void bar.offsetWidth; }
      bar.style.transition = 'transform 1s linear'; bar.style.transform = 'scaleX(' + ((s + 1) / 60).toFixed(4) + ')';
    }
  }
  // ---------- Echte kleine Lampen: Schirm, Lichtkegel, Glühen über die Kachel hinaus, Staub im Licht ----------
  var LAMPART_OK = false;
  function lampArtInit() {
    if (LAMPART_OK) return; LAMPART_OK = true;
    return;   // Glühen/Kegel kommen jetzt als fertige Bilder (cone.png) – nichts mehr beim Start rechnen
    // Licht einmal vorrechnen (mit feinem Rauschen gegen Farbstufen auf dem Board), danach nur noch Ein-/Ausblenden
    function paint(w, h, fn) {
      var c = document.createElement('canvas'); c.width = w; c.height = h;
      var x = c.getContext('2d'), img = x.createImageData(w, h), p = img.data;
      for (var y = 0; y < h; y++) for (var i = 0; i < w; i++) {
        var v = fn(i / (w - 1), y / (h - 1)), o = (y * w + i) * 4, n = (Math.random() - .5) * 3;
        p[o] = v[0]; p[o + 1] = v[1]; p[o + 2] = v[2]; p[o + 3] = Math.max(0, Math.min(255, v[3] * 255 + n));
      }
      x.putImageData(img, 0, 0);
      return c.toDataURL('image/png');
    }
    var glow = paint(192, 192, function (u, v) {
      var d = Math.sqrt((u - .5) * (u - .5) + (v - .5) * (v - .5)) * 2, a = Math.pow(Math.max(0, 1 - d), 2.4), t = Math.max(0, 1 - d * 3);
      return [255, 168 + 70 * t, 80 + 150 * t, a * .95];
    });
    var cone = paint(128, 128, function (u, v) {
      var half = .1 + v * .4, dx = Math.abs(u - .5), edge = Math.max(0, Math.min(1, (half - dx) / (half * .55)));
      return [255, 214, 150, Math.pow(1 - v, 1.4) * edge * .42];
    });
    var st = document.createElement('style');
    st.textContent = '.la-glow{background-image:url(' + glow + ')}.la-cone{background-image:url(' + cone + ')}';
    document.head.appendChild(st);
  }
  var LA_N = 0;
  function lampArt(name) {   // echte Pendelleuchte; Name auf den Schirm gedruckt; Lichtkegel = fertiges Bild (flüssig, keine Ringe)
    var id = 'laArc' + (++LA_N);
    return '<span class="la"><img class="la-cone2" src="cone.png" alt="">' +
      '<svg class="la-svg" viewBox="0 0 80 90"><line x1="40" y1="0" x2="40" y2="30" class="la-c"/><rect x="35.5" y="28" width="9" height="9" rx="2" class="la-k"/>' +
      '<path class="la-sh" d="M8 64C10 44 24 36 40 36C56 36 70 44 72 64Z"/><path class="la-hi" d="M14 58C18 46 28 41 40 41C46 41 52 43 56 46C44 44 26 48 14 58Z"/>' +
      '<ellipse class="la-in" cx="40" cy="64" rx="32" ry="4.5"/><ellipse class="la-b" cx="40" cy="65" rx="9" ry="3.6"/>' +
      '</svg><i class="la-fil"></i><i class="la-d d1"></i><i class="la-d d2"></i><i class="la-d d3"></i><i class="la-d d4"></i>' +
      '<span class="la-tag"><i></i><b>' + escH(name || '') + '</b></span></span>';
  }
  // Einschalten wie eine echte Lampe: kurzes Flackern, dann warmes Glühen
  function ignite(el) { el.classList.remove('ignite'); void el.offsetWidth; el.classList.add('ignite'); clearTimeout(el.__ig); el.__ig = setTimeout(function () { el.classList.remove('ignite'); }, 900); }

  function homeLamps() {
    var d = json(call('lamps'), null);
    if (!d) d = window.Hub ? [] : (LP.data && LP.data.length ? LP.data : [{ name: 'Werkbank', state: 1, online: true, ready: true, watt: 100, since: Date.now() - 4321000 }, { name: 'Decke', state: 0, online: true, ready: true, watt: 20 }, { name: 'Regal', state: 0, online: false, ready: true, watt: 40 }]);
    var host = $('hLamps');
    lampArtInit();
    if (host.children.length !== d.length) {
      var h = '';
      d.forEach(function (x, i) {
        h += '<button class="hl" data-i="' + i + '">' + lampArt(x.name) + '<b class="hl-n"></b><span class="hl-s"></span></button>';
      });
      host.innerHTML = h || '<div class="h-empty">Noch nicht freigeschaltet → Einstellungen → Geräte</div>';
      each('#hLamps .hl', function (b) {
        b.addEventListener('click', function () {
          var i = +b.getAttribute('data-i'), x = HOME.lamps && HOME.lamps[i]; if (!x || !x.ready) return;
          var on = x.state !== 1; call('lampSet', i, on); x.state = on ? 1 : 0; x.pending = true; if (on) { x.since = Date.now(); ignite(b); }
          if (!window.Hub) { x.pending = false; }
          b.classList.remove('hit'); void b.offsetWidth; b.classList.add('hit');
          homeLampPaint();
        });
      });
    }
    HOME.lamps = d; homeLampPaint();
  }
  function homeLampPaint() {
    var d = HOME.lamps || [], on = 0, w = 0;
    each('#hLamps .hl', function (b, i) {
      var x = d[i] || {}, st = !x.ready ? 'Nicht eingerichtet' : x.pending ? 'Schaltet …' : !x.online ? 'Offline' : x.state === 1 ? 'An' : 'Aus';
      if (x.state === 1) { on++; w += x.watt || 0; if (x.since > 0 && !x.pending && THEME !== 'glas') { var s = (Date.now() - x.since) / 1000 | 0; st += ' · ' + pad(s / 3600 | 0) + ':' + pad((s / 60 | 0) % 60) + ':' + pad(s % 60); } }
      if (b.__was === 0 && x.state === 1) ignite(b);   // z. B. von der Automatik eingeschaltet
      b.__was = x.state;
      var c = 'hl' + (x.state === 1 ? ' on' : '') + (!x.online ? ' off' : '') + (b.classList.contains('hit') ? ' hit' : '') + (b.classList.contains('ignite') ? ' ignite' : '');
      if (b.className !== c) b.className = c;
      var n = b.querySelector('.hl-n'), sp = b.querySelector('.hl-s'), nm = x.name || '', tp = b.querySelector('.la-t textPath');
      if (THEME === 'glas') st = !x.ready ? 'Nicht eingerichtet' : !x.online ? 'Offline' : '';   // an/aus sieht man an der Lampe
      if (n.textContent !== nm) n.textContent = nm;
      if (tp && tp.textContent !== nm) tp.textContent = nm;
      if (sp.textContent !== st) sp.textContent = st;
    });
    var a = AUTO && AUTO.rules ? AUTO.rules.filter(function (r) { return r && r.on; }).length : 0;
    txt('hLSum', d.length ? on + ' von ' + d.length + ' an' + (w ? ' · ~' + w + ' W' : '') + (a ? ' · Automatik aktiv' : '') : '');
  }
  function homePrinter() {
    var p = json(call('printer'), null);
    if (!p) p = window.Hub ? {} : { name: 'P2S', connected: true, ready: true, gcode_state: 'RUNNING', mc_percent: 62, mc_remaining_time: 47, subtask_name: 'Gehäuse_v8_Pult' };
    if (!PR.data || PG.page === 0) PR.data = p;
    var run = p.gcode_state === 'RUNNING', pct = p.mc_percent == null ? null : +p.mc_percent;
    var st = !p.ready ? 'NICHT EINGERICHTET' : !p.connected ? 'OFFLINE' : (PR_STATES[p.gcode_state] || p.gcode_state || '…');
    st = st.charAt(0) + st.slice(1).toLowerCase();
    txt('hPrSt', st);
    $('hPrSt').className = 'h-r' + (run ? ' live' : '') + (p.gcode_state === 'FAILED' ? ' bad' : '');
    txt('hPrPct', pct == null ? '–' : String(pct));
    txt('hPrFile', p.subtask_name ? String(p.subtask_name).replace(/_/g, ' ') : (p.ready ? 'Kein Druck' : 'Einstellungen → Geräte'));
    var rem = p.mc_remaining_time;
    if (rem != null && run) { var e = new Date(Date.now() + rem * 60000); txt('hPrEta', 'Fertig um ' + pad(e.getHours()) + ':' + pad(e.getMinutes()) + ' · noch ' + (rem >= 60 ? Math.floor(rem / 60) + ' h ' + (rem % 60) + ' min' : rem + ' min')); }
    else txt('hPrEta', p.gcode_state === 'FINISH' ? 'Fertig ✓' : '');
    var bar = $('hPrBar');
    if (!bar.children.length) bar.innerHTML = '<i></i>';
    var tf = 'scaleX(' + ((pct || 0) / 100).toFixed(3) + ')';
    if (bar.firstChild.style.transform !== tf) bar.firstChild.style.transform = tf;
    bar.className = 'h-seg' + (run ? ' run' : '');
    gbarTick();
  }
  // ---------- Sekunden-Leuchtpunkt: fährt in 60 s einmal um die Uhr-Kachel, mit kleinem Funkenschweif ----------
  // Die Bahn wird einmal als CSS-Keyframes berechnet → danach läuft alles auf der Grafikkarte (nur transform/opacity).
  function borderKf(name, W, H, R) {   // Bahn entlang eines abgerundeten Rechtecks, Start oben Mitte, im Uhrzeigersinn
    var segs = [['l', W / 2, 0, W - R, 0], ['a', W - R, R, -90, 0], ['l', W, R, W, H - R], ['a', W - R, H - R, 0, 90], ['l', W - R, H, R, H],
                ['a', R, H - R, 90, 180], ['l', 0, H - R, 0, R], ['a', R, R, 180, 270], ['l', R, 0, W / 2, 0]], path = [];
    segs.forEach(function (g) {
      if (g[0] === 'l') { for (var k = 0; k <= 4; k++) path.push([g[1] + (g[3] - g[1]) * k / 4, g[2] + (g[4] - g[2]) * k / 4]); }
      else { for (var j = 0; j <= 6; j++) { var an = (g[3] + (g[4] - g[3]) * j / 6) * Math.PI / 180; path.push([g[1] + R * Math.cos(an), g[2] + R * Math.sin(an)]); } }
    });
    var len = [0], i;
    for (i = 1; i < path.length; i++) len.push(len[i - 1] + Math.sqrt(Math.pow(path[i][0] - path[i - 1][0], 2) + Math.pow(path[i][1] - path[i - 1][1], 2)));
    var tot = len[len.length - 1], kf = '', last = -1;
    for (i = 0; i < path.length; i++) {
      var pc = Math.round(len[i] / tot * 10000) / 100; if (pc <= last) continue; last = pc;
      var t = 'translate3d(' + path[i][0].toFixed(1) + 'px,' + path[i][1].toFixed(1) + 'px,0)';
      kf += pc + '%{-webkit-transform:' + t + ';transform:' + t + '}';
    }
    var st = $('kf_' + name) || document.createElement('style'); st.id = 'kf_' + name;
    st.textContent = '@-webkit-keyframes ' + name + '{' + kf + '}@keyframes ' + name + '{' + kf + '}';
    if (!st.parentNode) document.head.appendChild(st);
  }
  // Drucker druckt: kleiner Funke läuft um die Pille oben rechts
  function pillRun(on) {
    var pill = $('gPill'), host = $('gRun');
    if (!host) { host = document.createElement('span'); host.id = 'gRun'; host.className = 'g-run'; host.innerHTML = '<i class="sr0"></i><i class="sr1"></i><i class="sr2"></i>'; pill.appendChild(host); }
    if (host.parentNode !== pill) pill.appendChild(host);
    on = on && THEME === 'glas';
    var key = on ? pill.offsetWidth + 'x' + pill.offsetHeight : '';
    if (key && key !== PILLRUN) { PILLRUN = key; borderKf('pillRun', pill.offsetWidth, pill.offsetHeight, pill.offsetHeight / 2); }
    if (host.classList.contains('on') !== on) host.classList.toggle('on', on);
  }
  var PILLRUN = '';
  // Wetter-Kachel: feine Tropfen bzw. Flocken, wenn es regnet oder schneit
  function wxFx() {
    var t = $('wtile'), host = $('wxFx');
    if (!t || THEME !== 'glas') return;
    if (!host) { host = document.createElement('div'); host.id = 'wxFx'; host.className = 'wxfx'; var h = ''; for (var i = 0; i < 9; i++) h += '<i class="w' + i + '"></i>'; host.innerHTML = h; t.appendChild(host); }
    var c = WX && WX.current ? WX.current.weather_code : 0;
    var k = (c >= 71 && c <= 77) || c === 85 || c === 86 ? 'snow' : ((c >= 51 && c <= 67) || (c >= 80 && c <= 82) || c >= 95) ? 'rain' : '';
    var cl = 'wxfx' + (k ? ' ' + k : '');
    if (host.className !== cl) host.className = cl;
  }
  function secRunInit() {
    var tile = document.querySelector('.h-clock'), host = $('secRun');
    if (!tile || !host || THEME !== 'glas') return;
    var W = tile.offsetWidth, H = tile.offsetHeight, R = Math.min(26, H / 4);
    if (!W || !H) return;
    borderKf('secRun', W, H, R);
    var h = '';
    for (var p = 0; p < 6; p++) h += '<i class="sr' + p + '"></i>';
    host.innerHTML = h;
    secRunSync();
  }
  function secRunSync() {   // auf die echte Sekunde stellen (negativer Start = schon unterwegs)
    var d = new Date(), t = d.getSeconds() + d.getMilliseconds() / 1000;
    each('#secRun i', function (e, k) {
      var lag = k * .16;
      e.style.webkitAnimationDelay = e.style.animationDelay = (-(t - lag)).toFixed(2) + 's';
    });
  }
  // ---------- Uhr-Kachel rechts: wechselnd Datum · Sonne · Drucker (weiches Überblenden, nur Deckkraft) ----------
  var ROT = { i: -1, t: 0 };
  function rotKinds() {
    var p = PR.data || {}, k = ['date', 'sun'];
    if (p.ready && p.connected && (p.gcode_state === 'RUNNING' || p.gcode_state === 'PAUSE')) k.push('pr');
    return k;
  }
  function rotFill(k) {
    var d = new Date();
    if (k === 'date') {
      txt('rDay', DAYS[d.getDay()]); txt('rDate', d.getDate() + '. ' + MONTHS[d.getMonth()]);
      var t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())), dn = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - dn);
      txt('rKw', 'KW ' + Math.ceil(((t - Date.UTC(t.getUTCFullYear(), 0, 1)) / 864e5 + 1) / 7));
    } else if (k === 'sun') {
      var rise = 0, set = 0;
      try { rise = +WX.daily.sunrise[0].slice(11, 13) * 60 + +WX.daily.sunrise[0].slice(14, 16); set = +WX.daily.sunset[0].slice(11, 13) * 60 + +WX.daily.sunset[0].slice(14, 16); } catch (e) {}
      if (!set) { rise = 8 * 60; set = 16 * 60 + 20; }
      var m = d.getHours() * 60 + d.getMinutes(), f = Math.max(0, Math.min(1, (m - rise) / (set - rise))), up = m >= rise && m <= set;
      var a = Math.PI * (1 - f), x = 110 + 96 * Math.cos(a), y = 86 - 72 * Math.sin(a);
      var dot = $('rSunDot'); dot.setAttribute('cx', x.toFixed(1)); dot.setAttribute('cy', y.toFixed(1)); dot.setAttribute('class', up ? 'up' : 'down');
      var hm = function (v) { return pad(v / 60 | 0) + ':' + pad(v % 60); };
      txt('rSun', up ? 'Untergang ' + hm(set) : (m < rise ? 'Aufgang ' + hm(rise) : 'Aufgang morgen ~' + hm(rise)));
    } else if (k === 'pr') {
      var p = PR.data || {}, pct = Math.max(0, Math.min(100, +p.mc_percent || 0)), C = 2 * Math.PI * 42;
      $('rRing').setAttribute('stroke-dasharray', (C * pct / 100).toFixed(1) + ' ' + C.toFixed(1));
      txt('rPct', pct + '%'); txt('rPr', p.gcode_state === 'PAUSE' ? 'Pause' : (p.mc_remaining_time ? 'noch ' + p.mc_remaining_time + ' min' : 'Drucker'));
    }
  }
  function rotStep(force) {
    if (PG.page !== 0 || screenState !== 'on' || pgBusy()) return;
    if (!force && Date.now() - ROT.t < 20000) return;
    ROT.t = Date.now();
    var kinds = rotKinds(); ROT.i = (ROT.i + 1) % kinds.length;
    var k = kinds[ROT.i];
    rotFill(k);
    each('#hRot .rot', function (e) { var on = e.getAttribute('data-k') === k; if (e.classList.contains('on') !== on) e.classList.toggle('on', on); });
  }
  function homeLoop() {
    if (PG.page !== 0 || screenState !== 'on' || openId || pgBusy()) return;
    safe('Licht', homeLamps); safe('Drucker', homePrinter);
  }
  function testPicShow() {
    closeSheets();
    each('.tp-row', function (r) {
      if (r.__done) return; r.__done = true;
      var c = r.getAttribute('data-c').split(','), h = '';
      for (var i = 0; i < 64; i++) { var f = i / 63; h += '<i style="background:rgb(' + Math.round(c[0] * f) + ',' + Math.round(c[1] * f) + ',' + Math.round(c[2] * f) + ')"></i>'; }
      r.innerHTML = h;
    });
    var st = '';
    [0, 8, 16, 24, 32, 48].forEach(function (v) { st += '<i style="background:rgb(' + v + ',' + v + ',' + v + ')"><b>' + v + '</b></i>'; });
    $('tpSteps').innerHTML = st;
    setTimeout(function () { $('testpic').className = 'testpic on'; }, 400);
  }
  function initHome() {
    gbarInit();
    setTimeout(function () { safe('Native', nativeInit); }, 300);
    document.body.classList.add('no-dock');
    setInterval(function () { if (PG.page === 0 && screenState === 'on') homeTick(); }, 250);
    setInterval(function () { rotStep(false); }, 2000); setTimeout(function () { rotStep(true); }, 1500);
    setTimeout(secRunInit, 800); setInterval(function () { if (PG.page === 0 && !pgBusy() && screenState === 'on') secRunSync(); }, 10 * 60000);
    window.addEventListener('resize', function () { setTimeout(secRunInit, 300); });
    autoLoad(); homeLoop();
    HOME.t = setInterval(homeLoop, 3000);
    $('hPr').addEventListener('click', function () { pgGo(P_PRINTER); });
    $('prArt').addEventListener('click', function () { camFullOpen($('prArt')); });
    $('camFx').addEventListener('click', camFullClose);
    // Dock: versteckt, kleiner Knopf unten rechts holt es hervor; nach 8 s Ruhe wieder weg
    var hideT = 0;
    function dockShow(on) {
      document.body.classList.toggle('dock-on', on);
      clearTimeout(hideT); if (on) hideT = setTimeout(function () { dockShow(false); }, 8000);
    }
    $('dockBtn').addEventListener('click', function (e) { e.stopPropagation(); dockShow(!document.body.classList.contains('dock-on')); });
    $('dock').addEventListener('click', function () { setTimeout(function () { dockShow(false); }, 400); });
    $('app').addEventListener('touchstart', function (e) {
      if (!document.body.classList.contains('dock-on')) return;
      if (e.target.closest && (e.target.closest('#dock') || e.target.closest('#dockBtn'))) { dockShow(true); return; }
      dockShow(false);
    }, { passive: true });
  }

  // ======================================================================
  //  WERKSTATT – Seiten zum Wischen: Lampen, Drucker, Plattenspieler, Welt
  // ======================================================================
  var PG = { page: 0, n: 5, drag: false, x0: 0, y0: 0, dx: 0, t0: 0, lock: '', raf: 0, from: 0, hideT: 0 };
  var PAGE_IDS = [null, 'pgLamps', 'pgPrinter', 'pgApps', 'pgDeck'];
  var P_LAMPS = 1, P_PRINTER = 2, P_APPS = 3, P_DECK = 4;   // Reihenfolge wie die Reiter oben
  var PG_EASE = 'transform .48s cubic-bezier(.22,.9,.28,1)';
  function pgEls() { if (!PG.els) PG.els = [$('home'), $('pgLamps'), $('pgPrinter'), $('pgApps'), $('pgDeck')]; return PG.els; }
  // Jede Seite ist eine eigene, bildschirmgroße Ebene. Nur die aktuelle und ihre Nachbarn
  // werden gezeichnet – alles andere ist unsichtbar und kostet nichts.
  var FPS = { last: '' };
  function fpsMeasure() {
    if (FPS.run || !window.requestAnimationFrame) return;
    FPS.run = true; var t0 = 0, prev = 0, n = 0, worst = 0;
    function f(t) {
      if (!t0) { t0 = prev = t; } else { n++; worst = Math.max(worst, t - prev); prev = t; }
      if (t - t0 < 480) requestAnimationFrame(f);
      else { FPS.run = false; if (n > 2) { FPS.last = Math.round(n * 1000 / (t - t0)) + ' Bilder/s · langsamstes ' + Math.round(worst) + ' ms'; save('fpsLast', FPS.last); } }
    }
    requestAnimationFrame(f);
  }
  // Klasse am <body> ändern heißt: ganze Seite neu durchrechnen. Im Glas-Look reicht ein Merker.
  function pgMoving(on) { PG.moving = on; if (THEME !== 'glas' && document.body.classList.contains('pg-moving') !== on) document.body.classList.toggle('pg-moving', on); }
  // ---------- Native Oberfläche (App ≥ 1.20): Start · Licht · Drucker · Apps zeichnet Android selbst ----------
  var NATIVE = false, NAT_COVER = null, NAT_CFG = '';
  function nativeInit() {
    NATIVE = !!window.Hub && call('nativeAvailable') === true && THEME === 'glas' && store('nativeUi', true);
    if (!NATIVE) { if (window.Hub && call('nativeAvailable') === true) call('nativeState', false, -1); return; }
    if (WX) call('nativeWx', JSON.stringify(WX));
    setInterval(nativeSync, 250);
    nativeSync();
  }
  function nativeSync() {
    if (!NATIVE) return;
    var pevOn = $('pev').className.indexOf(' on') >= 0, perfOn = $('perfBox').className.indexOf('on') >= 0, tp = $('testpic') && $('testpic').className.indexOf('on') >= 0;
    var cover = !openId && !pevOn && !perfOn && !tp && !CAM.full;   // Schoner, Wetter, Druck-Meldung zeichnet die native Oberfläche selbst
    if (cover !== NAT_COVER) { NAT_COVER = cover; document.documentElement.classList.toggle('natcover', cover); call('nativeState', cover, -1); }
    var sv = screenState === 'off' || screenState === 'goingOff' ? (SAVER.mode === 'clock' ? 'clock' : 'black') : '';
    var cfg = JSON.stringify({ tw: store('tw', 2), fx: store('fxOn', true), fastPg: store('fastPg', false), cam: store('cam', true), autoOff: !!FEAT.autoOff, saverSec: SAVER.sec, playing: !!playing, saver: sv, sm: SAVER.mode });
    if (cfg !== NAT_CFG) { NAT_CFG = cfg; call('nativeConfig', cfg); }
  }
  window.hubNative = {
    touch: function () { lastTouch = Date.now(); if (screenState !== 'on' && screenState !== 'waking') wake(); },
    open: function (id, arg) {
      if (id === 'wx') openWx();
      else if (id === 'auto') { openSheet('set'); setTimeout(function () { var b = document.querySelector('[data-pane="pAuto"]'); if (b) b.click(); }, 60); }
      else openSheet(id);
      nativeSync();
    },
    failed: function (msg) {   // native Oberfläche hatte einen Fehler → zurück zur Web-Ansicht, Hinweis zeigen
      save('nativeUi', false); NATIVE = false; NAT_COVER = null; document.documentElement.classList.remove('natcover');
      toast('Native Oberfläche hatte einen Fehler – alte Ansicht ist aktiv'); showErr('Native Oberfläche', { message: String(msg) });
    },
    app: function (k) { var it = DOCK[k], g = $('appGrid'); if (!it) return; appClick(it, g && g.children[k] || document.body); setTimeout(nativeSync, 50); },
    settings: function () { call('nativeSettings', natState()); },
    set: function (k, v) {   // Änderung aus den nativen Einstellungen – gleiche Wege wie die Web-Schalter
      try {
        if (k === 'tw') { save('tw', v); featApply(); }
        else if (k === 'fx') { save('fxOn', !!v); featApply(); }
        else if (k === 'fast') save('fastPg', !!v);
        else if (k === 'tft') { save('tft', !!v); featApply(); }
        else if (k === 'feat') { FEAT[v.k] = !!v.v; save('feat', FEAT); featApply(); }
        else if (k === 'fxMode') { FX.mode = v; save('fxMode', v); FX.kind = 'x'; fxInit(); }
        else if (k === 'saverSec') { setSaverSec(+v); save('saverSec', SAVER.sec); call('setHold', SAVER.sec); }
        else if (k === 'saverMode') { SAVER.mode = v; save('saverMode', v); }
        else if (k === 'cam') save('cam', !!v);
        else if (k === 'pres') call('setPresence', !!v);
        else if (k === 'face') call('setFace', !!v);
        else if (k === 'motion') call('setMotion', !!v);
        else if (k === 'sens') call('setMotionSens', +v);
        else if (k === 'autoUpd') call('setAutoUpdate', !!v);
        else if (k === 'rule') { autoLoad(); var r = ruleOf(v.i); r.on = !!v.on; r.off = +v.off; r.dark = !!v.dark; autoPush(); }
        else if (k === 'blink') { autoLoad(); AUTO.blink = +v; autoPush(); }
        else if (k === 'notify') { autoLoad(); AUTO.notify = !!v; autoPush(); }
        else if (k === 'blinkTest') call('blinkTest');
        else if (k === 'update') { var g = json(call('guardInfo'), null); if (g && g.safe) call('leaveSafeMode'); else runUpdate($('uGo')); }
        else if (k === 'saverTest') setTimeout(sleep, 300);
        else if (k === 'web') { openSheet('set'); if (v) setTimeout(function () { var b = document.querySelector('[data-pane="' + v + '"]'); if (b) b.click(); }, 60); }
      } catch (e) { showErr('Einstellung ' + k, e); }
      setTimeout(function () { call('nativeSettings', natState()); nativeSync(); }, 120);
    }
  };
  function natState() {
    var u = json(call('updateInfo'), null), p = json(call('presenceInfo'), {}), a = autoLoad(), st = updStatus(u), d = json(call('deviceInfo'), null), g = json(call('guardInfo'), null);
    return JSON.stringify({
      upd: { k: st.k, head: st.head, sub: st.sub, btn: st.btn, app: u ? u.version + (u.remoteCode > u.code ? '  →  ' + u.remoteName : '') : '–',
             ui: buildLabel(UI_BUILD), last: u ? ago(u.lastCheck) : '–', notes: u && u.notes || '', auto: !!(u && u.auto) },
      tw: store('tw', 2), fx: store('fxOn', true), fast: store('fastPg', false), tft: store('tft', true), feat: FEAT, fxMode: FX.mode,
      saverSec: SAVER.sec, saverMode: SAVER.mode, cam: store('cam', true),
      pres: { enabled: !!p.enabled, face: p.faceOn !== false, motion: p.motionOn !== false, sens: p.sens == null ? 1 : p.sens, running: !!p.running },
      auto: { rules: a.rules || [], active: a.active || [], blink: a.blink, notify: a.notify !== false, dark: !!a.isDark, darkFrom: a.darkFrom || '', darkTo: a.darkTo || '', present: !!a.present, note: a.note ? a.note + ' · ' + ago(a.at) : '–' },
      lamps: lampNames(),
      sys: d ? { android: d.android, model: d.model, display: d.display || '', log: g && g.log ? String(g.log).split('\n').slice(-6).join('\n') : '' } : null
    });
  }
  // ---------- Leistungstest: misst Bilder/s im Ruhezustand und beim Wischen, mit und ohne Effekte ----------
  function frames(ms, cb) {
    var t0 = 0, prev = 0, n = 0, worst = 0;
    function f(t) {
      if (!t0) { t0 = prev = t; } else { n++; worst = Math.max(worst, t - prev); prev = t; }
      if (t - t0 < ms) requestAnimationFrame(f); else cb(Math.round(n * 1000 / (t - t0)), Math.round(worst));
    }
    requestAnimationFrame(f);
  }
  function perfTest() {
    closeSheets();
    var out = [], fx0 = store('fxOn', true), fast0 = store('fastPg', false), html = document.documentElement;
    var gl = '–';
    try { var c = document.createElement('canvas'), g = c.getContext('webgl') || c.getContext('experimental-webgl');
      if (g) { var di = g.getExtension('WEBGL_debug_renderer_info'); gl = di ? g.getParameter(di.UNMASKED_RENDERER_WEBGL) : g.getParameter(g.RENDERER); } else gl = 'kein WebGL (Grafik läuft evtl. ohne GPU)'; } catch (e) { gl = 'Fehler'; }
    var m = /Chrome\/([0-9.]+)/.exec(navigator.userAgent);
    out.push('WebView: Chrome ' + (m ? m[1] : '?'));
    out.push('Grafik: ' + gl);
    out.push('Pixel: ' + screen.width + '×' + screen.height + ' · Faktor ' + (window.devicePixelRatio || 1));
    var cp = json(call('presenceInfo'), {}); out.push('Kamera-Anwesenheit: ' + (cp.running ? 'läuft' : 'aus'));
    save('fastPg', false);
    $('pbHead').textContent = 'Leistungstest läuft … nicht berühren'; $('pbOut').textContent = ''; $('perfBox').className = 'perfbox on run';
    pgGo(0);
    var steps = [
      function (n) { setTimeout(function () { frames(2000, function (f, w) { out.push('Ruhe, Effekte an: ' + f + ' B/s (max ' + w + ' ms)'); n(); }); }, 800); },
      function (n) { pgGo(1); frames(600, function (f, w) { out.push('Wischen → Licht: ' + f + ' B/s (max ' + w + ' ms)'); setTimeout(n, 400); }); },
      function (n) { pgGo(0); frames(600, function (f, w) { out.push('Wischen → Start: ' + f + ' B/s (max ' + w + ' ms)'); setTimeout(n, 400); }); },
      function (n) { if (!html.classList.contains('nofx')) html.classList.add('nofx'); setTimeout(function () { frames(2000, function (f, w) { out.push('Ruhe, Effekte aus: ' + f + ' B/s (max ' + w + ' ms)'); n(); }); }, 500); },
      function (n) { pgGo(1); frames(600, function (f, w) { out.push('Wischen ohne Effekte: ' + f + ' B/s (max ' + w + ' ms)'); setTimeout(n, 400); }); },
      function (n) { pgGo(0); setTimeout(n, 700); }
    ];
    var i = 0;
    (function next() {
      if (i < steps.length) { steps[i++](next); return; }
      save('fastPg', fast0); if (fx0) html.classList.remove('nofx');
      out.push('', '60 = perfekt · 30 = ok · unter 20 ruckelt');
      $('pbHead').textContent = 'Leistungstest – Ergebnis'; $('pbOut').textContent = out.join('\n'); $('perfBox').className = 'perfbox on';
      save('perfLast', out.join(' | '));
    })();
  }
  function pgBusy() { return PG.drag || PG.moving || NAT_COVER === true; }   // native Oberfläche liegt drüber → Web-Seiten ruhen
  function pgApply(anim) {
    var w = window.innerWidth, els = pgEls(), lo = Math.min(PG.page, PG.from) - 1, hi = Math.max(PG.page, PG.from) + 1;
    if (!anim) { lo = PG.page - 1; hi = PG.page + 1; }
    var keep = THEME === 'glas', tr = anim && !store('fastPg', false) ? PG_EASE : 'none';
    for (var i = 0; i < els.length; i++) {
      var e = els[i], vis = keep || (i >= lo && i <= hi);
      if (vis) {
        if (e.style.visibility !== 'visible') e.style.visibility = 'visible';
        if (e.__tr !== tr) { e.__tr = tr; e.style.transition = tr; }
        var x = Math.round((i - PG.page) * w + PG.dx);
        if (e.__x !== x) { e.__x = x; e.style.transform = 'translate3d(' + x + 'px,0,0)'; }
      } else if (e.style.visibility !== 'hidden') { e.style.visibility = 'hidden'; e.__tr = 'none'; e.style.transition = 'none'; }
    }
    if (!keep) {
      $('side').style.opacity = PG.page === 0 && !PG.dx ? '' : '0';
      var fx = $('fx'); if (fx) { var off = PG.page !== 0 || !!PG.dx; if (fx.classList.contains('pg-off') !== off) fx.classList.toggle('pg-off', off); }
    }
    if (anim) {   // nach der Fahrt: Seiten außerhalb wieder ausblenden
      clearTimeout(PG.hideT);
      PG.hideT = setTimeout(function () { PG.from = PG.page; pgApply(false); pgMoving(false); PG.drag = false; if (PG.gbarLater) { PG.gbarLater = false; gbarTick(); } }, 520);
    }
  }
  // ---------- Glas-Look: Kopfzeile mit Begrüßung, Reitern und Status-Pille ----------
  var GTABS = [[0, 'Start'], [P_LAMPS, 'Licht'], [P_PRINTER, 'Drucker'], [P_APPS, 'Apps']];
  function gbarInit() {
    var h = '';
    GTABS.forEach(function (t) { h += '<button data-p="' + t[0] + '">' + t[1] + '</button>'; });
    $('gTabs').innerHTML = h;
    each('#gTabs button', function (b) { b.addEventListener('click', function () { pgGo(+b.getAttribute('data-p')); }); });
    $('gPill').addEventListener('click', function () {
      if (PG.page === 0 && $('gPill').__pr) pgGo(P_PRINTER);
      else if (PG.page === P_LAMPS && $('gPill').__all) { $($('gPill').__all).click(); setTimeout(gbarTick, 400); }
    });
    gbarSync(); gbarTick(); setInterval(gbarTick, 15000);
  }
  function gbarSync() { each('#gTabs button', function (b) { var on = +b.getAttribute('data-p') === PG.page; if (b.classList.contains('on') !== on) b.classList.toggle('on', on); }); PG.gbarLater = true; }
  function gbarTick() {
    if (pgBusy()) { PG.gbarLater = true; return; }
    var d = new Date(), hr = d.getHours();
    txt('gHi', (hr < 5 ? 'Gute Nacht' : hr < 11 ? 'Guten Morgen' : hr < 17 ? 'Hallo' : 'Guten Abend') + ', Max');
    txt('gDate', DAYS[d.getDay()].slice(0, 2) + ', ' + d.getDate() + '. ' + MONTHS[d.getMonth()] + ' · Werkstatt');
    var p = PR.data || {}, pr = PG.page === 0 && p.ready && p.connected && (p.gcode_state === 'RUNNING' || p.gcode_state === 'PAUSE' || p.gcode_state === 'FINISH' || p.gcode_state === 'FAILED');
    var t = '';
    if (pr) t = 'Drucker ' + (p.gcode_state === 'FINISH' ? 'fertig' : p.gcode_state === 'FAILED' ? 'Fehler' : p.gcode_state === 'PAUSE' ? 'Pause' : (p.mc_percent || 0) + ' %');
    else if (PG.page !== 0 && PG.page !== P_LAMPS && WX && WX.current) t = Math.round(WX.current.temperature_2m) + '° · ' + (WMO[WX.current.weather_code] || '');
    var h = escH(t), all = '';
    if (PG.page === P_LAMPS && LP.data && LP.data.length) {   // Licht-Seite: Pille = „Alle aus“ / „Alle an“
      var anyOn = LP.data.some(function (x) { return x.state === 1; });
      all = anyOn ? 'lampAllOff' : 'lampAllOn'; h = anyOn ? 'Alle aus' : 'Alle an';
    }
    $('gPill').__all = all;
    if (($('gPill').className.indexOf('act') >= 0) !== !!all) $('gPill').className = 'g-pill' + (all ? ' act' : '');
    if (PG.page === 0) {   // Kamera-Hinweis: roter Punkt, solange die Kamera gerade benutzt wird
      var cam = (window.Hub ? camRunning : true);
      h += (h ? '<span class="g-sep"></span>' : '') + (cam ? '<i class="g-rec"></i>' : '') + '<span class="g-cd" id="gCd"></span>';
    }
    $('gPill').__pr = !!pr;
    var running = PG.page === 0 && !!pr && p.gcode_state === 'RUNNING';
    if ($('gPill').__h !== h) { $('gPill').__h = h; $('gPill').innerHTML = h; PILLRUN = ''; saverCd(); }
    pillRun(running);
    $('gPill').style.visibility = h ? '' : 'hidden';
  }
  function pgGo(i) {
    i = Math.max(0, Math.min(PG.n - 1, i));
    var changed = i !== PG.page;
    PG.from = PG.page; PG.page = i; PG.dx = 0;
    if (THEME !== 'glas') document.body.classList.toggle('on-home', i === 0);
    pgMoving(true);
    pgApply(true);
    if (changed) fpsMeasure();
    each('#dots i', function (d, k) { d.className = k === i ? 'on' : ''; });
    $('dotBar').style.transform = 'translate3d(' + (i * 17) + 'px,0,0)';
    gbarSync();
    clearTimeout(PG.enterT);
    if (changed) PG.enterT = setTimeout(function () { if (PG.page === i) pgEnter(i); }, THEME === 'glas' ? 560 : 60);   // Arbeit erst nach der Fahrt – nichts stört die Bewegung
  }
  // Überschrift „entschlüsselt“ sich beim Hereinkommen – wie am PC (nur Text, kostet nichts)
  var GLYPHS = '#%&*+=/<>?01ABCDEFKLMNPRSTWXZ';
  function decode(el, dur) {
    return;   // ruhiger Stil: kein Entschlüsseln
    if (!el || el.__dec) return;
    var full = el.getAttribute('data-txt') || el.textContent; el.setAttribute('data-txt', full);
    var t0 = Date.now(); dur = dur || 420; el.__dec = true;
    (function step() {
      var k = Math.min(1, (Date.now() - t0) / dur), n = Math.floor(full.length * k), out = full.slice(0, n);
      for (var i = n; i < full.length; i++) out += full[i] === ' ' ? ' ' : GLYPHS[(Math.random() * GLYPHS.length) | 0];
      el.textContent = out;
      if (k < 1) setTimeout(step, 40); else { el.textContent = full; el.__dec = false; }
    })();
  }
  function pgEnter(i) {
    if (i === 0) setTimeout(homeLoop, 60);
    lampsLoop(i === P_LAMPS); printerLoop(i === P_PRINTER); deckLoop(i === P_DECK);
    var id = PAGE_IDS[i];
    if (id && THEME !== 'glas') { var el = $(id); el.className = 'page'; void el.offsetWidth; el.className = 'page enter'; decode(el.querySelector('.pg-title')); }
  }
  function initPager() {
    var d = $('dots'), h = '';
    for (var i = 0; i < PG.n; i++) h += '<i' + (i === 0 ? ' class="on"' : '') + '></i>';
    d.innerHTML = '<span class="dots-in">' + h + '<b id="dotBar"></b></span>';
    each('#dots i', function (el, k) { el.addEventListener('click', function () { pgGo(k); }); });
    var app = $('app');
    function inZone(t) { return !openId && screenState === 'on' && !(t.closest ? t.closest('.dock, .sheet, .upd, .wotd, .ring, .side, .tt, .slider-tile, .news-list, .wx-hours, .tm-ring') : null); }
    app.addEventListener('touchstart', function (e) {
      if (!inZone(e.target)) return;
      if (CAM.shown) { CAM.shown = ''; call('camHide'); }   // Live-Bild fährt nicht mit → beim Wischen ausblenden
      PG.drag = true; PG.lock = ''; PG.x0 = e.touches[0].clientX; PG.y0 = e.touches[0].clientY; PG.t0 = Date.now(); PG.dx = 0; PG.from = PG.page;
    }, { passive: true });
    app.addEventListener('touchmove', function (e) {
      if (!PG.drag) return;
      var dx = e.touches[0].clientX - PG.x0, dy = e.touches[0].clientY - PG.y0;
      if (!PG.lock) { if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy)) PG.lock = 'x'; else if (Math.abs(dy) > 12) { PG.lock = 'y'; PG.drag = false; return; } }
      if (PG.lock !== 'x') return;
      if ((PG.page === 0 && dx > 0) || (PG.page === PG.n - 1 && dx < 0)) dx *= .3;   // Gummiband am Rand
      PG.dx = dx;
      if (!PG.raf) PG.raf = requestAnimationFrame(function () {   // höchstens ein Update pro Bild
        PG.raf = 0;
        if (!PG.moving) pgMoving(true);
        pgApply(false);
      });
    }, { passive: true });
    app.addEventListener('touchend', function () {
      if (!PG.drag) return; PG.drag = false;
      if (PG.lock !== 'x') { PG.dx = 0; return; }
      if (PG.raf) { cancelAnimationFrame(PG.raf); PG.raf = 0; }
      PG.swiped = Date.now();
      var v = PG.dx / Math.max(1, Date.now() - PG.t0), next = PG.page;
      if (PG.dx < -window.innerWidth * .2 || v < -.5) next++;
      else if (PG.dx > window.innerWidth * .2 || v > .5) next--;
      pgGo(next);
    });
    // Klicks nach einem Wisch nicht auslösen
    app.addEventListener('click', function (e) { if (Date.now() - (PG.swiped || 0) < 400) { e.stopPropagation(); e.preventDefault(); } }, true);
  }

  // ---------- Pixel-Lampen (je eine Steckdose) ----------
  var LAMP_CORE = [255, 244, 214], LAMP_MID = [255, 180, 84], LAMP_OUT = [255, 143, 60];
  var BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  var LP = { list: [], timer: 0, raf: 0, data: [] };
  var CSSV = {};
  function cssVar(n) {   // getComputedStyle ist teuer → einmal je Theme lesen
    if (!(n in CSSV)) CSSV[n] = getComputedStyle(document.documentElement).getPropertyValue(n).trim() || '#888';
    return CSSV[n];
  }
  function hexRgb(h) {
    var m = /rgba?\(([\d.]+)[, ]+([\d.]+)[, ]+([\d.]+)/.exec(h);
    if (m) return [+m[1] | 0, +m[2] | 0, +m[3] | 0];
    h = h.replace('#', ''); if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2]; return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]; }
  function lampMake(i) {
    var el = document.createElement('div'); el.className = 'lamp';
    el.innerHTML = '<canvas width="40" height="60"></canvas>' + lampArt() + '<div class="lamp-name"></div><div class="lamp-time">--:--:--</div><div class="lamp-state"></div>';
    var L = { el: el, cv: el.firstChild, glow: 0, target: 0, vel: 0, dust: [], wave: -1, sparks: [], press: 0, i: i };
    for (var k = 0; k < 9; k++) L.dust.push({ x: 12 + Math.random() * 16, y: 22 + Math.random() * 30, v: .05 + Math.random() * .15, p: Math.random() * 6 });
    el.addEventListener('click', function () {
      var d = LP.data[i]; if (!d || !d.ready) return;
      L.press = 1;
      L.el.classList.remove('hit'); void L.el.offsetWidth; L.el.classList.add('hit');
      var on = d.state !== 1;
      call('lampSet', i, on);
      d.pending = true; d.state = on ? 1 : 0; L.target = on ? 1 : 0;
      if (on) { ignite(L.el); L.wave = 0; for (var s = 0; s < 8; s++) L.sparks.push({ x: 20, y: 17, vx: (Math.random() - .5) * 1.6, vy: -.6 - Math.random() * 1.2, life: 1 }); }
      lampLabels(); lampKick();
    });
    return L;
  }
  var RGBV = {};
  function rgbVar(n) { return RGBV[n] || (RGBV[n] = hexRgb(cssVar(n))); }
  function lampDraw(L, t) {
    if (L.cv.offsetWidth === 0) return;   // ruhiger Stil: Pixel-Lampe ausgeblendet
    var c = L.ctx || (L.ctx = L.cv.getContext('2d')), W = 40, H = 60, img = L.img || (L.img = c.createImageData(W, H)), p = img.data;
    for (var z = 0; z < p.length; z++) p[z] = 0;
    var bg = rgbVar('--bg'), frame = rgbVar('--s3'), ink = rgbVar('--ink2');
    var g = L.glow, off = LP.data[L.i] && !LP.data[L.i].online;
    function put(x, y, rgb, a) { if (x < 0 || y < 0 || x >= W || y >= H) return; var o = (y * W + x) * 4; p[o] = rgb[0]; p[o + 1] = rgb[1]; p[o + 2] = rgb[2]; p[o + 3] = a === undefined ? 255 : a; }
    function mix(a, b, f) { return [a[0] + (b[0] - a[0]) * f | 0, a[1] + (b[1] - a[1]) * f | 0, a[2] + (b[2] - a[2]) * f | 0]; }
    var cx = 20, cy = 15, breathe = .9 + .1 * Math.sin(t / 700);
    // Lichtschein: geditherte Stufen
    if (g > .01) for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) {
      var dx = x - cx, dy = (y - cy) * .8, d = Math.sqrt(dx * dx + dy * dy), r = 17 * g * breathe;
      var a = Math.max(0, 1 - d / r);
      var cone = y > cy + 2 && Math.abs(dx) < (y - cy) * .42 + 3 ? Math.max(0, 1 - (y - cy) / 44) * .7 * g : 0;
      a = Math.max(a * .9, cone);
      if (a > BAYER[(y & 3) * 4 + (x & 3)] / 16 * .9 + .04) put(x, y, a > .66 ? LAMP_CORE : a > .36 ? LAMP_MID : LAMP_OUT, (a * 150 + 40) | 0);
    }
    // Welle beim Einschalten
    if (L.wave >= 0) { var wr = L.wave * 26; for (var an = 0; an < 64; an++) { var ang = an / 64 * 6.283; put(cx + Math.cos(ang) * wr | 0, cy + Math.sin(ang) * wr * .8 | 0, LAMP_CORE, (255 * (1 - L.wave)) | 0); } }
    // Ständer + Fuß
    var pole = off ? [90, 90, 90] : ink;
    for (var py = 21; py < 55; py++) put(20, py, pole);
    for (var bx = 13; bx < 28; bx++) { put(bx, 55, pole); put(bx, 56, pole); }
    for (var bx2 = 15; bx2 < 26; bx2++) put(bx2, 54, pole);
    // Schirm (Trapez), leuchtet von innen
    var shade = off ? [70, 70, 70] : mix(frame, LAMP_MID, g), inner = mix(frame, LAMP_CORE, g);
    for (var sy = 0; sy < 12; sy++) { var hw = 4 + sy * .55; for (var sx = -hw; sx <= hw; sx++) put(cx + sx | 0, 9 + sy, sy > 8 ? inner : shade); }
    // Staub im Lichtkegel
    if (g > .3) L.dust.forEach(function (d) { d.y -= d.v; d.p += .05; if (d.y < 22) { d.y = 52; d.x = 12 + Math.random() * 16; } var xx = d.x + Math.sin(d.p) * 1.5 | 0; if (Math.abs(xx - 20) < (d.y - 15) * .42) put(xx, d.y | 0, LAMP_CORE, (180 * g) | 0); });
    // Funken
    L.sparks = L.sparks.filter(function (s) { s.x += s.vx; s.y += s.vy; s.vy += .08; s.life -= .035; if (s.life > 0) put(s.x | 0, s.y | 0, LAMP_CORE, (255 * s.life) | 0); return s.life > 0; });
    c.putImageData(img, 0, 0);
    var tf = L.press > 0 ? 'scale(' + (1 + L.press * .04).toFixed(3) + ',' + (1 - L.press * .08).toFixed(3) + ')' : '';
    if (L.tf !== tf) { L.tf = tf; L.cv.style.transform = tf; }   // Stil nur anfassen, wenn sich etwas ändert
  }
  function lampStep(t) {
    var busy = false;
    LP.list.forEach(function (L) {
      L.vel = (L.vel + (L.target - L.glow) * .16) * .74; L.glow = Math.max(0, Math.min(1.15, L.glow + L.vel));   // federnd, schwingt kurz über
      if (Math.abs(L.target - L.glow) > .004 || Math.abs(L.vel) > .002) busy = true;
      if (L.wave >= 0) { L.wave += .035; if (L.wave > 1) L.wave = -1; busy = true; }
      if (L.press > 0) { L.press = Math.max(0, L.press - .12); busy = true; }
      if (L.sparks.length) busy = true;
      if (L.glow > .3) busy = true;     // Staub tanzt
      lampDraw(L, t);
    });
    return busy;
  }
  var lampLast = 0;
  // Pixel-Art braucht keine 60 Bilder: 18 fps beim Schalten, 8 fps wenn nur Staub tanzt
  function lampFrame() {
    LP.raf = 0;
    if (PG.page !== P_LAMPS || screenState !== 'on' || PG.moving) { if (PG.page === P_LAMPS) LP.raf = setTimeout(lampFrame, 200); return; }
    var t = Date.now(), busy = lampStep(t);
    var fast = false; LP.list.forEach(function (L) { if (L.press > 0 || L.sparks.length || L.wave >= 0 || Math.abs(L.target - L.glow) > .01) fast = true; });
    if (busy) LP.raf = setTimeout(lampFrame, fast ? 55 : 125);
  }
  function lampKick() { if (!LP.raf) LP.raf = setTimeout(lampFrame, 16); }
  function lampLabels() {
    if (pgBusy()) return;
    var sum = 0, on = 0;
    LP.list.forEach(function (L, i) {
      var d = LP.data[i] || {};
      var ne = L.el.querySelector('.lamp-name'), nm = d.name || ''; if (ne.textContent !== nm) ne.textContent = nm;
      var tp = L.el.querySelector('.la-tag b'); if (tp && tp.textContent !== nm) tp.textContent = nm;
      var st = !d.ready ? 'Nicht eingerichtet' : d.pending ? 'Schaltet …' : !d.online ? 'Offline' : d.state === 1 ? 'An' : 'Aus';
      if (THEME === 'glas' && d.ready && d.online && !d.pending) st = '';
      var se = L.el.querySelector('.lamp-state'); if (se.textContent !== st) se.textContent = st;
      var tt = '--:--:--';
      if (d.state === 1 && d.since > 0) { var s = Math.max(0, (Date.now() - d.since) / 1000 | 0); tt = pad(s / 3600 | 0) + ':' + pad((s / 60 | 0) % 60) + ':' + pad(s % 60); }
      var te = L.el.querySelector('.lamp-time'); if (te.textContent !== tt) te.textContent = tt;
      var isAuto = !!(AUTO.rules && AUTO.rules[i] && AUTO.rules[i].on); if (L.auto !== isAuto) { L.auto = isAuto; L.el.classList.toggle('auto', isAuto); }
      if (L.was === 0 && d.state === 1) ignite(L.el);
      L.was = d.state;
      L.el.className = 'lamp' + (d.state === 1 ? ' on' : '') + (!d.online ? ' off' : '') + (d.pending ? ' pending' : '') + (L.el.classList.contains('ignite') ? ' ignite' : '') + (L.auto ? ' auto' : '');
      if (d.state === 1) { on++; sum += d.watt || 0; }
    });
    txt('lampSum', LP.list.length ? on + ' von ' + LP.list.length + ' an' + (sum ? ' · ~' + sum + ' W' : '') : '');
  }
  function lampsPoll() {
    lampArtInit();
    var d = json(call('lamps'), null);
    if (!d) { d = window.Hub ? [] : [{ name: 'Werkbank', state: 1, online: true, ready: true, watt: 100, since: Date.now() - 4321000 }, { name: 'Decke', state: 0, online: true, ready: true, watt: 20 }, { name: 'Regal', state: 0, online: false, ready: true, watt: 40 }]; }
    LP.data = d;
    if (LP.list.length !== d.length) {
      var host = $('lamps'); host.innerHTML = ''; LP.list = [];
      d.forEach(function (x, i) { var L = lampMake(i); LP.list.push(L); host.appendChild(L.el); });
    }
    LP.list.forEach(function (L, i) { if (!d[i].pending) L.target = d[i].state === 1 ? 1 : 0; });
    $('lampEmpty').style.display = d.length && d[0].ready ? 'none' : '';
    lampLabels(); lampKick();
    if (PG.page === P_LAMPS) gbarTick();
  }
  function lampsLoop(on) {
    clearInterval(LP.timer);
    clearInterval(LP.clock);
    if (on) { lampsPoll(); autoLoad(); LP.timer = setInterval(lampsPoll, 2000); LP.clock = setInterval(lampLabels, 1000); }
  }

  // ---------- Drucker ----------
  var PR = { timer: 0, data: null, art: 0, t: 0 };
  var PR_STATES = { RUNNING: 'DRUCKT', PAUSE: 'PAUSE', FINISH: 'FERTIG', IDLE: 'BEREIT', FAILED: 'FEHLER', PREPARE: 'BEREITET VOR', SLICING: 'BEREITET VOR' };
  function prPoll() {
    if (pgBusy()) return;
    var p = json(call('printer'), null);
    if (!p) p = window.Hub ? {} : { name: 'P2S', connected: true, ready: true, gcode_state: 'RUNNING', mc_percent: 62, mc_remaining_time: 47, subtask_name: 'Gehäuse_v8_Pult', layer_num: 141, total_layer_num: 230, nozzle_temper: 219.6, nozzle_target_temper: 220, bed_temper: 65, bed_target_temper: 65 };
    PR.data = p;
    $('prEmpty').style.display = p.ready ? 'none' : '';
    txt('prName', (p.name || 'Drucker').toUpperCase());
    var st = !p.connected ? 'OFFLINE' : PR_STATES[p.gcode_state] || p.gcode_state || '…';
    txt('prState', st);
    $('prState').className = 'prpill' + (p.gcode_state === 'RUNNING' && p.connected ? ' live' : '') + (p.gcode_state === 'FAILED' ? ' bad' : '');
    var pct = p.mc_percent == null ? 0 : +p.mc_percent;
    txt('prPct', p.mc_percent == null ? '–' : String(pct));
    var segs = $('prBar').children;
    if (!segs.length) { var h = ''; for (var i = 0; i < 40; i++) h += '<i></i>'; $('prBar').innerHTML = h; segs = $('prBar').children; }
    var lit = Math.round(pct / 2.5);
    for (var k = 0; k < segs.length; k++) { var c = k < lit ? 'on' : ''; if (k === lit - 1 && p.gcode_state === 'RUNNING') c = 'on head'; if (segs[k].className !== c) segs[k].className = c; }
    txt('prFile', p.subtask_name ? String(p.subtask_name).replace(/_/g, ' ') : '');
    var rem = p.mc_remaining_time;
    txt('prLeft', rem == null ? '–' : rem >= 60 ? Math.floor(rem / 60) + ' h ' + (rem % 60) + ' min' : rem + ' min');
    if (rem != null && p.gcode_state === 'RUNNING') { var e = new Date(Date.now() + rem * 60000); txt('prEta', pad(e.getHours()) + ':' + pad(e.getMinutes())); } else txt('prEta', '–');
    txt('prLayer', p.total_layer_num ? p.layer_num + ' / ' + p.total_layer_num : '–');
    txt('prNozzle', p.nozzle_temper != null ? Math.round(p.nozzle_temper) + '°' : '–');
    txt('prBed', p.bed_temper != null ? Math.round(p.bed_temper) + '°' : '–');
    txt('prConn', p.connected ? 'Verbunden' : String(p.error || 'Getrennt').slice(0, 22));
  }
  // kleiner Pixel-Drucker: Kopf fährt hin und her, das Objekt wächst mit dem Fortschritt
  function prDraw() {
    var c = $('prCanvas').getContext('2d'), p = PR.data || {}, ink = cssVar('--ink'), dim = cssVar('--s3'), acc = cssVar('--acc') || ink;
    c.clearRect(0, 0, 48, 32);
    c.fillStyle = dim; c.fillRect(2, 2, 44, 2); c.fillRect(2, 2, 2, 28); c.fillRect(44, 2, 2, 28); c.fillRect(2, 28, 44, 2);
    var pct = Math.max(0, Math.min(100, +p.mc_percent || 0)), hgt = Math.round(pct / 100 * 18);
    c.fillStyle = ink;
    for (var y = 0; y < hgt; y++) { var w = 14 - Math.abs(y - 9) * .5; c.fillRect(24 - w / 2 | 0, 27 - y, w | 0, 1); }
    var run = p.gcode_state === 'RUNNING', x = run ? 14 + Math.round((Math.sin(PR.t / 9) + 1) * 9) : 24;
    var hy = 26 - hgt - 3;
    c.fillStyle = dim; c.fillRect(4, hy - 1, 40, 1);
    c.fillStyle = acc; c.fillRect(x - 3, hy - 3, 6, 3); c.fillRect(x - 1, hy, 2, 1);
    if (run && PR.t % 4 < 2) { c.fillStyle = cssVar('--ember') || acc; c.fillRect(x, hy + 1, 1, 1); }
  }
  var CAM = { shown: '', t: 0 };
  function camWanted() {
    var p = PR.data || {};
    return PG.page === P_PRINTER && !openId && screenState === 'on' && !PG.moving && store('cam', true) && !!p.ready && !!window.Hub;
  }
  function camSync() {
    if (CAM.full) return;   // Vollbild steuert sich selbst
    if (!camWanted()) { if (CAM.shown) { CAM.shown = ''; call('camHide'); } return; }
    var r = $('prArt').getBoundingClientRect(), k = window.devicePixelRatio || 1, inset = 1;
    var key = [Math.round((r.left + inset) * k), Math.round((r.top + inset) * k), Math.round((r.width - 2 * inset) * k), Math.round((r.height - 2 * inset) * k)].join(',');
    if (key !== CAM.shown) { CAM.shown = key; var q = key.split(','); call('camShow', +q[0], +q[1], +q[2], +q[3]); }
    var st = call('camInfo') || '';
    txt('prCamState', st === 'live' ? '' : 'KAMERA · ' + String(st).toUpperCase());
  }
  // Vollbild: schwarze Fläche wächst aus der Kachel auf den ganzen Schirm, dann springt das Live-Bild mit.
  // Antippen irgendwo → zurück in die Kachel.
  function camRect(r) { var k = window.devicePixelRatio || 1; return [Math.round(r.left * k), Math.round(r.top * k), Math.round(r.width * k), Math.round(r.height * k)]; }
  function camFullOpen(fromEl) {
    if (CAM.full) return;
    var r = fromEl.getBoundingClientRect(), fx = $('camFx'), W = window.innerWidth, H = window.innerHeight;
    CAM.full = true; CAM.from = fromEl;
    if (CAM.shown) { CAM.shown = ''; call('camHide'); }
    fx.style.transition = 'none';
    fx.style.transform = 'translate3d(' + r.left + 'px,' + r.top + 'px,0) scale(' + (r.width / W).toFixed(4) + ',' + (r.height / H).toFixed(4) + ')';
    fx.className = 'camfx on'; void fx.offsetWidth;
    fx.style.transition = 'transform .45s cubic-bezier(.2,.85,.25,1), border-radius .45s';
    fx.style.transform = 'translate3d(0,0,0) scale(1,1)';
    fx.classList.add('full');
    setTimeout(function () { if (!CAM.full) return; var q = camRect({ left: 0, top: 0, width: W, height: H }); call('camShow', q[0], q[1], q[2], q[3]); camFullState(); }, 470);
    clearInterval(CAM.ft); CAM.ft = setInterval(camFullState, 800);
  }
  function camFullState() { var st = call('camInfo') || (window.Hub ? '' : 'Vorschau im Browser'); txt('camFxState', st === 'live' ? '' : String(st)); }
  function camFullClose() {
    if (!CAM.full) return;
    var fx = $('camFx'), el = CAM.from, W = window.innerWidth, H = window.innerHeight;
    clearInterval(CAM.ft);
    call('camHide');
    var r = el.getBoundingClientRect();
    fx.classList.remove('full');
    fx.style.transform = 'translate3d(' + r.left + 'px,' + r.top + 'px,0) scale(' + (r.width / W).toFixed(4) + ',' + (r.height / H).toFixed(4) + ')';
    setTimeout(function () { fx.className = 'camfx'; CAM.full = false; CAM.shown = ''; camSync(); if (window.homeCamSync) homeCamSync(); }, 460);
  }
  function printerLoop(on) {
    clearInterval(CAM.t);
    if (on) { CAM.t = setInterval(camSync, 700); setTimeout(camSync, 520); } else camSync();
    clearInterval(PR.timer); clearInterval(PR.art);
    if (!on) return;
    prPoll(); PR.timer = setInterval(prPoll, 2000);
    PR.art = setInterval(function () { if (CAM.shown || PG.moving) return; PR.t++; prDraw(); }, 110);
  }

  // ---------- Plattenspieler + Visualizer ----------
  var DK = { raf: 0, art: '', peaks: [], last: 0, armTarget: -4, playing: false };
  function recordPaint(img) {
    var c = $('ttRec').getContext('2d'), S = 300;
    c.clearRect(0, 0, S, S);
    c.fillStyle = '#0d0d0d'; c.beginPath(); c.arc(150, 150, 148, 0, 6.3); c.fill();
    for (var r = 60; r < 146; r += 2.2) { c.strokeStyle = r % 6.6 < 2.2 ? 'rgba(255,255,255,.06)' : 'rgba(255,255,255,.025)'; c.lineWidth = 1; c.beginPath(); c.arc(150, 150, r, 0, 6.3); c.stroke(); }
    c.strokeStyle = 'rgba(255,255,255,.12)'; c.lineWidth = 3; c.beginPath(); c.arc(150, 150, 120, -.5, .3); c.stroke();   // Lichtreflex
    c.save(); c.beginPath(); c.arc(150, 150, 56, 0, 6.3); c.clip();
    if (img) c.drawImage(img, 94, 94, 112, 112); else { c.fillStyle = cssVar('--acc') || '#c33'; c.fillRect(94, 94, 112, 112); }
    c.restore();
    c.fillStyle = '#ddd'; c.beginPath(); c.arc(150, 150, 3.5, 0, 6.3); c.fill();
  }
  function deckUpdate() {
    var m = json(call('media'), null) || {};
    txt('dkTitle', m.title ? String(m.title).toUpperCase() : 'KEINE PLATTE AUFGELEGT');
    txt('dkArtist', m.artist || (m.title ? '' : 'Starte Musik – die Nadel senkt sich von selbst'));
    if (m.artKey !== DK.art) {
      DK.art = m.artKey;
      var url = m.artKey ? call('art') : '';
      if (url) { var im = new Image(); im.onload = function () { recordPaint(im); }; im.src = url; } else recordPaint(null);
    }
    var playing = !!m.playing, dur = m.duration || 0, pos = m.position || 0;
    DK.playing = playing;
    $('ttPlatter').className = 'tt-platter' + (playing ? ' spin' : '');
    // Tonarm: Ruhe −4°, Rillenanfang 18°, Auslaufrille 34°
    DK.armTarget = playing ? 18 + (dur > 0 ? Math.min(1, pos / dur) : 0) * 16 : -4;
    $('ttArm').style.transform = 'rotate(' + DK.armTarget.toFixed(2) + 'deg)';
  }
  function vizFrame() {
    DK.raf = 0;
    if (PG.page !== P_DECK || screenState !== 'on') return;
    DK.raf = setTimeout(vizFrame, 60);                    // ~16 fps genügt für Pixel-Balken
    if (PG.moving) return;
    var t = Date.now();
    var b = json(call('spectrum'), null);
    if (!b) { b = []; for (var i = 0; i < 24; i++) b.push(DK.playing ? Math.abs(Math.sin(t / 300 + i * .7)) * (1 - i / 34) : 0); }
    var c = $('viz').getContext('2d'), W = 48, H = 26, acc = cssVar('--acc') || cssVar('--ink'), ink = cssVar('--ink'), dim = cssVar('--s2');
    c.clearRect(0, 0, W, H);
    for (var k = 0; k < 24; k++) {
      var v = Math.max(0, Math.min(1, b[k] || 0)), h = Math.round(v * (H - 2));
      DK.peaks[k] = Math.max((DK.peaks[k] || 0) - .4, h);
      var x = k * 2;
      c.fillStyle = dim; c.fillRect(x, 0, 1, H);
      c.fillStyle = ink; c.fillRect(x, H - h, 1, h);
      c.fillStyle = acc; c.fillRect(x, H - 1 - Math.round(DK.peaks[k]), 1, 1);
    }
  }
  var dkTimer = 0;
  function deckLoop(on) {
    clearInterval(dkTimer);
    if (!on) return;
    if (!DK.painted) { recordPaint(null); DK.painted = true; }
    deckUpdate(); dkTimer = setInterval(deckUpdate, 1000);
    if (!DK.raf) DK.raf = setTimeout(vizFrame, 60);
  }

  // ---------- Geräte-Einstellungen ----------
  function devRow(prefix, i, o, fields) {
    var h = '<div class="dev">';
    fields.forEach(function (f) {
      h += '<label><span>' + f[1] + '</span><input ' + (f[2] ? 'type="password" ' : '') + 'id="' + prefix + i + '_' + f[0] + '" value="' + escH(o[f[0]] == null ? '' : o[f[0]]) + '" autocomplete="off" spellcheck="false"></label>';
    });
    return h + '</div>';
  }
  var LAMP_F = [['name', 'Name'], ['ip', 'IP'], ['id', 'Geräte-ID'], ['key', 'Local Key', 1], ['watt', 'Watt']];
  var PR_F = [['name', 'Name'], ['ip', 'IP'], ['serial', 'Seriennummer'], ['code', 'Zugangscode', 1]];
  // ---------- Automatik: pro Lampe einstellbar + Drucker-Meldungen ----------
  var AUTO = { rules: [], active: [], blink: 0, notify: true };
  var OFFS = [[0, 'Bleibt an'], [5, '5 Min'], [15, '15 Min'], [30, '30 Min'], [60, '1 Std']];
  function lampNames() {
    var d = LP.data && LP.data.length ? LP.data : (json(call('lamps'), null) || []);
    if (!d.length && !window.Hub) d = [{ name: 'Werkbank' }, { name: 'Decke' }, { name: 'Regal' }];
    return d.map(function (x, i) { return x.name || ('Lampe ' + (i + 1)); });
  }
  function autoLoad() {
    var a = json(call('autoInfo'), null);
    if (!a && !window.Hub) a = AUTO.mock || (AUTO.mock = { rules: [{ on: true, off: 15, dark: true }, { on: false, off: 30, dark: true }, { on: false, off: 0, dark: false }], active: [true, false, false], blink: 0, notify: true, isDark: true, present: true, note: 'Werkbank an – du bist da', at: Date.now() - 120000 });
    if (a) AUTO = a;
    return AUTO;
  }
  function autoPush() {
    var o = { rules: AUTO.rules, blink: AUTO.blink, notify: AUTO.notify };
    if (window.Hub) call('autoSave', JSON.stringify(o)); else AUTO.mock = AUTO;
  }
  function ruleOf(i) { var r = AUTO.rules[i]; if (!r) { r = AUTO.rules[i] = { on: false, off: 15, dark: true }; } return r; }
  function autoRender() {
    var a = autoLoad(), names = lampNames(), h = '';
    names.forEach(function (n, i) {
      var r = ruleOf(i), seg = '';
      OFFS.forEach(function (o) { seg += '<button data-v="' + o[0] + '"' + (r.off === o[0] ? ' class="on"' : '') + '>' + o[1] + '</button>'; });
      h += '<div class="rule wk' + (r.on ? ' on' : '') + '" data-i="' + i + '">' +
        '<div class="rule-head"><b>' + escH(n) + '</b><span class="rule-act">' + (a.active && a.active[i] ? 'GERADE DURCH AUTOMATIK AN' : '') + '</span>' +
        '<button class="switch big' + (r.on ? ' on' : '') + '" data-k="on"><i></i></button></div>' +
        '<div class="rule-body">' +
        '<div class="rule-line"><span>Ausschalten, wenn niemand da ist</span><span class="seg" data-k="off">' + seg + '</span></div>' +
        '<div class="rule-line"><span>Nur wenn es dunkel ist</span><button class="switch' + (r.dark ? ' on' : '') + '" data-k="dark"><i></i></button></div>' +
        '</div></div>';
    });
    $('autoRules').innerHTML = h || '<div class="hint">Erst unter „Geräte“ freischalten – dann erscheinen hier deine Lampen.</div>';
    each('#autoRules .rule', function (el) {
      var i = +el.getAttribute('data-i');
      each('#autoRules .rule[data-i="' + i + '"] [data-k="on"]', function (b) { b.addEventListener('click', function () { var r = ruleOf(i); r.on = !r.on; autoPush(); autoRender(); }); });
      each('#autoRules .rule[data-i="' + i + '"] [data-k="dark"]', function (b) { b.addEventListener('click', function () { var r = ruleOf(i); r.dark = !r.dark; autoPush(); autoRender(); }); });
      each('#autoRules .rule[data-i="' + i + '"] [data-k="off"] button', function (b) { b.addEventListener('click', function () { ruleOf(i).off = +b.getAttribute('data-v'); autoPush(); autoRender(); }); });
    });
    // Blink-Lampe mit echten Namen
    each('#ntfBlink button', function (b) {
      var v = +b.getAttribute('data-v');
      if (v >= 0) { b.textContent = names[v] || '–'; b.style.display = names[v] ? '' : 'none'; }
      b.className = v === a.blink ? 'on' : '';
    });
    $('ntfOn').className = 'switch' + (a.notify ? ' on' : '');
    $('camOn').className = 'switch' + (store('cam', true) ? ' on' : '');
    txt('autoSky', a.isDark ? 'Dunkel' : 'Hell');
    txt('autoHere', a.present ? 'Jemand ist da' : 'Niemand da');
    txt('autoNote', a.note ? a.note + ' · ' + ago(a.at) : '–');
    tileRows($('pAuto'));
  }
  function initAuto() {
    $('ntfOn').addEventListener('click', function () { AUTO.notify = !AUTO.notify; autoPush(); autoRender(); });
    $('camOn').addEventListener('click', function () { save('cam', !store('cam', true)); autoRender(); });
    each('#ntfBlink button', function (b) { b.addEventListener('click', function () { AUTO.blink = +b.getAttribute('data-v'); autoPush(); autoRender(); }); });
    $('ntfTest').addEventListener('click', function () { closeSheets(); setTimeout(function () { window.hubPrinterEvent('finish', 'P2S', 'Test-Meldung'); call('blinkTest'); }, 450); });
  }

  // ---------- Drucker meldet sich: großes Fenster im Werkstatt-Look ----------
  window.hubPrinterEvent = function (kind, name, file) {
    var ok = kind === 'finish', p = $('pev'), d = new Date();
    txt('pevTitle', THEME === 'glas' ? (ok ? 'Druck fertig' : 'Druck fehlgeschlagen') : (ok ? 'DRUCK FERTIG' : 'DRUCK FEHLGESCHLAGEN'));
    txt('pevFile', (name ? name + '  ·  ' : '') + (file || ''));
    txt('pevTime', pad(d.getHours()) + ':' + pad(d.getMinutes()) + (THEME === 'glas' ? ' Uhr' : ' UHR'));
    $('pevIcon').innerHTML = ok ? '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="square"/></svg>'
                                : '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="square"/></svg>';
    p.className = 'pev ' + (ok ? 'ok' : 'bad'); void p.offsetWidth; p.className = 'pev on ' + (ok ? 'ok' : 'bad');
    clearTimeout(p.__t); p.__t = setTimeout(pevClose, 10 * 60000);
  };
  function pevClose() { var p = $('pev'); p.className = p.className.replace(' on', ''); }

  // ---------- Einstellungen als Kacheln: breite Inhalte bekommen die ganze Zeile ----------
  function tileRows(root) {
    if (!root) return;
    // Gruppen mit eigenem Aufbau (Regler, Formulare, Protokoll) bleiben eine große Kachel
    each('#' + root.id + ' .group', function (g) {
      if (g.__tiled) return;
      for (var i = 0; i < g.children.length; i++) if (!/(^| )row( |$)/.test(g.children[i].className)) { g.className += ' plain'; break; }
      if (g.children.length) g.__tiled = true;
    });
    each('#' + root.id + ' .row', function (r) {
      if (r.__tiled) return; r.__tiled = true;
      var wide = r.querySelector('.seg, .meter, input, select, pre, .slider, .range') || (r.textContent || '').length > 64 || r.className.indexOf('head') >= 0;
      if (wide && r.className.indexOf('wide') < 0) r.className += ' wide';
    });
  }

  function devsRender() {
    var vi = json(call('vaultInfo'), null);
    if (vi) txt('vaultState', vi.has ? '✓ Freigeschaltet – aktualisiert sich automatisch' : 'Noch nicht freigeschaltet');
    var cfg = json(call('getConfig'), {}) || {}, lamps = cfg.lamps || [], prs = cfg.printers || [];
    while (lamps.length < 3) lamps.push({ name: ['Werkbank', 'Decke', 'Regal'][lamps.length], ip: '', id: '', key: '', watt: '' });
    $('devLamps').innerHTML = lamps.map(function (o, i) { return devRow('dl', i, o, LAMP_F); }).join('');
    $('devPrinter').innerHTML = devRow('dp', 0, prs[0] || { name: 'P2S' }, PR_F);
  }
  function devsSave() {
    var lamps = [], i;
    for (i = 0; i < 3; i++) {
      var o = {}; LAMP_F.forEach(function (f) { o[f[0]] = $('dl' + i + '_' + f[0]).value.trim(); });
      o.watt = +o.watt || 0; o.ver = '3.3';
      if (o.ip || o.id) lamps.push(o);
    }
    var p = {}; PR_F.forEach(function (f) { p[f[0]] = $('dp0_' + f[0]).value.trim(); });
    var old = (json(call('getConfig'), {}) || {}).printers || [];        // weitere Drucker (am Hub eingerichtet) bleiben erhalten
    var cfg = { lamps: lamps, printers: (p.ip ? [p] : []).concat(old.slice(1)) };
    toast(call('setConfig', JSON.stringify(cfg)) ? 'Gespeichert – Geräte verbinden sich neu' : 'Speichern fehlgeschlagen');
  }

  function initWerkstatt() {
    initPager();
    $('lampAllOn').addEventListener('click', function () { LP.data.forEach(function (d, i) { if (d.ready && d.state !== 1) LP.list[i].el.click(); }); });
    $('lampAllOff').addEventListener('click', function () { LP.data.forEach(function (d, i) { if (d.ready && d.state === 1) LP.list[i].el.click(); }); });
    $('ttStart').addEventListener('click', function () { call('mediaCmd', 'toggle'); setTimeout(deckUpdate, 300); });
    each('#pgDeck .ctl', function (b) { b.addEventListener('click', function () { setTimeout(deckUpdate, 400); }); });
    $('devSave').addEventListener('click', devsSave);
    initAuto();
    $('pevOk').addEventListener('click', pevClose);
    $('pevGo').addEventListener('click', function () { pevClose(); pgGo(P_PRINTER); });
    $('pev').addEventListener('click', function (e) { if (e.target === $('pev')) pevClose(); });
    $('vaultGo').addEventListener('click', function () {
      var c = $('vaultCode').value;
      if (c.replace(/[^a-z0-9]/gi, '').length < 12) { toast('Code ist 12 Zeichen lang'); return; }
      call('vaultUnlock', c); $('vaultCode').blur();
      txt('vaultState', 'Lade und entschlüssle …');
      var n = 0, t = setInterval(function () {
        var v = json(call('vaultInfo'), {}) || {}; n++;
        if (v.state === 'ok') { clearInterval(t); txt('vaultState', '✓ Freigeschaltet – Geräte verbinden sich'); $('vaultCode').value = ''; scrShown = false; devsRender(); toast('Geräte geladen'); }
        else if (v.state === 'badcode') { clearInterval(t); txt('vaultState', 'Code stimmt nicht'); }
        else if (v.state === 'error' || n > 60) { clearInterval(t); txt('vaultState', 'Laden fehlgeschlagen – Internet?'); }
      }, 500);
    });
    window.addEventListener('resize', function () { pgApply(false); });
    pgApply(false);
    document.body.classList.add('on-home');
    // Einmalig zeigen, dass rechts neue Seiten warten: Startseite lugt kurz zur Seite
    if (!store('peekSeen', false)) setTimeout(function () {
      if (PG.page !== 0 || openId) return;
      save('peekSeen', true);
      PG.dx = -window.innerWidth * .22; pgApply(true);
      setTimeout(function () { PG.dx = 0; pgApply(true); toast('Zur Seite wischen → Licht, Drucker, Apps'); }, 900);
    }, 3500);
  }

  function toast(msg) {
    var t = $('toast'); t.textContent = msg; t.className = 'toast show';
    clearTimeout(toast.h); toast.h = setTimeout(function () { t.className = 'toast'; }, 2400);
  }

  // ---------- Start ----------
  // Fehler auf dem Display anzeigen (zum Fotografieren) statt still alles anzuhalten
  var errShown = 0;
  function showErr(where, e) {
    if (errShown++ > 2) return;
    try { toast('Fehler in ' + where + ': ' + (e && e.message ? e.message : e)); } catch (x) {}
  }
  window.onerror = function (msg, src, line) { showErr('Zeile ' + line, msg); };
  function safe(name, fn) { try { fn(); } catch (e) { showErr(name, e); } }

  document.addEventListener('DOMContentLoaded', function () {
    safe('Start', uiHello);
    safe('Design', featApply);
    safe('Dock', buildDock);
    safe('Regler', function () {
      syncVol = slider('volTile', 'volFill', function () { return call('getVolume'); }, function (v) { call('setVolume', v); });
      syncBri = slider('briTile', 'briFill', function () { return call('getBrightness'); }, function (v) { call('setBrightness', v); });
    });
    safe('Knöpfe', function () {
      each('.ctl', function (b) {
        b.addEventListener('click', function () { call('mediaCmd', b.getAttribute('data-cmd')); setTimeout(media, 250); });
      });
      each('[data-close]', function (b) { b.addEventListener('click', closeSheets); });
      each('[data-settings]', function (b) {
        b.addEventListener('click', function () { closeSheets(); call('openSettings', b.getAttribute('data-settings')); });
      });
      $('grant').addEventListener('click', function () { call('requestMediaAccess'); });
      $('wtile').addEventListener('click', openWx);
      $('sidePlay').addEventListener('click', function (e) {
        e.stopPropagation();
        var m = json(call('media'), {});
        if (m.title) { call('mediaCmd', 'play'); setTimeout(media, 300); }
        else launchFirst(['com.spotify.music'], 'Spotify');
      });
      $('side').addEventListener('click', function () { forceOpenUntil = Date.now() + 8000; idleSince = Date.now(); expand(); });
      $('sleepBtn').addEventListener('click', function () { closeSheets(); setTimeout(sleep, 300); });
      $('clock').addEventListener('click', sleep);
    });
    safe('Einstellungen', initSettings);
    safe('Bildschirm', initSaver);
    safe('Funktionen', initFeat);
    safe('Uhr', homeClockStart);
    safe('Timer', initTimer);
    safe('Effekte', fxInit);
    safe('Uhrzeit', tick);
    safe('Wetter', weather);
    safe('Musik', media);
    safe('Werkstatt', initWerkstatt);
    safe('Startseite', initHome);
    safe('Apps', buildApps);
    safe('Crawler', crawlerInit);
    $('testPic').addEventListener('click', testPicShow);
    $('perfTest').addEventListener('click', perfTest);
    $('pbOk').addEventListener('click', function () { $('perfBox').className = 'perfbox'; });
    $('testpic').addEventListener('click', function () { $('testpic').className = 'testpic'; });
    $('tftOn').addEventListener('click', function () { save('tft', !store('tft', true)); featApply(); featRender(); });
    each('#twSeg button', function (b) { b.addEventListener('click', function () { save('tw', +b.getAttribute('data-v')); featApply(); featRender(); }); });
    $('fxOn').addEventListener('click', function () { save('fxOn', !store('fxOn', true)); featApply(); featRender(); });
    $('natOn').addEventListener('click', function () { save('nativeUi', !store('nativeUi', true)); featRender(); toast('Wird beim nächsten Start übernommen'); setTimeout(function () { call('uiReload'); }, 900); });
    $('fastPg').addEventListener('click', function () { save('fastPg', !store('fastPg', false)); featRender(); });
    $('setBack').addEventListener('click', function () { setOverview(true); });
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
      setPresence: function (v) { en = v; }, setFace: function () {}, setMotion: function () {}, setHold: function (v) { hold = v; }, camFrame: function () { return ''; }, camPreviewOff: function () {},
      poke: function () {}, screen: function () {}, requestPerms: function () {},
      micTest: function () {}, hasApp: function () { return false; }, installApp: function () {}, micInfo: function () { return JSON.stringify({ state: 'idle', level: 0, peak: 0, error: '' }); }
    };
  }
})();
