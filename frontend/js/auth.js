'use strict';
/* OPTIONAL accounts. Nothing here ever blocks the app: guests can use every feature. */
App.accountsAvailable = true;

App.loadUser = async () => {
  try {
    const me = await App.api('/auth/me');
    App.accountsAvailable = me.accountsAvailable !== false;
    App.state.user = me.signedIn ? { username: me.username, displayName: me.displayName } : null;
  } catch (ignored) { App.state.user = null; }
  App.renderProfile();
};

App.renderProfile = () => {
  const user = App.state.user; const menu = $('#profile-menu');
  $('#profile-name').textContent = user ? user.displayName : 'Guest';
  $('#profile-avatar').innerHTML = user ? esc(App.initials(user.displayName)) : App.icon('user');
  const head = user
    ? `<div class="menu-head"><b>${esc(user.displayName)}</b><small>@${esc(user.username)}</small></div>`
    : `<div class="menu-head"><b>Guest</b><small>You are using the app without an account</small></div>`;
  let items;
  if (user) items = `<button data-action="signout" type="button">${App.icon('logout')}Sign out</button>`;
  else if (App.accountsAvailable) items = `<button data-action="open-signin" type="button">${App.icon('login')}Sign in</button><button data-action="open-signup" type="button">${App.icon('userplus')}Create account</button>`;
  else items = '<p class="muted" style="margin:6px 10px;font-size:12.5px">Accounts are unavailable right now. Every feature still works without one.</p>';
  menu.innerHTML = head + items;
};

const closeProfile = () => { $('#profile-menu').hidden = true; $('#profile-btn').setAttribute('aria-expanded', 'false'); };
App.actions['toggle-profile'] = (btn) => {
  const menu = $('#profile-menu'); const open = menu.hidden;
  menu.hidden = !open; btn.setAttribute('aria-expanded', String(open));
};
document.addEventListener('click', (e) => { if (!e.target.closest('.profile')) closeProfile(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeProfile(); });

/* ----- dialog ----- */
const authDialog = () => $('#auth-dialog');
function setAuthMode(mode) {
  const signin = mode === 'signin';
  $('#signin-form').hidden = !signin; $('#signup-form').hidden = signin;
  $('#auth-title').textContent = signin ? 'Sign in' : 'Create your account';
  $('#auth-lead').textContent = signin ? 'An account is optional. Everything in the app works without one.' : 'Accounts are optional and only personalise your profile menu and reports.';
  $('#auth-switch-text').textContent = signin ? 'New here?' : 'Already have an account?';
  $('#auth-switch').textContent = signin ? 'Create an account' : 'Sign in';
  $('#auth-error').hidden = true;
  $$('.field-error', authDialog()).forEach((e) => { e.textContent = ''; });
  authDialog().dataset.mode = mode;
}
function openAuth(mode) {
  closeProfile(); setAuthMode(mode);
  $('#signin-form').reset(); $('#signup-form').reset();
  const dialog = authDialog();
  if (typeof dialog.showModal === 'function') dialog.showModal(); else dialog.setAttribute('open', '');
  (mode === 'signin' ? $('#si-user') : $('#su-name')).focus();
}
const closeAuth = () => { const d = authDialog(); if (typeof d.close === 'function') d.close(); else d.removeAttribute('open'); };
App.actions['open-signin'] = () => openAuth('signin');
App.actions['open-signup'] = () => openAuth('signup');
App.actions['close-auth'] = closeAuth;
App.actions['auth-switch'] = () => setAuthMode(authDialog().dataset.mode === 'signin' ? 'signup' : 'signin');
App.actions['signout'] = async () => {
  closeProfile();
  try { await App.send('POST', '/auth/logout'); } catch (ignored) { /* nothing to undo for a guest */ }
  App.state.user = null; App.renderProfile(); App.render(); App.toast('You have signed out. You can keep using the app as a guest.');
};
authDialog().addEventListener('click', (e) => { if (e.target === authDialog()) closeAuth(); });

async function submitAuth(form, path, values, welcome) {
  const error = $('#auth-error'); error.hidden = true;
  const button = $('button[type="submit"]', form); const original = button.textContent; button.disabled = true; button.textContent = 'Please wait…';
  try {
    await App.send('POST', path, values);
    await App.loadUser(); closeAuth(); App.render();
    App.toast(welcome(App.state.user));
  } catch (err) { error.textContent = err.message; error.hidden = false; }
  finally { button.disabled = false; button.textContent = original; }
}
$('#signin-form').addEventListener('submit', (e) => {
  e.preventDefault(); const f = e.target;
  const fu = App.field(f, 'username'); const fp = App.field(f, 'password');
  const u = fu.value.trim(); const p = fp.value;
  App.setFieldError(fu, u ? '' : 'Enter your username'); App.setFieldError(fp, p ? '' : 'Enter your password');
  if (!u || !p) return;
  submitAuth(f, '/auth/login', { username: u, password: p }, (user) => `Welcome back, ${user ? user.displayName : ''}`);
});
$('#signup-form').addEventListener('submit', (e) => {
  e.preventDefault(); const f = e.target;
  const fu = App.field(f, 'username'); const fp = App.field(f, 'password'); const fc = App.field(f, 'confirm');
  const u = fu.value.trim(); const p = fp.value; const c = fc.value;
  const eu = !/^[A-Za-z0-9_.-]{3,40}$/.test(u) ? 'Use 3–40 letters, numbers, dot, dash or underscore' : '';
  const ep = p.length < 8 ? 'Password must be at least 8 characters' : '';
  const ec = c !== p ? 'Passwords do not match' : '';
  App.setFieldError(fu, eu); App.setFieldError(fp, ep); App.setFieldError(fc, ec);
  if (eu || ep || ec) return;
  submitAuth(f, '/auth/register', { username: u, displayName: App.field(f, 'displayName').value.trim(), password: p }, (user) => `Account created. Welcome, ${user ? user.displayName : ''}`);
});
