'use strict';
/* Analytics: every chart is built from live database rows and redrawn after any change. */

function comparisonMarkup() {
  const subjects = App.state.analytics.subjects || [];
  const ids = App.ui.compare;
  if (!subjects.length) return '';
  const series = ids.map((id) => {
    const s = App.studentById(id); const avg = new Map(App.subjectAverages(id).map((x) => [x.subject, x.avg]));
    return { name: s.name, values: subjects.map((x) => (avg.has(x.subject) ? avg.get(x.subject) : null)) };
  });
  series.push({ name: 'Class average', values: subjects.map((x) => x.average) });
  return Charts.bars({ categories: subjects.map((x) => x.subject), series, width: 1000, height: 300 });
}

App.route('analytics', 'analytics', 'Analytics', (view) => {
  const o = App.overall; const an = App.state.analytics;
  if (!o.resultCount && !o.attRecords) {
    view.innerHTML = `<div class="page-head reveal"><div><h2>Analytics</h2><p>Performance and attendance insights</p></div></div><div class="card">${App.emptyState({ icon: 'chart', title: 'Nothing to analyse yet', text: 'Charts appear as soon as you record marks or attendance.', action: '<div class="actions" style="justify-content:center"><a class="btn primary" href="#/marks">Enter marks</a><a class="btn outline" href="#/attendance">Mark attendance</a></div>' })}</div>`;
    return;
  }
  const ranked = o.ranked;
  if (!Array.isArray(App.ui.compare)) App.ui.compare = ranked.slice(0, 3).map((e) => e.student.id);
  App.ui.compare = App.ui.compare.filter((id) => App.studentById(id) && App.stats.get(id).avg != null);

  const top10 = ranked.slice(0, 10).map((e) => ({ label: `${e.rank}. ${e.student.name}`, value: e.avg, href: `#/students/${e.student.id}`, tip: `${e.student.name}: ${e.avg.toFixed(1)}% (rank ${e.rank})` }));
  const grades = an.gradeDistribution || [];
  const gradeMax = Math.max(4, ...grades.map((g) => g.count));
  const trend = an.assessmentTrend || []; const subjects = an.subjects || [];
  const attSubj = an.attendanceBySubject || []; const attTrend = an.attendanceTrend || [];
  const att = { Present: 0, Late: 0, Absent: 0 }; App.state.attendance.forEach((r) => att[r.status]++);
  const everyone = App.state.students.slice().sort((a, b) => {
    const sa = App.stats.get(a.id); const sb = App.stats.get(b.id);
    return (sa.rank || 1e9) - (sb.rank || 1e9) || a.name.localeCompare(b.name);
  });
  const none = (icon, title, text) => App.emptyState({ icon, title, text });

  view.innerHTML = `
    <div class="page-head reveal"><div><h2>Analytics</h2><p>Live insights from ${o.resultCount} mark${o.resultCount === 1 ? '' : 's'} and ${o.attRecords} attendance record${o.attRecords === 1 ? '' : 's'}</p></div>
      <div class="actions"><a class="btn outline" href="#/reports">${App.icon('file')}Open reports</a></div></div>
    <div class="grid cols-4">
      ${App.metric({ label: 'Students graded', icon: 'users', value: o.graded, sub: `of ${o.students} enrolled` })}
      ${App.metric({ label: 'Class average', icon: 'trend', value: o.avg, decimals: 1, suffix: '%', bar: o.avg, sub: o.avg == null ? 'No marks yet' : `Grade ${App.gradeOf(o.avg)}` })}
      ${App.metric({ label: 'Attendance rate', icon: 'calendar', value: o.attPct, decimals: 1, suffix: '%', bar: o.attPct, gold: true, sub: `${o.attRecords} records` })}
      ${App.metric({ label: 'Subjects tracked', icon: 'book', value: subjects.length, sub: `${o.assessments} assessment${o.assessments === 1 ? '' : 's'}` })}
    </div>

    <div class="grid cols-2">
      <section class="card reveal"><div class="card-head"><div><h2>Top 10 students</h2><p>Ranked by overall average percentage</p></div></div>${top10.length ? Charts.hbar(top10) : none('award', 'No rankings yet', 'Enter marks to rank students.')}</section>
      <section class="card reveal"><div class="card-head"><div><h2>Grade distribution</h2><p>Number of students in each grade band</p></div></div>${ranked.length ? Charts.bars({ categories: grades.map((g) => g.grade), series: [{ name: 'Students', values: grades.map((g) => g.count) }], max: gradeMax, suffix: '', decimals: 0 }) : none('target', 'No grades yet', 'Grades appear once students have marks.')}</section>
    </div>

    <section class="card reveal" style="margin-bottom:20px"><div class="card-head"><div><h2>Student performance comparison</h2><p>Pick up to 4 students and compare subject averages with the class</p></div></div>
      ${ranked.length ? `<div class="actions" id="compare-chips" style="margin-bottom:14px">${ranked.map((e) => `<button type="button" class="chip ${App.ui.compare.includes(e.student.id) ? 'on' : ''}" data-action="compare-toggle" data-id="${e.student.id}" aria-pressed="${App.ui.compare.includes(e.student.id)}">${esc(e.student.name)}</button>`).join('')}</div>
      <div id="compare-chart">${App.ui.compare.length ? comparisonMarkup() : '<p class="muted">Select at least one student above.</p>'}</div>` : none('users', 'No students to compare', 'Enter marks first.')}</section>

    <div class="grid cols-2">
      <section class="card reveal"><div class="card-head"><div><h2>Subject-wise performance</h2><p>Average percentage per subject</p></div></div>${subjects.length ? Charts.hbar(subjects.map((s) => ({ label: s.subject, value: s.average, tip: `${s.subject}: ${s.average.toFixed(1)}% from ${s.resultCount} result${s.resultCount === 1 ? '' : 's'}` })), { gold: true }) : none('book', 'No subject data', 'Subjects appear after marks are entered.')}</section>
      <section class="card reveal"><div class="card-head"><div><h2>Performance trend</h2><p>Class average, assessment by assessment</p></div></div>${trend.length ? Charts.line(trend.map((t) => ({ label: t.title, sub: t.subject, value: t.average, tip: `${t.title} (${t.subject}): ${t.average.toFixed(1)}% · ${t.resultCount} result${t.resultCount === 1 ? '' : 's'}` }))) : none('trend', 'No trend yet', 'Record marks for assessments to see the trend.')}</section>
    </div>

    <div class="grid cols-2">
      <section class="card reveal"><div class="card-head"><div><h2>Attendance by subject</h2><p>Percentage attended (late counts as attended)</p></div></div>${attSubj.length ? Charts.hbar(attSubj.map((s) => ({ label: s.subject, value: s.percentage, tip: `${s.subject}: ${s.percentage.toFixed(1)}% (${s.attendedCount} of ${s.recordCount})` }))) : none('calendar', 'No attendance yet', 'Mark attendance to see subject rates.')}</section>
      <section class="card reveal"><div class="card-head"><div><h2>Attendance status</h2><p>All recorded sessions</p></div></div>${o.attRecords ? Charts.donut([{ label: 'Present', value: att.Present, color: 'var(--c1)' }, { label: 'Late', value: att.Late, color: 'var(--c3)' }, { label: 'Absent', value: att.Absent, color: 'var(--bad)' }], { center: o.attPct.toFixed(0) + '%', caption: 'attended' }) : none('calendar', 'No attendance yet', 'Mark attendance to see the split.')}</section>
    </div>

    <section class="card reveal" style="margin-bottom:20px"><div class="card-head"><div><h2>Attendance over time</h2><p>Daily attendance rate for the last ${attTrend.length || 0} day${attTrend.length === 1 ? '' : 's'} with records</p></div></div>
      ${attTrend.length ? Charts.line(attTrend.map((d) => ({ label: App.shortDate(d.date), value: d.percentage, tip: `${App.date(d.date)}: ${d.percentage.toFixed(1)}% (${d.attendedCount} of ${d.recordCount})` })), { alt: true, width: 1000, height: 250 }) : none('clock', 'No attendance history', 'Daily rates appear after attendance is marked.')}</section>

    <section class="card reveal"><div class="card-head"><div><h2>Complete ranking</h2><p>Every student, best average first</p></div></div>
      <div class="table-wrap"><table><thead><tr><th>Rank</th><th>Student</th><th>Section</th><th>Average</th><th>Grade</th><th class="num">Results</th><th class="num">Attendance</th></tr></thead><tbody>
      ${everyone.map((s) => { const st = App.stats.get(s.id); return `<tr><td class="mono">${st.rank ? '#' + st.rank : '—'}</td><td><div class="person">${App.avatar(s.name, 'sm')}<a href="#/students/${s.id}"><b>${esc(s.name)}</b></a></div></td><td><span class="badge neutral">${esc(s.section)}</span></td>
        <td>${st.avg == null ? '<span class="muted">No marks</span>' : `<div class="cell-bar"><div class="progress mini"><span data-w="${st.avg.toFixed(1)}"></span></div><b class="mono">${st.avg.toFixed(1)}%</b></div>`}</td><td>${App.gradeBadge(st.grade)}</td><td class="num">${st.resultCount}</td><td class="num">${st.attPct == null ? '—' : st.attPct.toFixed(0) + '%'}</td></tr>`; }).join('')}
      </tbody></table></div></section>`;
});

App.actions['compare-toggle'] = (btn) => {
  const id = Number(btn.dataset.id); const list = App.ui.compare; const at = list.indexOf(id);
  if (at >= 0) list.splice(at, 1);
  else if (list.length >= 4) { App.toast('You can compare up to 4 students at a time', 'error'); return; }
  else list.push(id);
  $$('#compare-chips .chip').forEach((c) => { const on = list.includes(Number(c.dataset.id)); c.classList.toggle('on', on); c.setAttribute('aria-pressed', String(on)); });
  const box = $('#compare-chart');
  box.innerHTML = list.length ? comparisonMarkup() : '<p class="muted">Select at least one student above.</p>';
  App.animate(box);
};
