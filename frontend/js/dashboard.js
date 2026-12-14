'use strict';
/* Dashboard: every figure comes from the database through the API. */
App.route('dashboard', 'dashboard', 'Dashboard', (view) => {
  const { students, assessments, analytics, activity, user } = App.state;
  const o = App.overall;
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const first = user && user.displayName ? ', ' + user.displayName.split(/\s+/)[0] : '';
  const dateText = new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const sectionCount = App.sections().length;
  const summary = students.length
    ? `${students.length} student${students.length === 1 ? '' : 's'} across ${sectionCount} section${sectionCount === 1 ? '' : 's'}, ${assessments.length} assessment${assessments.length === 1 ? '' : 's'} tracked.`
    : 'Add your students and assessments to start tracking performance.';

  const top = o.ranked.slice(0, 5);
  const trend = analytics.assessmentTrend || [];
  const subjects = analytics.subjects || [];
  const grades = (analytics.gradeDistribution || []).filter((g) => g.count > 0);
  const gradedTotal = (analytics.gradeDistribution || []).reduce((a, g) => a + g.count, 0);

  const performance = !trend.length
    ? App.emptyState({ icon: 'chart', title: 'No performance data yet', text: 'Create an assessment and enter marks to see how the class is doing.', action: '<a class="btn primary" href="#/marks">Enter marks</a>' })
    : `<div id="perf-assess">${Charts.line(trend.map((t) => ({ label: t.title, sub: t.subject, value: t.average, tip: `${t.title} (${t.subject}): class average ${t.average.toFixed(1)}% from ${t.resultCount} result${t.resultCount === 1 ? '' : 's'}` })))}</div>
       <div id="perf-subject" hidden>${Charts.hbar(subjects.map((s) => ({ label: s.subject, value: s.average, tip: `${s.subject}: ${s.average.toFixed(1)}% average from ${s.resultCount} result${s.resultCount === 1 ? '' : 's'}` })))}</div>`;

  const topHtml = !top.length
    ? App.emptyState({ icon: 'award', title: 'No rankings yet', text: 'Students appear here once marks are recorded.' })
    : `<div class="rank-list">${top.map((e) => `<a class="rank-item" href="#/students/${e.student.id}">
        <span class="rank-no">${e.rank}</span>${App.avatar(e.student.name)}
        <span><b>${esc(e.student.name)}</b><small>Section ${esc(e.student.section)}</small></span>
        <span style="text-align:right"><b>${e.avg.toFixed(1)}%</b>${App.gradeBadge(App.gradeOf(e.avg))}</span></a>`).join('')}</div>`;

  const kindIcon = { student: 'userplus', marks: 'pencil', attendance: 'calendar' };
  const activityHtml = !activity.length
    ? App.emptyState({ icon: 'activity', title: 'Nothing here yet', text: 'New students, marks and attendance will be listed as you work.' })
    : `<ul class="timeline">${activity.map((a) => `<li><span class="tl-icon ${esc(a.kind)}">${App.icon(kindIcon[a.kind] || 'activity')}</span>
        <div><b>${esc(a.title)}</b><small>${esc(a.detail)}</small></div><time datetime="${esc(a.at)}">${esc(App.ago(a.at))}</time></li>`).join('')}</ul>`;

  const gradeHtml = !gradedTotal
    ? App.emptyState({ icon: 'target', title: 'No grades yet', text: 'Grades are shown once students have marks.' })
    : Charts.donut(grades.map((g) => ({ label: 'Grade ' + g.grade, value: g.count, color: Charts.gradeColors[g.grade] })), { center: String(gradedTotal), caption: 'students graded' });

  view.innerHTML = `
    <section class="hero reveal">
      <h2>${greeting}${esc(first)}</h2>
      <p>${esc(dateText)}. ${esc(summary)}</p>
      <div class="actions">
        <a class="btn gold" href="#/students/new">${App.icon('plus')}Add Student</a>
        <a class="btn on-dark" href="#/attendance">${App.icon('calendar')}Mark Attendance</a>
      </div>
    </section>

    <div class="grid cols-4">
      ${App.metric({ label: 'Total Students', icon: 'users', value: o.students, sub: `${sectionCount} section${sectionCount === 1 ? '' : 's'}` })}
      ${App.metric({ label: 'Total Assessments', icon: 'clipboard', value: o.assessments, sub: `${o.resultCount} mark${o.resultCount === 1 ? '' : 's'} recorded` })}
      ${App.metric({ label: 'Average Performance', icon: 'trend', value: o.avg, decimals: 1, suffix: '%', bar: o.avg, sub: o.avg == null ? 'No marks recorded yet' : `Class grade ${App.gradeOf(o.avg)}` })}
      ${App.metric({ label: 'Attendance', icon: 'calendar', value: o.attPct, decimals: 1, suffix: '%', bar: o.attPct, gold: true, sub: o.attRecords ? `${o.attRecords} record${o.attRecords === 1 ? '' : 's'} (late counts as present)` : 'No attendance marked yet' })}
    </div>

    <div class="grid split-2-1">
      <section class="card reveal">
        <div class="card-head"><div><h2>Performance Overview</h2><p>Class average across assessments and subjects</p></div>
          ${trend.length ? `<div class="segmented" role="tablist"><button class="on" data-action="perf-tab" data-tab="assess" role="tab" aria-selected="true">By assessment</button><button data-action="perf-tab" data-tab="subject" role="tab" aria-selected="false">By subject</button></div>` : ''}</div>
        ${performance}
      </section>
      <section class="card reveal">
        <div class="card-head"><div><h2>Top Performing Students</h2><p>Highest overall averages</p></div><a class="btn soft sm" href="#/analytics">Full ranking</a></div>
        ${topHtml}
      </section>
    </div>

    <div class="grid cols-3">
      <section class="card reveal"><div class="card-head"><div><h2>Recent Activities</h2><p>Latest changes</p></div></div>${activityHtml}</section>
      <section class="card reveal"><div class="card-head"><div><h2>Grade Distribution</h2><p>Students by overall grade</p></div></div>${gradeHtml}</section>
      <section class="card reveal"><div class="card-head"><div><h2>Quick Actions</h2><p>Jump straight to common tasks</p></div></div>
        <div class="quick">
          <a href="#/students/new">${App.icon('userplus')}Add a student</a>
          <a href="#/assessments/new">${App.icon('clipboard')}New assessment</a>
          <a href="#/marks">${App.icon('pencil')}Enter marks</a>
          <a href="#/attendance">${App.icon('calendar')}Mark attendance</a>
          <a href="#/reports">${App.icon('file')}View reports</a>
        </div></section>
    </div>`;
});

App.actions['perf-tab'] = (btn) => {
  const tab = btn.dataset.tab;
  $$('[data-action="perf-tab"]').forEach((b) => { const on = b === btn; b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on)); });
  const a = $('#perf-assess'); const s = $('#perf-subject');
  a.hidden = tab !== 'assess'; s.hidden = tab !== 'subject';
  App.replay(tab === 'assess' ? a : s);
};
