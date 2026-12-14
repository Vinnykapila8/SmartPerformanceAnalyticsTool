'use strict';
/* Attendance: class register (mark a whole class quickly) + searchable records. */
App.ui.att = App.ui.att || { tab: 'mark', subject: '', date: '' };
App.ui.attFilter = App.ui.attFilter || { q: '', subject: '', status: '', from: '', to: '', page: 1 };
const PAGE_SIZE = 15;
const sameText = (a, b) => String(a).trim().toLowerCase() === String(b).trim().toLowerCase();   // MySQL compares case-insensitively

App.route('attendance', 'attendance', 'Attendance', (view) => {
  const ui = App.ui.att; if (!ui.date) ui.date = App.today();
  const total = App.state.attendance.length;
  view.innerHTML = `
    <div class="page-head reveal"><div><h2>Attendance</h2><p>${total} record${total === 1 ? '' : 's'} · overall ${App.pct(App.overall.attPct, 1)}</p></div>
      <div class="segmented" role="tablist"><button class="${ui.tab === 'mark' ? 'on' : ''}" data-action="att-tab" data-tab="mark" role="tab" aria-selected="${ui.tab === 'mark'}">Mark attendance</button><button class="${ui.tab === 'records' ? 'on' : ''}" data-action="att-tab" data-tab="records" role="tab" aria-selected="${ui.tab === 'records'}">Records</button></div></div>
    <div id="att-body"></div>`;
  if (ui.tab === 'mark') drawRegister(); else drawRecords();
});
App.actions['att-tab'] = (btn) => { App.ui.att.tab = btn.dataset.tab; App.render(); };

/* ----- class register ----- */
function drawRegister() {
  const body = $('#att-body'); const ui = App.ui.att; const { students } = App.state;
  if (!students.length) {
    body.innerHTML = `<div class="card">${App.emptyState({ icon: 'users', title: 'Add students first', text: 'Attendance is marked per student.', action: `<a class="btn primary" href="#/students/new">${App.icon('plus')}Add Student</a>` })}</div>`; return;
  }
  const knownSubjects = Array.from(new Set([...App.subjects(), ...App.state.attendance.map((a) => a.subject)])).sort();
  const list = students.slice().sort((a, b) => a.name.localeCompare(b.name));
  body.innerHTML = `
    <section class="card reveal"><form id="att-form" novalidate>
      <div class="toolbar" style="align-items:flex-start">
        <div class="field" style="flex:1;min-width:220px;margin:0"><label for="att-subject">Subject</label><input id="att-subject" name="subject" list="att-subjects" maxlength="100" autocomplete="off" placeholder="e.g. Mathematics" value="${esc(ui.subject)}"><datalist id="att-subjects">${knownSubjects.map((s) => `<option value="${esc(s)}">`).join('')}</datalist></div>
        <div class="field" style="margin:0"><label for="att-date">Date</label><input id="att-date" name="date" type="date" value="${esc(ui.date)}"></div>
        <div style="align-self:flex-end;display:flex;gap:8px;flex-wrap:wrap"><button class="btn soft" type="button" data-action="att-all">${App.icon('check')}Mark all present</button><button class="btn outline" type="button" data-action="att-none">Clear</button></div>
      </div>
      <div class="kpi-strip" id="att-counts"></div>
      <div class="table-wrap"><table><thead><tr><th>Student</th><th>Status</th><th>Saved</th></tr></thead><tbody>
      ${list.map((s) => `<tr data-sid="${s.id}"><td><div class="person">${App.avatar(s.name)}<span><b>${esc(s.name)}</b><small>Section ${esc(s.section)}</small></span></div></td>
        <td><span class="status-pick" role="radiogroup" aria-label="Attendance for ${esc(s.name)}">${['Present', 'Late', 'Absent'].map((v) => `<input type="radio" name="st-${s.id}" id="st-${s.id}-${v}" value="${v}"><label for="st-${s.id}-${v}">${v}</label>`).join('')}</span></td>
        <td data-saved></td></tr>`).join('')}
      </tbody></table></div>
      <div class="form-actions sticky-actions"><button class="btn primary" type="submit" id="att-save">${App.icon('check')}Save attendance</button></div>
    </form></section>`;

  const form = $('#att-form'); const fSubject = App.field(form, 'subject'); const fDate = App.field(form, 'date');
  const existing = () => {
    const map = new Map();
    for (const r of App.state.attendance) if (sameText(r.subject, fSubject.value) && r.date === fDate.value) map.set(r.studentId, r.status);
    return map;
  };
  const selected = (sid) => { const c = form.querySelector(`input[name="st-${sid}"]:checked`); return c ? c.value : null; };
  const refresh = () => {
    const ex = existing(); const counts = { Present: 0, Late: 0, Absent: 0, none: 0 }; let changes = 0;
    list.forEach((s) => {
      const v = selected(s.id); counts[v || 'none']++;
      if (v && v !== ex.get(s.id)) changes++;
      $(`tr[data-sid="${s.id}"] [data-saved]`).innerHTML = ex.has(s.id) ? App.statusBadge(ex.get(s.id)) : '<span class="muted">—</span>';
    });
    $('#att-counts').innerHTML = `<div class="kpi"><b>${counts.Present}</b><span>Present</span></div><div class="kpi"><b>${counts.Late}</b><span>Late</span></div><div class="kpi"><b>${counts.Absent}</b><span>Absent</span></div><div class="kpi"><b>${counts.none}</b><span>Not marked</span></div>`;
    $('#att-save').disabled = changes === 0;
    $('#att-save').innerHTML = `${App.icon('check')}${changes ? `Save ${changes} change${changes === 1 ? '' : 's'}` : 'Save attendance'}`;
  };
  const load = () => {            // pre-select what is already saved for this subject and date
    const ex = existing();
    list.forEach((s) => { form.querySelectorAll(`input[name="st-${s.id}"]`).forEach((r) => { r.checked = ex.get(s.id) === r.value; }); });
    refresh();
  };
  form.addEventListener('change', (e) => { if (e.target.type === 'radio') refresh(); });
  ['input', 'change'].forEach((evt) => { fSubject.addEventListener(evt, () => { ui.subject = fSubject.value; load(); }); fDate.addEventListener(evt, () => { ui.date = fDate.value; load(); }); });
  App.ui.attReg = { form, list, refresh };
  const rules = {
    subject: (v) => (!v ? 'Enter the subject for this register' : v.length > 100 ? 'Subject must be 100 characters or fewer' : ''),
    date: (v) => (!/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(Date.parse(v)) ? 'Choose a valid date' : '')
  };
  App.liveValidate(form, rules);
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!App.validate(form, rules)) return;
    const ex = existing(); const subject = fSubject.value.trim(); const date = fDate.value;
    const todo = list.map((s) => ({ s, v: selected(s.id) })).filter((x) => x.v && x.v !== ex.get(x.s.id));
    if (!todo.length) { App.toast('Select a status for at least one student', 'error'); return; }
    const done = App.busy($('#att-save'), 'Saving…'); let ok = 0; const failed = [];
    for (const t of todo) {
      try { await App.send('POST', '/attendance', { studentId: t.s.id, subject, date, status: t.v }); ok++; }
      catch (error) { failed.push(`${t.s.name}: ${error.message}`); }
    }
    done();
    try { await App.refresh(); } catch (e) { /* toast below covers failures */ }
    ui.subject = subject; App.render();
    if (ok) App.toast(`Attendance saved for ${ok} student${ok === 1 ? '' : 's'}`);
    if (failed.length) App.toast(`${failed.length} failed. ${failed[0]}`, 'error');
  });
  load();
}
App.actions['att-all'] = () => { const { form, list, refresh } = App.ui.attReg; list.forEach((s) => { form.querySelector(`#st-${s.id}-Present`).checked = true; }); refresh(); };
App.actions['att-none'] = () => { const { form, list, refresh } = App.ui.attReg; list.forEach((s) => form.querySelectorAll(`input[name="st-${s.id}"]`).forEach((r) => { r.checked = false; })); refresh(); };

/* ----- records ----- */
function filteredAttendance() {
  const f = App.ui.attFilter; const q = f.q.trim().toLowerCase();
  return App.state.attendance.filter((r) => (!q || r.studentName.toLowerCase().includes(q))
    && (!f.subject || r.subject === f.subject) && (!f.status || r.status === f.status)
    && (!f.from || r.date >= f.from) && (!f.to || r.date <= f.to))
    .sort((a, b) => b.date.localeCompare(a.date) || a.studentName.localeCompare(b.studentName));
}
function drawRecords() {
  const body = $('#att-body'); const f = App.ui.attFilter;
  if (!App.state.attendance.length) {
    body.innerHTML = `<div class="card">${App.emptyState({ icon: 'calendar', title: 'No attendance recorded', text: 'Use the register to mark attendance for a class.', action: '<button class="btn primary" data-action="att-tab" data-tab="mark">Mark attendance</button>' })}</div>`; return;
  }
  const subjects = Array.from(new Set(App.state.attendance.map((a) => a.subject))).sort();
  body.innerHTML = `
    <section class="card reveal">
      <div class="toolbar">
        <label class="search">${App.icon('search')}<input id="r-q" type="search" placeholder="Search by student" aria-label="Search by student" value="${esc(f.q)}"></label>
        <select id="r-subject" aria-label="Filter by subject"><option value="">All subjects</option>${subjects.map((s) => `<option ${f.subject === s ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select>
        <select id="r-status" aria-label="Filter by status"><option value="">All statuses</option>${['Present', 'Late', 'Absent'].map((s) => `<option ${f.status === s ? 'selected' : ''}>${s}</option>`).join('')}</select>
        <input id="r-from" type="date" aria-label="From date" value="${esc(f.from)}"><input id="r-to" type="date" aria-label="To date" value="${esc(f.to)}">
        <button class="btn outline" data-action="att-csv">${App.icon('download')}Export CSV</button>
      </div>
      <div class="kpi-strip" id="r-kpis"></div>
      <div class="table-wrap"><table><thead><tr><th>Student</th><th>Subject</th><th>Date</th><th>Status</th><th></th></tr></thead><tbody id="r-rows"></tbody></table></div>
      <div class="pager"><span id="r-info"></span><span class="actions"><button class="btn outline sm" data-action="att-prev">Previous</button><button class="btn outline sm" data-action="att-next">Next</button></span></div>
    </section>`;
  const draw = () => {
    const list = filteredAttendance(); const pages = Math.max(1, Math.ceil(list.length / PAGE_SIZE)); f.page = Math.min(Math.max(1, f.page), pages);
    const slice = list.slice((f.page - 1) * PAGE_SIZE, f.page * PAGE_SIZE);
    const c = { Present: 0, Late: 0, Absent: 0 }; list.forEach((r) => c[r.status]++);
    $('#r-kpis').innerHTML = `<div class="kpi"><b>${list.length}</b><span>Records</span></div><div class="kpi"><b>${c.Present}</b><span>Present</span></div><div class="kpi"><b>${c.Late}</b><span>Late</span></div><div class="kpi"><b>${c.Absent}</b><span>Absent</span></div>`;
    $('#r-rows').innerHTML = slice.length ? slice.map((r) => `<tr><td><div class="person">${App.avatar(r.studentName, 'sm')}<a href="#/students/${r.studentId}"><b>${esc(r.studentName)}</b></a></div></td><td>${esc(r.subject)}</td><td>${App.date(r.date)}</td><td>${App.statusBadge(r.status)}</td>
      <td><div class="row-actions"><button class="icon-btn danger" data-action="att-delete" data-sid="${r.studentId}" data-subject="${esc(r.subject)}" data-date="${esc(r.date)}" aria-label="Delete record for ${esc(r.studentName)} on ${esc(r.date)}" title="Delete record">${App.icon('trash')}</button></div></td></tr>`).join('')
      : `<tr><td colspan="5">${App.emptyState({ icon: 'search', title: 'No records match', text: 'Adjust the filters to see more records.' })}</td></tr>`;
    $('#r-info').textContent = list.length ? `Page ${f.page} of ${pages} · ${list.length} record${list.length === 1 ? '' : 's'}` : '';
    $('[data-action="att-prev"]').disabled = f.page <= 1; $('[data-action="att-next"]').disabled = f.page >= pages;
  };
  const bind = (id, key) => { const el = $(id); const h = () => { f[key] = el.value; f.page = 1; draw(); }; el.addEventListener('input', h); el.addEventListener('change', h); };
  bind('#r-q', 'q'); bind('#r-subject', 'subject'); bind('#r-status', 'status'); bind('#r-from', 'from'); bind('#r-to', 'to');
  App.ui.attRedraw = draw; draw();
}
App.actions['att-prev'] = () => { App.ui.attFilter.page--; App.ui.attRedraw(); };
App.actions['att-next'] = () => { App.ui.attFilter.page++; App.ui.attRedraw(); };
App.actions['att-csv'] = () => App.csv(`attendance-${App.stamp()}.csv`, ['Student ID', 'Student', 'Subject', 'Date', 'Status'],
  filteredAttendance().map((r) => [App.studentCode(r.studentId), r.studentName, r.subject, r.date, r.status]));
App.actions['att-delete'] = async (btn) => {
  const { sid, subject, date } = btn.dataset; const s = App.studentById(sid);
  const ok = await App.confirm({ title: 'Delete this attendance record?', message: `${s ? s.name : 'Student'} · ${subject} · ${App.date(date)}`, confirmText: 'Delete record' });
  if (!ok) return;
  try { await App.send('DELETE', '/attendance', { studentId: sid, subject, date }); App.toast('Attendance record deleted'); await App.reload(); }
  catch (error) { App.toast(error.message, 'error'); }
};
