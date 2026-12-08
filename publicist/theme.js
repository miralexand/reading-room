/* ============================================================
   发布会风格幻灯片 · 交互脚本
   方向感知的页面切换 / 元素错峰入场 / 数字滚动 / 缩略目录
   ============================================================ */
(function () {
  'use strict';

  var stage = document.getElementById('stage');
  var slides = Array.prototype.slice.call(document.querySelectorAll('.slide'));
  if (!stage || !slides.length) return;

  var footerLabel = document.body.getAttribute('data-footer') || '';
  var current = 0;

  /* ---------- 缩放适配 ---------- */
  function fit() {
    var pad = 20;
    var s = Math.min(
      (window.innerWidth - pad) / 1280,
      (window.innerHeight - pad) / 720
    );
    stage.style.transform = 'scale(' + s + ')';
  }
  window.addEventListener('resize', fit);
  fit();

  /* ---------- 页脚注入 ---------- */
  slides.forEach(function (s, i) {
    if (s.classList.contains('cover') || s.classList.contains('end')) return;
    var f = document.createElement('div');
    f.className = 'deck-footer';
    var left = document.createElement('span');
    left.textContent = footerLabel;
    var right = document.createElement('span');
    right.className = 'pg';
    right.textContent =
      String(i + 1).padStart(2, '0') + ' / ' + String(slides.length).padStart(2, '0');
    f.appendChild(left);
    f.appendChild(right);
    s.appendChild(f);
  });

  /* ---------- 错峰入场：给每个可见块分配延迟 ---------- */
  var SEL = '.card, .tbl tbody tr, .flow-item, .step, .stat, .note, ' +
            '.toc-item, .gantt-row, .total-bar, .gantt-axis, .tbl thead';

  function mark(el, ms) {
    el.classList.add('an');
    el.style.setProperty('--d', Math.round(ms) + 'ms');
  }

  function prepare(slide) {
    var d = 100;
    var head = slide.querySelector('.s-head');

    if (head) {
      ['.kicker', '.s-title', '.s-sub'].forEach(function (sel) {
        var el = head.querySelector(sel);
        if (el) { mark(el, d); d += 90; }
      });
    }

    var body = slide.querySelector('.s-body');
    if (body) {
      var base = d + 70;
      Array.prototype.forEach.call(body.children, function (block, bi) {
        var bd = base + bi * 85;
        var inner = block.matches(SEL)
          ? [block]
          : Array.prototype.slice.call(block.querySelectorAll(SEL));

        if (!inner.length) { mark(block, bd); return; }

        inner.forEach(function (el, j) {
          mark(el, bd + Math.min(j, 16) * 34);
        });
      });
    }

    /* 封面与结束页：按 DOM 顺序整体铺开 */
    if (!head && !body) {
      var seq = slide.querySelectorAll(
        '.cover-brand, .cover-line, .cover-main h1, .cover-sub, .cover-meta, h2, p'
      );
      Array.prototype.forEach.call(seq, function (el, i) {
        mark(el, 120 + i * 130);
      });
    }
  }

  slides.forEach(prepare);

  /* ---------- 数字滚动 ---------- */
  function countUp(slide) {
    var nodes = slide.querySelectorAll('.stat .n');
    Array.prototype.forEach.call(nodes, function (n) {
      if (n.dataset.done === '1') return;
      var text = n.firstChild;
      if (!text || text.nodeType !== 3) return;

      var m = text.nodeValue.match(/^(\d+(?:\.\d+)?)/);
      if (!m) return;

      var target = parseFloat(m[1]);
      var decimals = (m[1].split('.')[1] || '').length;
      var rest = text.nodeValue.slice(m[1].length);
      var delay = parseFloat(getComputedStyle(n).getPropertyValue('--d')) || 0;
      var dur = 900;
      var done = false;

      n.dataset.done = '1';

      function finish() {
        if (done) return;
        done = true;
        text.nodeValue = m[1] + rest;
      }

      /* 延迟结束后再开始，避免空转占用动画帧 */
      setTimeout(function () {
        var t0 = performance.now();
        var frames = 0;
        text.nodeValue = (0).toFixed(decimals) + rest;

        (function tick(now) {
          if (done) return;
          var t = Math.max(0, (now - t0) / dur);
          // 帧数上限：动画帧被环境阻塞时不会无限循环
          if (t >= 1 || ++frames > 70) { finish(); return; }
          var e = 1 - Math.pow(1 - t, 3);
          text.nodeValue = (target * e).toFixed(decimals) + rest;
          requestAnimationFrame(tick);
        })(t0);
      }, delay);

      /* 兜底：无论如何都要落回最终值 */
      setTimeout(finish, delay + dur + 500);
    });
  }

  /* ---------- 兜底：动画被环境阻塞时强制显示 ---------- */
  function reveal(slide) {
    setTimeout(function () {
      var els = slide.querySelectorAll('.an, .gantt-bar, .flow-bar i');
      Array.prototype.forEach.call(els, function (el) {
        el.style.animation = 'none';
        el.style.opacity = '';
        el.style.transform = '';
      });
    }, 1800);
  }

  /* ---------- 翻页 ---------- */
  var bar = document.querySelector('#progress i');
  var pageEl = document.getElementById('pageNum');

  function updateHud() {
    if (bar) bar.style.width = ((current + 1) / slides.length) * 100 + '%';
    if (pageEl) pageEl.textContent = current + 1 + ' / ' + slides.length;

    var cells = document.querySelectorAll('.ov-cell');
    Array.prototype.forEach.call(cells, function (c, i) {
      c.classList.toggle('current', i === current);
    });

    if (history.replaceState) {
      history.replaceState(null, '', '#' + (current + 1));
    }
  }

  function go(n) {
    n = Math.max(0, Math.min(slides.length - 1, n));
    if (n === current) return;

    var dir = n > current ? 1 : -1;
    var from = slides[current];
    var to = slides[n];
    current = n;

    /* 离开页朝反方向退场，进入页从前进方向滑入 */
    from.classList.remove('is-active');
    from.style.setProperty('--dir', -dir);

    to.style.setProperty('--dir', dir);
    to.classList.add('is-active');

    updateHud();
    countUp(to);
    reveal(to);
  }

  /* ---------- 缩略目录 ---------- */
  var ov = document.getElementById('overview');
  var ovGrid = document.getElementById('ovGrid');

  if (ovGrid) {
    slides.forEach(function (s, i) {
      var cell = document.createElement('div');
      cell.className = 'ov-cell';
      var idx = document.createElement('div');
      idx.className = 'oi';
      idx.textContent = String(i + 1).padStart(2, '0');
      var t = document.createElement('div');
      t.className = 'ot';
      t.textContent = s.getAttribute('data-nav') || '第 ' + (i + 1) + ' 页';
      cell.appendChild(idx);
      cell.appendChild(t);
      cell.addEventListener('click', function () {
        go(i);
        toggleOverview(false);
      });
      ovGrid.appendChild(cell);
    });
  }

  function toggleOverview(force) {
    if (!ov) return;
    var show = typeof force === 'boolean' ? force : !ov.classList.contains('show');
    ov.classList.toggle('show', show);
  }

  /* ---------- 键盘 ---------- */
  document.addEventListener('keydown', function (e) {
    var k = e.key;
    if (k === 'Escape') return toggleOverview(false);
    if (k === 'ArrowRight' || k === 'ArrowDown' || k === 'PageDown' || k === ' ') {
      e.preventDefault();
      go(current + 1);
    } else if (k === 'ArrowLeft' || k === 'ArrowUp' || k === 'PageUp') {
      e.preventDefault();
      go(current - 1);
    } else if (k === 'Home') {
      go(0);
    } else if (k === 'End') {
      go(slides.length - 1);
    } else if (k === 'o' || k === 'O') {
      toggleOverview();
    } else if (k === 'f' || k === 'F') {
      toggleFullscreen();
    }
  });

  function toggleFullscreen() {
    if (!document.fullscreenElement) {
      var req = document.documentElement.requestFullscreen;
      if (req) req.call(document.documentElement);
    } else if (document.exitFullscreen) {
      document.exitFullscreen();
    }
  }

  /* ---------- 点击：右侧前进，左侧后退 ---------- */
  stage.addEventListener('click', function (e) {
    if (e.target.closest('a, button')) return;
    var rect = stage.getBoundingClientRect();
    var x = (e.clientX - rect.left) / rect.width;
    if (x > 0.72) go(current + 1);
    else if (x < 0.08) go(current - 1);
  });

  /* ---------- 触摸滑动 ---------- */
  var tx = 0, ty = 0;
  stage.addEventListener('touchstart', function (e) {
    tx = e.changedTouches[0].clientX;
    ty = e.changedTouches[0].clientY;
  }, { passive: true });
  stage.addEventListener('touchend', function (e) {
    var dx = e.changedTouches[0].clientX - tx;
    var dy = e.changedTouches[0].clientY - ty;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) {
      go(current + (dx < 0 ? 1 : -1));
    }
  }, { passive: true });

  /* ---------- 按钮 ---------- */
  var btnPrev = document.getElementById('btnPrev');
  var btnNext = document.getElementById('btnNext');
  var btnOv = document.getElementById('btnOverview');
  var btnFs = document.getElementById('btnFull');
  if (btnPrev) btnPrev.addEventListener('click', function () { go(current - 1); });
  if (btnNext) btnNext.addEventListener('click', function () { go(current + 1); });
  if (btnOv) btnOv.addEventListener('click', function () { toggleOverview(); });
  if (btnFs) btnFs.addEventListener('click', toggleFullscreen);
  if (ov) {
    ov.addEventListener('click', function (e) {
      if (e.target === ov) toggleOverview(false);
    });
  }

  /* ---------- 初始页 ---------- */
  var hash = parseInt((location.hash || '').replace('#', ''), 10);
  if (hash > 0 && hash <= slides.length) current = hash - 1;

  slides.forEach(function (s, i) {
    s.style.setProperty('--dir', 1);
    s.classList.toggle('is-active', i === current);
  });
  updateHud();
  countUp(slides[current]);
  reveal(slides[current]);
})();
