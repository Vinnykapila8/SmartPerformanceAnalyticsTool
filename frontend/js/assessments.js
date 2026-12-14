'use strict';
/* Assessments (list + form) and Marks Entry (class grid with live calculations). */

const resultsFor = (assessmentId) => App.state.results.filter((r) => r.assessmentId === assessmentId);

/* ----- assessments list ----- */
App.route('assessments', 'assessments', 'Assessments', (view) => {
  const { assessments, students } = App.state;
  view.innerHTML = `
    <div class="page-head reveal"><div><h2>Assessments</h2><p>${assessments.length} assessment${assessments.length === 1 ? '' : 's'} across ${App.subjects().length} subject${App.subjects().length === 1 ? '' : 's'}</p></div>
      <div class="actions"><a class="btn primary" href="#/assessments/new">${App.icon('plus')}New Assessment</a></div></div>
    <section class="card reveal">
    ${assessments.length ? `
      <div class="toolbar">
        <label class="search">${App.icon('search')}<input id="a-search" type="search" placeholder="Search assessments" aria-label="Search assessments"></label>
        <select id="a-subject" aria-label="Filter by subject"><option value="">All subjects</option>${App.subjects().map((s) => `<option>${esc(s)}</option>`).join('')}</select>
        <span class="count-note" id="a-count"></span></div>
      <div class="table-wrap"><table><thead><tr><th>Assessment</th><th>Subject</th><th class="num">Max marks</th><th>Marks entered</th><th>Class average</th><th></th></tr></thead><tbody id="a-rows"></tbody></table></div>`
      : App.emptyState({ icon: 'clipboard', title: 'No assessments yet', text: 'Create a test, quiz or assignment, then enter marks for your students.', action: `<a class="btn primary" href="#/assessments/new">${App.icon('plus')}New Assessment</a>` })}
    </section>`;
  if (!assessments.length) return;
  const rows = $('#a-rows');
  const draw = () => {
    const q = $('#a-search').value.trim().toLowerCase(); const sub = $('#a-subject').value;
    const list = assessments.filter((a) => (!sub || a.subject === sub) && (!q || a.title.toLowerCase().includes(q) || a.subject.toLowerCase().includes(q)));
    $('#a-count').textContent = `Showing ${list.length} of ${assessments.length}`;
    if (!list.length) { rows.innerHTML = `<tr><td colspan="6">${App.emptyState({ icon: 'search', title: 'No assessments match', text: 'Try a different search or subject.' })}</td></tr>`; return; }
    rows.innerHTML = list.slice().reverse().map((a) => {
      const rs = resultsFor(a.id); const avg = rs.length ? rs.reduce((t, r) => t + r.marks * 100 / a.maxMarks, 0) / rs.length : null;
      return `<tr><td><b>${esc(a.title)}</b></td><td><span class="badge neutral">${esc(a.subject)}</span></td><td class="num">${App.num(a.maxMarks, 2)}</td>
        <td><span class="mono">${rs.length} / ${students.length}</span></td>
        <td>${avg == null ? '<span class="muted">—</span>' : `<div class="cell-bar"><div class="progress mini"><span data-w="${avg.toFixed(1)}"></span></div><b class="mono">${avg.toFixed(1)}%</b></div>`}</td>
        <td><div class="row-actions">
          <a class="btn soft sm" href="#/marks/${a.id}">${App.icon('pencil')}Marks</a>
          <a class="icon-btn" href="#/assessments/${a.id}/edit" title="Edit ${esc(a.title)}" aria-label="Edit ${esc(a.title)}">${App.icon('clipboard')}</a>
          <button class="icon-btn danger" data-action="assessment-delete" data-id="${a.id}" title="Delete ${esc(a.title)}" aria-label="Delete ${esc(a.title)}">${App.icon('trash')}</button></div></td></tr>`;
    }).join('');
    App.play(rows);
  };
  $('#a-search').addEventListener('input', draw); $('#a-subject').addEventListener('change', draw);
  draw();
});

App.actions['assessment-delete'] = async (btn) => {
  const a = App.assessmentById(btn.dataset.id); if (!a) return;
  const n = resultsFor(a.id).length;
  const ok = await App.confirm({ title: `Delete “${a.title}”?`, message: `This also deletes ${n} recorded mark${n === 1 ? '' : 's'}. This cannot be undone.`, confirmText: 'Delete assessment' });
  if (!ok) return;
  try { await App.send('DELETE', '/assessments/' + a.id); App.toast('Assessment deleted'); await App.reload(); }
  catch (error) { App.toast(error.message, 'error'); }
};

/* ----- assessment form ----- */
function assessmentForm(view, a) {
  const editing = !!a;
  view.innerHTML = `
    <a class="back" href="#/assessments">${App.icon('back')}Back to assessments</a>
    <div class="page-head reveal"><div><h2>${editing ? 'Edit assessment' : 'New assessment'}</h2><p>${editing ? 'Changing maximum marks recalculates every percentage automatically.' : 'Define a test, quiz or assignment.'}</p></div></div>
    <section class="card form-card reveal"><form id="assessment-form" novalidate>
      <div class="form-grid">
        <div class="field full"><label for="a-title">Title</label><input id="a-title" name="title" maxlength="150" autocomplete="off" value="${esc(a ? a.title : '')}" placeholder="e.g. Unit Test 1"></div>
        <div class="field"><label for="a-subj">Subject</label><input id="a-subj" name="subject" maxlength="100" list="subject-list" autocomplete="off" value="${esc(a ? a.subject : '')}" placeholder="e.g. Mathematics"><datalist id="subject-list">${App.subjects().map((s) => `<option value="${esc(s)}">`).join('')}</datalist></div>
        <div class="field"><label for="a-max">Maximum marks</label><input id="a-max" name="maxMarks" inputmode="decimal" value="${a ? esc(App.num(a.maxMarks, 2)) : ''}" placeholder="e.g. 50"></div>
      </div>
      <div class="form-actions"><button class="btn primary" type="submit">${App.icon('check')}${editing ? 'Save changes' : 'Create assessment'}</button><a class="btn outline" href="#/assessments">Cancel</a></div>
    </form></section>`;
  const form = $('#assessment-form');
  const rules = {
    title: (v) => (!v ? 'Enter a title' : v.length > 150 ? 'Title must be 150 characters or fewer' : ''),
    subject: (v) => (!v ? 'Enter the subject' : v.length > 100 ? 'Subject must be 100 characters or fewer' : ''),
    maxMarks: (v) => { const n = Number(v); return !v ? 'Enter the maximum marks' : Number.isNaN(n) ? 'Maximum marks must be a number' : n <= 0 ? 'Maximum marks must be greater than 0' : n > 100000 ? 'Maximum marks cannot exceed 100000' : !/^\d+(\.\d{1,2})?$/.test(v) ? 'Use at most 2 decimal places' : ''; }
  };
  App.liveValidate(form, rules);
  form.addEventListener('submit', async (event) => {
    event.preventDefault(); App.formError(form, '');
    if (!App.validate(form, rules)) return;
    const values = { title: App.field(form, 'title').value.trim(), subject: App.field(form, 'subject').value.trim(), maxMarks: App.field(form, 'maxMarks').value.trim() };
    const done = App.busy($('button[type="submit"]', form), 'Saving…');
    try {
      if (editing) { await App.send('PUT', '/assessments/' + a.id, values); await App.refresh(); App.toast('Assessment updated'); App.go('assessments'); }
      else { const created = await App.send('POST', '/assessments', values); await App.refresh(); App.toast('Assessment created. Enter marks below.'); App.go('marks/' + created.id); }
    } catch (error) { App.formError(form, error.message); } finally { done(); }
  });
}
App.route('assessments/new', 'assessments', 'New Assessment', (view) => assessmentForm(view, null));
App.route('assessments/:id/edit', 'assessments', 'Edit Assessment', (view, { id }) => {
  const a = App.assessmentById(id);
  if (!a) { view.innerHTML = `<div class="card">${App.emptyState({ icon: 'clipboard', title: 'Assessment not found', text: 'It may have been deleted.', action: '<a class="btn primary" href="#/assessments">Back to assessments</a>' })}</div>`; return; }
  assessmentForm(view, a);
});

/* ----- marks entry ----- */
function renderMarks(view, { id }) {
  const { assessments, students } = App.state;
  if (!assessments.length || !students.length) {
    view.innerHTML = `<div class="page-head reveal"><div><h2>Marks Entry</h2></div></div><div class="card">${!assessments.length
      ? App.emptyState({ icon: 'clipboard', title: 'Create an assessment first', text: 'Marks are entered against an assessment such as a test or assignment.', action: `<a class="btn primary" href="#/assessments/new">${App.icon('plus')}New Assessment</a>` })
      : App.emptyState({ icon: 'users', title: 'Add students first', text: 'There are no students to enter marks for yet.', action: `<a class="btn primary" href="#/students/new">${App.icon('plus')}Add Student</a>` })}</div>`;
    return;
  }
  const a = (id && App.assessmentById(id)) || assessments[assessments.length - 1];
  const max = a.maxMarks;
  const saved = new Map(resultsFor(a.id).map((r) => [r.studentId, r.marks]));
  const list = students.slice().sort((x, y) => x.name.localeCompare(y.name));
  const pcts = Array.from(saved.values()).map((m) => m * 100 / max);

  view.innerHTML = `
    <div class="page-head reveal"><div><h2>Marks Entry</h2><p>Type marks into the grid. Percentages and grades update as you type.</p></div>
      </div>
    <section class="card reveal">
      <div class="toolbar">
        <div style="min-width:260px;flex:1"><label class="label" for="m-assess">Assessment</label>
          <select id="m-assess">${assessments.slice().reverse().map((x) => `<option value="${x.id}" ${x.id === a.id ? 'selected' : ''}>${esc(x.title)} — ${esc(x.subject)} (max ${App.num(x.maxMarks, 2)})</option>`).join('')}</select></div>
        <div style="flex:1;min-width:200px"><label class="label" for="m-search">Find student</label><label class="search">${App.icon('search')}<input id="m-search" type="search" placeholder="Search students" autocomplete="off"></label></div>
      </div>
      <div class="kpi-strip">
        <div class="kpi"><b>${saved.size} / ${students.length}</b><span>Marks saved</span></div>
        <div class="kpi"><b>${pcts.length ? (pcts.reduce((t, p) => t + p, 0) / pcts.length).toFixed(1) + '%' : '—'}</b><span>Class average</span></div>
        <div class="kpi"><b>${pcts.length ? Math.max(...pcts).toFixed(1) + '%' : '—'}</b><span>Highest</span></div>
        <div class="kpi"><b>${pcts.length ? Math.min(...pcts).toFixed(1) + '%' : '—'}</b><span>Lowest</span></div>
      </div>
      <div class="table-wrap"><table><thead><tr><th>Student</th><th class="num">Marks (out of ${App.num(max, 2)})</th><th class="num">Percentage</th><th>Grade</th><th>Status</th><th></th></tr></thead><tbody id="m-rows">
      ${list.map((s) => `<tr data-sid="${s.id}"><td><div class="person">${App.avatar(s.name)}<span><b>${esc(s.name)}</b><small>Section ${esc(s.section)}</small></span></div></td>
        <td class="num"><input class="marks-input" type="text" inputmode="decimal" data-sid="${s.id}" aria-label="Marks for ${esc(s.name)}" value="${saved.has(s.id) ? esc(App.num(saved.get(s.id), 2)) : ''}" autocomplete="off"></td>
        <td class="num mono" data-pct>—</td><td data-grade>—</td><td data-status></td>
        <td>${saved.has(s.id) ? `<button class="icon-btn danger" data-action="mark-clear" data-sid="${s.id}" title="Clear saved mark for ${esc(s.name)}" aria-label="Clear saved mark for ${esc(s.name)}">${App.icon('trash')}</button>` : ''}</td></tr>`).join('')}
      </tbody></table></div>
      <p class="hint" style="margin:14px 0 0">Press Enter to jump to the next student. Leave a box empty to skip that student.</p>
      <div class="form-actions sticky-actions"><button class="btn primary" data-action="marks-save" id="m-save" disabled>${App.icon('check')}Save marks</button><button class="btn outline" data-action="marks-reset" id="m-reset">Reset changes</button></div>
    </section>`;

  const state = { a, max, saved };
  App.ui.marks = state;
  const inputs = $$('.marks-input');

  const check = (input) => {
    const row = input.closest('tr'); const raw = input.value.trim(); const sid = Number(input.dataset.sid);
    const had = saved.has(sid); let status = ''; let valid = true; let changed = false; let pct = null;
    if (raw !== '') {
      const n = Number(raw);
      if (Number.isNaN(n)) { status = 'Enter a number'; valid = false; }
      else if (n < 0) { status = 'Cannot be negative'; valid = false; }
      else if (n > max) { status = `Cannot exceed ${App.num(max, 2)}`; valid = false; }
      else if (!/^\d+(\.\d{1,2})?$/.test(raw)) { status = 'Max 2 decimals'; valid = false; }
      else { pct = n * 100 / max; changed = !had || Math.abs(saved.get(sid) - n) > 1e-9; }
    }
    row.classList.toggle('row-invalid', !valid); row.classList.toggle('row-changed', valid && changed);
    input.setAttribute('aria-invalid', String(!valid));
    $('[data-pct]', row).textContent = pct == null ? '—' : pct.toFixed(1) + '%';
    $('[data-grade]', row).innerHTML = pct == null ? '—' : App.gradeBadge(App.gradeOf(pct));
    $('[data-status]', row).innerHTML = !valid ? `<span class="badge bad">${esc(status)}</span>` : changed ? '<span class="badge gold">Unsaved</span>' : had && raw !== '' ? '<span class="badge good">Saved</span>' : had ? '<span class="badge neutral">Saved mark kept</span>' : '<span class="badge neutral">Not entered</span>';
    return { valid, changed, sid, value: raw === '' ? null : Number(raw) };
  };
  const refreshAll = () => {
    const r = inputs.map(check); const changes = r.filter((x) => x.valid && x.changed).length; const bad = r.filter((x) => !x.valid).length;
    $('#m-save').disabled = changes === 0 || bad > 0;
    $('#m-save').innerHTML = `${App.icon('check')}${changes ? `Save ${changes} mark${changes === 1 ? '' : 's'}` : 'Save marks'}`;
    $('#m-reset').disabled = r.every((x) => !x.changed && x.valid);
    state.bad = bad;
  };
  inputs.forEach((input, i) => {
    input.addEventListener('input', refreshAll);
    input.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return; e.preventDefault();
      for (let j = i + 1; j < inputs.length; j++) if (!inputs[j].closest('tr').hidden) { inputs[j].focus(); inputs[j].select(); return; }
      if (!$('#m-save').disabled) $('#m-save').focus();
    });
  });
  refreshAll();
  $('#m-assess').addEventListener('change', (e) => App.go('marks/' + e.target.value));
  $('#m-search').addEventListener('input', (e) => {
    const q = e.target.value.trim().toLowerCase();
    $$('#m-rows tr').forEach((tr) => { const s = App.studentById(tr.dataset.sid); tr.hidden = !!q && !s.name.toLowerCase().includes(q); });
  });
}
App.route('marks', 'marks', 'Marks Entry', (view) => renderMarks(view, {}));
App.route('marks/:id', 'marks', 'Marks Entry', renderMarks);

App.actions['marks-reset'] = () => App.render();
App.actions['marks-save'] = async (btn) => {
  const { a } = App.ui.marks;
  const changes = $$('.marks-input').map((input) => {
    const raw = input.value.trim(); const sid = Number(input.dataset.sid);
    const had = App.ui.marks.saved.has(sid);
    if (raw === '' || Number.isNaN(Number(raw))) return null;
    return !had || Math.abs(App.ui.marks.saved.get(sid) - Number(raw)) > 1e-9 ? { sid, value: Number(raw) } : null;
  }).filter(Boolean);
  if (!changes.length) return;
  const done = App.busy(btn, 'Saving…'); let ok = 0; const failed = [];
  for (const c of changes) {
    try { await App.send('POST', '/results', { studentId: c.sid, assessmentId: a.id, marks: c.value }); ok++; }
    catch (error) { failed.push(`${(App.studentById(c.sid) || {}).name || c.sid}: ${error.message}`); }
  }
  done();
  try { await App.refresh(); } catch (e) { /* shown by the toast below */ }
  App.render();
  if (ok) App.toast(`Saved ${ok} mark${ok === 1 ? '' : 's'} for ${a.title}`);
  if (failed.length) App.toast(`${failed.length} could not be saved. ${failed[0]}`, 'error');
};
App.actions['mark-clear'] = async (btn) => {
  const s = App.studentById(btn.dataset.sid); const { a } = App.ui.marks; if (!s) return;
  const ok = await App.confirm({ title: 'Clear this mark?', message: `${s.name}'s mark for “${a.title}” will be removed.`, confirmText: 'Clear mark' });
  if (!ok) return;
  try { await App.send('DELETE', '/results', { studentId: s.id, assessmentId: a.id }); App.toast('Mark cleared'); await App.reload(); }
  catch (error) { App.toast(error.message, 'error'); }
};
