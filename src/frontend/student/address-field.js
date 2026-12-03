import thaiAddress from '../../shared/thai-address.js';

const {
  PROVINCES,
  districtLabel,
  subdistrictLabel,
  getDistricts,
  getSubdistricts,
  getZipcodes,
  isKnownLocation,
  filterLocationOptions,
  isValidPostalCode,
  formatThaiAddress,
  parseThaiAddress
} = thaiAddress;

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/** Create mutable UI state for the 8-part structured Thai address from a stored string. */
export function createAddressState(rawValue) {
  const parsed = parseThaiAddress(rawValue);
  return {
    houseNo: parsed.houseNo || '',
    moo: parsed.moo || '',
    soi: parsed.soi || '',
    road: parsed.road || '',
    province: parsed.province || '',
    district: parsed.district || '',
    subdistrict: parsed.subdistrict || '',
    postalCode: parsed.postalCode || '',
    legacyRaw: !parsed.structured && parsed.raw ? parsed.raw : ''
  };
}

/** True when all required structured address parts are valid and consistent. */
export function isAddressStateComplete(state) {
  if (!state) return false;
  return Boolean(
    String(state.houseNo || '').trim() &&
    state.province &&
    state.district &&
    state.subdistrict &&
    isKnownLocation(state.province, state.district, state.subdistrict) &&
    isValidPostalCode(state.postalCode)
  );
}

/** Return per-part and summary validation issues for a structured address state. */
export function inspectAddressState(state, { fieldKey = 'contact_address', prefix = '' } = {}) {
  const s = state || {};
  const parts = {};
  const issues = [];
  const pLabel = prefix ? prefix : '';

  if (!String(s.houseNo || '').trim()) {
    const msg = `กรุณากรอกบ้านเลขที่${pLabel}`;
    parts.houseNo = { message: msg, kind: 'required' };
    issues.push({ field: fieldKey, part: 'houseNo', message: msg, kind: 'required' });
  }

  if (!String(s.province || '').trim()) {
    const msg = `กรุณาเลือกจังหวัด${pLabel}`;
    parts.province = { message: msg, kind: 'required' };
    issues.push({ field: fieldKey, part: 'province', message: msg, kind: 'required' });
  }

  const distName = districtLabel(s.province);
  if (!String(s.district || '').trim() || (s.province && !getDistricts(s.province).includes(s.district))) {
    const msg = `กรุณาเลือก${distName}${pLabel}`;
    parts.district = { message: msg, kind: 'required' };
    issues.push({ field: fieldKey, part: 'district', message: msg, kind: 'required' });
  }

  const subName = subdistrictLabel(s.province);
  if (
    !String(s.subdistrict || '').trim() ||
    !isKnownLocation(s.province, s.district, s.subdistrict)
  ) {
    const msg = `กรุณาเลือก${subName}${pLabel}`;
    parts.subdistrict = { message: msg, kind: 'required' };
    issues.push({ field: fieldKey, part: 'subdistrict', message: msg, kind: 'required' });
  }

  const zip = String(s.postalCode || '').trim();
  if (!zip) {
    const msg = `กรุณากรอกรหัสไปรษณีย์ 5 หลัก${pLabel}`;
    parts.postalCode = { message: msg, kind: 'required' };
    issues.push({ field: fieldKey, part: 'postalCode', message: msg, kind: 'required' });
  } else if (!isValidPostalCode(zip)) {
    const msg = 'รหัสไปรษณีย์ต้องเป็นตัวเลข 5 หลัก (เช่น 10200 หรือ 12120)';
    parts.postalCode = { message: msg, kind: 'format' };
    issues.push({ field: fieldKey, part: 'postalCode', message: msg, kind: 'format' });
  }

  return { parts, issues };
}

/** Return the single top-level step validation issue array for validateStep(). */
export function validateAddressField(state, { fieldKey, emptyLabel }) {
  const { issues } = inspectAddressState(state);
  if (!issues.length) return [];
  const formatIssue = issues.find((i) => i.kind === 'format');
  const first = formatIssue || issues[0];
  return [{
    field: fieldKey,
    message: first.message || emptyLabel,
    kind: first.kind
  }];
}

/** Create a searchable dropdown combobox bound to an address location list. */
function createSearchableCombo({
  id,
  part,
  labelText,
  placeholder,
  options,
  value,
  readOnly = false,
  disabled = false,
  onCommit,
  onBlurPart,
  signal
}) {
  const wrap = el('div', 'application-field thai-addr-field');
  const label = el('label', '', labelText);
  label.htmlFor = id;

  const combo = el('div', 'thai-addr-combo');
  const input = el('input', 'application-input thai-addr-combo__input');
  input.type = 'text';
  input.id = id;
  input.autocomplete = 'off';
  input.placeholder = placeholder;
  input.dataset.addressPart = part;
  input.setAttribute('role', 'combobox');
  input.setAttribute('aria-autocomplete', 'list');
  input.setAttribute('aria-expanded', 'false');
  input.setAttribute('aria-controls', `${id}-listbox`);
  input.setAttribute('aria-required', 'true');
  input.value = value || '';

  const toggle = el('button', 'thai-addr-combo__toggle', '▾');
  toggle.type = 'button';
  toggle.tabIndex = -1;
  toggle.setAttribute('aria-label', `แสดงรายการ${labelText.replace(/\s*\*$/, '')}`);

  const menu = el('ul', 'thai-addr-combo__menu');
  menu.id = `${id}-listbox`;
  menu.setAttribute('role', 'listbox');
  menu.hidden = true;

  let currentOptions = [...options];
  let committedValue = value || '';
  let filtered = [];
  let activeIndex = -1;

  const isLocked = () => readOnly || disabled || currentOptions.length === 0;

  function syncDisabled() {
    const locked = isLocked();
    input.disabled = disabled || (!readOnly && currentOptions.length === 0);
    input.readOnly = readOnly;
    toggle.disabled = locked;
    combo.classList.toggle('is-disabled', input.disabled || readOnly);
  }

  function closeMenu({ revert = false } = {}) {
    menu.hidden = true;
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
    activeIndex = -1;
    if (revert) input.value = committedValue;
  }

  function renderMenu(query) {
    filtered = filterLocationOptions(currentOptions, query);
    menu.replaceChildren();
    if (!filtered.length) {
      activeIndex = -1;
      menu.append(el('li', 'thai-addr-combo__empty', 'ไม่พบข้อมูลที่ตรงกับคำค้น'));
      return;
    }
    if (activeIndex >= filtered.length) activeIndex = 0;
    filtered.forEach((item, idx) => {
      const li = el('li', 'thai-addr-combo__option', item);
      li.id = `${id}-opt-${idx}`;
      li.setAttribute('role', 'option');
      li.dataset.value = item;
      li.setAttribute('aria-selected', String(item === committedValue));
      if (idx === activeIndex) li.classList.add('is-active');
      li.addEventListener('mousedown', (event) => {
        event.preventDefault();
        selectItem(item);
      });
      li.addEventListener('click', () => {
        selectItem(item);
      });
      menu.append(li);
    });
    if (activeIndex >= 0 && filtered[activeIndex]) {
      input.setAttribute('aria-activedescendant', `${id}-opt-${activeIndex}`);
    }
  }

  function openMenu(query = '') {
    if (isLocked()) return;
    renderMenu(query);
    menu.hidden = false;
    input.setAttribute('aria-expanded', 'true');
  }

  function selectItem(item) {
    committedValue = item;
    input.value = item;
    closeMenu();
    onCommit?.(item);
  }

  function findExactMatch(rawText) {
    const trimmed = String(rawText || '').trim();
    if (!trimmed) return null;
    const direct = currentOptions.find((item) => item === trimmed);
    if (direct) return direct;
    const stripped = trimmed.replace(/^(?:จังหวัด|จ\.|เขต|อำเภอ|อ\.|แขวง|ตำบล|ต\.)\s*/i, '');
    return currentOptions.find((item) => item === stripped) || null;
  }

  input.addEventListener('focus', () => {
    if (isLocked()) return;
    // Show full list when opening on an already committed value so user can browse or type to filter.
    openMenu(input.value === committedValue ? '' : input.value);
  });

  input.addEventListener('click', () => {
    if (isLocked()) return;
    if (menu.hidden) openMenu(input.value === committedValue ? '' : input.value);
  });

  input.addEventListener('input', () => {
    if (isLocked()) return;
    activeIndex = 0;
    openMenu(input.value);
    const exact = findExactMatch(input.value);
    if (!input.value.trim() && committedValue) {
      committedValue = '';
      onCommit?.('');
    } else if (exact && exact !== committedValue && currentOptions.filter((o) => o.includes(exact)).length === 1) {
      committedValue = exact;
      onCommit?.(exact);
    }
  });

  input.addEventListener('change', () => {
    if (isLocked()) return;
    const exact = findExactMatch(input.value);
    if (exact) {
      if (exact !== committedValue) selectItem(exact);
      else input.value = exact;
    } else if (!input.value.trim()) {
      committedValue = '';
      closeMenu();
      onCommit?.('');
    }
  });

  input.addEventListener('keydown', (event) => {
    if (isLocked()) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (menu.hidden) {
        activeIndex = 0;
        openMenu(input.value === committedValue ? '' : input.value);
      } else if (filtered.length) {
        activeIndex = (activeIndex + 1) % filtered.length;
        renderMenu(input.value === committedValue ? '' : input.value);
      }
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (menu.hidden) {
        activeIndex = Math.max(filtered.length - 1, 0);
        openMenu(input.value === committedValue ? '' : input.value);
      } else if (filtered.length) {
        activeIndex = (activeIndex - 1 + filtered.length) % filtered.length;
        renderMenu(input.value === committedValue ? '' : input.value);
      }
    } else if (event.key === 'Enter' && !menu.hidden) {
      event.preventDefault();
      const chosen = (activeIndex >= 0 && filtered[activeIndex]) || findExactMatch(input.value);
      if (chosen) selectItem(chosen);
    } else if (event.key === 'Escape' && !menu.hidden) {
      event.preventDefault();
      closeMenu({ revert: true });
    }
  });

  input.addEventListener('blur', () => {
    const exact = findExactMatch(input.value);
    if (exact && exact !== committedValue) {
      selectItem(exact);
    } else {
      closeMenu({ revert: true });
    }
    onBlurPart?.(part);
  });

  toggle.addEventListener('mousedown', (event) => {
    event.preventDefault();
  });

  toggle.addEventListener('click', () => {
    if (isLocked()) return;
    if (menu.hidden) {
      input.focus();
      openMenu('');
    } else {
      closeMenu({ revert: true });
    }
  });

  if (typeof document !== 'undefined') {
    const onDocDown = (event) => {
      if (!combo.contains(event.target) && !menu.hidden) {
        closeMenu({ revert: true });
      }
    };
    document.addEventListener('mousedown', onDocDown, signal ? { signal } : undefined);
  }

  combo.append(input, toggle, menu);
  const errorEl = el('p', 'application-field-error');
  errorEl.id = `${id}-error`;
  errorEl.hidden = true;
  wrap.append(label, combo, errorEl);
  syncDisabled();

  return {
    wrap,
    label,
    input,
    errorEl,
    setOptions(nextOptions, nextValue = '') {
      currentOptions = [...nextOptions];
      committedValue = nextValue || '';
      input.value = committedValue;
      closeMenu();
      syncDisabled();
    },
    setValue(nextValue = '') {
      committedValue = nextValue || '';
      input.value = committedValue;
      closeMenu();
    },
    setLabelText(nextText) {
      label.textContent = nextText;
      toggle.setAttribute('aria-label', `แสดงรายการ${nextText.replace(/\s*\*$/, '')}`);
    },
    setError(message) {
      if (message) {
        errorEl.textContent = message;
        errorEl.hidden = false;
        input.setAttribute('aria-invalid', 'true');
        input.setAttribute('aria-describedby', errorEl.id);
      } else {
        errorEl.textContent = '';
        errorEl.hidden = true;
        input.removeAttribute('aria-invalid');
        input.removeAttribute('aria-describedby');
      }
    }
  };
}

/**
 * Render an 8-part structured Thai address form (house number, optional moo/soi/road,
 * searchable province, district/khet, subdistrict/khwaeng, and 5-digit postal code).
 */
export function renderThaiAddressField({
  parent,
  fieldKey,
  title,
  state,
  readOnly = false,
  disabled = false,
  touched = false,
  serverErrors = [],
  signal,
  onSyncDraft,
  onFieldTouch
}) {
  const container = el('fieldset', 'thai-addr-group');
  container.id = `application-${fieldKey}`;
  container.dataset.field = fieldKey;

  const legend = el('legend', 'thai-addr-group__legend', `${title} *`);
  container.append(legend);

  let legacyNotice = null;
  if (state.legacyRaw && !isAddressStateComplete(state)) {
    legacyNotice = el(
      'p',
      'application-warning thai-addr-legacy-notice',
      `ที่อยู่เดิมที่บันทึกไว้: ${state.legacyRaw} · กรุณากรอกข้อมูลในช่องแบบแยกส่วนให้ครบถ้วน`
    );
    container.append(legacyNotice);
  }

  const touchedParts = new Set();
  const grid = el('div', 'thai-addr-grid');

  const baseId = `application-${fieldKey}`;

  function createTextPart(part, labelText, placeholder, required) {
    const wrap = el('div', 'application-field thai-addr-field');
    const id = `${baseId}-${part}`;
    const label = el('label', '', labelText);
    label.htmlFor = id;
    const input = el('input', 'application-input');
    input.type = 'text';
    input.id = id;
    input.placeholder = placeholder;
    input.dataset.addressPart = part;
    input.value = state[part] || '';
    input.readOnly = readOnly;
    input.disabled = disabled;
    input.setAttribute('aria-required', String(required));
    const errorEl = el('p', 'application-field-error');
    errorEl.id = `${id}-error`;
    errorEl.hidden = true;
    wrap.append(label, input, errorEl);
    return { wrap, input, errorEl };
  }

  const houseField = createTextPart('houseNo', 'บ้านเลขที่ *', 'เช่น 99/1', true);
  houseField.input.maxLength = 120;

  const mooField = createTextPart('moo', 'หมู่', 'เช่น 18 (ถ้ามี)', false);
  mooField.input.maxLength = 40;

  const soiField = createTextPart('soi', 'ซอย', 'เช่น คลองหลวง 5 (ถ้ามี)', false);
  soiField.input.maxLength = 120;

  const roadField = createTextPart('road', 'ถนน', 'เช่น พหลโยธิน (ถ้ามี)', false);
  roadField.input.maxLength = 120;

  const provinceCombo = createSearchableCombo({
    id: `${baseId}-province`,
    part: 'province',
    labelText: 'จังหวัด *',
    placeholder: 'พิมพ์ค้นหาจังหวัด…',
    options: PROVINCES,
    value: state.province,
    readOnly,
    disabled,
    signal,
    onCommit(nextProvince) {
      state.province = nextProvince;
      state.district = '';
      state.subdistrict = '';
      state.postalCode = '';
      districtCombo.setLabelText(`${districtLabel(nextProvince)} *`);
      subdistrictCombo.setLabelText(`${subdistrictLabel(nextProvince)} *`);
      districtCombo.setOptions(getDistricts(nextProvince), '');
      subdistrictCombo.setOptions([], '');
      postalField.input.value = '';
      postalHint.textContent = 'รหัสไปรษณีย์ตัวเลข 5 หลัก (เติมอัตโนมัติเมื่อเลือก' + subdistrictLabel(nextProvince) + ')';
      touchedParts.add('province');
      syncStateAndErrors();
    },
    onBlurPart(part) {
      touchedParts.add(part);
      onFieldTouch?.();
      refreshErrors();
    }
  });

  const districtCombo = createSearchableCombo({
    id: `${baseId}-district`,
    part: 'district',
    labelText: `${districtLabel(state.province)} *`,
    placeholder: 'พิมพ์ค้นหาเขต/อำเภอ…',
    options: getDistricts(state.province),
    value: state.district,
    readOnly,
    disabled,
    signal,
    onCommit(nextDistrict) {
      state.district = nextDistrict;
      state.subdistrict = '';
      state.postalCode = '';
      subdistrictCombo.setOptions(getSubdistricts(state.province, nextDistrict), '');
      postalField.input.value = '';
      touchedParts.add('district');
      syncStateAndErrors();
    },
    onBlurPart(part) {
      touchedParts.add(part);
      onFieldTouch?.();
      refreshErrors();
    }
  });

  const subdistrictCombo = createSearchableCombo({
    id: `${baseId}-subdistrict`,
    part: 'subdistrict',
    labelText: `${subdistrictLabel(state.province)} *`,
    placeholder: 'พิมพ์ค้นหาแขวง/ตำบล…',
    options: getSubdistricts(state.province, state.district),
    value: state.subdistrict,
    readOnly,
    disabled,
    signal,
    onCommit(nextSub) {
      state.subdistrict = nextSub;
      const zips = getZipcodes(state.province, state.district, nextSub);
      if (zips.length) {
        state.postalCode = zips[0];
        postalField.input.value = zips[0];
      }
      if (zips.length > 1) {
        postalHint.textContent = `รหัสไปรษณีย์ที่เป็นไปได้: ${zips.join(', ')}`;
      } else {
        postalHint.textContent = 'รหัสไปรษณีย์ตัวเลข 5 หลัก';
      }
      touchedParts.add('subdistrict');
      syncStateAndErrors();
    },
    onBlurPart(part) {
      touchedParts.add(part);
      onFieldTouch?.();
      refreshErrors();
    }
  });

  const postalField = createTextPart('postalCode', 'รหัสไปรษณีย์ *', 'เช่น 12120', true);
  postalField.input.inputMode = 'numeric';
  postalField.input.maxLength = 5;
  postalField.input.pattern = '[0-9]{5}';
  const postalHint = el('p', 'application-help', 'รหัสไปรษณีย์ตัวเลข 5 หลัก (เติมอัตโนมัติเมื่อเลือกแขวง/ตำบล)');
  postalField.wrap.append(postalHint);

  const serverErrorEl = el('p', 'application-field-error');
  serverErrorEl.id = `${baseId}-server-error`;
  serverErrorEl.hidden = true;

  function setTextPartError(textField, msg) {
    if (msg) {
      textField.errorEl.textContent = msg;
      textField.errorEl.hidden = false;
      textField.input.setAttribute('aria-invalid', 'true');
      textField.input.setAttribute('aria-describedby', textField.errorEl.id);
    } else {
      textField.errorEl.textContent = '';
      textField.errorEl.hidden = true;
      textField.input.removeAttribute('aria-invalid');
      textField.input.removeAttribute('aria-describedby');
    }
  }

  let showAllTouched = touched;

  function refreshErrors(forceShow = false) {
    if (forceShow) showAllTouched = true;
    if (readOnly) {
      setTextPartError(houseField, '');
      provinceCombo.setError('');
      districtCombo.setError('');
      subdistrictCombo.setError('');
      setTextPartError(postalField, '');
      serverErrorEl.hidden = true;
      return;
    }
    const { parts } = inspectAddressState(state);
    const shouldShow = (part) => {
      const issue = parts[part];
      if (!issue) return '';
      return issue.kind === 'format' || showAllTouched || touchedParts.has(part) ? issue.message : '';
    };
    setTextPartError(houseField, shouldShow('houseNo'));
    provinceCombo.setError(shouldShow('province'));
    districtCombo.setError(shouldShow('district'));
    subdistrictCombo.setError(shouldShow('subdistrict'));
    setTextPartError(postalField, shouldShow('postalCode'));
    const srv = Array.isArray(serverErrors) ? serverErrors.filter(Boolean) : [];
    if (srv.length) {
      serverErrorEl.textContent = srv.join(' · ');
      serverErrorEl.hidden = false;
    } else {
      serverErrorEl.textContent = '';
      serverErrorEl.hidden = true;
    }
  }

  function syncStateAndErrors() {
    const complete = isAddressStateComplete(state);
    if (complete && legacyNotice) {
      legacyNotice.remove();
      legacyNotice = null;
      state.legacyRaw = '';
    }
    const formatted = complete ? formatThaiAddress(state) : '';
    refreshErrors();
    onSyncDraft?.(formatted, state);
  }

  houseField.input.addEventListener('input', () => {
    if (readOnly) return;
    state.houseNo = houseField.input.value;
    syncStateAndErrors();
  });
  houseField.input.addEventListener('blur', () => {
    if (readOnly) return;
    touchedParts.add('houseNo');
    onFieldTouch?.();
    refreshErrors();
  });

  for (const [partName, textPart] of [['moo', mooField], ['soi', soiField], ['road', roadField]]) {
    textPart.input.addEventListener('input', () => {
      if (readOnly) return;
      state[partName] = textPart.input.value;
      syncStateAndErrors();
    });
  }

  postalField.input.addEventListener('input', () => {
    if (readOnly) return;
    state.postalCode = postalField.input.value;
    touchedParts.add('postalCode');
    syncStateAndErrors();
  });
  postalField.input.addEventListener('blur', () => {
    if (readOnly) return;
    touchedParts.add('postalCode');
    onFieldTouch?.();
    refreshErrors();
  });

  grid.append(
    houseField.wrap,
    mooField.wrap,
    soiField.wrap,
    roadField.wrap,
    provinceCombo.wrap,
    districtCombo.wrap,
    subdistrictCombo.wrap,
    postalField.wrap
  );
  container.append(grid, serverErrorEl);
  parent.append(container);
  refreshErrors();

  return {
    container,
    primaryFocusEl: houseField.input,
    applyState(nextState) {
      const src = nextState || {};
      state.houseNo = src.houseNo || '';
      state.moo = src.moo || '';
      state.soi = src.soi || '';
      state.road = src.road || '';
      state.province = src.province || '';
      state.district = src.district || '';
      state.subdistrict = src.subdistrict || '';
      state.postalCode = src.postalCode || '';
      state.legacyRaw = src.legacyRaw || '';
      houseField.input.value = state.houseNo;
      mooField.input.value = state.moo;
      soiField.input.value = state.soi;
      roadField.input.value = state.road;
      provinceCombo.setValue(state.province);
      districtCombo.setLabelText(`${districtLabel(state.province)} *`);
      districtCombo.setOptions(getDistricts(state.province), state.district);
      subdistrictCombo.setLabelText(`${subdistrictLabel(state.province)} *`);
      subdistrictCombo.setOptions(getSubdistricts(state.province, state.district), state.subdistrict);
      postalField.input.value = state.postalCode;
      syncStateAndErrors();
    },
    refreshErrors
  };
}
