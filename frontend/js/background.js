'use strict';
/* Subtle animated background: slow floating particles joined by faint lines.
   Skipped entirely for reduced-motion users (a single still frame is drawn instead). */
App.background = (function () {
  const canvas = document.getElementById('bg-canvas');
  let ctx = null;
  try { ctx = canvas && canvas.getContext ? canvas.getContext('2d') : null; } catch (e) { ctx = null; }
  if (!ctx) return null;

  let w = 0; let h = 0; let dots = []; let running = false; let rgb = '36,76,58';
  const rand = (a, b) => a + Math.random() * (b - a);

  function refreshColors() { rgb = document.documentElement.dataset.theme === 'dark' ? '141,179,145' : '36,76,58'; }
  function resize() {
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    w = window.innerWidth; h = window.innerHeight;
    canvas.width = w * ratio; canvas.height = h * ratio;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    const count = Math.min(64, Math.round((w * h) / 24000));
    dots = Array.from({ length: count }, (_, i) => ({
      x: rand(0, w), y: rand(0, h), vx: rand(-0.22, 0.22), vy: rand(-0.22, 0.22), r: rand(1.2, 2.4), gold: i % 6 === 0
    }));
    draw();
  }
  function draw() {
    ctx.clearRect(0, 0, w, h);
    const reach = 140;
    for (let i = 0; i < dots.length; i++) {
      const a = dots[i];
      for (let j = i + 1; j < dots.length; j++) {
        const b = dots[j]; const dx = a.x - b.x; const dy = a.y - b.y; const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < reach) {
          ctx.strokeStyle = `rgba(${rgb},${0.13 * (1 - dist / reach)})`; ctx.lineWidth = 1;
          ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
        }
      }
    }
    for (const d of dots) {
      ctx.fillStyle = d.gold ? 'rgba(213,179,106,.5)' : `rgba(${rgb},.28)`;
      ctx.beginPath(); ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2); ctx.fill();
    }
  }
  function tick() {
    if (!running) return;
    for (const d of dots) {
      d.x += d.vx; d.y += d.vy;
      if (d.x < -10) d.x = w + 10; else if (d.x > w + 10) d.x = -10;
      if (d.y < -10) d.y = h + 10; else if (d.y > h + 10) d.y = -10;
    }
    draw(); requestAnimationFrame(tick);
  }
  function start() { if (App.reduceMotion || running) return; running = true; requestAnimationFrame(tick); }
  function stop() { running = false; }

  refreshColors(); resize(); start();
  window.addEventListener('resize', resize);
  document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));
  return { refreshColors: () => { refreshColors(); draw(); } };
})();
