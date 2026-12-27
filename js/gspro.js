/* SteinFloor — the GSPro floor (gspro.html). The console sends one message, "floor.gspro", with
   everything on the page, each time something changes (gsfloor.go in stein-console). This page has a
   connection of its own and takes no part in the PurePlay pages' sharing (boot.js). */
(function (SF) {
  'use strict';
  var $ = function (i) { return document.getElementById(i); };
  var P = SF.params, gs = $('gs'), light = $('light');

  /* ---------- where the pieces go ----------
     PLACES: x, y, width, height and rotation on the 1920 x 1080 canvas, as OBS counts them: a turned piece's
     x and y are where its own top left corner lands. */
  /* places (written by tools/make-obs-scenes.py) */
  var PLACES = {
    light: [705, 280, 340, 340, 0],
    club: [655, 145, 440, 120, 0],
    lie: [1105, 160, 320, 90, 0],
    pin: [310, 350, 350, 190, 0],
    hole: [30, 1080, 1080, 260, 270],
    last: [1105, 345, 320, 220, 0],
    ball: [1435, 300, 200, 200, 0],
    smash: [1435, 500, 200, 200, 0],
    clubspeed: [1435, 700, 200, 200, 0]
  };
  /* end of places */
  var SIZE = { light: [380, 380], club: [520, 141], lie: [320, 90], pin: [430, 233], hole: [1080, 260], last: [420, 289],
               ball: [400, 400], smash: [400, 400], clubspeed: [400, 400] };           // what each is drawn at
  var DIALS = { ball: 'ball', smash: 'smash', clubspeed: 'club' };
  var one = (P.get('piece') || '').toLowerCase(), show = (P.get('show') || 'shot').toLowerCase();
  var WHOLE = { light: ['light'], club: ['light', 'club', 'lie', 'pin', 'hole'] }[show] || Object.keys(PLACES);
  if (one && !PLACES[one]) { gs.style.display = 'none'; SF.status('Unknown piece “' + one.replace(/[<>&"]/g, '') + '”', 'err'); return; }

  /* The whole page keeps the b3 options x, y and size: they move the light, and the rest along with it. */
  var dx = one ? 0 : SF.num('x', 875) - 875, dy = one ? 0 : SF.num('y', 450) - 450, grow = one ? 1 : SF.num('size', 310) / 310;
  Object.keys(PLACES).forEach(function (k) {
    var e = $('p-' + k), p = PLACES[k], s = SIZE[k], f;
    e.style.width = s[0] + 'px'; e.style.height = s[1] + 'px';
    if (one ? k !== one : WHOLE.indexOf(k) < 0) { e.classList.add('off'); return; }
    if (one) return;
    f = Math.min(p[2] / s[0], p[3] / s[1]);
    var x = p[0], y = p[1];
    if (k === 'light') { f *= grow; x += (p[2] - s[0] * f) / 2; y += (p[3] - s[1] * f) / 2; }
    if (k !== 'hole') { x += dx; y += dy; }
    e.style.transform = 'translate(' + x + 'px,' + y + 'px) rotate(' + p[4] + 'deg) scale(' + f + ')';
  });
  var W = one ? SIZE[one][0] : 1920, H = one ? SIZE[one][1] : 1080;
  function fit() {
    var f = Math.min(innerWidth / W, innerHeight / H);
    gs.style.transform = 'translate(' + (one ? (innerWidth - W * f) / 2 : 0) + 'px,' + (one ? (innerHeight - H * f) / 2 : 0) + 'px) scale(' + f + ')';
  }
  fit(); addEventListener('resize', fit);

  if (P.get('ring')) document.documentElement.style.setProperty('--ring', '#' + P.get('ring').replace(/[^0-9a-f]/gi, '').slice(0, 6));
  if (P.get('bg') === 'black') document.body.classList.add('preview-bg');
  // only one of the pieces says what the floor is waiting for: the light
  if (P.get('status') === '0' || one && one !== 'light') $('status').style.display = 'none';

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

  /* ---------- the rest ---------- */
  var dials = {};
  Object.keys(DIALS).forEach(function (k) { if (!$('p-' + k).classList.contains('off')) dials[k] = SF.gfx.gauge($('p-' + k), DIALS[k]); });
  function empty(k, on) { $('p-' + k).classList.toggle('empty', on); }
  function dist(id, yds, feet) {
    $(id + '-n').textContent = Math.round(feet ? yds * 3 : yds);
    $(id + '-u').textContent = feet ? 'ft' : 'yds';
  }
  // A long name shrinks to its piece's width.
  function word(k, s, size) {
    var e = $(k), box = $('p-' + k);
    if (e.textContent === s) return;
    e.textContent = s; e.style.fontSize = '';
    if (e.offsetWidth > box.clientWidth) e.style.fontSize = Math.floor(size * box.clientWidth / e.offsetWidth) + 'px';
  }
  function dial(k, v, l) {
    if (!dials[k]) return;
    if (v != null) dials[k].read(v, l.ballSpeedMph + '|' + l.carryYds, l.club, null);
    $('p-' + k).classList.toggle('old', !!l && v == null);       // this shot's reading isn't there: the needle is the shot before's
  }

  var said = '';
  function say(text, kind) { if (text !== said) { said = text; SF.status(text, kind); } }

  function render(d) {
    gs.classList.toggle('live', !!d.running && d.ready != null);
    setLight(d.ready === true);
    word('club', (d.clubName || '').replace(/(^|\s)([a-z])/g, function (m, a, b) { return a + b.toUpperCase(); }), 118);
    word('lie', d.lie || '', 54);

    var pin = d.toPinYds, putting = d.club === 'PT' || d.onGreen === true;
    empty('pin', pin == null);
    if (pin != null) dist('pin', pin, putting && pin < 60);

    var h = d.hole;
    empty('hole', !h);
    if (h) {
      $('hole').textContent = 'Hole ' + h.number;
      $('hole-sub').textContent = [h.par ? 'Par ' + h.par : '', h.holedIn ? 'Holed in ' + h.holedIn : h.stroke ? 'Stroke ' + h.stroke : ''].filter(Boolean).join('  ·  ');
    }

    var l = d.last;
    var rolled = !!l && l.carryYds == null;                    // a putt, or a ball that never left the ground
    var main = l ? (rolled ? l.totalYds : l.carryYds) : null;
    empty('last', main == null);
    if (main != null) {
      $('main-k').textContent = rolled ? 'Last roll' : 'Last carry';
      dist('main', main, rolled && main < 60);
      $('total').hidden = rolled || l.totalYds == null;
      if (l.totalYds != null) $('total-n').textContent = Math.round(l.totalYds);
      var off = l.offlineYds, n = off == null ? 0 : Math.round(Math.abs(off));
      $('off').hidden = off == null;
      $('off-k').textContent = n ? (off > 0 ? 'Right of aim' : 'Left of aim') : 'Off line';
      $('off-n').textContent = n;
    }
    if (l) { dial('ball', l.ballSpeedMph, l); dial('smash', l.smash, l); dial('clubspeed', l.clubSpeedMph, l); }

    if (!d.running) say('Waiting for GSPro', 'wait');
    else if (d.ready == null) say('Waiting for Uneekor', 'wait');
    else if (d.monitor === 'Sleep' || d.monitor === 'PowerSave') say('The launch monitor is asleep', 'wait');
    else if (d.monitor === 'Disconnect') say('The launch monitor is disconnected', 'err');
    else say('Connected', 'ok');
  }
  function blank() { said = ''; render({ running: true, ready: null }); said = ''; }

  /* ---------- demo ---------- */
  if (P.get('demo')) {
    var T = function (carry, total, off, ball, clubMph, smash, club) { return { carryYds: carry, totalYds: total, offlineYds: off, ballSpeedMph: ball, clubSpeedMph: clubMph, smash: smash, club: club }; };
    var FIRST = T(241, 263, 11.6, 152, 103.4, 1.47, 'Driver'), SECOND = T(158, 164, -4.2, 119, 86.2, 1.38, 'Iron7');
    var H = function (n, par, stroke, holedIn) { return { number: n, par: par, stroke: stroke, holedIn: holedIn }; };
    var DEMO = [
      [2000, 'NoBall', 'DR', 'Driver', 425, null, 'Tee', H(7, 4, 1)], [5000, 'Ready', 'DR', 'Driver', 425, null, 'Tee', H(7, 4, 1)],
      [2500, 'GoodShot', 'DR', 'Driver', 425, T(241, null, null, 152, null, null, 'Driver'), 'Tee', H(7, 4, 1)],
      [2500, 'NoBall', 'I7', '7 iron', 162, FIRST, 'Semi-rough', H(7, 4, 2)], [5000, 'Ready', 'I7', '7 iron', 162, FIRST, 'Semi-rough', H(7, 4, 2)],
      [3000, 'NoBall', 'PT', 'Putter', 6.2, SECOND, 'Green', H(7, 4, 3)], [5000, 'Ready', 'PT', 'Putter', 6.2, SECOND, 'Green', H(7, 4, 3)],
      [3000, 'NoBall', 'PT', 'Putter', null, T(null, 6.2, null, 8, null, null, 'Putter'), null, H(7, 4, null, 3)]
    ];
    var i = 0;
    (function step() {
      var s = DEMO[i++ % DEMO.length];
      render({ running: true, monitor: s[1], ready: s[1] === 'Ready', club: s[2], clubName: s[3], toPinYds: s[4], onGreen: s[2] === 'PT', last: s[5], lie: s[6], hole: s[7] });
      setTimeout(step, s[0]);
    })();
    return;
  }

  /* ---------- the console ---------- */
  var verbose = false, link;
  SF.setOff = function (on) { document.documentElement.style.visibility = on ? 'hidden' : ''; };
  SF.setVerbose = function (on) { verbose = on; };
  function note(level, text) { if (link && (level !== 'debug' || verbose)) link.note({ level: level, page: 'gspro.html' + (one ? ' ' + one : ''), text: String(text).slice(0, 500) }); }
  addEventListener('error', function (e) { if (e.message) note('error', e.message + ' (line ' + e.lineno + ')'); });

  link = SF.connect({
    key: 'gspro', name: 'Stein Floor - GSPro', sim: 'gspro',
    onEvent: function (name, d) { if (name === 'floor.gspro') { render(d); note('debug', 'light ' + (d.ready ? 'on' : 'off') + ', ' + d.monitor); } },
    onDown: blank                                             // never leave the light on with nobody watching the ball
  });
})(window.SF = window.SF || {});
