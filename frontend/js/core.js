'use strict';
/* Core: shared state, API client, helpers, router, animations. */
const App = {
  state: { students: [], assessments: [], results: [], attendance: [], analytics: {}, activity: [], user: null },
  stats: new Map(),      // studentId -> derived metrics
  overall: {},           // class-wide derived metrics
  ui: {},                // remembered UI choices (tabs, filters)
  actions: {},           // data-action handlers
  routes: [],
  reduceMotion: !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)
};

/* ---------- small helpers ---------- */
const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
const esc = (value) => String(value == null ? '' : value)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

App.icon = (name, cls = '') => `<svg class="icon ${cls}" aria-hidden="true"><use href="#i-${name}"/></svg>`;
App.initials = (name) => String(name || '?').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?';
App.tone = (text) => { let h = 0; for (const c of String(text)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h % 5; };
App.avatar = (name, size = '') => `<span class="avatar ${size} tone-${App.tone(name)}" aria-hidden="true">${esc(App.initials(name))}</span>`;
App.pct = (v, d = 1) => (v == null || Number.isNaN(v) ? '—' : Number(v).toFixed(d) + '%');
App.num = (v, d = 0) => (v == null || Number.isNaN(v) ? '—' : String(Number(Number(v).toFixed(d))));
App.studentCode = (id) => 'STU-' + String(id).padStart(3, '0');
App.studentById = (id) => App.state.students.find((s) => s.id === Number(id));
App.assessmentById = (id) => App.state.assessments.find((a) => a.id === Number(id));

App.gradeOf = (p) => (p >= 90 ? 'A+' : p >= 80 ? 'A' : p >= 70 ? 'B' : p >= 60 ? 'C' : p >= 50 ? 'D' : 'F');
App.gradeTone = (g) => ({ 'A+': 'good', A: 'good', B: 'ok', C: 'warn', D: 'warn', F: 'bad' }[g] || 'neutral');
App.gradeBadge = (g) => `<span class="badge ${App.gradeTone(g)}">${esc(g || '—')}</span>`;
App.statusBadge = (s) => `<span class="badge ${{ Present: 'good', Late: 'warn', Absent: 'bad' }[s] || 'neutral'}">${esc(s)}</span>`;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
App.date = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ''); return m ? `${+m[3]} ${MONTHS[+m[2] - 1]} ${m[1]}` : '—'; };
App.shortDate = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ''); return m ? `${+m[3]} ${MONTHS[+m[2] - 1]}` : ''; };
App.today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
App.ago = (iso) => {
  const t = new Date(iso).getTime(); if (Number.isNaN(t)) return '';
  const s = Math.max(0, (Date.now() - t) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return Math.floor(s / 60) + ' min ago';
  if (s < 86400) return Math.floor(s / 3600) + ' h ago';
  if (s < 172800) return 'yesterday';
  if (s < 604800) return Math.floor(s / 86400) + ' days ago';
  return App.date(iso.slice(0, 10));
};

/* ---------- API ---------- */
App.api = async (path, options = {}) => {
  let response;
  try {
    response = await fetch('/api' + path, { credentials: 'same-origin', ...options });
  } catch (error) {
    App.setOnline(false);
    throw new Error('Cannot reach the server. Make sure the Java backend is running.');
  }
  App.setOnline(true);
  const text = await response.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch (ignored) { /* not JSON */ }
  if (!response.ok) throw new Error((data && data.error) || `Request failed (${response.status})`);
  return data;
};
App.send = (method, path, values) => App.api(path, {
  method,
  headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams(values || {})
});
App.setOnline = (online) => {
  const box = $('#status'); if (!box) return;
  box.classList.toggle('online', online); box.classList.toggle('offline', !online);
  $('#status-text').textContent = online ? 'Connected to MySQL' : 'Server unreachable';
};

App.refresh = async () => {
  const [students, assessments, results, attendance, analytics, activity] = await Promise.all([
    App.api('/students'), App.api('/assessments'), App.api('/results'),
    App.api('/attendance'), App.api('/analytics'), App.api('/activity')
  ]);
  Object.assign(App.state, { students, assessments, results, attendance, analytics, activity });
  App.computeStats();
};

/* Derived numbers, calculated once from the database rows loaded above. */
App.computeStats = () => {
  const { students, assessments, results, attendance } = App.state;
  const maxOf = new Map(assessments.map((a) => [a.id, a.maxMarks]));
  const per = new Map(students.map((s) => [s.id, {
    sum: 0, n: 0, att: { total: 0, attended: 0, Present: 0, Late: 0, Absent: 0 }
  }]));
  let sum = 0; let n = 0;
  for (const r of results) {
    const max = maxOf.get(r.assessmentId); const p = per.get(r.studentId);
    if (!max || !p) continue;
    const pct = r.marks * 100 / max;
    p.sum += pct; p.n++; sum += pct; n++;
  }
  let attended = 0;
  for (const a of attendance) {
    const p = per.get(a.studentId); if (!p) continue;
    p.att.total++; p.att[a.status]++;
    if (a.status !== 'Absent') { p.att.attended++; attended++; }
  }
  const ranked = students.filter((s) => per.get(s.id).n > 0)
    .map((s) => ({ s, avg: per.get(s.id).sum / per.get(s.id).n }))
    .sort((x, y) => y.avg - x.avg || x.s.name.localeCompare(y.s.name));
  const rankOf = new Map();
  ranked.forEach((entry, i) => {
    rankOf.set(entry.s.id, i > 0 && Math.abs(entry.avg - ranked[i - 1].avg) < 1e-9 ? rankOf.get(ranked[i - 1].s.id) : i + 1);
  });
  App.stats = new Map();
  for (const s of students) {
    const p = per.get(s.id);
    const avg = p.n ? p.sum / p.n : null;
    App.stats.set(s.id, {
      avg, resultCount: p.n, rank: rankOf.get(s.id) || null, grade: avg == null ? null : App.gradeOf(avg),
      att: p.att, attPct: p.att.total ? p.att.attended * 100 / p.att.total : null
    });
  }
  App.overall = {
    students: students.length, assessments: assessments.length, resultCount: n,
    avg: n ? sum / n : null,
    attPct: attendance.length ? attended * 100 / attendance.length : null,
    attRecords: attendance.length, ranked: ranked.map((e) => ({ student: e.s, avg: e.avg, rank: rankOf.get(e.s.id) })),
    graded: ranked.length
  };
};

/* A student's results joined with their assessment, newest assessment first. */
App.marksFor = (studentId) => App.state.results.filter((r) => r.studentId === studentId).map((r) => {
  const a = App.assessmentById(r.assessmentId);
  return a ? { ...r, assessment: a, pct: r.marks * 100 / a.maxMarks } : null;
}).filter(Boolean).sort((x, y) => y.assessment.id - x.assessment.id);

App.subjectAverages = (studentId) => {
  const bySubject = new Map();
  for (const m of App.marksFor(studentId)) {
    const e = bySubject.get(m.assessment.subject) || { sum: 0, n: 0 };
    e.sum += m.pct; e.n++; bySubject.set(m.assessment.subject, e);
  }
  return Array.from(bySubject, ([subject, e]) => ({ subject, avg: e.sum / e.n, n: e.n }));
};

/* ---------- toasts, confirm dialog, busy buttons ---------- */
App.toast = (message, type = 'success') => {
  const box = $('#toasts'); if (!box) return;
  const el = document.createElement('div');
  el.className = 'toast ' + type; el.setAttribute('role', type === 'error' ? 'alert' : 'status');
  el.innerHTML = App.icon(type === 'error' ? 'alert' : 'check') + `<span>${esc(message)}</span>`;
  box.appendChild(el);
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 350); }, type === 'error' ? 6000 : 3800);
};

App.confirm = ({ title, message, confirmText = 'Delete', danger = true }) => new Promise((resolve) => {
  const dialog = $('#confirm-dialog');
  if (!dialog || typeof dialog.showModal !== 'function') { resolve(window.confirm(`${title}\n\n${message}`)); return; }
  $('#confirm-title').textContent = title;
  $('#confirm-message').textContent = message;
  const ok = $('#confirm-ok'); ok.textContent = confirmText;
  ok.className = 'btn ' + (danger ? 'danger-solid' : 'primary');
  $('#confirm-icon').hidden = !danger;
  dialog.returnValue = 'cancel';
  dialog.addEventListener('close', () => resolve(dialog.returnValue === 'ok'), { once: true });
  dialog.showModal();
  $('#confirm-cancel').focus();
});

App.busy = (button, label) => {
  const original = button.innerHTML; button.disabled = true;
  button.innerHTML = `<span class="spin"></span>${esc(label)}`;
  return () => { button.disabled = false; button.innerHTML = original; };
};

/* ---------- forms ---------- */
App.field = (form, name) => form.querySelector(`[name="${name}"]`);
App.setFieldError = (input, message) => {
  const field = input.closest('.field'); if (!field) return;
  let error = field.querySelector('.field-error');
  if (!error) { error = document.createElement('span'); error.className = 'field-error'; error.setAttribute('role', 'alert'); field.appendChild(error); }
  error.textContent = message || '';
  input.setAttribute('aria-invalid', message ? 'true' : 'false');
};
App.validate = (form, rules) => {
  let first = null;
  for (const [name, rule] of Object.entries(rules)) {
    const input = App.field(form, name); const message = rule(input.value.trim(), form);
    App.setFieldError(input, message); if (message && !first) first = input;
  }
  if (first) first.focus();
  return !first;
};
App.liveValidate = (form, rules) => {
  for (const [name, rule] of Object.entries(rules)) {
    const input = App.field(form, name);
    input.addEventListener('blur', () => App.setFieldError(input, rule(input.value.trim(), form)));
    input.addEventListener('input', () => { if (input.getAttribute('aria-invalid') === 'true') App.setFieldError(input, rule(input.value.trim(), form)); });
  }
};
App.formError = (form, message) => {
  let box = form.querySelector('.form-error');
  if (!box) { box = document.createElement('div'); box.className = 'form-error'; box.setAttribute('role', 'alert'); form.prepend(box); }
  box.textContent = message || ''; box.hidden = !message;
};

/* ---------- UI building blocks ---------- */
App.emptyState = ({ icon = 'activity', title, text, action = '' }) =>
  `<div class="empty"><div class="empty-icon">${App.icon(icon)}</div><h3>${esc(title)}</h3><p>${esc(text)}</p>${action}</div>`;

App.metric = ({ label, icon, value, decimals = 0, suffix = '', sub = '', bar = null, gold = false }) => {
  const has = value != null && !Number.isNaN(value);
  const shown = has ? Number(value).toFixed(decimals) + suffix : '—';
  return `<div class="card metric reveal"><div class="metric-top"><span class="metric-icon">${App.icon(icon)}</span><span class="metric-label">${esc(label)}</span></div>
    <div class="metric-value" ${has ? `data-count="${value}" data-decimals="${decimals}" data-suffix="${esc(suffix)}"` : ''}>${shown}</div>
    ${bar != null && has ? `<div class="progress ${gold ? 'gold' : ''}"><span data-w="${Math.max(0, Math.min(100, bar))}"></span></div>` : ''}
    <div class="metric-sub">${esc(sub)}</div></div>`;
};

App.sections = () => Array.from(new Set(App.state.students.map((s) => s.section))).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
App.subjects = () => Array.from(new Set(App.state.assessments.map((a) => a.subject))).sort();

/* ---------- animation ---------- */
App.countUp = (el) => {
  const target = parseFloat(el.dataset.count); const d = +el.dataset.decimals || 0; const suffix = el.dataset.suffix || '';
  const final = target.toFixed(d) + suffix;
  if (App.reduceMotion || !window.requestAnimationFrame) { el.textContent = final; return; }
  const start = performance.now(); const duration = 1000;
  const step = (now) => {
    const t = Math.min(1, (now - start) / duration); const eased = 1 - Math.pow(1 - t, 3);
    el.textContent = (target * eased).toFixed(d) + suffix;
    if (t < 1) requestAnimationFrame(step); else el.textContent = final;
  };
  requestAnimationFrame(step);
};
App.play = (root) => {
  $$('.chart', root).forEach((c) => c.classList.add('is-in'));
  $$('[data-w]', root).forEach((el) => { el.style.width = el.dataset.w + '%'; });
  $$('[data-dash]', root).forEach((el) => el.setAttribute('stroke-dasharray', el.dataset.dash));
};
App.animate = (root) => {
  $$('.reveal', root).forEach((el, i) => el.style.setProperty('--i', i));
  $$('[data-count]', root).forEach(App.countUp);
  const go = () => App.play(root);
  if (window.requestAnimationFrame && !App.reduceMotion) requestAnimationFrame(() => requestAnimationFrame(go)); else go();
};
App.replay = (el) => {                       // re-run chart animation (used by tabs)
  $$('.chart', el).forEach((c) => c.classList.remove('is-in'));
  $$('[data-dash]', el).forEach((d) => d.setAttribute('stroke-dasharray', '0 100'));
  $$('[data-w]', el).forEach((w) => { w.style.width = '0'; });
  void el.offsetWidth; App.animate(el);
};

/* ---------- CSV ---------- */
App.csv = (filename, header, rows) => {
  const cell = (v) => {
    let s = v == null ? '' : String(v);
    if (/^[=+\-@\t\r]/.test(s) && Number.isNaN(Number(s))) s = "'" + s;   // block spreadsheet formula injection
    return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  const text = '\ufeff' + [header, ...rows].map((r) => r.map(cell).join(',')).join('\r\n');
  const blob = new Blob([text], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  App.toast(`Exported ${rows.length} row${rows.length === 1 ? '' : 's'} to ${filename}`);
};
App.stamp = () => new Date().toISOString().slice(0, 10);

/* ---------- tooltips (elements with data-tip) ---------- */
document.addEventListener('mousemove', (e) => {
  const tip = $('#tooltip'); if (!tip) return;
  const target = e.target.closest ? e.target.closest('[data-tip]') : null;
  if (!target) { tip.hidden = true; return; }
  tip.textContent = target.getAttribute('data-tip'); tip.hidden = false;
  const x = Math.min(e.clientX + 14, window.innerWidth - tip.offsetWidth - 10);
  tip.style.left = x + 'px'; tip.style.top = (e.clientY + 16) + 'px';
});

/* ---------- router ---------- */
App.route = (pattern, nav, title, handler) => {
  const names = [];
  const re = new RegExp('^' + pattern.replace(/:(\w+)/g, (m, n) => { names.push(n); return '(\\d+)'; }) + '$');
  App.routes.push({ re, names, nav, title, handler });
};
App.go = (path) => { location.hash = '#/' + path; };
App.setTitle = (title, eyebrow) => {
  $('#page-title').textContent = title;
  if (eyebrow) $('#page-eyebrow').textContent = eyebrow;
  document.title = `${title} · Smart Performance Analytics`;
};
App.render = () => {
  const view = $('#view');
  const path = location.hash.replace(/^#\/?/, '').replace(/\/+$/, '') || 'dashboard';
  let route = null; let params = {};
  for (const r of App.routes) {
    const m = r.re.exec(path);
    if (m) { route = r; r.names.forEach((n, i) => { params[n] = Number(m[i + 1]); }); break; }
  }
  document.body.classList.remove('nav-open');
  if (!route) {
    App.setTitle('Page not found');
    view.innerHTML = `<div class="card">${App.emptyState({ icon: 'alert', title: 'This page does not exist', text: 'The link may be out of date.', action: '<a class="btn primary" href="#/dashboard">Go to dashboard</a>' })}</div>`;
    return;
  }
  $$('.nav').forEach((a) => { const on = a.dataset.nav === route.nav; a.classList.toggle('active', on); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  App.setTitle(route.title, 'Smart Performance Analytics');
  view.classList.remove('page-enter'); void view.offsetWidth; view.classList.add('page-enter');
  App.current = { path, route, params };
  route.handler(view, params);
  App.animate(view);
  window.scrollTo(0, 0);
};

/* Reload data, then redraw the current page. */
App.reload = async () => { await App.refresh(); App.render(); };

/* ---------- global click delegation (every button uses data-action) ---------- */
document.addEventListener('click', (event) => {
  const el = event.target.closest ? event.target.closest('[data-action]') : null;
  if (!el) return;
  const fn = App.actions[el.dataset.action];
  if (fn) { event.preventDefault(); fn(el, event); }
});

App.actions['toggle-nav'] = () => document.body.classList.toggle('nav-open');
App.actions['close-nav'] = () => document.body.classList.remove('nav-open');
App.actions['print'] = () => window.print();
App.actions['retry'] = () => App.boot();
App.actions['toggle-theme'] = () => {
  const dark = document.documentElement.dataset.theme !== 'dark';
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  try { localStorage.setItem('spa-theme', dark ? 'dark' : 'light'); } catch (ignored) { /* private mode */ }
  App.syncTheme();
};
App.syncTheme = () => {
  const dark = document.documentElement.dataset.theme === 'dark';
  const btn = $('#theme-toggle'); if (!btn) return;
  btn.innerHTML = App.icon(dark ? 'sun' : 'moon');
  btn.setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode');
  if (App.background) App.background.refreshColors();
};
