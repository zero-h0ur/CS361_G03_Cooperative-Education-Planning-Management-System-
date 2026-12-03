/** @jest-environment jsdom */

const fs = require('node:fs');
const path = require('node:path');

const { AUTH_ERROR_CODES } = require('../tmp/frontend-test-modules/auth/auth-errors.cjs');
const {
  createShellApp,
  renderStartupFailure
} = require('../tmp/frontend-test-modules/shell-app.cjs');

function setup({ hash = '', session = { role: 'STUDENT' }, error, studentProfileClient = null } = {}) {
  document.body.innerHTML = '<div id="authenticatedApp" aria-live="polite"></div>';
  window.sessionStorage.clear();

  const location = { hash };
  const eventTarget = new EventTarget();
  const loadSession = error
    ? jest.fn().mockRejectedValue(error)
    : jest.fn().mockResolvedValue(session);
  const startLogin = jest.fn().mockResolvedValue(undefined);
  const restartLogin = jest.fn().mockResolvedValue(undefined);
  const logout = jest.fn().mockResolvedValue(undefined);
  const root = document.getElementById('authenticatedApp');
  const app = createShellApp({
    root,
    loadSession,
    startLogin,
    restartLogin,
    logout,
    location,
    eventTarget,
    storage: window.sessionStorage,
    studentProfileClient
  });

  return { app, root, location, eventTarget, loadSession, startLogin, restartLogin, logout };
}

describe('Student CSS route transitions', () => {
  let context;
  let originalTransition;
  let originalMatchMedia;
  let transitions;
  beforeEach(() => {
    originalTransition = document.startViewTransition;
    originalMatchMedia = window.matchMedia;
    transitions = [];
    window.matchMedia = jest.fn(() => ({ matches: false }));
    document.startViewTransition = jest.fn((update) => {
      let finish;
      const transition = {
        update,
        finish: () => finish(),
        skipTransition: jest.fn(() => finish()),
        ready: Promise.resolve(),
        updateCallbackDone: Promise.resolve(),
        finished: new Promise((resolve) => { finish = resolve; })
      };
      transitions.push(transition);
      return transition;
    });
  });
  afterEach(() => {
    context?.app.destroy(); context = null;
    if (originalTransition === undefined) delete document.startViewTransition;
    else document.startViewTransition = originalTransition;
    if (originalMatchMedia === undefined) delete window.matchMedia;
    else window.matchMedia = originalMatchMedia;
  });
  function navigate(hash) {
    context.location.hash = hash;
    context.eventTarget.dispatchEvent(new Event('hashchange'));
  }

  it('crossfades only a Student route change while retaining main, Sidebar, topbar and skip-link focus', async () => {
    context = setup({ hash: '#/student/profile' }); await context.app.start();
    expect(document.startViewTransition).not.toHaveBeenCalled();
    const main = context.root.querySelector('main');
    const sidebar = context.root.querySelector('.shell-sidebar');
    const topbar = context.root.querySelector('.shell-topbar');
    navigate('#/student/plan');
    expect(document.startViewTransition).toHaveBeenCalledTimes(1);
    expect(context.root.querySelector('h1').textContent).toBe('ข้อมูลนักศึกษา');
    transitions[0].update();
    expect(context.root.querySelector('h1').textContent).toBe('แผนสหกิจของฉัน');
    expect(context.root.querySelector('main')).toBe(main);
    expect(context.root.querySelector('.shell-sidebar')).toBe(sidebar);
    expect(context.root.querySelector('.shell-topbar')).toBe(topbar);
    expect(context.root.querySelector('.shell-nav [href="#/student/plan"]')).toBeNull();
    expect(context.root.querySelector('[aria-current="page"]')).toBeNull();
    topbar.querySelector('button').focus();
    context.root.querySelector('.shell-skip-link').click();
    expect(document.activeElement).toBe(main);
    transitions[0].finish(); await Promise.resolve();
    expect(document.documentElement.classList.contains('student-route-transition')).toBe(false);
  });

  it.each(['expired', 'logout', 'cross-tab', 'forbidden', 'pagehide', 'destroy'])('cancels a queued transition on %s without letting its callback resurrect a route', async (action) => {
    context = setup({ hash: '#/student/profile' }); await context.app.start();
    navigate('#/student/plan');
    if (action === 'expired') context.app.expireSession();
    if (action === 'logout') context.root.querySelector('.shell-topbar button').click();
    if (action === 'cross-tab') context.eventTarget.dispatchEvent(new StorageEvent('storage', { key: 'co-ed:auth-logout', newValue: 'nonce' }));
    if (action === 'forbidden') navigate('#/staff/students');
    if (action === 'pagehide') context.eventTarget.dispatchEvent(new Event('pagehide'));
    if (action === 'destroy') context.app.destroy();
    const guardedHtml = context.root.innerHTML;
    transitions[0].update(); await Promise.resolve();
    expect(transitions[0].skipTransition).toHaveBeenCalledTimes(1);
    expect(context.root.innerHTML).toBe(guardedHtml);
    expect(document.documentElement.classList.contains('student-route-transition')).toBe(false);
    if (action !== 'destroy') expect(context.root.querySelector('.protected-shell')).toBeNull();
  });

  it('cancels a running snapshot immediately on Session expiry after its DOM update', async () => {
    context = setup({ hash: '#/student/profile' }); await context.app.start();
    navigate('#/student/plan'); transitions[0].update();
    context.app.expireSession();
    expect(transitions[0].skipTransition).toHaveBeenCalledTimes(1);
    expect(context.root.querySelector('.protected-shell')).toBeNull();
    expect(context.root.textContent).toContain('Session หมดอายุ');
    transitions[0].update();
    expect(context.root.querySelector('.protected-shell')).toBeNull();
  });

  it('keeps only the latest rapid navigation and does not let older cleanup clear newer transition styles', async () => {
    context = setup({ hash: '#/student/profile' }); await context.app.start();
    navigate('#/student/plan'); navigate('#/student/profile');
    transitions[0].update(); await Promise.resolve();
    expect(document.documentElement.classList.contains('student-route-transition')).toBe(true);
    transitions[1].update();
    expect(context.root.querySelector('h1').textContent).toBe('ข้อมูลนักศึกษา');
    transitions[1].finish(); await Promise.resolve();
    expect(document.documentElement.classList.contains('student-route-transition')).toBe(false);
  });

  it.each(['reduced', 'unsupported', 'throws'])('falls back to immediate guarded DOM updates when native motion is %s', async (mode) => {
    context = setup({ hash: '#/student/profile' }); await context.app.start();
    const sidebar = context.root.querySelector('.shell-sidebar');
    if (mode === 'reduced') window.matchMedia.mockReturnValue({ matches: true });
    if (mode === 'unsupported') delete document.startViewTransition;
    if (mode === 'throws') document.startViewTransition.mockImplementation(() => { throw new Error('Unavailable'); });
    navigate('#/student/plan');
    expect(context.root.querySelector('h1').textContent).toBe('แผนสหกิจของฉัน');
    expect(context.root.querySelector('.shell-sidebar')).toBe(sidebar);
    expect(document.documentElement.classList.contains('student-route-transition')).toBe(false);
  });

  it('does not start this effect for Staff or denied routes', async () => {
    context = setup({ hash: '#/staff/students', session: { role: 'STAFF' } }); await context.app.start();
    navigate('#/staff/plans'); navigate('#/student/profile');
    expect(document.startViewTransition).not.toHaveBeenCalled();
    expect(context.root.querySelector('.protected-shell')).toBeNull();
  });

  it('defines content-only CSS snapshots, non-blocking overlays and reduced-motion fallback', () => {
    const css = fs.readFileSync(path.resolve(__dirname, '..', 'src/frontend/authenticated-shell.css'), 'utf8');
    const style = document.createElement('style'); style.textContent = css; document.head.append(style);
    try {
      const rules = [...style.sheet.cssRules];
      const named = rules.find((rule) => rule.selectorText === '.protected-shell--student .shell-content');
      expect(named.style.getPropertyValue('view-transition-name')).toBe('student-route-content');
      const overlay = rules.find((rule) => rule.selectorText === 'html.student-route-transition::view-transition');
      expect(overlay.style.getPropertyValue('pointer-events')).toBe('none');
      const entry = rules.find((rule) => rule.selectorText === 'html.student-route-transition::view-transition-new(student-route-content)');
      expect(entry.style.getPropertyValue('animation')).toContain('student-route-in 720ms');
      const reduced = rules.filter((rule) => rule.conditionText === '(prefers-reduced-motion: reduce)')
        .flatMap((rule) => [...rule.cssRules]);
      expect(reduced.find((rule) => rule.selectorText?.includes(entry.selectorText)).style.getPropertyValue('animation')).toBe('none');
    } finally { style.remove(); }
  });
});

describe('authenticated V3 shell and route guards', () => {
  it.each(['STUDENT', 'STAFF', 'ADVISOR'])('shares the faded campus theme and framed public logo for %s', async (role) => {
    const context = setup({ session: { role } }); await context.app.start();
    expect(context.root.querySelector(role === 'STUDENT' ? '.student-portal' : '.protected-shell--campus')).not.toBeNull();
    const backdrop = context.root.querySelector('.student-campus-backdrop');
    expect(backdrop.getAttribute('width')).toBe('2172');
    expect(backdrop.getAttribute('height')).toBe('724');
    expect(backdrop.getAttribute('aria-hidden')).toBe('true');
    const css = fs.readFileSync(path.resolve(__dirname, '..', 'src/frontend/authenticated-shell.css'), 'utf8');
    expect(css).toMatch(/object-fit:\s*contain/);
    expect(css).toMatch(/mask-composite:\s*intersect/);
    const heading = css.match(/\.protected-shell--campus \.shell-content__heading \{([^}]+)\}/)[1];
    expect(heading).toMatch(/min-height:\s*96px/);
    expect(heading).not.toMatch(/(?:height|max-height):\s*(?:340px|clamp)/);
    const artwork = css.match(/\.student-campus-backdrop \{([^}]+)\}/)[1];
    expect(artwork).toMatch(/width:\s*min\(58%, 480px\)/);
    expect(css).toMatch(/\.shell-brand:hover \.shell-brand__mark/);
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)/);
    context.app.destroy();
  });

  it('gives Advisor the campus presentation without Student/Staff routes or identity', async () => {
    const context = setup({ session: { role: 'ADVISOR' } }); await context.app.start();
    expect(context.root.querySelector('.protected-shell--advisor.protected-shell--campus')).not.toBeNull();
    expect(context.root.querySelector('.protected-shell--student, .protected-shell--staff')).toBeNull();
    expect(context.root.querySelector('.shell-role__value').textContent).toBe('อาจารย์ที่ปรึกษา');
    expect(context.root.querySelector('.shell-nav__link .workspace-icon')).not.toBeNull();
    expect([...context.root.querySelectorAll('.shell-nav__link')].map((link) => link.getAttribute('href')))
      .toEqual(['#/advisor/students']);
    context.app.destroy();
  });

  it('clears private DOM on pagehide and verifies session again after BFCache restoration', async () => {
    const context = setup({ session: { role: 'STAFF' } }); await context.app.start();
    context.eventTarget.dispatchEvent(new Event('pagehide'));
    expect(context.root.querySelector('.protected-shell')).toBeNull();
    context.loadSession.mockRejectedValue({ code: AUTH_ERROR_CODES.NOT_SIGNED_IN });
    const show = new Event('pageshow'); Object.defineProperty(show, 'persisted', { value: true });
    context.eventTarget.dispatchEvent(show); await new Promise((resolve) => setTimeout(resolve, 0));
    expect(context.root.textContent).toContain('เข้าสู่ระบบสหกิจศึกษา');
    expect(context.loadSession).toHaveBeenCalledTimes(2); context.app.destroy();
  });

  it('cross-tab logout immediately removes Staff routes without redirecting or selecting a Student route', async () => {
    const context = setup({ session: { role: 'STAFF' } }); await context.app.start();
    context.eventTarget.dispatchEvent(new StorageEvent('storage', { key: 'co-ed:auth-logout', newValue: 'nonce' }));
    expect(context.root.querySelector('.protected-shell')).toBeNull();
    expect(context.root.textContent).toContain('เข้าสู่ระบบสหกิจศึกษา');
    expect(context.root.querySelector('a[href*="student/profile"]')).toBeNull();
    expect(context.startLogin).not.toHaveBeenCalled(); context.app.destroy();
  });

  it('does not resurrect a protected shell when an aborted Session request ignores cancellation', async () => {
    const context = setup({ session: { role: 'STAFF' } });
    let finish; context.loadSession.mockReturnValue(new Promise((resolve) => { finish = resolve; }));
    const pending = context.app.start();
    context.eventTarget.dispatchEvent(new StorageEvent('storage', { key: 'co-ed:auth-logout', newValue: 'nonce' }));
    finish({ role: 'STAFF' }); await pending;
    expect(context.root.querySelector('.protected-shell')).toBeNull();
    expect(context.root.textContent).toContain('เข้าสู่ระบบสหกิจศึกษา'); context.app.destroy();
  });

  it('matches the public TU palette without importing its page-specific stylesheet', () => {
    const publicCss = fs.readFileSync(path.resolve(__dirname, '..', 'style.css'), 'utf8');
    const shellCss = fs.readFileSync(path.resolve(__dirname, '..', 'src/frontend/authenticated-shell.css'), 'utf8');
    const valueOf = (css, variable) => {
      const match = css.match(new RegExp(`--${variable}:\\s*([^;]+);`));
      expect(match).not.toBeNull();
      return match[1].trim().toLowerCase();
    };

    for (const [shell, publicToken] of [
      ['shell-primary', 'tu-red'], ['shell-primary-dark', 'tu-red-hover'],
      ['shell-gold', 'tu-gold'], ['shell-canvas', 'bg-page'],
      ['shell-line', 'border-color'], ['shell-ink', 'ink']
    ]) {
      expect(valueOf(shellCss, shell)).toBe(valueOf(publicCss, publicToken));
    }
    expect(shellCss).not.toMatch(/#(?:4b48e5|3834bf|3730a3|d9ddff|eef0ff|29266f)\b/i);
    expect(shellCss).not.toMatch(/rgba\(\s*75\s*,\s*72\s*,\s*229\b/i);
    const html = fs.readFileSync(path.resolve(__dirname, '..', 'app.html'), 'utf8');
    const page = new DOMParser().parseFromString(html, 'text/html');
    expect(page.querySelector('link[href="style.css"]')).toBeNull();
    expect(page.querySelector('link[href="assets/authenticated-shell.css"]')).not.toBeNull();
  });

  it('keeps primary, secondary and focus colors readable against the TU surfaces', () => {
    const css = fs.readFileSync(path.resolve(__dirname, '..', 'src/frontend/authenticated-shell.css'), 'utf8');
    const color = (name) => css.match(new RegExp(`--shell-${name}:\\s*#([0-9a-f]{6});`, 'i'))[1];
    const luminance = (hex) => {
      const channels = hex.match(/../g).map((part) => parseInt(part, 16) / 255)
        .map((part) => part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4);
      return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
    };
    const contrast = (a, b) => {
      const values = [luminance(a), luminance(b)].sort((x, y) => y - x);
      return (values[0] + 0.05) / (values[1] + 0.05);
    };

    for (const [foreground, background] of [
      ['ink', 'canvas'], ['muted', 'canvas'], ['muted', 'subtle'],
      ['primary-dark', 'soft'], ['surface', 'primary']
    ]) {
      expect(contrast(color(foreground), color(background))).toBeGreaterThanOrEqual(4.5);
    }
    expect(contrast(color('focus'), color('surface'))).toBeGreaterThanOrEqual(3);
  });

  it.each(['STUDENT', 'STAFF', 'ADVISOR'])('uses the real TU brand for %s without adding unauthorized navigation', async (role) => {
    const context = setup({ session: { role } });
    await context.app.start();

    const brand = context.root.querySelector('.shell-brand');
    expect(brand.getAttribute('href')).toBe('index.html');
    expect(brand.getAttribute('aria-label')).toBe('CO-ED หน้าแรก');
    expect(brand.querySelector('.shell-brand__name').textContent).toBe('CO-ED');
    expect(brand.querySelector('.shell-brand__subtitle').textContent).toBe(role === 'STUDENT' ? 'สหกิจศึกษา' : 'ระบบข้อมูลสหกิจศึกษา');
    const logo = brand.querySelector('img');
    expect(logo.getAttribute('src')).toBe('resources/images/logomini.png');
    expect(logo.getAttribute('alt')).toBe('');
    expect(fs.existsSync(path.resolve(__dirname, '..', logo.getAttribute('src')))).toBe(true);
    const roleLabel = context.root.querySelector(role === 'STUDENT' ? '.student-account__label' : '.shell-role__value');
    expect(roleLabel.textContent).not.toBe('ไม่ทราบบทบาท');
    context.app.destroy();
  });

  it('moves skip-link focus to the main content without changing the guarded hash route', async () => {
    const context = setup({ hash: '#/student/plan' });
    await context.app.start();
    const skipLink = context.root.querySelector('.shell-skip-link');
    const main = context.root.querySelector('main');
    const originalHash = context.location.hash;
    skipLink.focus();
    expect(document.activeElement).toBe(skipLink);
    skipLink.click();

    expect(document.activeElement).toBe(main);
    expect(main.id).toBe('shell-main-content');
    expect(context.location.hash).toBe(originalHash);
    expect(context.root.querySelector('h1').textContent).toBe('แผนสหกิจของฉัน');
    context.app.destroy();
  });

  it('shows the TU logo on configuration failures while preserving the public recovery link', () => {
    const context = setup();
    renderStartupFailure(context.root);

    expect(context.root.querySelector('.shell-state__mark img').getAttribute('src')).toBe('resources/images/logomini.png');
    expect(context.root.querySelector('[role="alert"]')).not.toBeNull();
    expect(context.root.querySelector('a').getAttribute('href')).toBe('company-directory.html');
    expect(context.startLogin).not.toHaveBeenCalled();
    context.app.destroy();
  });

  it.each([
    'index.html',
    'requirements.html',
    'company-directory.html',
    'faq.html'
  ])('keeps %s public while linking its Login action to the protected shell', (fileName) => {
    const html = fs.readFileSync(path.resolve(__dirname, '..', fileName), 'utf8');
    const page = new DOMParser().parseFromString(html, 'text/html');

    expect(page.querySelector('.auth-buttons .btn-login')?.getAttribute('href')).toBe('app.html');
    expect(page.querySelector('.auth-buttons .btn-signup')).toBeNull();
    expect(page.querySelector('script[src="assets/authenticated-shell.js"]')).toBeNull();
  });

  it('keeps the Company Directory anonymous scripts separate from the protected bundle', () => {
    const html = fs.readFileSync(path.resolve(__dirname, '..', 'company-directory.html'), 'utf8');
    const page = new DOMParser().parseFromString(html, 'text/html');

    expect(page.querySelector('script[src="company-directory.js"]')).not.toBeNull();
    expect(page.querySelector('script[src="company-directory-helpers.js"]')).not.toBeNull();
  });

  it('renders an accessible loading state before session bootstrap completes', () => {
    let resolveSession;
    const pendingSession = new Promise((resolve) => {
      resolveSession = resolve;
    });
    const context = setup();
    context.loadSession.mockReturnValue(pendingSession);

    const startPromise = context.app.start();

    expect(context.root.getAttribute('aria-busy')).toBe('true');
    expect(context.root.querySelector('[role="status"]')).not.toBeNull();
    expect(context.root.textContent).toContain('กำลังตรวจสอบ Session');

    resolveSession({ role: 'STUDENT' });
    return startPromise;
  });

  it.each([
    ['STUDENT', '#/student/profile', ['ข้อมูลของฉัน', 'ใบสมัครสหกิจ', 'สถานประกอบการ'], 'ข้อมูลนักศึกษา'],
    ['COORDINATOR', '#/coordinator/applications', ['ตรวจใบสมัคร','ติดตามการพิจารณา','กำหนดการและช่วงเวลายืนยันสิทธิ์'], 'รับแผนสหกิจศึกษา'],
    ['COMMITTEE', '#/committee/applications', ['การคัดเลือก'], 'การคัดเลือกนักศึกษา'],
    ['STAFF', '#/staff/review', ['จัดการนักศึกษา', 'ค้นหาแผนสหกิจ', 'คิวตรวจแผน', 'เอกสารและอาจารย์ที่ปรึกษา'], 'คิวตรวจแผนสหกิจ'],
    ['ADVISOR', '#/advisor/students', ['นักศึกษาที่ดูแล'], 'นักศึกษาที่ได้รับมอบหมาย']
  ])('renders only %s navigation from the trusted session role', async (role, expectedHash, navLabels, title) => {
    const context = setup({ session: { role } });

    await context.app.start();

    expect(context.location.hash).toBe(expectedHash);
    expect([...context.root.querySelectorAll('.shell-nav__link')].map((link) => link.textContent)).toEqual(navLabels);
    expect(context.root.querySelector('h1').textContent).toBe(title);
    if (['STUDENT','COMMITTEE','COORDINATOR'].includes(role)) expect(context.root.querySelector('.shell-security-note')).toBeNull();
    else expect(context.root.textContent).toContain('Backend ยังต้องตรวจสิทธิ์ทุก Request');
  });

  it('denies a known route owned by another role', async () => {
    const context = setup({ hash: '#/staff/review', session: { role: 'STUDENT' } });

    await context.app.start();

    expect(context.root.textContent).toContain('ไม่มีสิทธิ์เข้าถึง');
    expect(context.root.textContent).not.toContain('คิวตรวจแผนสหกิจ');
  });

  it('denies an unknown route instead of falling back silently', async () => {
    const context = setup({ hash: '#/admin/all-users', session: { role: 'STUDENT' } });

    await context.app.start();

    expect(context.root.textContent).toContain('ไม่พบ Route นี้ในรายการที่ระบบอนุญาต');
  });

  it.each([
    ['', '#/student/profile'],
    ['#', '#/student/profile'],
    ['#/', '#/student/profile']
  ])('redirects root or empty hash %j directly to the default role route without denying access', async (hash, expectedHash) => {
    const context = setup({ hash, session: { role: 'STUDENT' } });

    await context.app.start();

    expect(context.location.hash).toBe(expectedHash);
    expect(context.root.textContent).not.toContain('ไม่มีสิทธิ์เข้าถึง');
    expect(context.root.textContent).not.toContain('ไม่พบ Route นี้ในรายการที่ระบบอนุญาต');
    expect(context.root.querySelector('h1').textContent).toBe('ข้อมูลนักศึกษา');
  });

  it('updates the Student view only after an allowlisted hash change', async () => {
    const context = setup({ hash: '#/student/profile' });
    await context.app.start();

    context.location.hash = '#/student/plan';
    context.eventTarget.dispatchEvent(new Event('hashchange'));

    expect(context.root.querySelector('h1').textContent).toBe('แผนสหกิจของฉัน');
    expect(context.root.querySelector('.shell-nav [href="#/student/plan"]')).toBeNull();
    expect(context.root.querySelector('[aria-current="page"]')).toBeNull();
  });

  it('shows an expired state without an automatic redirect and remembers only an allowlisted route', async () => {
    const context = setup({
      hash: '#/student/plan',
      error: { code: AUTH_ERROR_CODES.SESSION_EXPIRED }
    });

    await context.app.start();

    expect(context.restartLogin).not.toHaveBeenCalled();
    expect(context.root.textContent).toContain('Session หมดอายุ');
    expect(window.sessionStorage.getItem('co-ed:return-route')).toBe('#/student/plan');

    context.root.querySelector('button').click();
    await Promise.resolve();
    expect(context.restartLogin).toHaveBeenCalledTimes(1);
  });

  it('does not preserve an unknown route before login', async () => {
    const context = setup({
      hash: '#/not-allowed',
      error: { code: AUTH_ERROR_CODES.SESSION_EXPIRED }
    });

    await context.app.start();

    expect(window.sessionStorage.getItem('co-ed:return-route')).toBeNull();
  });

  it('asks a first-time visitor to sign in instead of reporting an expired session', async () => {
    const context = setup({
      hash: '#/student/plan',
      error: { code: AUTH_ERROR_CODES.NOT_SIGNED_IN }
    });

    await context.app.start();

    expect(context.root.textContent).toContain('เข้าสู่ระบบสหกิจศึกษา');
    expect(context.root.textContent).not.toContain('Session หมดอายุ');
    expect(context.startLogin).not.toHaveBeenCalled();
    const backLink = context.root.querySelector('.signin-back-link');
    expect(backLink).not.toBeNull();
    expect(backLink.getAttribute('href')).toBe('index.html');
    expect(backLink.textContent).toContain('ย้อนกลับ');
    expect(context.root.querySelector('a[href="company-directory.html"]')).toBeNull();

    const loginButton = [...context.root.querySelectorAll('button')]
      .find((button) => button.dataset.authMode === 'cognito-test');
    expect(loginButton.textContent).toBe('เข้าสู่ระบบสำหรับอาจารย์และเจ้าหน้าที่');
    loginButton.click();
    await Promise.resolve();

    expect(context.startLogin).toHaveBeenCalledTimes(1);
    expect(context.restartLogin).not.toHaveBeenCalled();
    expect(window.sessionStorage.getItem('co-ed:return-route')).toBe('#/student/plan');
  });

  it('renders student ID verification form with password scrubbing, auto-hide toggle, and staff login inside the centered card', async () => {
    jest.useFakeTimers();
    const context = setup({
      hash: '#/student/application',
      error: { code: AUTH_ERROR_CODES.NOT_SIGNED_IN }
    });

    await context.app.start();

    const form = context.root.querySelector('.tuauth-signin-card');
    expect(form).not.toBeNull();
    expect(form.textContent).toContain('สำหรับนักศึกษามหาวิทยาลัยธรรมศาสตร์');
    expect(form.textContent).not.toContain('TUAPI · TUAUTH');
    expect(form.textContent).not.toContain('Cognito');

    const studentInput = form.querySelector('input[name="studentId"]');
    const passwordInput = form.querySelector('input[name="password"]');
    const toggleBtn = form.querySelector('.tuauth-signin-password-toggle');
    const feedback = form.querySelector('.tuauth-signin-feedback');

    // Invalid student ID (< 10 digits)
    studentInput.value = '66096';
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    expect(feedback.hidden).toBe(false);
    expect(feedback.getAttribute('role')).toBe('alert');
    expect(feedback.textContent).toContain('10 หลัก');

    // Valid 10-digit student ID, empty password
    studentInput.value = '6609610022';
    passwordInput.value = '';
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    expect(feedback.getAttribute('role')).toBe('alert');
    expect(feedback.textContent).toContain('รหัสผ่าน');

    // Toggle password visibility and auto-hide after 10 seconds
    expect(passwordInput.type).toBe('password');
    toggleBtn.click();
    expect(passwordInput.type).toBe('text');
    jest.advanceTimersByTime(10000);
    expect(passwordInput.type).toBe('password');

    // Valid submission immediately scrubs password from DOM input and shows user-friendly status
    passwordInput.value = 'tu-secret-pass';
    toggleBtn.click();
    expect(passwordInput.type).toBe('text');
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    expect(passwordInput.value).toBe('');
    expect(passwordInput.type).toBe('password');
    await Promise.resolve();
    expect(feedback.getAttribute('role')).toBe('status');
    expect(feedback.textContent).toContain('ตรวจสอบรหัสนักศึกษา 10 หลักเรียบร้อย');
    expect(context.startLogin).not.toHaveBeenCalled();
    context.app.destroy();
    jest.useRealTimers();
  });

  it('offers logout on access-denied and unavailable states so users can switch accounts', async () => {
    for (const code of [AUTH_ERROR_CODES.ACCESS_DENIED, AUTH_ERROR_CODES.SERVICE_UNAVAILABLE]) {
      const context = setup({ error: { code } });
      await context.app.start();

      const logoutButton = [...context.root.querySelectorAll('button')]
        .find((button) => button.textContent === 'ออกจากระบบ');
      expect(logoutButton).toBeDefined();
      logoutButton.click();
      await Promise.resolve();

      expect(context.logout).toHaveBeenCalledTimes(1);
      context.app.destroy();
    }
  });

  it('shows 403 as access denied without starting login', async () => {
    const context = setup({ error: { code: AUTH_ERROR_CODES.ACCESS_DENIED } });

    await context.app.start();

    expect(context.root.textContent).toContain('ไม่มีสิทธิ์เข้าถึง');
    expect(context.restartLogin).not.toHaveBeenCalled();
  });

  it('renders a recoverable unavailable state for malformed or network failures', async () => {
    const context = setup({ error: { code: AUTH_ERROR_CODES.INVALID_RESPONSE } });

    await context.app.start();

    expect(context.root.textContent).toContain('ตรวจสอบ Session ไม่สำเร็จ');
    expect(context.root.querySelector('button').textContent).toBe('ลองอีกครั้ง');
  });

  it('invokes logout from the protected shell without trusting the UI for authorization', async () => {
    const context = setup();
    await context.app.start();

    const logoutButton = [...context.root.querySelectorAll('button')]
      .find((button) => button.textContent === 'ออกจากระบบ');
    logoutButton.click();
    await Promise.resolve();

    expect(context.logout).toHaveBeenCalledTimes(1);
    expect(context.root.textContent).toContain('กำลังออกจากระบบ');
  });

  it('keeps the public directory available when auth configuration is missing', () => {
    document.body.innerHTML = '<div id="authenticatedApp"></div>';
    const root = document.getElementById('authenticatedApp');

    renderStartupFailure(root);

    const link = root.querySelector('a');
    expect(root.textContent).toContain('การตั้งค่าระบบยืนยันตัวตนยังไม่ครบ');
    expect(link.getAttribute('href')).toBe('company-directory.html');
  });

  it('displays student full_name in the top-right account menu while keeping the student avatar', async () => {
    const context = setup({
      session: { role: 'STUDENT' },
      hash: '#/student/profile',
      studentProfileClient: {
        getOwnProfile: jest.fn().mockResolvedValue({
          full_name: 'นาย ภูริณัฐ วรรธนะธัญญา',
          student_number: '6709650565'
        })
      }
    });
    await context.app.start();
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(context.root.querySelector('.student-account__avatar').textContent).toBe('นศ');
    expect(context.root.querySelector('.student-account__label').textContent).toBe('นาย ภูริณัฐ วรรธนะธัญญา');
    context.app.destroy();
  });
});
