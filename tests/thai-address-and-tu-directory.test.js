/** @jest-environment jsdom */
const thaiAddress = require('../src/shared/thai-address');
const { createDirectoryClient } = require('../tmp/frontend-test-modules/directory-client.cjs');

describe('thai-address shared helpers', () => {
  test('contains all 77 Thai provinces and resolves Bangkok vs provincial labels cleanly', () => {
    expect(thaiAddress.PROVINCES).toHaveLength(77);
    expect(thaiAddress.districtLabel('กรุงเทพมหานคร')).toBe('เขต');
    expect(thaiAddress.subdistrictLabel('กรุงเทพมหานคร')).toBe('แขวง');
    expect(thaiAddress.districtLabel('ปทุมธานี')).toBe('อำเภอ');
    expect(thaiAddress.subdistrictLabel('ปทุมธานี')).toBe('ตำบล');
  });

  test('filters locations while stripping common prefixes and formats/parses both optional and populated extra', () => {
    expect(thaiAddress.filterLocationOptions(['กรุงเทพมหานคร', 'นนทบุรี'], 'จังหวัดกรุงเทพ')).toEqual(['กรุงเทพมหานคร']);
    expect(thaiAddress.getZipcodes('กรุงเทพมหานคร', 'พระนคร', 'พระบรมมหาราชวัง')).toEqual(['10200']);

    const full = thaiAddress.formatThaiAddress({
      houseNo: '99/1',
      moo: '18',
      soi: 'คลองหลวง 5',
      road: 'ถนนพหลโยธิน',
      province: 'ปทุมธานี',
      district: 'คลองหลวง',
      subdistrict: 'คลองหนึ่ง',
      postalCode: '12120'
    });
    expect(full).toBe('99/1 หมู่ 18 ซอยคลองหลวง 5 ถนนพหลโยธิน ตำบลคลองหนึ่ง อำเภอคลองหลวง จังหวัดปทุมธานี 12120');
    expect(thaiAddress.parseThaiAddress(full)).toMatchObject({
      structured: true,
      houseNo: '99/1',
      moo: '18',
      soi: 'คลองหลวง 5',
      road: 'พหลโยธิน',
      province: 'ปทุมธานี',
      district: 'คลองหลวง',
      subdistrict: 'คลองหนึ่ง',
      postalCode: '12120'
    });

    const fixtureAddr = '99/1 หมู่ 18 ถนนพหลโยธิน ตำบลคลองหนึ่ง อำเภอคลองหลวง จังหวัดปทุมธานี 12120';
    expect(thaiAddress.parseThaiAddress(fixtureAddr)).toMatchObject({
      structured: true,
      houseNo: '99/1',
      moo: '18',
      soi: '',
      road: 'พหลโยธิน',
      province: 'ปทุมธานี',
      district: 'คลองหลวง',
      subdistrict: 'คลองหนึ่ง',
      postalCode: '12120'
    });

    const minimal = thaiAddress.formatThaiAddress({
      houseNo: '12/3',
      province: 'กรุงเทพมหานคร',
      district: 'พระนคร',
      subdistrict: 'พระบรมมหาราชวัง',
      postalCode: '10200'
    });
    expect(minimal).toBe('12/3 แขวงพระบรมมหาราชวัง เขตพระนคร กรุงเทพมหานคร 10200');
    expect(thaiAddress.parseThaiAddress(minimal)).toMatchObject({
      structured: true,
      houseNo: '12/3',
      moo: '',
      soi: '',
      road: '',
      province: 'กรุงเทพมหานคร',
      district: 'พระนคร',
      subdistrict: 'พระบรมมหาราชวัง',
      postalCode: '10200'
    });
    expect(thaiAddress.parseThaiAddress('หอพักไม่แยกส่วน 123').structured).toBe(false);
  });
});

describe('directory-client TU bridge transport', () => {
  test('routes authenticated list and detail calls via /api/tu-proxy when isTuAuth() is true', async () => {
    const calls = [];
    const fetchImpl = jest.fn(async (url, init) => {
      calls.push({ url, headers: init.headers });
      return { ok: true, status: 200, json: async () => ({ items: [] }) };
    });

    const client = createDirectoryClient({
      apiBaseUrl: 'https://api.example.invalid',
      getAccessToken: async () => 'tu-jwt-token',
      isTuAuth: () => true,
      fetchImpl
    });

    await client.list({ q: 'tech', recruitingOnly: 'true' });
    await client.detail('14100000-0000-4000-8000-000000000001');

    expect(calls[0].url).toBe('https://api.example.invalid/api/tu-proxy/api/v3/directory/companies?q=tech&recruitingOnly=true');
    expect(calls[0].headers.Authorization).toBe('Bearer tu-jwt-token');
    expect(calls[1].url).toBe('https://api.example.invalid/api/tu-proxy/api/v3/directory/companies/14100000-0000-4000-8000-000000000001');
  });

  test('uses direct /api/v3/directory/companies when isTuAuth() is false', async () => {
    const fetchImpl = jest.fn(async () => ({ ok: true, status: 200, json: async () => ({ items: [] }) }));
    const client = createDirectoryClient({
      apiBaseUrl: 'https://api.example.invalid',
      getAccessToken: async () => 'cognito-token',
      isTuAuth: () => false,
      fetchImpl
    });

    await client.list({});
    expect(fetchImpl.mock.calls[0][0]).toBe('https://api.example.invalid/api/v3/directory/companies?');
  });
});
