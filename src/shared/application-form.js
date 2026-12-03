// Data-only form contract shared by the browser, preview and backend.
// No credits, repeat rules or verified university facts are inferred here.
const GROUPS=Object.freeze({
  '61':[['CS101'],['CS102'],['CS111'],['CS213','CS216'],['CS251'],['CS264']],
  '66':[['CS100'],['CS101'],['CS102'],['CS111'],['CS213','CS216'],['CS251'],['CS261']]
});
const EXTRAS=Object.freeze({'61':['CS384','CS266','CS322','CS348'],'66':['CS180','CS262','CS331','CS240']});
const GRADES=Object.freeze([['4','A'],['3.5','B+'],['3','B'],['2.5','C+'],['2','C'],['1.5','D+'],['1','D'],['0','F']]);
const MAJORS=Object.freeze([
  ['CIS','คอมพิวเตอร์และวิทยาการสารสนเทศ (CIS) · ภาคปกติ ศูนย์รังสิต'],
  ['ACS','คอมพิวเตอร์ประยุกต์ (ACS) · ภาคพิเศษ ศูนย์รังสิต']
]);
const POSITIONS=Object.freeze([
  ['FRONTEND','Web front-end developer'],['BACKEND','Back-end developer'],['IOS','iOS developer'],
  ['ANDROID','Android developer'],['FULLSTACK','Full stack developer'],['SYSTEM','System engineer (Network / Security)'],
  ['SOFTWARE','Software engineer'],['BA','Business analyst'],['UI_UX','UI / UX Designer'],['DATA','Data scientist / Data engineer']
]);
const ACKNOWLEDGEMENTS=Object.freeze(['program','required_courses','additional_courses','preplacement','gpax','conduct','terms']);
const DECLARED_IDENTITY=Object.freeze(['name_prefix','thai_full_name','english_full_name']);
const REQUIRED_FILE_KINDS=Object.freeze(['photo','transcript','resume']);
const GUARDIAN_RELATIONSHIPS=Object.freeze(['มารดา','บิดา','ญาติ','อื่น ๆ']);
const EMAIL=/^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const THAI_CHAR=/[\u0E00-\u0E7F]/;
const THAI_NAME=/^[\u0E00-\u0E7F\s.-]+$/;
const ENGLISH_CHAR=/[A-Za-z]/;
const ENGLISH_NAME=/^[A-Za-z\s.'-]+$/;
const PHONE_RAW=/^[+\d\s()-]+$/;
const PHONE_NORMALIZED=/^\+?\d{7,15}$/;

function isThaiName(value) {
  if (typeof value !== 'string') return false;
  const v = value.trim();
  return v.length > 0 && THAI_CHAR.test(v) && THAI_NAME.test(v);
}

function isEnglishName(value) {
  if (typeof value !== 'string') return false;
  const v = value.trim();
  return v.length > 0 && ENGLISH_CHAR.test(v) && ENGLISH_NAME.test(v);
}

function isValidPhone(value) {
  if (typeof value !== 'string') return false;
  const v = value.trim();
  if (!v || !PHONE_RAW.test(v)) return false;
  return PHONE_NORMALIZED.test(v.replace(/[ ()-]/g, ''));
}

function splitFullName(fullName) {
  if (typeof fullName !== 'string') return { first: '', last: '' };
  const trimmed = fullName.trim().replace(/\s+/g, ' ');
  if (!trimmed) return { first: '', last: '' };
  const space = trimmed.indexOf(' ');
  if (space < 0) return { first: trimmed, last: '' };
  return { first: trimmed.slice(0, space), last: trimmed.slice(space + 1).trim() };
}

function joinFullName(first, last) {
  return [typeof first === 'string' ? first.trim() : '', typeof last === 'string' ? last.trim() : '']
    .filter(Boolean)
    .join(' ');
}

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function expectedDocumentFormat(kind, studentNumber) {
  const id = typeof studentNumber === 'string' && studentNumber.trim() ? studentNumber.trim() : '<รหัสนักศึกษา>';
  if (kind === 'photo') return `${id}.jpg หรือ ${id}.png`;
  if (kind === 'resume') return `CV-${id}.pdf`;
  if (kind === 'transcript') return `Transcript-${id}.pdf`;
  if (kind === 'conduct') return `conduct-${id}.pdf`;
  return `${id}.pdf`;
}

function validateDocumentFilename(kind, filename, studentNumber) {
  const name = typeof filename === 'string' ? filename.trim() : '';
  const id = typeof studentNumber === 'string' ? studentNumber.trim() : '';
  const expected = expectedDocumentFormat(kind, id);
  if (!name) return { valid: false, expected };
  if (!id) {
    const extOk = kind === 'photo' ? /\.(?:jpe?g|png)$/i.test(name) : /\.pdf$/i.test(name);
    return { valid: extOk, expected };
  }
  const escaped = escapeRegExp(id);
  let pattern;
  if (kind === 'photo') pattern = new RegExp(`^${escaped}\\.(?:jpe?g|png)$`, 'i');
  else if (kind === 'transcript') pattern = new RegExp(`^transcript-${escaped}\\.pdf$`, 'i');
  else if (kind === 'resume') pattern = new RegExp(`^cv-${escaped}\\.pdf$`, 'i');
  else if (kind === 'conduct') pattern = new RegExp(`^(?:conduct-)?${escaped}\\.pdf$`, 'i');
  else return { valid: false, expected };
  return { valid: pattern.test(name), expected };
}

function computeCoreGroupGpa({ curriculum, alternative, courseAttempts = [], credits = null } = {}) {
  const groups = GROUPS[curriculum] || [];
  const totalRequired = groups.length;
  if (!totalRequired) {
    return { complete: false, count: 0, totalRequired: 0, gpa: null, exactGpa: null, allAtLeastC: false, belowCCodes: [], missingCodes: [] };
  }
  let weightedSum = 0;
  let totalWeight = 0;
  let count = 0;
  const missingCodes = [];
  const belowCCodes = [];
  for (const group of groups) {
    const code = group.length > 1 ? alternative : group[0];
    if (!code || !group.includes(code)) {
      missingCodes.push(group.join('/'));
      continue;
    }
    const validAttempts = (courseAttempts || [])
      .filter((item) => item && item.code === code && item.points !== null && item.points !== '' && item.points !== undefined)
      .map((item) => Number(item.points))
      .filter((pts) => Number.isFinite(pts) && pts >= 0 && pts <= 4);
    if (!validAttempts.length) {
      missingCodes.push(code);
      continue;
    }
    const best = Math.max(...validAttempts);
    count += 1;
    if (best < 2) belowCCodes.push(code);
    const weight = Number(credits?.[code]);
    const effectiveWeight = Number.isFinite(weight) && weight > 0 ? weight : 3;
    weightedSum += best * effectiveWeight;
    totalWeight += effectiveWeight;
  }
  const complete = missingCodes.length === 0 && count === totalRequired && totalWeight > 0;
  const average = complete ? weightedSum / totalWeight : null;
  return {
    complete,
    count,
    totalRequired,
    gpa: average !== null ? average.toFixed(2) : null,
    exactGpa: average !== null ? average.toFixed(4) : null,
    allAtLeastC: complete && belowCCodes.length === 0,
    belowCCodes,
    missingCodes
  };
}

function reportingTermOptions(cycleName = '', fallbackYear = new Date().getFullYear() + 543) {
  const match = typeof cycleName === 'string' ? cycleName.match(/\b(25\d{2})\b/) : null;
  const baseYear = match ? Number(match[1]) : (Number.isInteger(fallbackYear) ? fallbackYear : 2569);
  const options = [];
  for (const year of [baseYear, baseYear - 1]) {
    options.push([`3/${year}`, `3/${year} (ภาคฤดูร้อน)`]);
    options.push([`2/${year}`, `2/${year}`]);
    options.push([`1/${year}`, `1/${year}`]);
  }
  return options;
}

module.exports={
  FORM_VERSION:2,
  GROUPS,
  EXTRAS,
  GRADES,
  MAJORS,
  POSITIONS,
  ACKNOWLEDGEMENTS,
  DECLARED_IDENTITY,
  REQUIRED_FILE_KINDS,
  GUARDIAN_RELATIONSHIPS,
  EMAIL,
  isThaiName,
  isEnglishName,
  isValidPhone,
  splitFullName,
  joinFullName,
  expectedDocumentFormat,
  validateDocumentFilename,
  computeCoreGroupGpa,
  reportingTermOptions
};
