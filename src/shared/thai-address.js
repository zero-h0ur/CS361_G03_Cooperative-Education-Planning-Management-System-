const RAW_DATA = require('./thai-address-data.json');

const TREE = new Map();
const PROVINCES = [];

for (const [province, districts] of RAW_DATA) {
  PROVINCES.push(province);
  const districtMap = new Map();
  for (const [district, subdistricts] of districts) {
    const subMap = new Map();
    for (const [subdistrict, zipCsv] of subdistricts) {
      const zips = zipCsv ? zipCsv.split(',').filter(Boolean) : [];
      subMap.set(subdistrict, zips);
    }
    districtMap.set(district, subMap);
  }
  TREE.set(province, districtMap);
}

function isBangkok(province) {
  return String(province || '').trim() === 'กรุงเทพมหานคร';
}

function districtLabel(province) {
  return isBangkok(province) ? 'เขต' : 'อำเภอ';
}

function subdistrictLabel(province) {
  return isBangkok(province) ? 'แขวง' : 'ตำบล';
}

function getDistricts(province) {
  const districtMap = TREE.get(String(province || '').trim());
  return districtMap ? Array.from(districtMap.keys()) : [];
}

function getSubdistricts(province, district) {
  const districtMap = TREE.get(String(province || '').trim());
  const subMap = districtMap?.get(String(district || '').trim());
  return subMap ? Array.from(subMap.keys()) : [];
}

function getZipcodes(province, district, subdistrict) {
  const districtMap = TREE.get(String(province || '').trim());
  const subMap = districtMap?.get(String(district || '').trim());
  const zips = subMap?.get(String(subdistrict || '').trim());
  return zips ? [...zips] : [];
}

function isKnownLocation(province, district, subdistrict) {
  const districtMap = TREE.get(String(province || '').trim());
  const subMap = districtMap?.get(String(district || '').trim());
  return Boolean(subMap && subMap.has(String(subdistrict || '').trim()));
}

function normalizeQuery(text) {
  return String(text || '')
    .trim()
    .toLowerCase()
    .replace(/^(?:จังหวัด|จ\.|เขต|อำเภอ|อ\.|แขวง|ตำบล|ต\.)\s*/i, '');
}

function filterLocationOptions(items, query) {
  const raw = String(query || '').trim().toLowerCase();
  const q = normalizeQuery(query);
  if (!raw && !q) return [...items];
  return items.filter((item) => {
    const lower = String(item).toLowerCase();
    return lower.includes(raw) || (q && lower.includes(q));
  });
}

function isValidPostalCode(postalCode) {
  return /^\d{5}$/.test(String(postalCode || '').trim());
}

function normalizeStreetPart(value, prefixPattern, outPrefix) {
  const cleaned = String(value || '').trim().replace(/\s+/g, ' ').replace(prefixPattern, '').trim();
  return cleaned ? `${outPrefix}${cleaned}` : '';
}

function formatThaiAddress({ houseNo = '', moo = '', soi = '', road = '', extra = '', province = '', district = '', subdistrict = '', postalCode = '' } = {}) {
  const house = String(houseNo || '').trim().replace(/\s+/g, ' ');
  const mooText = normalizeStreetPart(moo, /^(?:หมู่ที่|หมู่|ม\.)\s*/i, 'หมู่ ');
  const soiText = normalizeStreetPart(soi, /^(?:ซอย|ซ\.)\s*/i, 'ซอย');
  const roadText = normalizeStreetPart(road, /^(?:ถนน|ถ\.)\s*/i, 'ถนน');
  const detail = (!mooText && !soiText && !roadText) ? String(extra || '').trim().replace(/\s+/g, ' ') : '';
  const prov = String(province || '').trim();
  const dist = String(district || '').trim();
  const sub = String(subdistrict || '').trim();
  const zip = String(postalCode || '').trim();
  if (!house || !prov || !dist || !sub || !zip) return '';
  const subText = `${subdistrictLabel(prov)}${sub}`;
  const distText = `${districtLabel(prov)}${dist}`;
  const provText = isBangkok(prov) ? prov : `จังหวัด${prov}`;
  return [house, mooText, soiText, roadText, detail, subText, distText, provText, zip].filter(Boolean).join(' ');
}

function splitStreetParts(prefix) {
  const text = String(prefix || '').trim().replace(/\s+/g, ' ');
  if (!text) return { houseNo: '', moo: '', soi: '', road: '' };
  const matches = [...text.matchAll(/\s+(หมู่ที่|หมู่|ม\.|ซอย|ซ\.|ถนน|ถ\.)\s*/g)];
  if (!matches.length) return { houseNo: text, moo: '', soi: '', road: '' };
  const houseNo = text.slice(0, matches[0].index).trim();
  const result = { houseNo: houseNo || text, moo: '', soi: '', road: '' };
  if (!houseNo) return result;
  for (let i = 0; i < matches.length; i++) {
    const m = matches[i];
    const marker = m[1];
    const start = m.index + m[0].length;
    const end = i + 1 < matches.length ? matches[i + 1].index : text.length;
    const val = text.slice(start, end).trim();
    if (!val) continue;
    if (/^(?:หมู่ที่|หมู่|ม\.)$/.test(marker)) result.moo = val;
    else if (/^(?:ซอย|ซ\.)$/.test(marker)) result.soi = val;
    else if (/^(?:ถนน|ถ\.)$/.test(marker)) result.road = val;
  }
  return result;
}

function parseThaiAddress(raw) {
  const text = typeof raw === 'string' ? raw.trim().replace(/\s+/g, ' ') : '';
  const empty = { structured: false, houseNo: '', moo: '', soi: '', road: '', province: '', district: '', subdistrict: '', postalCode: '', raw: text };
  if (!text) return empty;
  const match = text.match(/^(.*?)\s+(?:แขวง|ตำบล|ต\.)([^\s]+)\s+(?:เขต|อำเภอ|อ\.)([^\s]+)\s+(?:จังหวัด|จ\.)?([^\s]+)\s+(\d{5})$/);
  if (!match) return empty;
  const [, streetRaw, subdistrict, district, province, postalCode] = match;
  if (!isKnownLocation(province, district, subdistrict)) return empty;
  const { houseNo, moo, soi, road } = splitStreetParts(streetRaw);
  if (!houseNo) return empty;
  return {
    structured: true,
    houseNo,
    moo,
    soi,
    road,
    province,
    district,
    subdistrict,
    postalCode,
    raw: text
  };
}

module.exports = {
  PROVINCES: Object.freeze(PROVINCES),
  isBangkok,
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
};
