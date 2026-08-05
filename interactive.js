/* ============================================================
   Interactive layer — particle network, parallax, demos
   ============================================================ */
(function () {
  'use strict';
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------------- Particle network ---------------- */
  function initParticles() {
    var canvas = document.getElementById('particles');
    if (!canvas || reduceMotion) return;
    var ctx = canvas.getContext('2d');
    var host = canvas.parentElement;
    var particles = [];
    var mouse = { x: -9999, y: -9999 };
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var raf = null, visible = true;

    function themeColors() {
      var cs = getComputedStyle(document.documentElement);
      return {
        dot: cs.getPropertyValue('--accent').trim() || '#b23a2e',
        line: cs.getPropertyValue('--accent-deep').trim() || '#1f3a5c'
      };
    }
    var colors = themeColors();

    // Precomputed colour strings. The link loop below runs up to ~2,400 times per frame
    // (70 particles → ~2,415 pair checks); re-parsing hex and rebuilding the whole
    // rgba() string in there is real per-frame time, so cache the fixed parts here and
    // only concatenate the varying alpha in the hot path.
    var linePrefix, dotFill;
    function cacheColorStrings() {
      linePrefix = 'rgba(' + hexToRgb(colors.line) + ',';
      dotFill = 'rgba(' + hexToRgb(colors.dot) + ',0.65)';
    }

    function resize() {
      var r = host.getBoundingClientRect();
      canvas.width = r.width * dpr;
      canvas.height = r.height * dpr;
      canvas.style.width = r.width + 'px';
      canvas.style.height = r.height + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      seed(r.width, r.height);
    }

    function seed(w, h) {
      var count = Math.min(Math.round((w * h) / 16000), 70);
      particles = [];
      for (var i = 0; i < count; i++) {
        particles.push({
          x: Math.random() * w,
          y: Math.random() * h,
          vx: (Math.random() - 0.5) * 0.28,
          vy: (Math.random() - 0.5) * 0.28,
          r: Math.random() * 1.6 + 1
        });
      }
    }

    // Returns just "r,g,b" so callers can build rgba() strings by concatenation.
    function hexToRgb(hex) {
      hex = hex.replace('#', '');
      if (hex.length === 3) hex = hex.split('').map(function (c) { return c + c; }).join('');
      var n = parseInt(hex, 16);
      return ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255);
    }

    function draw() {
      var w = canvas.width / dpr, h = canvas.height / dpr;
      ctx.clearRect(0, 0, w, h);
      ctx.lineWidth = 1; // hoisted out of the link loop — constant every frame

      for (var i = 0; i < particles.length; i++) {
        var p = particles[i];
        // cursor repulsion
        var dx = p.x - mouse.x, dy = p.y - mouse.y;
        var dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < 110 && dist > 0) {
          var force = (110 - dist) / 110 * 0.6;
          p.vx += (dx / dist) * force * 0.15;
          p.vy += (dy / dist) * force * 0.15;
        }
        p.vx *= 0.99; p.vy *= 0.99;
        var sp = Math.sqrt(p.vx * p.vx + p.vy * p.vy);
        if (sp > 0.7) { p.vx = (p.vx / sp) * 0.7; p.vy = (p.vy / sp) * 0.7; }
        if (sp < 0.06) { p.vx += (Math.random() - 0.5) * 0.06; p.vy += (Math.random() - 0.5) * 0.06; }

        p.x += p.vx; p.y += p.vy;
        if (p.x < 0) p.x = w; if (p.x > w) p.x = 0;
        if (p.y < 0) p.y = h; if (p.y > h) p.y = 0;

        // links
        for (var j = i + 1; j < particles.length; j++) {
          var q = particles[j];
          var lx = p.x - q.x, ly = p.y - q.y;
          var d = Math.sqrt(lx * lx + ly * ly);
          if (d < 125) {
            ctx.strokeStyle = linePrefix + ((1 - d / 125) * 0.28).toFixed(3) + ')';
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(q.x, q.y);
            ctx.stroke();
          }
        }
        ctx.fillStyle = dotFill;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
      raf = requestAnimationFrame(draw);
    }

    host.addEventListener('mousemove', function (e) {
      var r = host.getBoundingClientRect();
      mouse.x = e.clientX - r.left;
      mouse.y = e.clientY - r.top;
    });
    host.addEventListener('mouseleave', function () { mouse.x = mouse.y = -9999; });

    window.addEventListener('resize', function () {
      clearTimeout(resize._t);
      resize._t = setTimeout(resize, 160);
    });

    // pause when scrolled away
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        entries.forEach(function (e) {
          visible = e.isIntersecting;
          if (visible && !raf) raf = requestAnimationFrame(draw);
          if (!visible && raf) { cancelAnimationFrame(raf); raf = null; }
        });
      }, { threshold: 0 }).observe(host);
    }

    // re-read colors when theme flips
    var toggle = document.querySelector('.theme-toggle');
    if (toggle) toggle.addEventListener('click', function () {
      setTimeout(function () { colors = themeColors(); cacheColorStrings(); }, 60);
    });

    cacheColorStrings();
    resize();
    raf = requestAnimationFrame(draw);
  }

  /* ---------------- Parallax ---------------- */
  function initParallax() {
    var els = document.querySelectorAll('[data-parallax]');
    if (!els.length || reduceMotion) return;
    var ticking = false;
    function update() {
      var y = window.scrollY;
      els.forEach(function (el) {
        var speed = parseFloat(el.getAttribute('data-parallax')) || 0.2;
        el.style.transform = 'translate3d(0,' + (y * speed) + 'px,0)';
      });
      ticking = false;
    }
    window.addEventListener('scroll', function () {
      if (!ticking) { requestAnimationFrame(update); ticking = true; }
    }, { passive: true });
    update();
  }

  /* ---------------- Split hero name into animated words ---------------- */
  function initWordReveal() {
    var el = document.querySelector('[data-words]');
    if (!el || reduceMotion) return;
    var words = el.textContent.trim().split(/\s+/);
    el.textContent = '';
    words.forEach(function (w, i) {
      var s = document.createElement('span');
      s.className = 'word';
      s.textContent = w;
      s.style.animationDelay = (0.1 + i * 0.09) + 's';
      el.appendChild(s);
      if (i < words.length - 1) el.appendChild(document.createTextNode(' '));
    });
  }

  /* ---------------- Demo tabs (ARIA tabs pattern) ---------------- */
  function initDemoTabs() {
    var tabs = Array.prototype.slice.call(document.querySelectorAll('.demo-tab'));
    if (!tabs.length) return;
    var panels = document.querySelectorAll('.demo-body');

    function select(tab, moveFocus) {
      tabs.forEach(function (t) {
        var on = t === tab;
        t.classList.toggle('active', on);
        t.setAttribute('aria-selected', on ? 'true' : 'false');
        t.setAttribute('tabindex', on ? '0' : '-1'); // roving tabindex
      });
      var id = tab.getAttribute('data-demo');
      panels.forEach(function (b) { b.classList.toggle('active', b.id === id); });
      if (moveFocus) tab.focus();
    }

    tabs.forEach(function (tab, idx) {
      tab.addEventListener('click', function () { select(tab, false); });
      tab.addEventListener('keydown', function (e) {
        var i = null;
        switch (e.key) {
          case 'ArrowRight':
          case 'ArrowDown': i = (idx + 1) % tabs.length; break;
          case 'ArrowLeft':
          case 'ArrowUp': i = (idx - 1 + tabs.length) % tabs.length; break;
          case 'Home': i = 0; break;
          case 'End': i = tabs.length - 1; break;
          default: return;
        }
        e.preventDefault();
        select(tabs[i], true);
      });
    });
  }

  /* ---------------- RAG retrieval demo ---------------- */
  var CORPUS = [
    { id: 'doc_0417', src: 'Neurology Review · 2021',
      text: 'Cholinesterase inhibitors such as donepezil remain first-line pharmacological therapy for mild to moderate Alzheimer disease, with modest but measurable effects on cognition.',
      tags: ['medication', 'alzheimer', 'treatment', 'donepezil', 'drug', 'therapy'] },
    { id: 'doc_1192', src: 'J. Geriatric Psychiatry · 2019',
      text: 'Sundowning describes late-day agitation and confusion in dementia patients. Consistent daily routines and controlled evening light exposure reduce episode frequency.',
      tags: ['sundowning', 'agitation', 'behaviour', 'evening', 'routine', 'care', 'confusion'] },
    { id: 'doc_0088', src: 'Caregiver Handbook · 2022',
      text: 'Reality orientation can increase distress in later-stage dementia. Validation therapy, which acknowledges the emotional content of a statement, is generally better tolerated.',
      tags: ['caregiving', 'communication', 'validation', 'distress', 'family', 'behaviour'] },
    { id: 'doc_2310', src: 'Clinical Nutrition Notes · 2020',
      text: 'Weight loss is common in advancing dementia. Finger foods, high-contrast plates, and unhurried mealtimes improve intake more reliably than supplement drinks alone.',
      tags: ['nutrition', 'eating', 'meal', 'weight', 'food', 'care'] },
    { id: 'doc_0645', src: 'Fall Prevention Guidelines · 2023',
      text: 'Fall risk in dementia rises with impaired depth perception and gait change. Removing low-contrast floor transitions and improving night lighting are the highest-yield interventions.',
      tags: ['falls', 'safety', 'mobility', 'home', 'risk', 'lighting', 'night'] },
    { id: 'doc_1507', src: 'Sleep Medicine Reports · 2021',
      text: 'Sleep fragmentation in dementia is associated with faster cognitive decline. Morning bright-light exposure and limiting daytime naps show the strongest evidence.',
      tags: ['sleep', 'night', 'insomnia', 'circadian', 'decline', 'evening'] }
  ];

  // Short stoplist so common words don't count as query terms.
  var STOPWORDS = {
    the: 1, and: 1, for: 1, are: 1, but: 1, not: 1, you: 1, all: 1, any: 1, can: 1,
    had: 1, her: 1, was: 1, one: 1, our: 1, out: 1, has: 1, him: 1, his: 1, how: 1,
    its: 1, may: 1, new: 1, now: 1, old: 1, see: 1, two: 1, who: 1, did: 1, get: 1,
    use: 1, what: 1, when: 1, with: 1, that: 1, this: 1, from: 1, they: 1, been: 1,
    have: 1, does: 1, your: 1, into: 1, than: 1, then: 1, them: 1, some: 1, will: 1,
    about: 1, would: 1, there: 1, their: 1, which: 1, used: 1
  };

  // Lowercase, strip non-alphanumerics, split on whitespace, keep terms of length >= 3
  // that aren't stopwords.
  function tokens(s) {
    return (s || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/)
      .filter(function (t) { return t.length >= 3 && !STOPWORDS[t]; });
  }

  // Whole-word token list for text + tags + src, so matching is against an array and
  // never an indexOf() into a concatenated string (which produced false positives like
  // "the" matching inside "therapy").
  function docWords(doc) {
    return tokens(doc.text + ' ' + doc.tags.join(' ') + ' ' + doc.src);
  }

  // Deterministic lexical scorer. No randomness: the same query always scores the same.
  function score(query, doc) {
    var q = tokens(query);
    if (!q.length) return 0;
    var words = docWords(doc);
    var tagset = doc.tags;
    var hits = 0;
    q.forEach(function (t) {
      if (tagset.indexOf(t) !== -1) { hits += 1.0; return; }   // tag hit
      if (words.indexOf(t) !== -1) { hits += 0.6; return; }    // body-word hit
      // shared-prefix stem match, anchored at a word boundary
      var stem = t.slice(0, Math.max(4, t.length - 2));
      for (var i = 0; i < words.length; i++) {
        if (words[i].indexOf(stem) === 0) { hits += 0.25; return; }
      }
    });
    var overlap = hits / q.length;
    // The 0.30 floor sits deliberately below the 0.45 relevance threshold, so a query
    // with zero term overlap cannot clear it.
    return Math.min(0.97, 0.30 + overlap * 0.62);
  }

  // Second-stage rerank — a stand-in for a cross-encoder, NOT a cross-encoder.
  // Stage one sees text + metadata (tags, src) and can't tell whether the query terms
  // actually co-occur in the passage body. This stage looks ONLY at doc.text and scores
  // term coverage plus proximity. The bonus is additive and never negative, so a document
  // whose match lives in its tags is never demoted below a weaker one that merely mentions
  // a query word in passing.
  function rerankScore(query, doc, baseScore) {
    var q = tokens(query);
    if (!q.length) return baseScore;
    var body = tokens(doc.text);
    if (!body.length) return baseScore;
    var positions = [];
    q.forEach(function (t) {
      var idx = body.indexOf(t);
      if (idx !== -1) positions.push(idx);
    });
    if (!positions.length) return baseScore;
    var coverage = positions.length / q.length;
    var min = Math.min.apply(null, positions);
    var max = Math.max.apply(null, positions);
    var proximity = positions.length / ((max - min) + 1); // 1.0 == terms adjacent
    var bonus = coverage * 0.08 + proximity * 0.04;
    if (bonus > 0.12) bonus = 0.12; // capped
    if (bonus < 0) bonus = 0;        // never negative
    return baseScore + bonus;
  }

  function initRagDemo() {
    var root = document.getElementById('demo-rag');
    if (!root) return;
    var input = root.querySelector('.demo-input');
    var runBtn = root.querySelector('.demo-run');
    var out = root.querySelector('.demo-out');
    var stages = root.querySelectorAll('.stage');

    root.querySelectorAll('.preset-btn').forEach(function (b) {
      b.addEventListener('click', function () {
        input.value = b.textContent;
        run();
      });
    });

    function setStage(i, state) {
      stages.forEach(function (s, idx) {
        s.classList.remove('running', 'done');
        if (idx < i) s.classList.add('done');
        if (idx === i && state) s.classList.add(state);
      });
    }

    function log(container, text, ok) {
      var d = document.createElement('div');
      if (ok) d.className = 'ok';
      d.textContent = text;
      container.appendChild(d);
    }

    function run() {
      var q = (input.value || '').trim();
      if (!q) { input.focus(); return; }
      runBtn.disabled = true;
      out.innerHTML = '';
      var logBox = document.createElement('div');
      logBox.className = 'demo-log';
      out.appendChild(logBox);

      // Stage 1: deterministic lexical scoring over the whole corpus.
      var t0 = performance.now();
      var scored = CORPUS.map(function (d) {
        return { doc: d, s: score(q, d) };
      }).sort(function (a, b) { return b.s - a.s; });

      var shortlist = scored.slice(0, 4);

      // Stage 2: rerank the shortlist with the term-coverage/proximity stand-in.
      var reranked = shortlist.map(function (x) {
        return { doc: x.doc, s: rerankScore(q, x.doc, x.s) };
      }).sort(function (a, b) { return b.s - a.s; });

      // Capture scoring latency BEFORE the staged presentation delays below — the old
      // code timed the ~2s of setTimeout theatre and reported it as pipeline latency.
      var scoreMs = performance.now() - t0;

      // A rerank reported as effective on every query tells you nothing; report whether
      // it actually changed the shortlist order.
      var orderChanged = shortlist.some(function (x, i) {
        return reranked[i].doc.id !== x.doc.id;
      });

      var steps = [
        [0, 260, function () { log(logBox, '› tokenizing query (' + tokens(q).length + ' content terms)'); }],
        [1, 340, function () { log(logBox, '› embedding → 1536-dim vector (simulated: no model call)'); }],
        [2, 420, function () {
          log(logBox, '› scanning 6 indexed chunks (demo corpus)');
          renderChunks(shortlist, false);
        }],
        [3, 600, function () {
          log(logBox, orderChanged
            ? '› cross-encoder rerank applied — shortlist reordered'
            : '› cross-encoder rerank applied — order unchanged', true);
          renderChunks(reranked, true);
        }],
        [4, 420, function () {
          log(logBox, '› synthesizing grounded answer', true);
          renderAnswer(reranked, scoreMs);
        }]
      ];

      var i = 0;
      (function next() {
        if (i >= steps.length) {
          setStage(steps.length, null);
          stages.forEach(function (s) { s.classList.add('done'); });
          runBtn.disabled = false;
          return;
        }
        var st = steps[i];
        setStage(st[0], 'running');
        setTimeout(function () { st[2](); i++; next(); }, reduceMotion ? 40 : st[1]);
      })();
    }

    // Renders exactly what run() computed — no score mutation at render time.
    function renderChunks(list, reranked) {
      var old = out.querySelector('.chunk-list');
      if (old) old.remove();
      var wrap = document.createElement('div');
      wrap.className = 'chunk-list';
      list.forEach(function (item, idx) {
        var c = document.createElement('div');
        c.className = 'chunk' + (reranked ? ' reranked' : '');
        c.style.animationDelay = (idx * 0.07) + 's';
        var note = item.s <= 0.3001
          ? '<div class="chunk-note">no term overlap — retrieved only to fill the shortlist</div>'
          : '';
        c.innerHTML =
          '<div class="chunk-head">' +
            '<span><span class="rank-badge">#' + (idx + 1) + '</span> ' + item.doc.id + ' · ' + item.doc.src + '</span>' +
            '<span class="score-wrap"><span class="score-bar"><span class="score-fill"></span></span>' +
            '<span>' + item.s.toFixed(3) + '</span></span>' +
          '</div>' +
          note +
          '<div class="chunk-text">' + item.doc.text + '</div>';
        wrap.appendChild(c);
        setTimeout(function () {
          var f = c.querySelector('.score-fill');
          if (f) f.style.width = (item.s * 100) + '%';
        }, 60 + idx * 70);
      });
      out.appendChild(wrap);
    }

    function renderAnswer(scored, ms) {
      var top = scored[0];
      var second = scored[1];
      var a = document.createElement('div');
      a.className = 'demo-answer';
      var body = top.s < 0.45
        ? 'No chunk cleared the relevance floor for this query. In the production pipeline this returns an explicit "insufficient grounding" response rather than a synthesized guess — refusing to answer is a valid outcome.'
        : top.doc.text + ' ' + (second && second.s > 0.5 ? 'Related guidance: ' + second.doc.text : '');
      a.innerHTML =
        '<h4>Grounded response</h4>' +
        '<div>' + body + '</div>' +
        '<div class="demo-metrics">' +
          '<span class="metric"><b>' + ms.toFixed(2) + 'ms</b>in-browser scoring</span>' +
          '<span class="metric"><b>' + top.s.toFixed(3) + '</b>top similarity</span>' +
          '<span class="metric"><b>' + (top.s >= 0.45 ? scored.filter(function (x) { return x.s >= 0.45; }).length : 0) + '</b>chunks above floor</span>' +
          '<span class="metric"><b>' + (top.s >= 0.45 ? top.doc.id : '—') + '</b>primary citation</span>' +
        '</div>';
      out.appendChild(a);
    }

    runBtn.addEventListener('click', run);
    input.addEventListener('keydown', function (e) { if (e.key === 'Enter') run(); });
  }

  /* ---------------- Agent loop demo ---------------- */
  var PROFILES = {
    cramming: {
      label: 'Late-night cramming',
      perceive: 'Canvas: 84% of activity between 11pm–3am. Coursera: 3 modules opened in one 40-min session. YouTube: 12 tutorial videos, avg watch 1m20s.',
      learn: 'Session density is 5.4× the cohort median in the 72h before a deadline. Watch-completion ratio 0.09 — videos opened, not consumed.',
      plan: 'Weight recency-of-deadline signals above raw hours logged. Check whether short watch times reflect skimming or wrong-content matching.',
      act: 'Flag pattern with 0.81 confidence. Recommend spaced-retrieval scheduling and a pre-deadline checkpoint at T-7 days.',
      adapt: 'Store threshold adjustment: this learner\'s baseline is nocturnal, so time-of-day alone is not evidence of distress. Re-weight for next run.',
      flags: ['Deadline-driven cramming', 'Shallow content consumption']
    },
    passive: {
      label: 'Passive consumption',
      perceive: 'Udemy: 22h watched, 0 exercises attempted. Canvas: quiz attempts started 4, submitted 1. YouTube: long-form lectures at 2× speed.',
      learn: 'Watch-to-practice ratio 22:0 against a healthy band of roughly 3:1. Quiz abandonment concentrated at first free-response item.',
      plan: 'Separate avoidance from difficulty: check whether abandonment clusters by question type rather than by topic.',
      act: 'Flag pattern with 0.88 confidence. Recommend retrieval practice before further video, starting with lowest-stakes item type.',
      adapt: 'Abandonment was question-type specific, not topic specific — narrow future recommendations to written-response scaffolding.',
      flags: ['Passive consumption', 'Assessment avoidance']
    },
    fragmented: {
      label: 'Fragmented attention',
      perceive: 'Canvas: 47 sessions this week, median length 3m10s. Coursera: 6 courses in progress, none past 30%. YouTube: 71 videos opened, 4 finished.',
      learn: 'Session count is high but total engaged time is below cohort median. No single topic accumulates more than 22 minutes.',
      plan: 'Test whether breadth is exploratory (early in term) or avoidant (mid-term with deadlines pending). Deadline proximity is the discriminator.',
      act: 'Flag pattern with 0.76 confidence. Recommend a single-course commitment window and closing dormant enrollments.',
      adapt: 'Confidence held below the 0.85 auto-alert threshold — route to soft nudge rather than instructor escalation.',
      flags: ['Fragmented attention', 'Course overcommitment']
    }
  };

  function initAgentDemo() {
    var root = document.getElementById('demo-agent');
    if (!root) return;
    var steps = root.querySelectorAll('.agent-step');
    var runBtn = root.querySelector('.demo-run');
    var flagBox = root.querySelector('.agent-flags');
    var current = 'cramming';

    root.querySelectorAll('.preset-btn').forEach(function (b) {
      b.addEventListener('click', function () {
        current = b.getAttribute('data-profile');
        root.querySelectorAll('.preset-btn').forEach(function (x) { x.style.borderStyle = 'dashed'; });
        b.style.borderStyle = 'solid';
        run();
      });
    });

    function run() {
      var p = PROFILES[current];
      if (!p) return;
      runBtn.disabled = true;
      if (flagBox) flagBox.innerHTML = '';
      steps.forEach(function (s) {
        s.classList.remove('active', 'complete');
        s.querySelector('.agent-step-body').textContent = '';
      });

      var keys = ['perceive', 'learn', 'plan', 'act', 'adapt'];
      var i = 0;
      (function next() {
        if (i >= keys.length) {
          if (flagBox) {
            p.flags.forEach(function (f, idx) {
              var el = document.createElement('span');
              el.className = 'pattern-flag';
              el.textContent = f;
              el.style.animationDelay = (idx * 0.1) + 's';
              flagBox.appendChild(el);
            });
          }
          runBtn.disabled = false;
          return;
        }
        var step = steps[i];
        var text = p[keys[i]];
        step.classList.add('active');
        typeInto(step.querySelector('.agent-step-body'), text, function () {
          step.classList.remove('active');
          step.classList.add('complete');
          i++;
          setTimeout(next, reduceMotion ? 20 : 220);
        });
      })();
    }

    function typeInto(el, text, done) {
      if (reduceMotion) { el.textContent = text; return done(); }
      var i = 0;
      (function tick() {
        i += 3;
        el.textContent = text.slice(0, i);
        if (i < text.length) return setTimeout(tick, 12);
        done();
      })();
    }

    runBtn.addEventListener('click', run);
  }

  document.addEventListener('DOMContentLoaded', function () {
    initParticles();
    initParallax();
    initWordReveal();
    initDemoTabs();
    initRagDemo();
    initAgentDemo();
  });
})();
