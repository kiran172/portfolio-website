(function () {
  'use strict';

  /* ---------- Live prefers-reduced-motion ----------
     Keep the MediaQueryList around and subscribe to changes so toggling the OS
     setting takes effect without a page reload. Older Safari only has addListener. */
  var motionMQ = window.matchMedia('(prefers-reduced-motion: reduce)');
  var reduceMotion = motionMQ.matches;
  function onMotionChange(e) { reduceMotion = e.matches; }
  if (motionMQ.addEventListener) motionMQ.addEventListener('change', onMotionChange);
  else if (motionMQ.addListener) motionMQ.addListener(onMotionChange);

  /* ---------- Theme (applied early via inline script in <head>) ---------- */
  function safeGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function safeSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }

  function initTheme() {
    var btn = document.querySelector('.theme-toggle');
    if (!btn) return;
    btn.addEventListener('click', function () {
      var next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', next);
      safeSet('theme', next);
      btn.setAttribute('aria-label', next === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
    });
  }

  /* ---------- Mobile nav ---------- */
  function initNav() {
    var toggle = document.querySelector('.nav-toggle');
    var links = document.querySelector('.nav-links');
    if (!toggle || !links) return;

    function setOpen(open) {
      links.classList.toggle('open', open);
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    }

    toggle.addEventListener('click', function () {
      setOpen(!links.classList.contains('open'));
    });
    links.querySelectorAll('a').forEach(function (a) {
      a.addEventListener('click', function () { setOpen(false); });
    });
    // Escape closes the menu and returns focus to the toggle.
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && links.classList.contains('open')) {
        setOpen(false);
        toggle.focus();
      }
    });
    // A click outside the menu closes it.
    document.addEventListener('click', function (e) {
      if (!links.classList.contains('open')) return;
      if (!links.contains(e.target) && !toggle.contains(e.target)) setOpen(false);
    });
  }

  /* ---------- Scroll progress + back to top ---------- */
  function initScrollUI() {
    var bar = document.querySelector('.scroll-progress');
    var top = document.querySelector('.to-top');
    var docEl = document.documentElement;

    if (top) {
      top.addEventListener('click', function () {
        window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
      });
    }

    // Cache scrollHeight: reading it on every scroll event forces synchronous layout.
    var maxScroll = 0;
    function measure() { maxScroll = docEl.scrollHeight - window.innerHeight; }

    // Throttle scroll work to one paint via a queued rAF flag.
    var queued = false;
    function apply() {
      queued = false;
      var pct = maxScroll > 0 ? window.scrollY / maxScroll : 0;
      if (pct > 1) pct = 1;          // clamp
      if (pct < 0) pct = 0;
      // scaleX stays on the compositor; animating width would relayout every frame.
      if (bar) bar.style.transform = 'scaleX(' + pct + ')';
      if (top) top.classList.toggle('show', window.scrollY > 500);
    }
    function onScroll() {
      if (!queued) { queued = true; requestAnimationFrame(apply); }
    }

    measure();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', function () { measure(); apply(); });
    // Fonts load late and change layout height.
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(function () { measure(); apply(); });
    }
    // These controls change page height as their transition runs; remeasure after it settles.
    document.addEventListener('click', function (e) {
      if (e.target.closest && e.target.closest('.expand-btn, .filter-btn, .demo-tab')) {
        setTimeout(function () { measure(); apply(); }, 550);
      }
    });
    apply();
  }

  /* ---------- Scroll reveal (staggered) ---------- */
  function initReveal() {
    var els = document.querySelectorAll('.reveal');
    if (!els.length) return;
    if (!('IntersectionObserver' in window) || reduceMotion) {
      els.forEach(function (el) { el.classList.add('in'); });
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      var i = 0;
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        var el = e.target;
        setTimeout(function () { el.classList.add('in'); }, i * 90);
        i++;
        io.unobserve(el);
      });
    }, { threshold: 0.1, rootMargin: '0px 0px -40px 0px' });
    els.forEach(function (el) { io.observe(el); });
  }

  /* ---------- Typewriter role cycle ---------- */
  function initTypewriter() {
    var el = document.querySelector('[data-typewriter]');
    if (!el) return;
    var roles;
    try { roles = JSON.parse(el.getAttribute('data-typewriter')); } catch (e) { return; }
    if (!roles || !roles.length) return;

    // A stable label for assistive tech — screen readers should never be fed the
    // mutating per-character string, so the animation lives in an aria-hidden sibling.
    var srLabel = document.createElement('span');
    srLabel.className = 'sr-only';
    srLabel.textContent = roles[0];

    var vis = document.createElement('span');
    vis.setAttribute('aria-hidden', 'true');
    var span = document.createElement('span');
    var caret = document.createElement('span');
    caret.className = 'type-cursor';
    vis.appendChild(span);
    vis.appendChild(caret);

    el.textContent = '';
    el.appendChild(srLabel);
    el.appendChild(vis);

    if (reduceMotion) { span.textContent = roles[0]; return; }

    var r = 0, c = 0, deleting = false, timer = null, running = false;

    function tick() {
      var word = roles[r];
      if (!deleting) {
        c++;
        span.textContent = word.slice(0, c);
        if (c === word.length) {
          deleting = true;
          timer = setTimeout(tick, 2000);
          return;
        }
        timer = setTimeout(tick, 55);
        return;
      }
      c--;
      span.textContent = word.slice(0, c);
      if (c === 0) {
        deleting = false;
        r = (r + 1) % roles.length;
        timer = setTimeout(tick, 350);
        return;
      }
      timer = setTimeout(tick, 28);
    }

    function start() {
      if (running || reduceMotion) return;
      running = true;
      timer = setTimeout(tick, 700);
    }
    function stop() {
      running = false;
      if (timer) { clearTimeout(timer); timer = null; }
    }

    // Only animate while the element is on-screen, so it doesn't retype into nothing.
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        entries.forEach(function (e) { if (e.isIntersecting) start(); else stop(); });
      }, { threshold: 0 }).observe(el);
    } else {
      start();
    }
    // Pause when the tab is hidden.
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) stop(); else start();
    });
  }

  /* ---------- Animated stat counters ---------- */
  function format(el, value) {
    var decimals = parseInt(el.getAttribute('data-decimals') || '0', 10);
    var prefix = el.getAttribute('data-prefix') || '';
    var suffix = el.getAttribute('data-suffix') || '';
    return prefix + value.toLocaleString(undefined, {
      minimumFractionDigits: decimals, maximumFractionDigits: decimals
    }) + suffix;
  }

  function initCounters() {
    var stats = document.querySelectorAll('[data-count]');
    if (!stats.length) return;

    function run(el) {
      var target = parseFloat(el.getAttribute('data-count'));
      if (isNaN(target)) return;
      var dur = 1400, start = null;
      function frame(ts) {
        if (start === null) start = ts;
        var p = Math.min((ts - start) / dur, 1);
        var eased = 1 - Math.pow(1 - p, 3);
        el.textContent = format(el, target * eased);
        if (p < 1) requestAnimationFrame(frame);
      }
      requestAnimationFrame(frame);
    }

    // Reduced motion: leave the real values already present in the HTML untouched.
    if (reduceMotion) return;

    // The real value ships in the HTML (so crawlers/ATS/no-JS see it). Only when we are
    // about to animate do we reserve the element's rendered width — so the count-up from
    // a blanked "0" doesn't reflow its neighbours — and then blank it to a formatted zero.
    stats.forEach(function (el) {
      var target = parseFloat(el.getAttribute('data-count'));
      if (isNaN(target)) return;
      el.style.minWidth = el.getBoundingClientRect().width + 'px';
      el.textContent = format(el, 0);
    });

    if (!('IntersectionObserver' in window)) {
      stats.forEach(run);
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { run(e.target); io.unobserve(e.target); }
      });
    }, { threshold: 0.5 });
    stats.forEach(function (el) { io.observe(el); });
  }

  /* ---------- Cursor-follow glow on cards ---------- */
  function initCardGlow() {
    if (reduceMotion) return;
    document.querySelectorAll('.project-card').forEach(function (card) {
      // mousemove fires more often than the screen refreshes; coalesce into one rAF
      // per frame using a pending flag and the most recent coordinates.
      var pending = false, lastX = 0, lastY = 0;
      card.addEventListener('mousemove', function (e) {
        var r = card.getBoundingClientRect();
        lastX = ((e.clientX - r.left) / r.width) * 100;
        lastY = ((e.clientY - r.top) / r.height) * 100;
        if (pending) return;
        pending = true;
        requestAnimationFrame(function () {
          pending = false;
          card.style.setProperty('--mx', lastX + '%');
          card.style.setProperty('--my', lastY + '%');
        });
      });
    });
  }

  /* ---------- Project filters ---------- */
  function initFilters() {
    var bar = document.querySelector('.filter-bar');
    if (!bar) return;
    var buttons = bar.querySelectorAll('.filter-btn');
    var items = document.querySelectorAll('[data-tags]');
    var count = document.querySelector('.filter-count');

    function apply(tag) {
      var shown = 0;
      items.forEach(function (item) {
        var tags = (item.getAttribute('data-tags') || '').split(/\s+/);
        var match = tag === 'all' || tags.indexOf(tag) !== -1;
        item.classList.toggle('hidden', !match);
        if (match) shown++;
      });
      if (count) count.textContent = shown + (shown === 1 ? ' project' : ' projects');
    }

    buttons.forEach(function (btn) {
      btn.addEventListener('click', function () {
        buttons.forEach(function (b) {
          b.classList.remove('active');
          b.setAttribute('aria-pressed', 'false');
        });
        btn.classList.add('active');
        btn.setAttribute('aria-pressed', 'true');
        apply(btn.getAttribute('data-filter'));
      });
    });

    apply('all');
  }

  /* ---------- Expandable case detail ---------- */
  function initExpanders() {
    document.querySelectorAll('.expand-btn').forEach(function (btn) {
      var target = document.getElementById(btn.getAttribute('aria-controls'));
      if (!target) return;
      btn.addEventListener('click', function () {
        var open = target.classList.toggle('open');
        btn.setAttribute('aria-expanded', open ? 'true' : 'false');
        var label = btn.querySelector('.expand-label');
        if (label) label.textContent = open ? 'Hide technical detail' : 'Show technical detail';
      });
    });
  }

  /* ---------- initSectionSpy: removed as dead code ----------
     It queried `.nav-links a[href^="#"]`, but the nav only holds cross-page links and a
     mailto:, so the selector matched nothing and the function returned immediately on
     every page, always. Reinstate an in-page section spy here only if same-page nav
     anchors (e.g. #experience, #work) are added to .nav-links. */

  document.addEventListener('DOMContentLoaded', function () {
    initTheme();
    initNav();
    initScrollUI();
    initReveal();
    initTypewriter();
    initCounters();
    initCardGlow();
    initFilters();
    initExpanders();
  });
})();
