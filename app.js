/* Media-Hub UI-Logik. Spricht über window.Hub (Java-Bridge) mit Android.
   ES2015, kein ?. / ?? (alte WebView). */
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
  var DAYS = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
  var MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];

  // ---------- Dock ----------
  var DOCK = [
    { id: 'music', label: 'Spotify', pkgs: ['com.spotify.music'], bg: 'linear-gradient(160deg,#2fd468,#139a47)',
      svg: '<svg viewBox="0 0 24 24"><path d="M9 17.5V6.2a1 1 0 0 1 .8-1l9-2A1 1 0 0 1 20 4.2v11.3a3 3 0 1 1-2-2.8V8.1l-7 1.6v7.8a3 3 0 1 1-2-2.8z"/></svg>' },
    { id: 'video', label: 'Videos', pkgs: ['org.videolan.vlc'], bg: 'linear-gradient(160deg,#ff9f45,#f2601d)',
      svg: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="3" fill="none" stroke-width="2"/><path d="M10 9.3v5.4c0 .4.4.6.7.4l4.4-2.7a.5.5 0 0 0 0-.8l-4.4-2.7c-.3-.2-.7 0-.7.4z"/></svg>' },
    { id: 'files', label: 'Dateien', pkgs: ['com.android.documentsui', 'com.android.documentsui.files'], bg: 'linear-gradient(160deg,#5ac8fa,#1f7fe0)',
      svg: '<svg viewBox="0 0 24 24"><path d="M3 7.5A2.5 2.5 0 0 1 5.5 5h3.6l2 2h7.4A2.5 2.5 0 0 1 21 9.5v7A2.5 2.5 0 0 1 18.5 19h-13A2.5 2.5 0 0 1 3 16.5z"/></svg>' },
    { id: 'apps', label: 'Apps', action: 'drawer', bg: 'linear-gradient(160deg,#636370,#3a3a44)',
      svg: '<svg viewBox="0 0 24 24"><circle cx="6" cy="6" r="2.2"/><circle cx="12" cy="6" r="2.2"/><circle cx="18" cy="6" r="2.2"/><circle cx="6" cy="12" r="2.2"/><circle cx="12" cy="12" r="2.2"/><circle cx="18" cy="12" r="2.2"/><circle cx="6" cy="18" r="2.2"/><circle cx="12" cy="18" r="2.2"/><circle cx="18" cy="18" r="2.2"/></svg>' },
    { id: 'cc', label: 'Steuerung', action: 'cc', bg: 'linear-gradient(160deg,#8e8e98,#55555f)',
      svg: '<svg viewBox="0 0 24 24"><path d="M4 7h9M17 7h3M4 17h3M11 17h9" fill="none" stroke-width="2" stroke-linecap="round"/><circle cx="15" cy="7" r="2.4" fill="none" stroke-width="2"/><circle cx="9" cy="17" r="2.4" fill="none" stroke-width="2"/></svg>' }
  ];
  var appList = [];

  function buildDock() {
    var d = $('dock'); d.innerHTML = '';
    DOCK.forEach(function (it) {
      var b = document.createElement('button'); b.className = 'app';
      b.innerHTML = '<div class="icon" style="background:' + it.bg + '">' + it.svg + '</div><div class="label">' + it.label + '</div>';
      b.addEventListener('click', function () {
        if (it.action === 'drawer') return openSheet('drawer');
        if (it.action === 'cc') return openSheet('cc');
        launchFirst(it.pkgs, it.label);
      });
      d.appendChild(b);
    });
  }
  function launchFirst(pkgs, label) {
    for (var i = 0; i < pkgs.length; i++) { if (call('launch', pkgs[i]) === true) return; }
    toast(label + ' ist nicht installiert');
  }

  function loadApps() {
    appList = json(call('apps'), []);
    var g = $('grid'); g.innerHTML = '';
    appList.forEach(function (a) {
      if (a.pkg === 'de.maxmakes.hub') return;
      var b = document.createElement('button'); b.className = 'app';
      b.innerHTML = '<div class="icon" style="background-image:url(' + a.icon + ');box-shadow:none"></div><div class="label"></div>';
      b.lastChild.textContent = a.label;
      b.addEventListener('click', function () { closeSheets(); call('launch', a.pkg); });
      g.appendChild(b);
    });
  }

  // ---------- Uhr ----------
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function tick() {
    var d = new Date(), t = pad(d.getHours()) + ':' + pad(d.getMinutes());
    var ds = DAYS[d.getDay()] + ', ' + d.getDate() + '. ' + MONTHS[d.getMonth()];
    $('clock').textContent = t; $('sbClock').textContent = t;
    $('date').textContent = ds; $('sbDate').textContent = ds;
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
  var lastArtKey = null, lastState = null, playing = false;
  var PLAY = '<path d="M8 5.3v13.4c0 .5.6.9 1 .6l10.4-6.7a.7.7 0 0 0 0-1.2L9 4.7c-.4-.3-1 0-1 .6z"/>';
  var PAUSE = '<rect x="6.5" y="5" width="4" height="14" rx="1.2"/><rect x="13.5" y="5" width="4" height="14" rx="1.2"/>';
  var SRC = { 'com.spotify.music': 'Spotify', 'org.videolan.vlc': 'VLC' };

  function fmt(ms) { ms = Math.max(0, ms | 0); var s = Math.floor(ms / 1000); return Math.floor(s / 60) + ':' + pad(s % 60); }

  function media() {
    var m = json(call('media'), null);
    if (!m) return;
    $('grant').style.display = m.access === false ? 'block' : 'none';
    var has = !!(m.title);
    playing = !!m.playing;
    $('player').className = 'card' + (playing ? '' : ' paused');
    $('ppIcon').innerHTML = playing ? PAUSE : PLAY;
    $('source').textContent = has ? ('Jetzt läuft · ' + (SRC[m.pkg] || m.app || '')) : 'Jetzt läuft';
    $('title').textContent = has ? m.title : 'Nichts wird abgespielt';
    $('artist').textContent = has ? (m.artist || m.album || '') : (m.access === false ? 'Erlaube den Zugriff, damit Titel hier erscheinen' : 'Tippe auf Spotify, um Musik zu starten');
    var dur = m.duration || 0, pos = m.position || 0;
    $('fill').style.width = dur > 0 ? Math.min(100, pos / dur * 100) + '%' : '0';
    $('tPos').textContent = fmt(pos); $('tDur').textContent = dur > 0 ? '-' + fmt(dur - pos) : '0:00';
    $('sbNow').textContent = has && playing ? ('♪  ' + m.title + (m.artist ? ' — ' + m.artist : '')) : '';
    if (m.artKey !== lastArtKey) {
      lastArtKey = m.artKey;
      var url = m.artKey ? call('art') : '';
      setArt(url);
    }
  }

  function setArt(url) {
    var a = $('art');
    if (!url) { a.style.backgroundImage = ''; a.className = 'art empty'; setColors(null); return; }
    a.className = 'art'; a.style.backgroundImage = 'url(' + url + ')';
    var img = new Image();
    img.onload = function () { setColors(dominant(img)); };
    img.src = url;
  }

  function dominant(img) {
    try {
      var c = document.createElement('canvas'); c.width = 24; c.height = 24;
      var x = c.getContext('2d'); x.drawImage(img, 0, 0, 24, 24);
      var d = x.getImageData(0, 0, 24, 24).data, best = [], i;
      for (i = 0; i < d.length; i += 4) {
        var r = d[i], g = d[i + 1], b = d[i + 2], mx = Math.max(r, g, b), mn = Math.min(r, g, b);
        best.push({ c: [r, g, b], s: (mx - mn) * (mx > 40 ? 1 : 0.2) });
      }
      best.sort(function (p, q) { return q.s - p.s; });
      var a = avg(best.slice(0, 40)), b2 = avg(best.slice(40, 140));
      return [a, b2];
    } catch (e) { return null; }
  }
  function avg(arr) { var r = 0, g = 0, b = 0; arr.forEach(function (p) { r += p.c[0]; g += p.c[1]; b += p.c[2]; }); var n = arr.length || 1; return [r / n | 0, g / n | 0, b / n | 0]; }
  function setColors(cols) {
    var c1 = cols ? cols[0] : [58, 63, 143], c2 = cols ? cols[1] : [143, 58, 92];
    $('blob1').style.background = 'radial-gradient(closest-side, rgb(' + c1 + '), rgba(' + c1 + ',0))';
    $('blob2').style.background = 'radial-gradient(closest-side, rgb(' + c2 + '), rgba(' + c2 + ',0))';
  }

  // ---------- Status ----------
  function status() {
    var on = call('online') === true;
    $('status').className = 'status' + (on ? ' on' : '');
    $('statusText').textContent = on ? 'Online' : 'Offline';
  }

  // ---------- Sheets ----------
  function openSheet(id) {
    if (id === 'drawer') loadApps();
    if (id === 'cc') syncSliders();
    $(id).className += ' open';
  }
  function closeSheets() { ['drawer', 'cc'].forEach(function (id) { $(id).className = $(id).className.replace(' open', ''); }); }
  window.hubBack = function () { closeSheets(); wake(); };

  // ---------- Schieberegler (Apple-Stil, vertikal ziehen) ----------
  function slider(tileId, fillId, getter, setter) {
    var t = $(tileId), f = $(fillId);
    function setFromY(y) {
      var r = t.getBoundingClientRect(); var v = Math.round(Math.max(0, Math.min(1, (r.bottom - y) / r.height)) * 100);
      f.style.height = v + '%'; setter(v);
    }
    t.addEventListener('touchstart', function (e) { setFromY(e.touches[0].clientY); e.preventDefault(); });
    t.addEventListener('touchmove', function (e) { setFromY(e.touches[0].clientY); e.preventDefault(); });
    t.addEventListener('mousedown', function (e) {
      setFromY(e.clientY);
      function mv(ev) { setFromY(ev.clientY); }
      function up() { document.removeEventListener('mousemove', mv); document.removeEventListener('mouseup', up); }
      document.addEventListener('mousemove', mv); document.addEventListener('mouseup', up);
    });
    return function () { var v = getter(); f.style.height = (v == null ? 50 : v) + '%'; };
  }
  var syncVol, syncBri;
  function syncSliders() { syncVol(); syncBri(); }

  // ---------- Standby ----------
  var idle = 0, IDLE_MIN = 3;
  function wake() { idle = 0; $('standby').className = ''; }
  function standby() { $('standby').className = 'on'; }

  function toast(msg) {
    var t = $('toast'); t.textContent = msg; t.className = 'toast show';
    clearTimeout(toast.h); toast.h = setTimeout(function () { t.className = 'toast'; }, 2400);
  }

  // ---------- Start ----------
  document.addEventListener('DOMContentLoaded', function () {
    buildDock(); tick(); weather(); media(); status(); setColors(null);
    syncVol = slider('volTile', 'volFill', function () { return call('getVolume'); }, function (v) { call('setVolume', v); });
    syncBri = slider('briTile', 'briFill', function () { return call('getBrightness'); }, function (v) { call('setBrightness', v); });
    Array.prototype.forEach.call(document.querySelectorAll('.ctl'), function (b) {
      b.addEventListener('click', function () { call('mediaCmd', b.getAttribute('data-cmd')); setTimeout(media, 250); });
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-close]'), function (b) { b.addEventListener('click', closeSheets); });
    Array.prototype.forEach.call(document.querySelectorAll('[data-settings]'), function (b) {
      b.addEventListener('click', function () { closeSheets(); call('openSettings', b.getAttribute('data-settings')); });
    });
    $('grant').addEventListener('click', function () { call('requestMediaAccess'); });
    $('standbyBtn').addEventListener('click', function () { closeSheets(); standby(); });
    $('clock').addEventListener('click', standby);
    $('standby').addEventListener('click', wake);
    ['touchstart', 'mousedown'].forEach(function (ev) { document.addEventListener(ev, function () { idle = 0; }, true); });
    setInterval(tick, 1000 * 5);
    setInterval(media, 1000);
    setInterval(status, 15000);
    setInterval(weather, 30 * 60 * 1000);
    setInterval(function () { if (++idle >= IDLE_MIN * 6 && !playing) standby(); }, 10000);
  });

  // ---------- Vorschau-Attrappe ----------
  function makeMock() {
    var pos = 62000, on = true, vol = 60, bri = 70;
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
      mediaCmd: function (c) { if (c === 'toggle') on = !on; },
      apps: function () { return JSON.stringify([]); },
      launch: function () { return false; },
      getVolume: function () { return vol; }, setVolume: function (v) { vol = v; },
      getBrightness: function () { return bri; }, setBrightness: function (v) { bri = v; },
      online: function () { return true; }, openSettings: function () {}, requestMediaAccess: function () {}
    };
  }
})();
