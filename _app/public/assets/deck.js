(function () {
  'use strict';

  var stage = document.getElementById('stage');
  var viewport = document.getElementById('viewport');
  var slides = Array.prototype.slice.call(document.querySelectorAll('.slide'));
  if (!slides.length) return;

  var footerLabel = document.body.getAttribute('data-footer') || '';
  var current = 0;

  /* ---------- 缩放适配 ---------- */
  function fit() {
    var pad = 28;
    var sx = (window.innerWidth - pad) / 1280;
    var sy = (window.innerHeight - pad) / 720;
    var s = Math.min(sx, sy);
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

  /* ---------- 进度条 / 页码 ---------- */
  var bar = document.querySelector('#progress i');
  var pageEl = document.getElementById('pageNum');

  function render() {
    slides.forEach(function (s, i) {
      s.classList.toggle('active', i === current);
    });
    if (bar) bar.style.width = ((current + 1) / slides.length) * 100 + '%';
    if (pageEl) pageEl.textContent = current + 1 + ' / ' + slides.length;
    var cells = document.querySelectorAll('.ov-cell');
    cells.forEach(function (c, i) {
      c.classList.toggle('current', i === current);
    });
    if (history.replaceState) {
      history.replaceState(null, '', '#' + (current + 1));
    }
  }

  function go(n) {
    current = Math.max(0, Math.min(slides.length - 1, n));
    render();
  }

  /* ---------- 缩略目录 ---------- */
  var ov = document.getElementById('overview');
  var ovGrid = document.getElementById('ovGrid');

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

  function toggleOverview(force) {
    var show = typeof force === 'boolean' ? force : !ov.classList.contains('show');
    ov.classList.toggle('show', show);
  }

  /* ---------- 事件 ---------- */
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
      (document.documentElement.requestFullscreen || function () {}).call(
        document.documentElement
      );
    } else if (document.exitFullscreen) {
      document.exitFullscreen();
    }
  }

  /* 点击舞台右侧前进，左侧后退（忽略链接与控件） */
  stage.addEventListener('click', function (e) {
    if (e.target.closest('a, button')) return;
    var rect = stage.getBoundingClientRect();
    var x = (e.clientX - rect.left) / rect.width;
    if (x > 0.72) go(current + 1);
    else if (x < 0.08) go(current - 1);
  });

  /* 触摸滑动 */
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

  var btnPrev = document.getElementById('btnPrev');
  var btnNext = document.getElementById('btnNext');
  var btnOv = document.getElementById('btnOverview');
  var btnFs = document.getElementById('btnFull');
  if (btnPrev) btnPrev.addEventListener('click', function () { go(current - 1); });
  if (btnNext) btnNext.addEventListener('click', function () { go(current + 1); });
  if (btnOv) btnOv.addEventListener('click', function () { toggleOverview(); });
  if (btnFs) btnFs.addEventListener('click', toggleFullscreen);
  if (ov) ov.addEventListener('click', function (e) {
    if (e.target === ov) toggleOverview(false);
  });

  /* 初始页码 */
  var hash = parseInt((location.hash || '').replace('#', ''), 10);
  if (hash > 0 && hash <= slides.length) current = hash - 1;
  render();
})();
