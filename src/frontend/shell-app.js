import { renderCommitteeWorkspace } from './committee/workspace.js';
import { renderCoordinatorWorkspace } from './coordinator/workspace.js';
import { AUTH_ERROR_CODES } from './auth/auth-errors.js';
import { subscribeToLogout } from './auth/auth-storage.js';
import {
  canRoleAccessRoute,
  getDefaultRoute,
  getRoleLabel,
  getRoute,
  getNavigationRoutesForRole,
  isAllowlistedRoute
} from './routes.js';
import {
  renderAdvisorPlanView,
  renderAdvisorStudentDetailView,
  renderAdvisorStudentListView
} from './advisor/advisor-views.js';
import { renderStaffPlanReviewView, renderStaffReviewQueueView } from './staff/staff-review-views.js';
import { renderStudentDashboardView } from './student/student-dashboard-view.js';
import { renderStudentProfile } from './student/profile-view.js';
import { renderStudentPlanView } from './student/student-plan-view.js';
import { renderStaffStudentManagementView } from './staff/staff-student-management-view.js';
import { createWorkspaceIcon } from './ui/workspace-presentation.js';
import { renderContactPanel, renderStaffWorkflow } from './workflow/workflow-views.js';
import { renderAdminOperations } from './workflow/admin-operations-view.js';
import { renderStudentSelectionStatus } from './selection/selection-view.js';
import { renderApplicationWorkspace } from './student/application-view.js';
import { renderStudentPageHeader } from './student/workspace-components.js';

const RETURN_ROUTE_KEY = 'co-ed:return-route';
const SENSITIVE_QUERY_PARAMS = Object.freeze([
  'code',
  'state',
  'session_state',
  'error',
  'error_description',
  'access_token',
  'id_token',
  'refresh_token',
  'token_type',
  'iss',
  'sub'
]);
const SENSITIVE_HASH_PATTERNS = Object.freeze([
  /(?:^|[&#?])access_token=/i,
  /(?:^|[&#?])id_token=/i,
  /(?:^|[&#?])refresh_token=/i,
  /(?:^|[&#?])code=/i,
  /(?:^|[&#?])error=/i
]);

function element(tagName, className, text) {
  const node = document.createElement(tagName);
  if (className) {
    node.className = className;
  }
  if (typeof text === 'string') {
    node.textContent = text;
  }
  return node;
}

function replaceRoot(root, content, busy = false) {
  root.setAttribute('aria-busy', String(busy));
  root.replaceChildren(content);
}

function createActionButton(label, onClick, secondary = false) {
  const button = element('button', secondary ? 'shell-button shell-button--secondary' : 'shell-button', label);
  button.type = 'button';
  button.addEventListener('click', onClick);
  return button;
}

function createBrandMark(className) {
  const mark = element('span', className);
  mark.setAttribute('aria-hidden', 'true');
  const logo = element('img', 'shell-brand__logo');
  logo.src = 'resources/images/logomini.png';
  logo.alt = '';
  logo.width = 36;
  logo.height = 36;
  mark.append(logo);
  return mark;
}

function renderState(root, {
  eyebrow,
  title,
  description,
  tone = 'neutral',
  busy = false,
  alert = false,
  topNavNode = null,
  bodyNode = null,
  actions = []
}) {
  const main = element('main', `shell-state shell-state--${tone}`);
  if (bodyNode) {
    main.classList.add('shell-state--with-card');
  }
  if (topNavNode) {
    main.classList.add('shell-state--with-topnav');
  }
  main.setAttribute('aria-busy', String(busy));
  if (alert) {
    main.setAttribute('role', 'alert');
  } else if (busy) {
    main.setAttribute('role', 'status');
  }

  if (topNavNode) {
    const topNavWrap = element('div', 'shell-state__topnav');
    topNavWrap.append(topNavNode);
    main.append(topNavWrap);
  }

  const mark = createBrandMark('shell-state__mark');
  const copy = element('div', 'shell-state__copy');
  copy.append(
    element('p', 'shell-state__eyebrow', eyebrow),
    element('h1', 'shell-state__title', title),
    element('p', 'shell-state__description', description)
  );

  if (bodyNode) {
    copy.append(bodyNode);
  }

  if (actions.length > 0) {
    const actionGroup = element('div', 'shell-state__actions');
    actionGroup.append(...actions);
    copy.append(actionGroup);
  }

  main.append(mark, copy);
  replaceRoot(root, main, busy);
}

function createSignInBackLink({ location, history }) {
  const backLink = element('a', 'signin-back-link');
  backLink.href = 'index.html';
  backLink.setAttribute('aria-label', 'ย้อนกลับ');

  const arrow = element('span', 'signin-back-link__icon', '←');
  arrow.setAttribute('aria-hidden', 'true');
  const label = element('span', 'signin-back-link__label', 'ย้อนกลับ');
  backLink.append(arrow, label);

  backLink.addEventListener('click', (event) => {
    try {
      const referrer = typeof document !== 'undefined' ? document.referrer : '';
      const currentOrigin = location?.origin || (typeof window !== 'undefined' ? window.location?.origin : '');
      if (
        referrer &&
        currentOrigin &&
        referrer.startsWith(currentOrigin) &&
        !/\/app(?:\.html|\/)?(?:[?#]|$)/i.test(referrer) &&
        history &&
        typeof history.back === 'function'
      ) {
        event.preventDefault();
        history.back();
      }
    } catch {
      // Fall back to standard index.html navigation.
    }
  });

  return backLink;
}

function createTuAuthSignInSection({ onSubmit, staffButton, eventTarget }) {
  const section = element('section', 'tuauth-signin-section');
  section.setAttribute('aria-label', 'ฟอร์มเข้าสู่ระบบนักศึกษาและบุคลากร');

  const form = element('form', 'tuauth-signin-card');
  form.method = 'post';
  form.action = '#';
  form.autocomplete = 'on';
  form.noValidate = true;

  const header = element('div', 'tuauth-signin-card__header');
  header.append(
    element('span', 'tuauth-signin-badge', 'สำหรับนักศึกษามหาวิทยาลัยธรรมศาสตร์'),
    element('h2', 'tuauth-signin-card__title', 'ยืนยันตัวตนด้วยรหัสนักศึกษา'),
    element(
      'p',
      'tuauth-signin-card__subtitle',
      'กรอกรหัสนักศึกษา 10 หลัก และรหัสผ่านเดียวกับระบบทะเบียนนักศึกษา'
    )
  );

  const studentField = element('label', 'tuauth-signin-field');
  const studentLabel = element('span', 'tuauth-signin-field__label', 'รหัสนักศึกษา (10 หลัก)');
  const studentInput = element('input', 'tuauth-signin-input');
  studentInput.type = 'text';
  studentInput.name = 'studentId';
  studentInput.inputMode = 'numeric';
  studentInput.maxLength = 10;
  studentInput.autocomplete = 'username';
  studentInput.spellcheck = false;
  studentInput.setAttribute('autocapitalize', 'off');
  studentInput.placeholder = 'เช่น 6609610022';
  studentInput.required = true;
  studentInput.addEventListener('input', () => {
    const sanitized = studentInput.value.replace(/\D+/g, '').slice(0, 10);
    if (studentInput.value !== sanitized) {
      studentInput.value = sanitized;
    }
  });
  studentField.append(studentLabel, studentInput);

  const passwordField = element('label', 'tuauth-signin-field');
  const passwordLabel = element('span', 'tuauth-signin-field__label', 'รหัสผ่านทะเบียนนักศึกษา');
  const passwordWrap = element('div', 'tuauth-signin-password-wrap');
  const passwordInput = element('input', 'tuauth-signin-input');
  passwordInput.type = 'password';
  passwordInput.name = 'password';
  passwordInput.maxLength = 128;
  passwordInput.autocomplete = 'current-password';
  passwordInput.spellcheck = false;
  passwordInput.setAttribute('autocapitalize', 'off');
  passwordInput.setAttribute('autocorrect', 'off');
  passwordInput.setAttribute('data-lpignore', 'false');
  passwordInput.placeholder = 'กรอกรหัสผ่านบัญชีมหาวิทยาลัย';
  passwordInput.required = true;

  const toggleBtn = element('button', 'tuauth-signin-password-toggle', 'แสดง');
  toggleBtn.type = 'button';
  toggleBtn.setAttribute('aria-label', 'แสดงรหัสผ่าน');
  toggleBtn.setAttribute('aria-pressed', 'false');

  let autoHideTimer = null;
  function hidePassword() {
    if (autoHideTimer) {
      clearTimeout(autoHideTimer);
      autoHideTimer = null;
    }
    passwordInput.type = 'password';
    toggleBtn.textContent = 'แสดง';
    toggleBtn.setAttribute('aria-label', 'แสดงรหัสผ่าน');
    toggleBtn.setAttribute('aria-pressed', 'false');
  }

  function scrubPasswordInput() {
    hidePassword();
    passwordInput.value = '';
    passwordInput.defaultValue = '';
    passwordInput.setAttribute('value', '');
  }

  toggleBtn.addEventListener('click', () => {
    const showing = passwordInput.type === 'text';
    if (showing) {
      hidePassword();
      return;
    }
    passwordInput.type = 'text';
    toggleBtn.textContent = 'ซ่อน';
    toggleBtn.setAttribute('aria-label', 'ซ่อนรหัสผ่าน');
    toggleBtn.setAttribute('aria-pressed', 'true');
    if (autoHideTimer) {
      clearTimeout(autoHideTimer);
    }
    autoHideTimer = setTimeout(() => {
      hidePassword();
    }, 10000);
  });

  if (eventTarget && typeof eventTarget.addEventListener === 'function') {
    eventTarget.addEventListener('pagehide', scrubPasswordInput, { once: true });
  }
  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        hidePassword();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange, { once: true });
  }

  passwordWrap.append(passwordInput, toggleBtn);
  passwordField.append(passwordLabel, passwordWrap);

  const securityHint = element(
    'p',
    'tuauth-signin-security-hint',
    'ข้อมูลรหัสผ่านจะถูกเข้ารหัสและส่งตรวจสอบโดยตรง โดยไม่บันทึกลงในเบราว์เซอร์'
  );

  const feedback = element('p', 'tuauth-signin-feedback');
  feedback.hidden = true;

  const submitBtn = element('button', 'shell-button tuauth-signin-submit', 'เข้าสู่ระบบ');
  submitBtn.type = 'submit';

  function showFeedback(message, isError = false) {
    feedback.hidden = false;
    feedback.textContent = message;
    feedback.className = isError
      ? 'tuauth-signin-feedback tuauth-signin-feedback--error'
      : 'tuauth-signin-feedback tuauth-signin-feedback--info';
    feedback.setAttribute('role', isError ? 'alert' : 'status');
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const studentId = studentInput.value.trim();
    const password = passwordInput.value;

    if (!/^\d{10}$/.test(studentId)) {
      hidePassword();
      showFeedback('กรุณากรอกรหัสนักศึกษาเป็นตัวเลข 10 หลักให้ครบถ้วน', true);
      studentInput.focus();
      return;
    }

    if (!password) {
      hidePassword();
      showFeedback('กรุณากรอกรหัสผ่านทะเบียนนักศึกษา', true);
      passwordInput.focus();
      return;
    }

    // Immediately scrub the password from the DOM input and hide visibility before any network work
    scrubPasswordInput();

    submitBtn.disabled = true;
    form.setAttribute('aria-busy', 'true');
    try {
      await onSubmit({ studentId, password, showFeedback });
    } finally {
      submitBtn.disabled = false;
      form.removeAttribute('aria-busy');
    }
  });

  form.append(header, studentField, passwordField, securityHint, feedback, submitBtn);

  if (staffButton) {
    const divider = element('div', 'tuauth-signin-divider');
    divider.append(element('span', null, 'สำหรับอาจารย์ ผู้ประสานงาน และกรรมการ'));
    const staffActions = element('div', 'tuauth-signin-staff-actions');
    staffActions.append(staffButton);
    form.append(divider, staffActions);
  }

  section.append(form);
  return section;
}

function safelyReadReturnRoute(storage) {
  try {
    const stored = storage.getItem(RETURN_ROUTE_KEY);
    storage.removeItem(RETURN_ROUTE_KEY);
    return isAllowlistedRoute(stored) ? stored : null;
  } catch {
    return null;
  }
}

function safelyRememberReturnRoute(storage, hash) {
  if (!isAllowlistedRoute(hash)) {
    return;
  }

  try {
    storage.setItem(RETURN_ROUTE_KEY, hash);
  } catch {
    // A blocked storage API must not weaken route checks or stop login.
  }
}

function safelyClearReturnRoute(storage) {
  try {
    storage?.removeItem(RETURN_ROUTE_KEY);
  } catch {
    // Ignore blocked storage errors during logout cleanup.
  }
}

export function scrubAuthCallbackUrl(location, history = globalThis.history) {
  if (!location || typeof location !== 'object') {
    return;
  }
  // Never assign location.search/hash: in a real browser the search setter always
  // navigates (a full reload) and the hash setter leaves "#" and fires hashchange.
  // history.replaceState rewrites the address bar without either side effect.
  if (!history || typeof history.replaceState !== 'function') {
    return;
  }

  try {
    const search = typeof location.search === 'string' ? location.search : '';
    const hash = typeof location.hash === 'string' ? location.hash : '';
    const params = new URLSearchParams(search);
    let modified = false;

    for (const key of SENSITIVE_QUERY_PARAMS) {
      if (params.has(key)) {
        params.delete(key);
        modified = true;
      }
    }

    const hashHasSecrets = SENSITIVE_HASH_PATTERNS.some((pattern) => pattern.test(hash));
    if (!modified && !hashHasSecrets) {
      return;
    }

    const nextSearch = params.toString();
    const cleanSearch = nextSearch ? `?${nextSearch}` : '';
    const cleanHash = hashHasSecrets ? '' : hash;
    const pathname = typeof location.pathname === 'string' ? location.pathname : 'app.html';

    history.replaceState(null, '', `${pathname}${cleanSearch}${cleanHash}`);
  } catch {
    // Never fail closed on URL cleanup alone.
  }
}

function createBrand() {
  const brand = element('a', 'shell-brand');
  brand.href = 'index.html';
  brand.setAttribute('aria-label', 'CO-ED หน้าแรก');

  const mark = createBrandMark('shell-brand__mark');
  const copy = element('span', 'shell-brand__copy');
  copy.append(
    element('span', 'shell-brand__name', 'CO-ED'),
    element('span', 'shell-brand__subtitle', 'ระบบข้อมูลสหกิจศึกษา')
  );
  brand.append(mark, copy);
  return brand;
}

function createNavigation(role, activeRoute) {
  const navigation = element('nav', 'shell-nav');
  navigation.setAttribute('aria-label', 'เมนูพื้นที่ผู้ใช้งาน');

  for (const route of getNavigationRoutesForRole(role)) {
    const link = element('a', 'shell-nav__link', route.navLabel);
    link.href = route.hash;
    if (['STUDENT', 'STAFF', 'ADVISOR', 'ADMIN', 'COMMITTEE'].includes(role)) {
      link.prepend(createWorkspaceIcon(route.hash.includes('students') || route.hash.endsWith('/profile')
        ? 'user' : route.hash.includes('review') ? 'clipboard' : 'file'));
    }
    if (route.hash === activeRoute.hash) {
      link.classList.add('shell-nav__link--active');
      link.setAttribute('aria-current', 'page');
    } else if (route.hash === activeRoute.navHash) {
      // Detail page: highlight its parent menu entry without claiming it is the current page
      link.classList.add('shell-nav__link--active');
    }
    navigation.append(link);
  }

  return navigation;
}

function createDefaultPlaceholder(route) {
  const placeholder = element('section', 'shell-placeholder');
  placeholder.setAttribute('aria-labelledby', 'shell-placeholder-title');
  const placeholderTitle = element('h2', 'shell-placeholder__title', 'พื้นที่นี้พร้อมสำหรับการเชื่อมต่อขั้นถัดไป');
  placeholderTitle.id = 'shell-placeholder-title';
  placeholder.append(
    element('span', 'shell-placeholder__index', 'V3'),
    placeholderTitle,
    element('p', 'shell-placeholder__description', route.status)
  );
  return placeholder;
}

function createProtectedLayout({ role, route, onLogout, bodyNode, studentName = null }) {
  if(role==='COORDINATOR')return createCoordinatorLayout({route,onLogout,bodyNode});
  if (['STUDENT','COMMITTEE'].includes(role)) return createStudentLayout({role, route, onLogout, bodyNode, studentName });
  const layout = element('div', 'protected-shell');
  if (role === 'STUDENT') layout.classList.add('protected-shell--student');
  const campusTheme = ['STUDENT', 'STAFF', 'ADVISOR', 'ADMIN', 'COORDINATOR', 'COMMITTEE'].includes(role);
  if (campusTheme) layout.classList.add('protected-shell--campus');
  if (role === 'STAFF') layout.classList.add('protected-shell--staff');
  if (role === 'ADVISOR') layout.classList.add('protected-shell--advisor');
  const skipLink = element('a', 'shell-skip-link', 'ข้ามไปยังเนื้อหาหลัก');
  skipLink.href = '#shell-main-content';
  // Do not assign a fragment: this app uses the hash for guarded routes.
  skipLink.addEventListener('click', (event) => {
    event.preventDefault();
    main.focus();
  });
  const sidebar = element('aside', 'shell-sidebar');
  const identity = element('div', 'shell-role');
  identity.append(
    element('span', 'shell-role__label', 'พื้นที่ผู้ใช้งาน'),
    element('strong', 'shell-role__value', getRoleLabel(role))
  );
  if (campusTheme) identity.prepend(createWorkspaceIcon('user'));

  const publicLink = element('a', 'shell-sidebar__public-link', 'ดูรายชื่อสถานประกอบการ');
  publicLink.href = 'company-directory.html';
  if (campusTheme) publicLink.prepend(createWorkspaceIcon('building'));

  sidebar.append(createBrand(), identity, createNavigation(role, route), publicLink);

  const mainColumn = element('div', 'shell-main-column');
  if (campusTheme) {
    const backdrop = element('img', 'student-campus-backdrop');
    backdrop.src = 'resources/images/student-campus-banner.png';
    backdrop.alt = '';
    backdrop.setAttribute('aria-hidden', 'true');
    backdrop.decoding = 'async';
    backdrop.width = 2172;
    backdrop.height = 724;
    mainColumn.append(backdrop);
  }
  const topbar = element('header', 'shell-topbar');
  const context = element('div', 'shell-context');
  const contextDot = element('span', 'shell-context__dot');
  contextDot.setAttribute('aria-hidden', 'true');
  context.append(contextDot, element('span', null, `Session พร้อมใช้งาน · ${getRoleLabel(role)}`));
  topbar.append(context, createActionButton('ออกจากระบบ', onLogout, true));

  const main = element('main', 'shell-content');
  main.id = 'shell-main-content';
  main.tabIndex = -1;
  const headingGroup = element('div', 'shell-content__heading');
  headingGroup.append(
    element('p', 'shell-content__eyebrow', route.eyebrow),
    element('h1', 'shell-content__title', route.title),
    element('p', 'shell-content__description', route.description)
  );

  const contentRegion = bodyNode || createDefaultPlaceholder(route);

  const securityNote = element('aside', 'shell-security-note');
  securityNote.append(
    element('strong', null, 'ขอบเขตความปลอดภัย'),
    element('p', null, 'เมนูและ Route guard ช่วยนำทางเท่านั้น Backend ยังต้องตรวจสิทธิ์ทุก Request')
  );

  main.append(headingGroup, contentRegion, securityNote);
  mainColumn.append(topbar, main);
  layout.append(skipLink, sidebar, mainColumn);
  return { layout, main };
}

function createCoordinatorLayout({route,onLogout,bodyNode}) {
  const layout=element('div','protected-shell coordinator-portal'),main=element('main','shell-content');main.id='shell-main-content';main.tabIndex=-1;
  const skip=element('a','shell-skip-link','ข้ามไปยังเนื้อหาหลัก');skip.href='#shell-main-content';skip.addEventListener('click',event=>{event.preventDefault();main.focus();});
  const top=element('header','shell-topbar'),brand=createBrand();brand.querySelector('.shell-brand__subtitle').textContent='สหกิจศึกษา';
  const account=element('details','student-account'),summary=element('summary'),avatar=element('span','student-account__avatar');avatar.setAttribute('aria-hidden','true');avatar.append(createWorkspaceIcon('user'));
  summary.append(avatar,element('span','','ผู้ประสานงาน'));summary.setAttribute('aria-label','บัญชีผู้ประสานงานและออกจากระบบ');
  const actions=element('div','student-account__actions');actions.append(createActionButton('ออกจากระบบ',onLogout,true));account.append(summary,actions);
  account.addEventListener('keydown',event=>{if(event.key==='Escape'){account.open=false;summary.focus();}});
  top.append(brand,createNavigation('COORDINATOR',route),account);
  if(bodyNode?.dataset.coordinatorPage)main.append(bodyNode);else main.append(renderStudentPageHeader({title:route.title,description:route.description}),bodyNode || createDefaultPlaceholder(route));
  layout.append(skip,top,main,element('footer','coord-footer','CO-ED · ระบบข้อมูลสหกิจศึกษา'));return {layout,main};
}

function createStudentLayout({ role='STUDENT', route, onLogout, bodyNode, studentName = null }) {
  const layout = element('div', 'protected-shell protected-shell--student student-portal');
  const main = element('main', 'shell-content');
  main.id = 'shell-main-content';
  main.tabIndex = -1;
  const skip = element('a', 'shell-skip-link', 'ข้ามไปยังเนื้อหาหลัก');
  skip.href = '#shell-main-content';
  skip.addEventListener('click', event => { event.preventDefault(); main.focus(); });
  const topbar = element('header', 'shell-topbar');
  const brand = createBrand();
  brand.querySelector('.shell-brand__subtitle').textContent = 'สหกิจศึกษา';
  const navigation = createNavigation(role, route);
  const applications = navigation.querySelector('[href="#/student/application"]');
  if (applications) applications.lastChild.textContent = 'ใบสมัครสหกิจ';
  if (role !== 'COMMITTEE') {
    const directory = element('a', 'shell-nav__link', 'สถานประกอบการ');
    directory.href = 'company-directory.html';
    directory.prepend(createWorkspaceIcon('building'));
    navigation.append(directory);
  }
  const defaultLabel = role === 'COMMITTEE' ? 'บัญชีกรรมการ' : 'บัญชีนักศึกษา';
  const accountLabel = role === 'STUDENT' && typeof studentName === 'string' && studentName.trim()
    ? studentName.trim()
    : defaultLabel;
  const account = element('details', 'student-account');
  const summary = element('summary');
  const avatar = element('span', 'student-account__avatar', role==='COMMITTEE'?'กก':'นศ');
  avatar.setAttribute('aria-hidden', 'true');
  summary.append(avatar, element('span', 'student-account__label', accountLabel));
  summary.setAttribute('aria-label', `${accountLabel}และออกจากระบบ`);
  const actions = element('div', 'student-account__actions');
  const logout = createActionButton('ออกจากระบบ', onLogout, true);
  logout.prepend(createWorkspaceIcon('logout'));
  actions.append(logout);
  account.append(summary, actions);
  account.addEventListener('keydown', event => {
    if (event.key === 'Escape') { account.open = false; summary.focus(); }
  });
  topbar.append(brand, navigation, account);
  if (bodyNode?.dataset.studentPage) main.append(bodyNode);
  else {
    main.append(renderStudentPageHeader({ title: route.title, description: route.description }));
    const content = element('div', 'student-portal__legacy');
    content.append(bodyNode || createDefaultPlaceholder(route));
    main.append(content);
  }
  const footer = element('footer', 'student-portal__footer');
  footer.append(createWorkspaceIcon('help'), element('span', '', 'ต้องการความช่วยเหลือ? ติดต่อผู้ประสานงานสหกิจศึกษา'));
  layout.append(skip, topbar, main, footer);
  return { layout, main };
}

export function renderStartupFailure(root) {
  const publicDirectory = element('a', 'shell-button shell-button--secondary', 'เปิดรายชื่อสถานประกอบการ');
  publicDirectory.href = 'company-directory.html';

  renderState(root, {
    eyebrow: 'CONFIGURATION REQUIRED',
    title: 'ยังเปิดพื้นที่ผู้ใช้งานไม่ได้',
    description: 'การตั้งค่าระบบยืนยันตัวตนยังไม่ครบ กรุณาติดต่อผู้ดูแลระบบ ส่วนข้อมูลสาธารณะยังเปิดอ่านได้ตามปกติ',
    tone: 'error',
    alert: true,
    actions: [publicDirectory]
  });
}

export function createShellApp({
  root,
  loadSession,
  startLogin,
  restartLogin,
  logout,
  startTuAuthLogin = null,
  completeTuRegistration = null,
  invalidateLocalSession = async () => {},
  location,
  eventTarget,
  storage,
  history = globalThis.history,
  studentProfileClient = null,
  studentPlanClient = null,
  applicationClient = null,
  staffClient = null,
  advisorClient = null,
  staffReviewClient = null,
  workflowClient = null,
  renderRouteContent
}) {
  if (
    !root ||
    typeof loadSession !== 'function' ||
    typeof startLogin !== 'function' ||
    typeof restartLogin !== 'function' ||
    typeof logout !== 'function'
  ) {
    throw new TypeError('Shell dependencies are incomplete.');
  }

  let activeController = null;
  let routeController = null;
  // Hash of the protected route currently on screen; lets handleHashChange skip the
  // hashchange event that follows our own navigation, which would render the route twice.
  let renderedHash = null;
  let currentRole = null;
  // UI-only review capability from /api/v3/me; the backend re-checks every command
  let currentCanReviewPlan = false;
  let currentStudentName = null;
  let pendingBootstrapProfile = null;
  let destroyed = false;

  function syncStudentAccountHeader(scopeRoot = root) {
    if (currentRole !== 'STUDENT' || !scopeRoot?.querySelector) return;
    const account = scopeRoot.querySelector('.student-account');
    if (!account) return;
    const accountLabel = currentStudentName || 'บัญชีนักศึกษา';
    const labelEl = account.querySelector('.student-account__label');
    if (labelEl) labelEl.textContent = accountLabel;
    account.querySelector('summary')?.setAttribute('aria-label', `${accountLabel}และออกจากระบบ`);
  }

  function applyResolvedStudentProfile(profile, activeAtStart, signal) {
    if (
      destroyed ||
      signal?.aborted ||
      activeController !== activeAtStart ||
      currentRole !== 'STUDENT'
    ) {
      return;
    }
    const nextName = typeof profile?.full_name === 'string' ? profile.full_name.trim() : '';
    if (nextName && nextName !== currentStudentName) {
      currentStudentName = nextName;
      syncStudentAccountHeader(root);
    }
  }

  const trackedStudentProfileClient = typeof studentProfileClient?.getOwnProfile === 'function'
    ? {
        ...studentProfileClient,
        async getOwnProfile(options) {
          const activeAtStart = activeController;
          if (pendingBootstrapProfile) {
            const prefetched = pendingBootstrapProfile;
            pendingBootstrapProfile = null;
            try {
              const profile = await prefetched;
              if (options?.signal?.aborted) {
                throw new DOMException('Aborted', 'AbortError');
              }
              applyResolvedStudentProfile(profile, activeAtStart, options?.signal);
              return profile;
            } catch (err) {
              if (err?.name === 'AbortError') throw err;
            }
          }
          const profile = await studentProfileClient.getOwnProfile(options);
          applyResolvedStudentProfile(profile, activeAtStart, options?.signal);
          return profile;
        }
      }
    : studentProfileClient;
  let unsubscribeLogout = null;
  let studentRouteTransition = null;
  let routeLeaveGuard = null;

  function cancelStudentRouteTransition() {
    const pending = studentRouteTransition;
    studentRouteTransition = null;
    try { pending?.skipTransition(); } catch { /* Rendering must never depend on motion. */ }
    root.ownerDocument.documentElement.classList.remove('student-route-transition');
  }

  function abortRouteWork() {
    routeLeaveGuard = null;
    cancelStudentRouteTransition();
    routeController?.abort();
    routeController = null;
    renderedHash = null;
  }

  function renderLoading(title = 'กำลังตรวจสอบ Session') {
    renderState(root, {
      eyebrow: 'SECURE SESSION',
      title,
      description: 'ระบบกำลังยืนยันสถานะการเข้าสู่ระบบก่อนแสดงพื้นที่ส่วนตัว',
      tone: 'loading',
      busy: true
    });
  }

  // First visit in this tab: ask the user to sign in explicitly. No automatic redirect,
  // so a failed or cancelled Cognito login cannot cause a redirect loop.
  function renderSignIn({ rememberRoute = true } = {}) {
    abortRouteWork();
    currentRole = null;
    currentCanReviewPlan = false;
    currentStudentName = null;
    pendingBootstrapProfile = null;
    if (rememberRoute) safelyRememberReturnRoute(storage, location.hash);

    const backLink = createSignInBackLink({ location, history });

    const staffButton = createActionButton('เข้าสู่ระบบสำหรับอาจารย์และเจ้าหน้าที่', async () => {
      safelyRememberReturnRoute(storage, location.hash);
      renderLoading('กำลังไปยังหน้าเข้าสู่ระบบ');
      try {
        await startLogin();
      } catch {
        renderUnavailable();
      }
    }, true);
    staffButton.dataset.authMode = 'cognito-test';
    staffButton.classList.add('tuauth-signin-staff-btn');

    const tuAuthSection = createTuAuthSignInSection({
      staffButton,
      eventTarget,
      onSubmit: async ({ studentId, password, showFeedback }) => {
        safelyRememberReturnRoute(storage, location.hash);
        if (typeof startTuAuthLogin === 'function') {
          try {
            const registration=await startTuAuthLogin({ studentId, password });
            if(registration?.contract==='coed-tu-registration-v1' && typeof completeTuRegistration==='function'){
              abortRouteWork();routeController=new AbortController();
              const {renderTuOnboarding}=await import('./auth/tu-onboarding-view.js');
              renderState(root,{eyebrow:'CO-ED · บัญชีนักศึกษา',title:'ลงทะเบียนครั้งแรก',description:'ยืนยันข้อมูลก่อนเข้าใช้งาน',tone:'neutral',
                bodyNode:renderTuOnboarding({registration,onSubmit:completeTuRegistration,onCancel:()=>renderSignIn({rememberRoute:false}),signal:routeController.signal}),actions:[]});
            }
          } catch (error) {
            showFeedback(
              error?.message || 'ไม่สามารถยืนยันตัวตนได้ในขณะนี้ กรุณาตรวจสอบรหัสนักศึกษาและรหัสผ่านอีกครั้ง',
              true
            );
          }
          return;
        }
        showFeedback(
          'ตรวจสอบรหัสนักศึกษา 10 หลักเรียบร้อย ระบบกำลังเชื่อมต่อบริการยืนยันตัวตนของมหาวิทยาลัย หากต้องการเข้าใช้งานด้วยบัญชีบุคลากรหรือผู้ประสานงาน กรุณาเลือกปุ่มด้านล่าง',
          false
        );
      }
    });

    renderState(root, {
      eyebrow: 'CO-ED · มหาวิทยาลัยธรรมศาสตร์',
      title: 'เข้าสู่ระบบสหกิจศึกษา',
      description: 'ใช้รหัสนักศึกษาและรหัสผ่านทะเบียนนักศึกษา มหาวิทยาลัยธรรมศาสตร์ เพื่อเข้าสู่พื้นที่วางแผนและติดตามสหกิจศึกษา',
      tone: 'neutral',
      topNavNode: backLink,
      bodyNode: tuAuthSection,
      actions: []
    });
  }

  function renderExpired() {
    abortRouteWork();
    currentRole = null;
    currentCanReviewPlan = false;
    currentStudentName = null;
    pendingBootstrapProfile = null;
    Promise.resolve(invalidateLocalSession()).catch(() => {});
    safelyRememberReturnRoute(storage, location.hash);
    const publicDirectory = element('a', 'shell-button shell-button--secondary', 'ดูรายชื่อสถานประกอบการ');
    publicDirectory.href = 'company-directory.html';

    renderState(root, {
      eyebrow: 'SESSION EXPIRED',
      title: 'Session หมดอายุ',
      description: 'เพื่อความปลอดภัย กรุณาเข้าสู่ระบบใหม่ก่อนกลับไปยังพื้นที่ของคุณ',
      tone: 'warning',
      alert: true,
      actions: [
        createActionButton('เข้าสู่ระบบอีกครั้ง', async () => {
          safelyRememberReturnRoute(storage, location.hash);
          renderLoading('กำลังไปยังหน้าเข้าสู่ระบบ');
          try {
            await restartLogin();
          } catch {
            renderUnavailable();
          }
        }),
        publicDirectory
      ]
    });
  }

  function renderForbidden(description = 'บัญชีนี้ไม่มีสิทธิ์เปิด Route ที่ร้องขอ') {
    abortRouteWork();
    const actions = [];
    const defaultRoute = getDefaultRoute(currentRole);
    if (defaultRoute) {
      actions.push(createActionButton('กลับไปหน้าที่อนุญาต', () => {
        location.hash = defaultRoute;
      }, true));
    }
    // Let a user signed in with the wrong account switch accounts
    actions.push(createActionButton('ออกจากระบบ', handleLogout, true));

    renderState(root, {
      eyebrow: 'ACCESS DENIED',
      title: 'ไม่มีสิทธิ์เข้าถึง',
      description,
      tone: 'forbidden',
      alert: true,
      actions
    });
  }

  function renderUnavailable() {
    abortRouteWork();
    renderState(root, {
      eyebrow: 'SERVICE UNAVAILABLE',
      title: 'ตรวจสอบ Session ไม่สำเร็จ',
      description: 'ระบบยืนยันตัวตนหรือ Session API ยังไม่พร้อม กรุณาลองใหม่อีกครั้ง',
      tone: 'error',
      alert: true,
      actions: [
        createActionButton('ลองอีกครั้ง', bootstrap),
        createActionButton('ออกจากระบบ', handleLogout, true)
      ]
    });
  }

  async function handleLogout() {
    if(routeLeaveGuard && !routeLeaveGuard())return;
    activeController?.abort();
    abortRouteWork();
    currentRole = null;
    currentCanReviewPlan = false;
    currentStudentName = null;
    pendingBootstrapProfile = null;
    safelyClearReturnRoute(storage);
    renderLoading('กำลังออกจากระบบ');
    try {
      await logout();
    } catch {
      renderState(root, {
        eyebrow: 'LOGOUT INCOMPLETE', title: 'ยังยืนยันการออกจาก Cognito ไม่สำเร็จ',
        description: 'ข้อมูล Session ในหน้านี้ถูกปิดแล้ว กรุณาลองออกจากระบบอีกครั้งเพื่อปิด Session ที่ Cognito',
        tone: 'error', alert: true,
        actions: [createActionButton('ลองออกจากระบบอีกครั้ง', handleLogout)]
      });
    }
  }

  function handleSessionExpired() {
    if (destroyed) {
      return;
    }
    activeController?.abort();
    renderExpired();
  }

  function navigateToAllowlistedRoute(targetHash) {
    if (!isAllowlistedRoute(targetHash)) {
      return;
    }
    const changed = location.hash !== targetHash;
    location.hash = targetHash;
    if (changed) {
      renderCurrentRoute();
    }
  }

  function resolveRouteBody({ role, route, signal }) {
    if (typeof renderRouteContent === 'function') {
      return renderRouteContent({
        role,
        route,
        signal,
        onSessionExpired: handleSessionExpired,
        onAccessDenied: (message) => renderForbidden(message),
        onNavigate: navigateToAllowlistedRoute
      });
    }

    if(role==='STUDENT' && (route.hash==='#/student/application' || route.params?.applicationId) && applicationClient) {
      return renderApplicationWorkspace({client:applicationClient,workflowClient,applicationId:route.params?.applicationId,signal,
        onNavigate:navigateToAllowlistedRoute,onSessionExpired:handleSessionExpired,setLeaveGuard:guard=>{routeLeaveGuard=guard;}});
    }
    if(role==='COMMITTEE' && workflowClient) return renderCommitteeWorkspace({client:workflowClient,signal,onSessionExpired:handleSessionExpired,onAccessDenied:message=>renderForbidden(message)});
    if (role==='COORDINATOR' && workflowClient) {
      return renderCoordinatorWorkspace({client:workflowClient,applicationClient,signal,onSessionExpired:handleSessionExpired,
        page:route.hash.endsWith('/tracking')?'tracking':route.hash.endsWith('/schedule')?'schedule':'review',
        setLeaveGuard:guard=>{routeLeaveGuard=guard;},onAccessDenied:message=>renderForbidden(message)});
    }
    if (role==='STUDENT' && route.hash==='#/student/selection' && workflowClient) {
      return renderStudentSelectionStatus({client:workflowClient,signal,onSessionExpired:handleSessionExpired,
        onAccessDenied:message=>renderForbidden(message)});
    }

    if (role === 'STUDENT' && route.hash === '#/student/profile' && studentProfileClient) {
      if(applicationClient)return renderStudentProfile({profileClient:trackedStudentProfileClient,applicationClient,workflowClient,signal,
        onNavigate:navigateToAllowlistedRoute,onSessionExpired:handleSessionExpired,onAccessDenied:message=>renderForbidden(message),
        setLeaveGuard:guard=>{routeLeaveGuard=guard;}});
      const profile = renderStudentDashboardView({
        profileClient: trackedStudentProfileClient,
        applicationHref: applicationClient ? '#/student/application' : null,
        signal,
        onSessionExpired: handleSessionExpired,
        onAccessDenied: (message) => renderForbidden(message),
        onNavigate: navigateToAllowlistedRoute
      });
      if (!workflowClient) return profile;
      const wrapper=element('div','workflow-stack');
      wrapper.append(profile,renderContactPanel({client:workflowClient,signal,onSessionExpired:handleSessionExpired,onAccessDenied:message=>renderForbidden(message)}));
      return wrapper;
    }

    if (role === 'STUDENT' && route.hash === '#/student/plan' && studentPlanClient) {
      return renderStudentPlanView({
        workflowClient,
        planClient: studentPlanClient,
        signal,
        onSessionExpired: handleSessionExpired,
        onAccessDenied: (message) => renderForbidden(message)
      });
    }

    if (role === 'ADMIN' && workflowClient && route.hash === '#/admin/operations') {
      return renderAdminOperations({client:workflowClient,signal,onSessionExpired:handleSessionExpired,onAccessDenied:message=>renderForbidden(message)});
    }

    if (role === 'STAFF') {
      if (route.hash === '#/staff/workflow' && workflowClient) return renderStaffWorkflow({client:workflowClient,signal,onSessionExpired:handleSessionExpired,onAccessDenied:message=>renderForbidden(message)});
      if (route.staffMode && staffClient) {
        return renderStaffStudentManagementView({
          mode: route.staffMode,
          initialFilters: route.filters,
          staffClient, signal,
          onSessionExpired: handleSessionExpired,
          onAccessDenied: (message) => renderForbidden(message),
          onRouteStateChange: (hash) => {
            const target = getRoute(hash);
            if (destroyed || signal.aborted || currentRole !== 'STAFF' ||
                !target || target.role !== 'STAFF' || target.staffMode !== route.staffMode) return;
            try {
              // Replace the current entry; never put q/names/student numbers in history.
              history?.replaceState(null, '', `${location.pathname || '/app.html'}${hash}`);
              renderedHash = hash;
            } catch { /* History restrictions must not block scoped search. */ }
          }
        });
      }
    }
    if (role === 'STAFF' && staffReviewClient) {
      const staffViewOptions = {
        workflowClient,
        staffReviewClient,
        signal,
        onSessionExpired: handleSessionExpired,
        onAccessDenied: (message) => renderForbidden(message)
      };
      if (route.hash === '#/staff/review') {
        return renderStaffReviewQueueView(staffViewOptions);
      }
      if (route.params?.planId) {
        return renderStaffPlanReviewView({
          ...staffViewOptions,
          planId: route.params.planId,
          canReviewPlan: currentCanReviewPlan
        });
      }
    }

    if (role === 'ADVISOR' && advisorClient) {
      const advisorViewOptions = {
        workflowClient,
        advisorClient,
        signal,
        onSessionExpired: handleSessionExpired,
        onAccessDenied: (message) => renderForbidden(message)
      };
      if (route.hash === '#/advisor/students') {
        return renderAdvisorStudentListView(advisorViewOptions);
      }
      if (route.params?.studentId) {
        return renderAdvisorStudentDetailView({ ...advisorViewOptions, studentId: route.params.studentId });
      }
      if (route.params?.planId) {
        return renderAdvisorPlanView({ ...advisorViewOptions, planId: route.params.planId });
      }
    }

    return null;
  }

  function isRootOrEmptyHash(hash) {
    if (!hash || typeof hash !== 'string') return true;
    const trimmed = hash.trim();
    return trimmed === '' || trimmed === '#' || trimmed === '#/';
  }

  function renderCurrentRoute() {
    if (!currentRole) {
      return;
    }

    if (isRootOrEmptyHash(location.hash)) {
      const defaultRoute = getDefaultRoute(currentRole);
      if (defaultRoute && location.hash !== defaultRoute) {
        location.hash = defaultRoute;
        return;
      }
    }

    const previousHash = renderedHash;
    if(previousHash && previousHash!==location.hash && routeLeaveGuard && !routeLeaveGuard()) {
      location.hash=previousHash;return;
    }
    abortRouteWork();
    renderedHash = location.hash;
    const route = getRoute(location.hash);
    if (!route || !canRoleAccessRoute(currentRole, location.hash)) {
      renderForbidden(route ? 'Route นี้ไม่อยู่ในสิทธิ์ของบัญชีปัจจุบัน' : 'ไม่พบ Route นี้ในรายการที่ระบบอนุญาต');
      return;
    }

    const controller = new AbortController();
    routeController = controller;

    const customBody = resolveRouteBody({
      role: currentRole,
      route,
      signal: controller.signal
    });

    const { layout, main } = createProtectedLayout({
      role: currentRole,
      route,
      onLogout: handleLogout,
      bodyNode: customBody,
      studentName: currentRole === 'STUDENT' ? currentStudentName : null
    });
    const studentPages = ['#/student/profile', '#/student/plan', '#/student/application'];
    const isStudentPage=hash=>studentPages.includes(getRoute(hash)?.navHash || hash);
    const existingLayout = root.querySelector('.protected-shell--student');
    const existingMain = existingLayout?.querySelector('.shell-content');
    const reuseStudentShell = currentRole === 'STUDENT' && existingMain &&
      previousHash !== route.hash && isStudentPage(previousHash) && isStudentPage(route.hash);
    const doc = root.ownerDocument;
    const reducedMotion = doc.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    let useViewTransition = reuseStudentShell && !reducedMotion && typeof doc.startViewTransition === 'function';
    let committed = false;
    const commit = () => {
      // skipTransition does not cancel its queued DOM callback. Fence it against
      // newer navigation, expiry, logout, access denial and destroyed shells.
      if (committed || destroyed || controller.signal.aborted || routeController !== controller ||
          currentRole !== route.role || location.hash !== renderedHash) return;
      committed = true;
      if (reuseStudentShell) {
        // Keep main itself, too: the persistent skip-link handler references it.
        existingMain.dataset.studentRouteChange = 'true';
        existingMain.dataset.routeMotion = useViewTransition ? 'view-transition' : 'css';
        existingMain.replaceChildren(...main.childNodes);
        for (const link of existingLayout.querySelectorAll('.shell-nav__link')) {
          const active = link.getAttribute('href') === (route.navHash || route.hash);
          link.classList.toggle('shell-nav__link--active', active);
          if (active) link.setAttribute('aria-current', 'page');
          else link.removeAttribute('aria-current');
        }
        syncStudentAccountHeader(existingLayout);
        existingMain.focus({ preventScroll: true });
      } else {
        replaceRoot(root, layout);
        main.focus({ preventScroll: true });
      }
    };
    if (controller.signal.aborted || destroyed) return;
    if (!useViewTransition) { commit(); return; }
    doc.documentElement.classList.add('student-route-transition');
    try {
      const transition = doc.startViewTransition(commit);
      studentRouteTransition = transition;
      const finish = () => {
        if (studentRouteTransition !== transition) return;
        studentRouteTransition = null;
        doc.documentElement.classList.remove('student-route-transition');
      };
      Promise.resolve(transition.finished).then(finish, finish);
      Promise.resolve(transition.ready).catch(() => {});
      Promise.resolve(transition.updateCallbackDone).catch(() => {});
    } catch {
      cancelStudentRouteTransition();
      // Unsupported/failed animation never blocks the guarded route update.
      useViewTransition = false;
      commit();
    }
  }

  function selectInitialRoute() {
    const rawHash = typeof location.hash === 'string' ? location.hash.trim() : '';
    if (!isRootOrEmptyHash(rawHash)) {
      if (isAllowlistedRoute(rawHash)) {
        safelyClearReturnRoute(storage);
        renderCurrentRoute();
        return;
      }
      renderCurrentRoute();
      return;
    }

    const storedRoute = safelyReadReturnRoute(storage);
    const selectedRoute = canRoleAccessRoute(currentRole, storedRoute)
      ? storedRoute
      : getDefaultRoute(currentRole);

    if (!selectedRoute) {
      renderForbidden();
      return;
    }

    location.hash = selectedRoute;
    renderCurrentRoute();
  }

  async function bootstrap() {
    activeController?.abort();
    abortRouteWork();
    const controller = new AbortController();
    activeController = controller;
    currentRole = null;
    currentCanReviewPlan = false;
    currentStudentName = null;
    pendingBootstrapProfile = null;
    renderLoading();

    try {
      const session = await loadSession({ signal: controller.signal });
      scrubAuthCallbackUrl(location, history);
      if (destroyed || controller.signal.aborted || activeController !== controller) {
        return;
      }
      currentRole = session.role;
      currentCanReviewPlan = session.role === 'STAFF' && session.canReviewPlan === true;
      selectInitialRoute();
      const profileRouteUsesOwnFetch = typeof renderRouteContent !== 'function' && renderedHash === '#/student/profile';
      if (currentRole === 'STUDENT' && typeof studentProfileClient?.getOwnProfile === 'function' && !currentStudentName && !profileRouteUsesOwnFetch) {
        const prefetched = Promise.resolve(studentProfileClient.getOwnProfile({ signal: controller.signal }));
        pendingBootstrapProfile = prefetched;
        prefetched.then(
          (profile) => applyResolvedStudentProfile(profile, controller, controller.signal),
          () => { if (pendingBootstrapProfile === prefetched) pendingBootstrapProfile = null; }
        );
      }
    } catch (error) {
      scrubAuthCallbackUrl(location, history);
      if (destroyed || controller.signal.aborted || activeController !== controller || error?.name === 'AbortError') {
        return;
      }

      if (error?.code === AUTH_ERROR_CODES.NOT_SIGNED_IN) {
        renderSignIn();
      } else if (error?.code === AUTH_ERROR_CODES.SESSION_EXPIRED) {
        renderExpired();
      } else if (error?.code === AUTH_ERROR_CODES.ACCESS_DENIED) {
        renderForbidden('Session ถูกต้อง แต่บัญชีนี้ไม่มีสิทธิ์เข้าใช้งานพื้นที่ดังกล่าว');
      } else {
        renderUnavailable();
      }
    }
  }

  const handleHashChange = () => {
    if (location.hash === renderedHash) {
      return;
    }
    renderCurrentRoute();
  };
  const handleLogoutSignal = () => {
    activeController?.abort();
    safelyClearReturnRoute(storage);
    renderSignIn({ rememberRoute: false });
    Promise.resolve(invalidateLocalSession()).catch(() => {});
  };
  const handlePageHide = () => {
    activeController?.abort(); abortRouteWork(); currentRole = null;
    currentCanReviewPlan = false; currentStudentName = null; pendingBootstrapProfile = null; renderLoading();
  };
  const handlePageShow = (event) => { if (event.persisted) bootstrap(); };

  return Object.freeze({
    start() {
      destroyed = false;
      eventTarget.addEventListener('hashchange', handleHashChange);
      eventTarget.addEventListener('pagehide', handlePageHide);
      eventTarget.addEventListener('pageshow', handlePageShow);
      unsubscribeLogout = subscribeToLogout(handleLogoutSignal, eventTarget);
      return bootstrap();
    },
    expireSession() {
      handleSessionExpired();
    },
    destroy() {
      destroyed = true;
      activeController?.abort();
      abortRouteWork();
      eventTarget.removeEventListener('hashchange', handleHashChange);
      eventTarget.removeEventListener('pagehide', handlePageHide);
      eventTarget.removeEventListener('pageshow', handlePageShow);
      unsubscribeLogout?.();
    }
  });
}
