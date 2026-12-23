/* FormPilot public pages: tap a demo to play it in place. Without this script the link opens the video file. */
(function () {
  'use strict';
  // the phone menu closes after a choice, a tap outside or Escape
  var menu = document.querySelector('[data-menu]');
  if (menu) {
    document.addEventListener('click', function (e) { if (menu.open && (!menu.contains(e.target) || e.target.closest('a'))) menu.open = false; });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && menu.open) { menu.open = false; menu.firstElementChild.focus(); } });
  }
  // on phones the header button comes in when the big button of the first screen has scrolled away (landing.css)
  var bar = document.querySelector('[data-late-cta]'), big = document.querySelector('.hero .btn.primary');
  if (bar && !(big && 'IntersectionObserver' in window)) bar.classList.remove('late');
  else if (bar) {
    new IntersectionObserver(function (e) { bar.classList.toggle('late', e[e.length - 1].isIntersecting); }, { rootMargin: '-76px 0px 0px 0px' }).observe(big);
  }
  function stop(a) {
    var v = a.querySelector('video'); if (v) v.remove();
    a.classList.remove('on', 'wait');
    a.setAttribute('aria-label', a.dataset.play);
  }
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('[data-clip]');
    if (!a || e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    if (!a.dataset.play) a.dataset.play = a.getAttribute('aria-label');
    var on = a.classList.contains('on');
    document.querySelectorAll('[data-clip].on').forEach(stop); // one at a time
    if (on) return;
    var v = document.createElement('video');
    v.muted = true; v.loop = true; v.playsInline = true; v.setAttribute('playsinline', ''); v.setAttribute('aria-hidden', 'true');
    v.poster = a.querySelector('img').getAttribute('src');
    v.src = a.getAttribute('href');
    v.onplaying = function () { a.classList.remove('wait'); };
    // no connection or no codec: go back to the picture and say so in the label
    v.onerror = function () { stop(a); a.setAttribute('aria-label', a.dataset.play + ' (the video did not load, try again)'); a.classList.add('bad'); };
    a.classList.remove('bad'); a.classList.add('on', 'wait');
    a.setAttribute('aria-label', a.dataset.play.replace(/^Play/, 'Stop'));
    a.insertBefore(v, a.lastElementChild);
    var p = v.play(); if (p && p.catch) p.catch(function () { /* onerror handles it */ });
  });
})();
