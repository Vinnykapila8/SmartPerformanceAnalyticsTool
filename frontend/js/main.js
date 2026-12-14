'use strict';
/* Start-up: the dashboard always opens directly. No sign-in is ever required. */
let hashListening = false;

App.boot = async () => {
  const view = $('#view');
  view.innerHTML = '<div class="loading-grid" aria-busy="true" aria-label="Loading"><div class="skeleton" style="height:150px"></div><div class="skeleton"></div><div class="skeleton tall"></div></div>';
  App.syncTheme();
  try {
    await App.refresh();
  } catch (error) {
    view.innerHTML = `<div class="card">${App.emptyState({ icon: 'alert', title: 'Could not load your data', text: error.message + ' Check that MySQL is running and the Java server is started, then try again.', action: '<button class="btn primary" data-action="retry">Try again</button>' })}</div>`;
    App.setTitle('Connection problem');
    return;
  }
  App.loadUser();            // optional; never awaited, never blocks the dashboard
  if (!hashListening) { window.addEventListener('hashchange', App.render); hashListening = true; }
  App.render();
};

/* Keep the connection indicator honest, and refresh data views when the tab is revisited. */
setInterval(() => { if (!document.hidden) App.api('/health').catch(() => {}); }, 30000);
let refreshing = false;
document.addEventListener('visibilitychange', async () => {
  if (document.hidden || refreshing || !App.current) return;
  if (!['dashboard', 'analytics', 'reports'].includes(App.current.route.nav)) return;
  refreshing = true;
  try { await App.refresh(); App.render(); } catch (ignored) { /* indicator already shows offline */ } finally { refreshing = false; }
});

App.syncTheme();
App.renderProfile();
App.boot();
