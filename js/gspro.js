/* SteinFloor — the GSPro floor (gspro.html). The console sends one message, "floor.gspro", with
   everything on the page, each time something changes (gsfloor.go in stein-console). This page has a
   connection of its own and takes no part in the PurePlay pages' sharing (boot.js). */
(function (SF) {
  'use strict';
  var $ = function (i) { return document.getElementById(i); };
  var P = SF.params, gs = $('gs'), light = $('light');

  /* ---------- options ---------- */
  var show = (P.get('show') || 'club').toLowerCase();
  gs.dataset.show = { light: 1, club: 1, shot: 1 }[show] ? show : 'club';
  [['x', 'x'], ['y', 'y'], ['size', 'd']].forEach(function (o) {
    var v = SF.num(o[0], NaN);
    if (isFinite(v)) gs.style.setProperty('--' + o[1], v + 'px');
  });
  if (P.get('ring')) document.documentElement.style.setProperty('--ring', '#' + P.get('ring').replace(/[^0-9a-f]/gi, '').slice(0, 6));
  if (P.get('bg') === 'black') document.body.classList.add('preview-bg');
  if (P.get('status') === '0') $('status').style.display = 'none';
  function fit() { gs.style.transform = 'scale(' + Math.min(innerWidth / 1920, innerHeight / 1080) + ')'; }
  fit(); addEventListener('resize', fit);

  /* ---------- the ball light: spins ?spin= seconds (3; 0 = the whole time), then stays plain white ---------- */
  var SPIN_S = SF.num('spin', 3), stillTimer = null, isOn = false;
  function setLight(on) {
    if (on === isOn) return;
    isOn = on;
    clearTimeout(stillTimer);
    gs.classList.toggle('ready', on);
    light.classList.toggle('on', on);
    light.classList.remove('still');
    if (on && SPIN_S > 0) stillTimer = setTimeout(function () { light.classList.add('still'); }, SPIN_S * 1000);
  }

  function put(id, v) { $(id).hidden = v == null; if (v != null) $(id + '-n').textContent = Math.round(v); }
  function dist(id, yds, feet) {
    $(id + '-n').textContent = Math.round(feet ? yds * 3 : yds);
    $(id + '-u').textContent = feet ? 'ft' : 'yds';
  }
  function clubText(s) {
    var e = $('club');
    s = (s || '').replace(/(^|\s)([a-z])/g, function (m, a, b) { return a + b.toUpperCase(); });
    if (e.textContent === s) return;
    e.textContent = s; e.style.fontSize = '';
    if (e.scrollWidth > e.clientWidth) e.style.fontSize = Math.floor(118 * e.clientWidth / e.scrollWidth) + 'px';
  }

  var said = '';
  function say(text, kind) { if (text !== said) { said = text; SF.status(text, kind); } }

  function render(d) {
    gs.classList.toggle('live', !!d.running && d.ready != null);
    setLight(d.ready === true);
    clubText(d.clubName);

    var pin = d.toPinYds, putting = d.club === 'PT' || d.onGreen === true;
    $('pin').hidden = pin == null;
    if (pin != null) dist('pin', pin, putting && pin < 60);

    var l = d.last;
    $('last').hidden = !l;
    if (l) {
      var rolled = l.carryYds == null;                       // a putt, or a ball that never left the ground
      var main = rolled ? l.totalYds : l.carryYds;
      $('main').hidden = main == null;
      $('main-k').textContent = rolled ? 'Last roll' : 'Last carry';
      if (main != null) dist('main', main, rolled && main < 60);
      put('total', rolled ? null : l.totalYds);
      put('speed', l.ballSpeedMph);
    }

    if (!d.running) say('Waiting for GSPro', 'wait');
    else if (d.ready == null) say('Waiting for Uneekor', 'wait');
    else if (d.monitor === 'Sleep' || d.monitor === 'PowerSave') say('The launch monitor is asleep', 'wait');
    else if (d.monitor === 'Disconnect') say('The launch monitor is disconnected', 'err');
    else say('Connected', 'ok');
  }
  function blank() { said = ''; render({ running: true, ready: null }); said = ''; }

  /* ---------- demo ---------- */
  if (P.get('demo')) {
    var FIRST = { carryYds: 241, totalYds: 263, ballSpeedMph: 152 }, SECOND = { carryYds: 158, totalYds: 164, ballSpeedMph: 119 };
    var DEMO = [
      [2000, 'NoBall', 'DR', 'Driver', null, null], [5000, 'Ready', 'DR', 'Driver', 425, null],
      [2500, 'GoodShot', 'DR', 'Driver', 425, { carryYds: 241, totalYds: null, ballSpeedMph: 152 }],
      [2500, 'NoBall', 'I7', '7 iron', 162, FIRST], [5000, 'Ready', 'I7', '7 iron', 162, FIRST],
      [3000, 'NoBall', 'PT', 'Putter', 6.2, SECOND], [5000, 'Ready', 'PT', 'Putter', 6.2, SECOND],
      [3000, 'NoBall', 'PT', 'Putter', null, { carryYds: null, totalYds: 6.2, ballSpeedMph: 8 }]
    ];
    var i = 0;
    (function step() {
      var s = DEMO[i++ % DEMO.length];
      render({ running: true, monitor: s[1], ready: s[1] === 'Ready', club: s[2], clubName: s[3], toPinYds: s[4], onGreen: s[2] === 'PT', last: s[5] });
      setTimeout(step, s[0]);
    })();
    return;
  }

  /* ---------- the console ---------- */
  var verbose = false, link;
  SF.setOff = function (on) { document.documentElement.style.visibility = on ? 'hidden' : ''; };
  SF.setVerbose = function (on) { verbose = on; };
  function note(level, text) { if (link && (level !== 'debug' || verbose)) link.note({ level: level, page: 'gspro.html', text: String(text).slice(0, 500) }); }
  addEventListener('error', function (e) { if (e.message) note('error', e.message + ' (line ' + e.lineno + ')'); });

  link = SF.connect({
    key: 'gspro', name: 'Stein Floor - GSPro', sim: 'gspro',
    onEvent: function (name, d) { if (name === 'floor.gspro') { render(d); note('debug', 'light ' + (d.ready ? 'on' : 'off') + ', ' + d.monitor); } },
    onDown: blank                                             // never leave the light on with nobody watching the ball
  });
})(window.SF = window.SF || {});
