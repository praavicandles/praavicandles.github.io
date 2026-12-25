/* Praavi Candles – "little bird lights the candle" animation.
   One scene, two uses: the website intro (live in the browser) and the WhatsApp video (rendered frame by frame).
   createBirdScene(container, {mode:"site"|"video", phone:"94937 35855", url:"praavicandles.github.io"}) -> {render(t), duration} */
(function (root) {
  "use strict";
  var W = 1080, H = 1920;
  var clamp = function (x, a, b) { return Math.max(a, Math.min(b, x)); };
  var lerp = function (a, b, k) { return a + (b - a) * k; };
  var seg = function (t, a, b) { return clamp((t - a) / (b - a), 0, 1); };
  var easeIO = function (k) { return k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; };
  var easeOut = function (k) { return 1 - Math.pow(1 - k, 3); };
  var backOut = function (k) { var c1 = 1.9, c3 = c1 + 1; return 1 + c3 * Math.pow(k - 1, 3) + c1 * Math.pow(k - 1, 2); };
  function bez(p, k) { var u = 1 - k; return [u*u*u*p[0][0] + 3*u*u*k*p[1][0] + 3*u*k*k*p[2][0] + k*k*k*p[3][0], u*u*u*p[0][1] + 3*u*u*k*p[1][1] + 3*u*k*k*p[2][1] + k*k*k*p[3][1]]; }
  function rnd(seed) { return function () { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }; }
  function f(n) { return Math.round(n * 100) / 100; }

  // ---------- geometry ----------
  var CX = 540, RIM_Y = 1300, WICK = [540, 1138];
  var BIRD_S = 1.25;
  var BEAK = [118, -24];                       // beak tip in bird units (facing right)
  var HOVER = [WICK[0] - 8 - BEAK[0] * BIRD_S, WICK[1] - 6 - BEAK[1] * BIRD_S];
  var FLY = [[-220, 560], [180, 230], [120, 1180], HOVER];
  var PERCH = [748, 1222];

  function petal(rot, len, wid, fill, op) {
    return '<path transform="rotate(' + rot + ')" d="M0,0 C' + (-wid) + ',' + (-len * .25) + ' ' + (-wid * .9) + ',' + (-len * .78) + ' 0,' + (-len) + ' C' + (wid * .9) + ',' + (-len * .78) + ' ' + wid + ',' + (-len * .25) + ' 0,0 Z" fill="' + fill + '" opacity="' + op + '"/>';
  }
  function flameSVG(id, s) {
    return '<g id="' + id + '" transform="translate(0,0) scale(0)">' +
      '<circle r="' + 95 * s + '" cy="' + (-55 * s) + '" fill="url(#gGlow)" />' +
      '<path d="M0,0 C' + (-36*s) + ',' + (-22*s) + ' ' + (-32*s) + ',' + (-72*s) + ' 0,' + (-118*s) + ' C' + (32*s) + ',' + (-72*s) + ' ' + (36*s) + ',' + (-22*s) + ' 0,0 Z" fill="url(#gFlame)"/>' +
      '<path d="M0,' + (-4*s) + ' C' + (-16*s) + ',' + (-16*s) + ' ' + (-14*s) + ',' + (-44*s) + ' 0,' + (-70*s) + ' C' + (14*s) + ',' + (-44*s) + ' ' + (16*s) + ',' + (-16*s) + ' 0,' + (-4*s) + ' Z" fill="#fffbe6" opacity=".92"/>' +
      '<ellipse cy="' + (-6*s) + '" rx="' + (7*s) + '" ry="' + (9*s) + '" fill="#4b7bff" opacity=".55"/>' +
      '</g>';
  }
  function diya(id, x, y) {
    var dots = ''; for (var i = -3; i <= 3; i++) dots += '<circle cx="' + i * 20 + '" cy="' + (14 - Math.abs(i) * 2) + '" r="4" fill="#ffd36b" opacity=".85"/>';
    return '<g transform="translate(' + x + ',' + y + ')">' +
      '<ellipse cy="58" rx="120" ry="16" fill="#000" opacity=".35" filter="url(#fSoft)"/>' +
      '<path d="M-110,0 Q-95,62 0,66 Q95,62 110,0 Q118,-10 150,-22 Q105,-30 80,-14 Q0,-30 -80,-14 Q-100,-10 -110,0 Z" fill="url(#gClay)"/>' +
      '<path d="M-96,-6 Q0,-26 96,-6 Q60,10 0,12 Q-60,10 -96,-6 Z" fill="#5a1f0c" opacity=".55"/>' + dots +
      '<g transform="translate(132,-26)">' + flameSVG(id, .62) + '</g></g>';
  }

  function build(o) {
    var r = rnd(7), bok = '';
    for (var i = 0; i < 18; i++) {
      var col = ['#ffcf6b', '#ff9bbd', '#ffb347', '#fff1c9'][i % 4];
      bok += '<circle cx="' + f(r() * W) + '" cy="' + f(200 + r() * 1500) + '" r="' + f(18 + r() * 60) + '" fill="' + col + '" opacity="' + f(.08 + r() * .16) + '"/>';
    }
    var stars = ''; for (i = 0; i < 40; i++) stars += '<circle cx="' + f(r() * W) + '" cy="' + f(r() * 900) + '" r="' + f(1 + r() * 2.2) + '" fill="#fff" opacity="' + f(.25 + r() * .5) + '"/>';
    var back = '', front = '', k;
    for (k = -4; k <= 4; k++) back += petal(k * 19, 175 - Math.abs(k) * 8, 42, 'url(#gPetalB)', 1);
    for (k = -3; k <= 3; k++) front += petal(k * 16, 150 - Math.abs(k) * 10, 38, 'url(#gPetal)', 1);
    var inner = ''; for (k = -2; k <= 2; k++) inner += petal(k * 14, 112 - Math.abs(k) * 8, 28, 'url(#gPetalI)', 1);
    var video = o.mode === 'video';
    var cta = video
      ? '<g id="cta" opacity="0"><rect x="150" y="1638" width="780" height="124" rx="62" fill="#25D366"/>' +
        '<path transform="translate(212,1700) scale(1.55)" fill="#fff" d="M0-18c-9.9 0-18 8-18 17.8 0 3.2.9 6.3 2.5 9L-18 18l9.5-2.5c2.6 1.4 5.5 2.2 8.5 2.2 9.9 0 18-8 18-17.9S9.9-18 0-18zm0 32.7c-2.7 0-5.3-.7-7.6-2.1l-.5-.3-5.6 1.5 1.5-5.5-.4-.6A14.8 14.8 0 0 1-14.8-.2C-14.8-8.4-8.2-15 0-15s14.8 6.6 14.8 14.8S8.2 14.7 0 14.7z"/>' +
        '<text x="575" y="1719" text-anchor="middle" font-family="Noto Sans, Arial, sans-serif" font-weight="700" font-size="50" fill="#fff">Order: ' + o.phone + '</text></g>' +
        '<text id="url" opacity="0" x="540" y="1845" text-anchor="middle" font-family="Noto Sans, Arial, sans-serif" font-weight="600" font-size="40" fill="#ffe6ef">' + o.url + '</text>'
      : '<g id="cta" opacity="0"><rect x="230" y="1640" width="620" height="120" rx="60" fill="url(#gGold)"/>' +
        '<g transform="translate(318,1700)" fill="none" stroke="#5c142d" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"><path d="M-30,-22h10l8,34h34l7-24H-15"/><circle cx="-6" cy="22" r="4" fill="#5c142d"/><circle cx="18" cy="22" r="4" fill="#5c142d"/></g>' +
        '<text x="575" y="1718" text-anchor="middle" font-family="Georgia, Noto Serif, serif" font-weight="700" font-size="52" fill="#5c142d">Tap to order</text></g>' +
        '<text id="url" opacity="0" x="540" y="1845" text-anchor="middle" font-family="Arial, sans-serif" font-size="34" fill="#ffe6ef">tap anywhere</text>';
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="xMidYMid slice" width="100%" height="100%" style="display:block">' +
      '<defs>' +
      '<linearGradient id="gSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#12040b"/><stop offset=".55" stop-color="#2e0a1b"/><stop offset="1" stop-color="#5c142d"/></linearGradient>' +
      '<radialGradient id="gWarm" cx=".5" cy=".59" r=".62"><stop offset="0" stop-color="#ffb347" stop-opacity=".95"/><stop offset=".35" stop-color="#e0683a" stop-opacity=".45"/><stop offset="1" stop-color="#7a1f3d" stop-opacity="0"/></radialGradient>' +
      '<radialGradient id="gGlow"><stop offset="0" stop-color="#ffe08a" stop-opacity=".95"/><stop offset=".4" stop-color="#ffab3d" stop-opacity=".45"/><stop offset="1" stop-color="#ff7a00" stop-opacity="0"/></radialGradient>' +
      '<linearGradient id="gFlame" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#ff5a00"/><stop offset=".45" stop-color="#ffab2e"/><stop offset="1" stop-color="#fff2a8"/></linearGradient>' +
      '<linearGradient id="gPetal" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#d43f78"/><stop offset=".6" stop-color="#f58bb2"/><stop offset="1" stop-color="#ffe3ee"/></linearGradient>' +
      '<linearGradient id="gPetalB" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#a62358"/><stop offset=".7" stop-color="#e06a98"/><stop offset="1" stop-color="#ffc6db"/></linearGradient>' +
      '<linearGradient id="gPetalI" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#f06f9f"/><stop offset="1" stop-color="#fff4f8"/></linearGradient>' +
      '<linearGradient id="gGold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff0b3"/><stop offset=".45" stop-color="#f2c04e"/><stop offset="1" stop-color="#b8801c"/></linearGradient>' +
      '<linearGradient id="gGoldD" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d9a531"/><stop offset="1" stop-color="#6e4710"/></linearGradient>' +
      '<linearGradient id="gClay" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d0743f"/><stop offset="1" stop-color="#7a2e14"/></linearGradient>' +
      '<linearGradient id="gLeaf" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#6fbf73"/><stop offset="1" stop-color="#1f6b3a"/></linearGradient>' +
      '<radialGradient id="gBody" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#ffe27a"/><stop offset=".6" stop-color="#f5a623"/><stop offset="1" stop-color="#d9731a"/></radialGradient>' +
      '<linearGradient id="gWing" x1="1" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#c8541b"/><stop offset="1" stop-color="#6e2209"/></linearGradient>' +
      '<radialGradient id="gVig" cx=".5" cy=".5" r=".75"><stop offset=".6" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".65"/></radialGradient>' +
      '<linearGradient id="gTitle" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff6d6"/><stop offset=".55" stop-color="#ffd36b"/><stop offset="1" stop-color="#e0a133"/></linearGradient>' +
      '<filter id="fSoft" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="10"/></filter>' +
      '<filter id="fBok" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="6"/></filter>' +
      '<filter id="fGlowT" x="-20%" y="-50%" width="140%" height="200%"><feGaussianBlur stdDeviation="8" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>' +
      '</defs>' +
      '<rect width="' + W + '" height="' + H + '" fill="url(#gSky)"/>' +
      '<g id="stars">' + stars + '</g>' +
      '<rect id="warm" width="' + W + '" height="' + H + '" fill="url(#gWarm)" opacity="0"/>' +
      '<g id="bokeh" filter="url(#fBok)" opacity=".5">' + bok + '</g>' +
      // floor
      '<g id="stage" transform="translate(0,-80) translate(540,1300) scale(1.3) translate(-540,-1300)">' +
      '<ellipse cx="540" cy="1520" rx="620" ry="120" fill="#000" opacity=".28" filter="url(#fSoft)"/>' +
            // urli + lotus
      '<g id="urli">' +
      '<ellipse cx="540" cy="1460" rx="300" ry="34" fill="#000" opacity=".4" filter="url(#fSoft)"/>' +
      '<path d="M270,' + RIM_Y + ' Q300,1450 540,1458 Q780,1450 810,' + RIM_Y + ' Z" fill="url(#gGoldD)"/>' +
      '<ellipse cx="540" cy="' + RIM_Y + '" rx="272" ry="58" fill="url(#gGold)"/>' +
      '<ellipse cx="540" cy="' + (RIM_Y + 4) + '" rx="246" ry="44" fill="#7a4a12"/>' +
      '<ellipse cx="540" cy="' + (RIM_Y + 8) + '" rx="236" ry="38" fill="#2f6f8f" opacity=".9"/>' +
      '<path d="M330,1300 Q420,1262 470,1300 Q400,1330 330,1300 Z" fill="url(#gLeaf)"/><path d="M750,1300 Q660,1262 610,1300 Q680,1330 750,1300 Z" fill="url(#gLeaf)"/>' +
      '<g transform="translate(540,1300)">' + back + front + inner + '</g>' +
      '<rect x="536" y="' + (WICK[1]) + '" width="8" height="34" rx="4" fill="#2a1a12"/>' +
      '<ellipse id="lotusGlow" cx="540" cy="1215" rx="230" ry="130" fill="url(#gGlow)" opacity="0"/>' +
      '<ellipse id="waterGlow" cx="540" cy="1312" rx="200" ry="26" fill="#ffd27a" opacity="0" filter="url(#fSoft)"/>' +
      '</g>' +
      diya('fl1', 330, 1500) + diya('fl2', 750, 1500) +
      '<g transform="translate(' + WICK[0] + ',' + WICK[1] + ')">' + flameSVG('flame', 1) + '</g>' +
      '<g id="sparks" opacity="0">' + (function () { var s = ''; for (var j = 0; j < 14; j++) s += '<circle r="' + (4 + (j % 3) * 2) + '" fill="' + (j % 2 ? '#fff2a8' : '#ffb347') + '"/>'; return s; })() + '</g>' +
      // bird
      '<g id="bird" transform="translate(-400,-400)"><g id="birdFlip">' +
      '<path id="wingB" d="M-4,-14 C-24,-84 -100,-108 -138,-80 C-106,-64 -96,-48 -100,-26 C-74,-30 -48,-14 -4,-14 Z" fill="#6e2209" opacity=".8"/>' +
      '<path d="M-54,6 C-90,-6 -128,-12 -142,4 C-126,10 -120,22 -136,36 C-104,40 -76,30 -50,28 Z" fill="url(#gWing)"/>' +
      '<g id="legs" opacity="0" stroke="#7a3b12" stroke-width="5" stroke-linecap="round" fill="none"><path d="M-6,38 L-2,72 M-2,72 l-14,6 M-2,72 l12,6"/><path d="M18,36 L22,70 M22,70 l-14,6 M22,70 l12,6"/></g>' +
      '<ellipse rx="66" ry="48" fill="url(#gBody)" transform="rotate(-10)"/>' +
      '<ellipse cx="12" cy="20" rx="42" ry="26" fill="#fff1c9" opacity=".9"/>' +
      '<circle cx="56" cy="-30" r="36" fill="url(#gBody)"/>' +
      '<path d="M30,-62 C42,-80 62,-76 70,-62" stroke="#d9731a" stroke-width="5" fill="none" stroke-linecap="round"/>' +
      '<circle cx="64" cy="-18" r="9" fill="#ff8aa8" opacity=".55"/>' +
      '<circle cx="68" cy="-38" r="7.5" fill="#1b0f0a"/><circle cx="70.5" cy="-40.5" r="2.6" fill="#fff"/>' +
      '<path d="M86,-36 L' + BEAK[0] + ',' + BEAK[1] + ' L86,-14 Z" fill="#f0761f"/><path d="M86,-25 L' + (BEAK[0] - 4) + ',' + BEAK[1] + '" stroke="#a8420c" stroke-width="2"/>' +
      '<g id="ember" transform="translate(' + BEAK[0] + ',' + BEAK[1] + ')"><circle r="26" fill="url(#gGlow)"/><circle r="8" fill="#fff2a8"/></g>' +
      '<g id="wingF"><path d="M-4,-14 C-24,-84 -100,-108 -138,-80 C-106,-64 -96,-48 -100,-26 C-74,-30 -48,-14 -4,-14 Z" fill="url(#gWing)"/>' +
      '<path d="M-20,-30 C-50,-60 -90,-78 -122,-78 M-34,-24 C-60,-46 -92,-58 -112,-56 M-46,-20 C-70,-34 -92,-40 -104,-38" stroke="#ffb36b" stroke-opacity=".45" stroke-width="3" fill="none" stroke-linecap="round"/></g>' +
      '</g></g>' +
      '</g>' +
      // text
      '<g id="title" opacity="0" filter="url(#fGlowT)"><text x="540" y="400" text-anchor="middle" font-family="Noto Serif Display, Georgia, serif" font-weight="700" font-size="118" fill="url(#gTitle)" letter-spacing="2">Praavi Candles</text></g>' +
      '<text id="tag" opacity="0" x="540" y="480" text-anchor="middle" font-family="Noto Serif, Georgia, serif" font-style="italic" font-size="44" fill="#ffe6ef">Light up happiness</text>' +
      '<text id="te" opacity="0" x="540" y="560" text-anchor="middle" font-family="Noto Sans Telugu, sans-serif" font-weight="600" font-size="46" fill="#ffd36b">చేతితో చేసిన కొవ్వొత్తులు</text>' +
      cta +
      '<rect width="' + W + '" height="' + H + '" fill="url(#gVig)" pointer-events="none"/>' +
      '<rect id="fade" width="' + W + '" height="' + H + '" fill="#000" opacity="1" pointer-events="none"/>' +
      '</svg>';
  }

  function createBirdScene(container, opts) {
    var o = opts || {}; o.mode = o.mode || 'site'; o.phone = o.phone || '94937 35855'; o.url = o.url || 'praavi-candles.vercel.app';
    container.innerHTML = build(o);
    var svg = container.querySelector('svg'), q = function (id) { return svg.querySelector('#' + id); };
    var el = { warm: q('warm'), bokeh: q('bokeh'), flame: q('flame'), fl1: q('fl1'), fl2: q('fl2'), sparks: q('sparks'), bird: q('bird'), flip: q('birdFlip'),
      wingF: q('wingF'), lotusGlow: q('lotusGlow'), waterGlow: q('waterGlow'), wingB: q('wingB'), legs: q('legs'), ember: q('ember'), title: q('title'), tag: q('tag'), te: q('te'), cta: q('cta'), url: q('url'), fade: q('fade'), stars: q('stars') };
    var sparkEls = el.sparks.querySelectorAll('circle'), rs = rnd(11), sparkDir = [];
    for (var i = 0; i < sparkEls.length; i++) sparkDir.push([Math.cos(i / sparkEls.length * 6.283 + rs()), Math.sin(i / sparkEls.length * 6.283 + rs()) - .4, 120 + rs() * 140]);
    var IGN = 3.05, duration = o.mode === 'video' ? 9 : 6.2;
    function set(e, a, v) { e.setAttribute(a, v); }
    function flameT(t0, t, s) {
      var k = seg(t, t0, t0 + .45);
      if (k <= 0) return 'scale(0)';
      var fl = 1 + .06 * Math.sin(t * 23) + .04 * Math.sin(t * 37 + 1.3), sw = 2.2 * Math.sin(t * 9);
      return 'rotate(' + f(sw) + ') scale(' + f(backOut(k) * (s || 1) * (2 - fl)) + ',' + f(backOut(k) * (s || 1) * fl) + ')';
    }
    function render(t) {
      // fade in / out
      var fadeOut = o.mode === 'video' ? seg(t, 8.6, 9) : 0;
      set(el.fade, 'opacity', f(Math.max(1 - easeOut(seg(t, 0, .7)), fadeOut)));
      // light
      var lit = easeOut(seg(t, IGN, IGN + 1.1)), flick = .92 + .08 * Math.sin(t * 17);
      set(el.warm, 'opacity', f(lit * flick));
      set(el.bokeh, 'opacity', f(.45 + .55 * lit));
      set(el.bokeh, 'transform', 'translate(0,' + f(-t * 14) + ')');
      set(el.stars, 'opacity', f(1 - .6 * lit)); set(el.lotusGlow, 'opacity', f(.55 * lit * flick)); set(el.waterGlow, 'opacity', f(.5 * lit));
      set(el.flame, 'transform', flameT(IGN, t));
      set(el.fl1, 'transform', flameT(IGN + .75, t, 1));
      set(el.fl2, 'transform', flameT(IGN + 1.05, t, 1));
      // sparks
      var sk = seg(t, IGN, IGN + .7);
      set(el.sparks, 'opacity', f(sk > 0 && sk < 1 ? 1 - sk : 0));
      for (var i = 0; i < sparkEls.length; i++) { var d = sparkDir[i], e = easeOut(sk); sparkEls[i].setAttribute('cx', f(WICK[0] + d[0] * d[2] * e)); sparkEls[i].setAttribute('cy', f(WICK[1] - 50 + d[1] * d[2] * e + 60 * sk * sk)); }
      // bird
      var x, y, rot = 0, flip = 1, flapHz = 7, flapAmp = 1, folded = 0;
      if (t < 2.55) {
        var k = easeIO(seg(t, .35, 2.55)), p = bez(FLY, k), p2 = bez(FLY, Math.min(1, k + .02));
        x = p[0]; y = p[1] + 10 * Math.sin(t * 7); rot = clamp(Math.atan2(p2[1] - p[1], p2[0] - p[0]) * 57.3 * .35, -18, 22);
      } else if (t < IGN + .25) {
        var hk = seg(t, 2.55, IGN); x = HOVER[0] + 6 * Math.sin(t * 5) + 10 * easeIO(hk); y = HOVER[1] + 5 * Math.sin(t * 11); rot = 8 * easeIO(hk); flapHz = 11;
      } else if (t < IGN + 1.05) {
        var pk = easeIO(seg(t, IGN + .25, IGN + 1.05));
        x = lerp(HOVER[0] + 10, PERCH[0], pk); y = lerp(HOVER[1], PERCH[1], pk) - 150 * Math.sin(pk * Math.PI); rot = -10 * Math.sin(pk * Math.PI); flapHz = 9;
        flip = pk < .5 ? 1 : -1;
      } else { x = PERCH[0]; y = PERCH[1] + 2 * Math.sin(t * 3); flip = -1; folded = easeOut(seg(t, IGN + 1.05, IGN + 1.35)); rot = 3 * Math.sin(t * 2.2); }
      set(el.bird, 'transform', 'translate(' + f(x) + ',' + f(y) + ') rotate(' + f(rot) + ') scale(' + BIRD_S + ')');
      set(el.flip, 'transform', 'scale(' + flip + ',1)');
      var ang = -50 * Math.sin(t * flapHz * 6.283) * flapAmp * (1 - folded) - 10, sy = lerp(1, .42, folded), fr = lerp(ang, 8, folded);
      set(el.wingF, 'transform', 'rotate(' + f(fr) + ') scale(1,' + f(sy) + ')');
      set(el.wingB, 'transform', 'rotate(' + f(lerp(-ang * .6 - 20, 4, folded)) + ') scale(.9,' + f(sy) + ')');
      set(el.legs, 'opacity', f(folded));
      set(el.ember, 'opacity', t < IGN ? f(.85 + .15 * Math.sin(t * 30)) : '0');
      // text
      var a1 = easeOut(seg(t, IGN + .9, IGN + 1.7)); set(el.title, 'opacity', f(a1)); set(el.title, 'transform', 'translate(0,' + f(30 * (1 - a1)) + ')');
      var a2 = easeOut(seg(t, IGN + 1.3, IGN + 2)); set(el.tag, 'opacity', f(a2));
      var a3 = easeOut(seg(t, IGN + 1.6, IGN + 2.3)); set(el.te, 'opacity', f(a3));
      var a4 = easeOut(seg(t, IGN + 2.1, IGN + 2.7)), pulse = 1 + .035 * Math.sin(t * 5) * a4;
      set(el.cta, 'opacity', f(a4)); set(el.cta, 'transform', 'translate(540,1700) scale(' + f(lerp(.85, 1, a4) * pulse) + ') translate(-540,-1700)');
      set(el.url, 'opacity', f(easeOut(seg(t, IGN + 2.6, IGN + 3.2)) * (o.mode === 'video' ? 1 : .7)));
    }
    render(0);
    return { render: render, duration: duration, svg: svg };
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = { createBirdScene: createBirdScene };
  else root.createBirdScene = createBirdScene;
})(this);
