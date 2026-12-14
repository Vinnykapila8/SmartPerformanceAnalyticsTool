'use strict';
/* Students: list with search/filter/sort, add/edit form, detail profile. */

/* ----- list ----- */
App.route('students', 'students', 'Students', (view) => {
  const { students } = App.state;
  view.innerHTML = `
    <div class="page-head reveal">
      <div><h2>Students</h2><p>${students.length} student${students.length === 1 ? '' : 's'} enrolled</p></div>
      <div class="actions">
        <button class="btn outline" data-action="students-csv" ${students.length ? '' : 'disabled'}>${App.icon('download')}Export CSV</button>
        <a class="btn primary" href="#/students/new">${App.icon('plus')}Add Student</a>
      </div>
    </div>
    <section class="card reveal">
      ${students.length ? `
      <div class="toolbar">
        <label class="search">${App.icon('search')}<input id="s-search" type="search" placeholder="Search by name, email or ID" aria-label="Search students" value="${esc(App.ui.sSearch || '')}"></label>
        <select id="s-section" aria-label="Filter by section"><option value="">All sections</option>${App.sections().map((s) => `<option ${App.ui.sSection === s ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select>
        <select id="s-sort" aria-label="Sort students">
          ${[['name', 'Name (A–Z)'], ['id', 'Student ID'], ['avg', 'Average (high to low)'], ['att', 'Attendance (high to low)']].map(([v, l]) => `<option value="${v}" ${(App.ui.sSort || 'name') === v ? 'selected' : ''}>${l}</option>`).join('')}
        </select>
        <span class="count-note" id="s-count"></span>
      </div>
      <div class="table-wrap"><table>
        <thead><tr><th>Student</th><th>ID</th><th>Section</th><th>Average</th><th>Attendance</th><th>Grade</th><th></th></tr></thead>
        <tbody id="s-rows"></tbody></table></div>`
      : App.emptyState({ icon: 'users', title: 'No students yet', text: 'Add your first student to start managing marks and attendance.', action: `<a class="btn primary" href="#/students/new">${App.icon('plus')}Add Student</a>` })}
    </section>`;
  if (!students.length) return;

  const rows = $('#s-rows');
  const filtered = () => {
    const q = ($('#s-search').value || '').trim().toLowerCase(); const sec = $('#s-section').value; const sort = $('#s-sort').value;
    App.ui.sSearch = $('#s-search').value; App.ui.sSection = sec; App.ui.sSort = sort;
    const list = students.filter((s) => (!sec || s.section === sec)
      && (!q || s.name.toLowerCase().includes(q) || s.email.toLowerCase().includes(q) || App.studentCode(s.id).toLowerCase().includes(q) || String(s.id) === q));
    const st = (s) => App.stats.get(s.id);
    list.sort((a, b) => sort === 'id' ? a.id - b.id
      : sort === 'avg' ? (st(b).avg ?? -1) - (st(a).avg ?? -1)
      : sort === 'att' ? (st(b).attPct ?? -1) - (st(a).attPct ?? -1)
      : a.name.localeCompare(b.name));
    return list;
  };
  const draw = () => {
    const list = filtered();
    $('#s-count').textContent = `Showing ${list.length} of ${students.length}`;
    if (!list.length) {
      rows.innerHTML = `<tr><td colspan="7">${App.emptyState({ icon: 'search', title: 'No students match', text: 'Try a different search or clear the filters.', action: '<button class="btn outline" data-action="students-reset">Clear filters</button>' })}</td></tr>`;
      return;
    }
    rows.innerHTML = list.map((s) => {
      const st = App.stats.get(s.id);
      return `<tr>
        <td><div class="person">${App.avatar(s.name)}<span><a href="#/students/${s.id}"><b>${esc(s.name)}</b></a><small>${esc(s.email || 'No email')}</small></span></div></td>
        <td class="mono">${App.studentCode(s.id)}</td>
        <td><span class="badge neutral">${esc(s.section)}</span></td>
        <td>${st.avg == null ? '<span class="muted">No marks</span>' : `<div class="cell-bar"><div class="progress mini"><span data-w="${st.avg.toFixed(1)}"></span></div><b class="mono">${st.avg.toFixed(1)}%</b></div>`}</td>
        <td>${st.attPct == null ? '<span class="muted">—</span>' : `<span class="mono">${st.attPct.toFixed(0)}%</span>`}</td>
        <td>${App.gradeBadge(st.grade)}</td>
        <td><div class="row-actions">
          <a class="icon-btn" href="#/students/${s.id}" title="View ${esc(s.name)}" aria-label="View ${esc(s.name)}">${App.icon('eye')}</a>
          <a class="icon-btn" href="#/students/${s.id}/edit" title="Edit ${esc(s.name)}" aria-label="Edit ${esc(s.name)}">${App.icon('pencil')}</a>
          <button class="icon-btn danger" data-action="student-delete" data-id="${s.id}" title="Delete ${esc(s.name)}" aria-label="Delete ${esc(s.name)}">${App.icon('trash')}</button>
        </div></td></tr>`;
    }).join('');
    App.play(rows);
  };
  ['input', 'change'].forEach((evt) => { $('#s-search').addEventListener(evt, draw); $('#s-section').addEventListener(evt, draw); $('#s-sort').addEventListener(evt, draw); });
  App.ui.studentsRedraw = draw;
  draw();
});

App.actions['students-reset'] = () => {
  $('#s-search').value = ''; $('#s-section').value = ''; $('#s-sort').value = 'name';
  App.ui.studentsRedraw();
};
App.actions['students-csv'] = () => {
  const list = App.state.students.slice().sort((a, b) => a.id - b.id);
  App.csv(`students-${App.stamp()}.csv`, ['Student ID', 'Name', 'Email', 'Section'], list.map((s) => [App.studentCode(s.id), s.name, s.email, s.section]));
};
App.actions['student-delete'] = async (btn) => {
  const s = App.studentById(btn.dataset.id); if (!s) return;
  const marks = App.state.results.filter((r) => r.studentId === s.id).length;
  const att = App.state.attendance.filter((a) => a.studentId === s.id).length;
  const ok = await App.confirm({
    title: `Delete ${s.name}?`,
    message: `This permanently removes the student${marks || att ? `, ${marks} mark${marks === 1 ? '' : 's'} and ${att} attendance record${att === 1 ? '' : 's'}` : ''}. This cannot be undone.`,
    confirmText: 'Delete student'
  });
  if (!ok) return;
  try {
    await App.send('DELETE', '/students/' + s.id);
    App.toast(`${s.name} was deleted`);
    await App.refresh();
    if (App.current.params.id) App.go('students'); else App.render();
  } catch (error) { App.toast(error.message, 'error'); }
};

/* ----- add / edit form ----- */
function studentForm(view, student) {
  const editing = !!student;
  view.innerHTML = `
    <a class="back" href="${editing ? '#/students/' + student.id : '#/students'}">${App.icon('back')}${editing ? 'Back to profile' : 'Back to students'}</a>
    <div class="page-head reveal"><div><h2>${editing ? 'Edit student' : 'Add a student'}</h2><p>${editing ? 'Update the details for ' + esc(student.name) : 'Enter the student’s details below'}</p></div></div>
    <section class="card form-card reveal">
      <form id="student-form" novalidate>
        <div class="form-grid">
          <div class="field full"><label for="f-name">Full name</label><input id="f-name" name="name" maxlength="150" autocomplete="off" value="${esc(student ? student.name : '')}" placeholder="e.g. Aanya Sharma"></div>
          <div class="field"><label for="f-email">Email <span class="opt">(optional)</span></label><input id="f-email" name="email" type="email" maxlength="254" autocomplete="off" value="${esc(student ? student.email : '')}" placeholder="name@school.edu"></div>
          <div class="field"><label for="f-section">Section</label><input id="f-section" name="section" maxlength="80" list="section-list" autocomplete="off" value="${esc(student ? student.section : '')}" placeholder="e.g. 10-A"><datalist id="section-list">${App.sections().map((s) => `<option value="${esc(s)}">`).join('')}</datalist></div>
        </div>
        <div class="form-actions">
          <button class="btn primary" type="submit">${App.icon('check')}${editing ? 'Save changes' : 'Add student'}</button>
          ${editing ? '' : '<button class="btn outline" type="submit" data-again="1">Save &amp; add another</button>'}
          <a class="btn outline" href="${editing ? '#/students/' + student.id : '#/students'}">Cancel</a>
        </div>
      </form>
    </section>`;
  const form = $('#student-form');
  const rules = {
    name: (v) => (v.length < 2 ? 'Enter the student’s full name (at least 2 characters)' : v.length > 150 ? 'Name must be 150 characters or fewer' : ''),
    email: (v) => (v && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v) ? 'Enter a valid email address, e.g. name@school.edu' : ''),
    section: (v) => (!v ? 'Enter the section or class' : '')
  };
  App.liveValidate(form, rules);
  let again = false;
  $$('button[type="submit"]', form).forEach((b) => b.addEventListener('click', () => { again = !!b.dataset.again; }));
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    App.formError(form, '');
    if (!App.validate(form, rules)) return;
    const values = { name: App.field(form, 'name').value.trim(), email: App.field(form, 'email').value.trim(), section: App.field(form, 'section').value.trim() };
    const submit = $('button[type="submit"]', form); const done = App.busy(again ? $('[data-again]', form) : submit, 'Saving…');
    try {
      if (editing) {
        await App.send('PUT', '/students/' + student.id, values);
        await App.refresh(); App.toast('Student details updated'); App.go('students/' + student.id);
      } else {
        const created = await App.send('POST', '/students', values);
        await App.refresh(); App.toast(`${created.name} was added`);
        if (again) { App.render(); $('#f-name').focus(); } else App.go('students/' + created.id);
      }
    } catch (error) { App.formError(form, error.message); }
    finally { done(); again = false; }
  });
}
App.route('students/new', 'students', 'Add Student', (view) => studentForm(view, null));
App.route('students/:id/edit', 'students', 'Edit Student', (view, { id }) => {
  const s = App.studentById(id);
  if (!s) return notFoundStudent(view);
  studentForm(view, s);
});

function notFoundStudent(view) {
  view.innerHTML = `<div class="card">${App.emptyState({ icon: 'users', title: 'Student not found', text: 'This student may have been deleted.', action: '<a class="btn primary" href="#/students">Back to students</a>' })}</div>`;
}

/* ----- detail profile ----- */
App.route('students/:id', 'students', 'Student Profile', (view, { id }) => {
  const s = App.studentById(id);
  if (!s) return notFoundStudent(view);
  App.setTitle(s.name, 'Student profile');
  const st = App.stats.get(s.id);
  const marks = App.marksFor(s.id);
  const subjects = App.subjectAverages(s.id);
  const classSubj = new Map((App.state.analytics.subjects || []).map((x) => [x.subject, x.average]));
  const att = App.state.attendance.filter((a) => a.studentId === s.id).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 8);

  view.innerHTML = `
    <a class="back no-print" href="#/students">${App.icon('back')}Back to students</a>
    <section class="card reveal"><div class="profile-hero">
      ${App.avatar(s.name, 'xl')}
      <div style="flex:1;min-width:220px"><h2>${esc(s.name)}</h2>
        <div class="meta-row"><span class="badge gold">${App.studentCode(s.id)}</span><span class="badge neutral">Section ${esc(s.section)}</span>
          ${s.email ? `<a class="badge ok" href="mailto:${esc(s.email)}" style="text-decoration:none">${App.icon('mail')}${esc(s.email)}</a>` : '<span class="muted">No email on file</span>'}</div></div>
      <div class="actions no-print">
        <button class="btn outline" data-action="print">${App.icon('printer')}Print</button>
        <a class="btn outline" href="#/students/${s.id}/edit">${App.icon('pencil')}Edit</a>
        <button class="btn danger" data-action="student-delete" data-id="${s.id}">${App.icon('trash')}Delete</button>
      </div></div></section>
    <div class="grid cols-4" style="margin-top:20px">
      ${App.metric({ label: 'Overall average', icon: 'trend', value: st.avg, decimals: 1, suffix: '%', bar: st.avg, sub: st.avg == null ? 'No marks yet' : `From ${st.resultCount} assessment${st.resultCount === 1 ? '' : 's'}` })}
      ${App.metric({ label: 'Class rank', icon: 'award', value: st.rank, sub: st.rank ? `of ${App.overall.graded} graded students` : 'Not ranked yet' })}
      <div class="card metric reveal"><div class="metric-top"><span class="metric-icon">${App.icon('target')}</span><span class="metric-label">Grade</span></div><div class="metric-value">${esc(st.grade || '—')}</div><div class="metric-sub">${st.grade ? 'Based on overall average' : 'Awaiting marks'}</div></div>
      ${App.metric({ label: 'Attendance', icon: 'calendar', value: st.attPct, decimals: 1, suffix: '%', bar: st.attPct, gold: true, sub: st.att.total ? `${st.att.attended} of ${st.att.total} sessions attended` : 'No attendance marked' })}
    </div>
    <div class="grid cols-2">
      <section class="card reveal"><div class="card-head"><div><h2>Subject performance</h2><p>Student average vs class average (gold marker)</p></div></div>
        ${subjects.length ? Charts.hbar(subjects.map((x) => ({ label: x.subject, value: x.avg, marker: classSubj.get(x.subject), tip: `${x.subject}: ${x.avg.toFixed(1)}% (class ${classSubj.has(x.subject) ? classSubj.get(x.subject).toFixed(1) + '%' : '—'})` }))) : App.emptyState({ icon: 'chart', title: 'No marks yet', text: 'Subject results will appear after marks are entered.', action: `<a class="btn primary" href="#/marks">Enter marks</a>` })}</section>
      <section class="card reveal"><div class="card-head"><div><h2>Attendance</h2><p>All recorded sessions</p></div></div>
        ${st.att.total ? Charts.donut([{ label: 'Present', value: st.att.Present, color: 'var(--c1)' }, { label: 'Late', value: st.att.Late, color: 'var(--c3)' }, { label: 'Absent', value: st.att.Absent, color: 'var(--bad)' }], { center: st.attPct.toFixed(0) + '%', caption: 'attended' }) : App.emptyState({ icon: 'calendar', title: 'No attendance yet', text: 'Attendance records will be summarised here.', action: '<a class="btn primary" href="#/attendance">Mark attendance</a>' })}</section>
    </div>
    <section class="card reveal" style="margin-bottom:20px"><div class="card-head"><div><h2>Assessment results</h2><p>${marks.length} recorded</p></div></div>
      ${marks.length ? `<div class="table-wrap"><table><thead><tr><th>Assessment</th><th>Subject</th><th class="num">Marks</th><th>Percentage</th><th>Grade</th></tr></thead><tbody>
        ${marks.map((m) => `<tr><td><b>${esc(m.assessment.title)}</b></td><td><span class="badge neutral">${esc(m.assessment.subject)}</span></td><td class="num">${App.num(m.marks, 2)} / ${App.num(m.assessment.maxMarks, 2)}</td>
          <td><div class="cell-bar"><div class="progress mini"><span data-w="${m.pct.toFixed(1)}"></span></div><b class="mono">${m.pct.toFixed(1)}%</b></div></td><td>${App.gradeBadge(App.gradeOf(m.pct))}</td></tr>`).join('')}</tbody></table></div>`
        : App.emptyState({ icon: 'clipboard', title: 'No results recorded', text: 'Marks entered for this student will be listed here.' })}</section>
    <section class="card reveal"><div class="card-head"><div><h2>Recent attendance</h2><p>Latest ${att.length} record${att.length === 1 ? '' : 's'}</p></div></div>
      ${att.length ? `<div class="table-wrap"><table><thead><tr><th>Date</th><th>Subject</th><th>Status</th></tr></thead><tbody>${att.map((a) => `<tr><td>${App.date(a.date)}</td><td>${esc(a.subject)}</td><td>${App.statusBadge(a.status)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted" style="margin:0">No attendance records.</p>'}</section>`;
});
