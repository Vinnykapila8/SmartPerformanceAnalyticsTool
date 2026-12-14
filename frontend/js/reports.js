'use strict';
/* Reports: professional layouts, print-ready, and CSV exports built from the same data as the tables. */
App.ui.reportSection = App.ui.reportSection || '';
// Round half-up like MySQL does, so exports agree with the database (plain toFixed can land on 69.17 for 69.175).
const r2 = (v) => (v == null ? '' : Math.round(v * 100 + 1e-6) / 100);

function reportData() {
  const sec = App.ui.reportSection;
  const students = App.state.students.filter((s) => !sec || s.section === sec);
  const ids = new Set(students.map((s) => s.id));
  const marks = App.state.results.filter((r) => ids.has(r.studentId)).map((r) => {
    const a = App.assessmentById(r.assessmentId); const s = App.studentById(r.studentId);
    return a && s ? { s, a, marks: r.marks, pct: r.marks * 100 / a.maxMarks } : null;
  }).filter(Boolean);
  const attendance = App.state.attendance.filter((r) => ids.has(r.studentId));
  const ranked = students.filter((s) => App.stats.get(s.id).avg != null)
    .sort((x, y) => App.stats.get(y.id).avg - App.stats.get(x.id).avg || x.name.localeCompare(y.name));
  const rank = new Map();
  ranked.forEach((s, i) => rank.set(s.id, i > 0 && Math.abs(App.stats.get(s.id).avg - App.stats.get(ranked[i - 1].id).avg) < 1e-9 ? rank.get(ranked[i - 1].id) : i + 1));
  const ordered = ranked.concat(students.filter((s) => App.stats.get(s.id).avg == null).sort((a, b) => a.name.localeCompare(b.name)));
  const bySubject = new Map();
  marks.forEach((m) => { const e = bySubject.get(m.a.subject) || { subject: m.a.subject, ass: new Set(), n: 0, sum: 0, hi: -1, lo: 101 }; e.ass.add(m.a.id); e.n++; e.sum += m.pct; e.hi = Math.max(e.hi, m.pct); e.lo = Math.min(e.lo, m.pct); bySubject.set(m.a.subject, e); });
  const subjects = Array.from(bySubject.values()).map((e) => ({ subject: e.subject, assessments: e.ass.size, results: e.n, avg: e.sum / e.n, hi: e.hi, lo: e.lo })).sort((a, b) => b.avg - a.avg);
  const attended = attendance.filter((r) => r.status !== 'Absent').length;
  const grades = { 'A+': 0, A: 0, B: 0, C: 0, D: 0, F: 0 }; ranked.forEach((s) => grades[App.stats.get(s.id).grade]++);
  return {
    sec, students, ordered, rank, marks, attendance, subjects, grades,
    avg: marks.length ? marks.reduce((t, m) => t + m.pct, 0) / marks.length : null,
    attPct: attendance.length ? attended * 100 / attendance.length : null, graded: ranked.length
  };
}

App.route('reports', 'reports', 'Reports', (view) => {
  const { students } = App.state;
  if (!students.length) {
    view.innerHTML = `<div class="page-head reveal"><div><h2>Reports</h2></div></div><div class="card">${App.emptyState({ icon: 'file', title: 'No data to report on', text: 'Add students, then record marks and attendance to generate reports.', action: `<a class="btn primary" href="#/students/new">${App.icon('plus')}Add Student</a>` })}</div>`;
    return;
  }
  if (App.ui.reportSection && !students.some((s) => s.section === App.ui.reportSection)) App.ui.reportSection = '';
  const d = reportData();
  const now = new Date().toLocaleString(undefined, { dateStyle: 'long', timeStyle: 'short' });
  const who = App.state.user ? ` · Prepared by ${App.state.user.displayName}` : '';
  const best = d.subjects[0]; const weak = d.subjects[d.subjects.length - 1];
  const sheetLimit = 40; const sorted = d.marks.slice().sort((a, b) => a.s.name.localeCompare(b.s.name) || a.a.id - b.a.id);

  view.innerHTML = `
    <div class="print-only print-head"><h2>Smart Performance Analytics: Class Report</h2><p>${d.sec ? 'Section ' + esc(d.sec) : 'All sections'} · Generated ${esc(now)}${esc(who)}</p></div>
    <div class="page-head reveal no-print"><div><h2>Reports</h2><p>Print-ready summaries with CSV export</p></div>
      <div class="actions"><select id="rep-section" aria-label="Report section"><option value="">All sections</option>${App.sections().map((s) => `<option ${App.ui.reportSection === s ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select>
        <button class="btn primary" data-action="print">${App.icon('printer')}Print report</button></div></div>

    <section class="card reveal" style="margin-bottom:20px"><div class="card-head"><div><h2>Summary</h2><p>${d.sec ? 'Section ' + esc(d.sec) : 'All sections'}</p></div></div>
      <div class="kpi-strip">
        <div class="kpi"><b>${d.students.length}</b><span>Students</span></div><div class="kpi"><b>${d.marks.length}</b><span>Marks recorded</span></div>
        <div class="kpi"><b>${App.pct(d.avg)}</b><span>Class average</span></div><div class="kpi"><b>${App.pct(d.attPct)}</b><span>Attendance rate</span></div>
        <div class="kpi"><b>${best ? esc(best.subject) : '—'}</b><span>Strongest subject${best ? ' (' + best.avg.toFixed(1) + '%)' : ''}</span></div>
        <div class="kpi"><b>${weak && d.subjects.length > 1 ? esc(weak.subject) : '—'}</b><span>Needs attention${weak && d.subjects.length > 1 ? ' (' + weak.avg.toFixed(1) + '%)' : ''}</span></div></div>
      <div class="legend-inline" style="margin:0">${Object.entries(d.grades).map(([g, n]) => `<span>${App.gradeBadge(g)} ${n} student${n === 1 ? '' : 's'}</span>`).join('')}</div></section>

    <section class="card reveal" style="margin-bottom:20px"><div class="card-head"><div><h2>Student performance ranking</h2><p>${d.graded} graded of ${d.students.length}</p></div><button class="btn outline sm" data-action="rep-csv" data-kind="ranking">${App.icon('download')}Export CSV</button></div>
      <div class="table-wrap"><table><thead><tr><th>Rank</th><th>Student</th><th>Section</th><th>Average</th><th>Grade</th><th class="num">Assessments</th><th class="num">Attendance</th></tr></thead><tbody>
      ${d.ordered.map((s) => { const st = App.stats.get(s.id); return `<tr><td class="mono">${d.rank.has(s.id) ? '#' + d.rank.get(s.id) : '—'}</td><td><b>${esc(s.name)}</b><br><small class="muted">${App.studentCode(s.id)}</small></td><td>${esc(s.section)}</td>
        <td>${st.avg == null ? '<span class="muted">No marks</span>' : `<div class="cell-bar"><div class="progress mini"><span data-w="${st.avg.toFixed(1)}"></span></div><b class="mono">${st.avg.toFixed(1)}%</b></div>`}</td><td>${App.gradeBadge(st.grade)}</td><td class="num">${st.resultCount}</td><td class="num">${st.attPct == null ? '—' : st.attPct.toFixed(0) + '%'}</td></tr>`; }).join('')}</tbody></table></div></section>

    <div class="grid cols-2">
      <section class="card reveal"><div class="card-head"><div><h2>Subject-wise report</h2><p>${d.subjects.length} subject${d.subjects.length === 1 ? '' : 's'}</p></div><button class="btn outline sm" data-action="rep-csv" data-kind="subjects" ${d.subjects.length ? '' : 'disabled'}>${App.icon('download')}Export CSV</button></div>
        ${d.subjects.length ? `<div class="table-wrap"><table><thead><tr><th>Subject</th><th class="num">Results</th><th class="num">Average</th><th class="num">High</th><th class="num">Low</th></tr></thead><tbody>${d.subjects.map((s) => `<tr><td><b>${esc(s.subject)}</b></td><td class="num">${s.results}</td><td class="num"><b>${s.avg.toFixed(1)}%</b></td><td class="num">${s.hi.toFixed(1)}%</td><td class="num">${s.lo.toFixed(1)}%</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">No marks recorded.</p>'}</section>
      <section class="card reveal"><div class="card-head"><div><h2>Attendance report</h2><p>Per student, late counts as attended</p></div><button class="btn outline sm" data-action="rep-csv" data-kind="attendance" ${d.attendance.length ? '' : 'disabled'}>${App.icon('download')}Export CSV</button></div>
        ${d.attendance.length ? `<div class="table-wrap"><table><thead><tr><th>Student</th><th class="num">P</th><th class="num">L</th><th class="num">A</th><th class="num">Rate</th></tr></thead><tbody>${d.students.slice().sort((a, b) => a.name.localeCompare(b.name)).map((s) => { const a = App.stats.get(s.id).att; return `<tr><td>${esc(s.name)}</td><td class="num">${a.Present}</td><td class="num">${a.Late}</td><td class="num">${a.Absent}</td><td class="num"><b>${a.total ? (a.attended * 100 / a.total).toFixed(0) + '%' : '—'}</b></td></tr>`; }).join('')}</tbody></table></div>` : '<p class="muted">No attendance recorded.</p>'}</section>
    </div>

    <section class="card reveal"><div class="card-head"><div><h2>Marks sheet</h2><p>${sorted.length} result${sorted.length === 1 ? '' : 's'}${sorted.length > sheetLimit ? `. Showing the first ${sheetLimit} here; the CSV contains all` : ''}</p></div><button class="btn outline sm" data-action="rep-csv" data-kind="marks" ${sorted.length ? '' : 'disabled'}>${App.icon('download')}Export CSV</button></div>
      ${sorted.length ? `<div class="table-wrap"><table><thead><tr><th>Student</th><th>Assessment</th><th>Subject</th><th class="num">Marks</th><th class="num">%</th><th>Grade</th></tr></thead><tbody>${sorted.slice(0, sheetLimit).map((m) => `<tr><td>${esc(m.s.name)}</td><td>${esc(m.a.title)}</td><td>${esc(m.a.subject)}</td><td class="num">${App.num(m.marks, 2)} / ${App.num(m.a.maxMarks, 2)}</td><td class="num">${m.pct.toFixed(1)}%</td><td>${App.gradeBadge(App.gradeOf(m.pct))}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">No marks recorded.</p>'}</section>`;
  $('#rep-section').addEventListener('change', (e) => { App.ui.reportSection = e.target.value; App.render(); });
});

App.actions['rep-csv'] = (btn) => {
  const d = reportData(); const tag = (d.sec ? '-' + d.sec.replace(/[^\w-]+/g, '_') : '') + '-' + App.stamp();
  const kind = btn.dataset.kind;
  if (kind === 'ranking') {
    App.csv(`ranking${tag}.csv`, ['Rank', 'Student ID', 'Name', 'Section', 'Average %', 'Grade', 'Assessments taken', 'Attendance %'],
      d.ordered.map((s) => { const st = App.stats.get(s.id); return [d.rank.get(s.id) || '', App.studentCode(s.id), s.name, s.section, r2(st.avg), st.grade || '', st.resultCount, r2(st.attPct)]; }));
  } else if (kind === 'subjects') {
    App.csv(`subjects${tag}.csv`, ['Subject', 'Assessments', 'Results', 'Average %', 'Highest %', 'Lowest %'], d.subjects.map((s) => [s.subject, s.assessments, s.results, r2(s.avg), r2(s.hi), r2(s.lo)]));
  } else if (kind === 'attendance') {
    App.csv(`attendance-summary${tag}.csv`, ['Student ID', 'Name', 'Section', 'Present', 'Late', 'Absent', 'Total sessions', 'Attendance %'],
      d.students.slice().sort((a, b) => a.name.localeCompare(b.name)).map((s) => { const a = App.stats.get(s.id).att; return [App.studentCode(s.id), s.name, s.section, a.Present, a.Late, a.Absent, a.total, a.total ? r2(a.attended * 100 / a.total) : '']; }));
  } else if (kind === 'marks') {
    App.csv(`marks-sheet${tag}.csv`, ['Student ID', 'Name', 'Section', 'Assessment', 'Subject', 'Marks', 'Max marks', 'Percentage', 'Grade'],
      d.marks.slice().sort((a, b) => a.s.name.localeCompare(b.s.name) || a.a.id - b.a.id).map((m) => [App.studentCode(m.s.id), m.s.name, m.s.section, m.a.title, m.a.subject, m.marks, m.a.maxMarks, r2(m.pct), App.gradeOf(m.pct)]));
  }
};
