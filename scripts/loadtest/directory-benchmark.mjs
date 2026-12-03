// Issue #195 benchmark. Creates its own loopback-only Windows PostgreSQL cluster.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { closeSync, mkdirSync, mkdtempSync, openSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import os from 'node:os';
import { isAbsolute, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { compileFunction } from 'node:vm';
import pg from 'pg';
import { readReviewedMigrations } from '../operations/reviewed-migrations.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const repositoryPath = 'src/db/repositories/directory-repository.js';
const before = '2629f15';
const cases = [
  ['first', 'page=1&pageSize=12'],
  ['deep', 'page=250&pageSize=12'],
  ['common', 'q=studio&page=3&pageSize=12'],
  ['selective', 'q=LT-00042&pageSize=12'],
  ['no-match', 'q=absent-928e&pageSize=12'],
  ['location', 'location=Bangkok&page=12&pageSize=12'],
  ['combined', 'q=studio&location=Bangkok&page=2&pageSize=12'],
  ['empty-page', 'q=LT-00042&page=3&pageSize=12'],
  ['literal', 'q=%25_%5C&pageSize=12'],
  ['private', 'q=PRIVATE-SYNTHETIC&pageSize=12'],
  ['legacy', 'q=LEGACY-SYNTHETIC&pageSize=12']
];
// A fixed interleaving, with repeated list/search/filter/paging requests.
const workload = [0, 2, 5, 3, 0, 6, 1, 2, 4, 5, 6, 8, 7, 0, 1, 2, 5, 0, 3, 6];
const settings = { requestsPerSecond: 40, poolSize: 4, warmupSeconds: 20, seconds: 60, timeoutMs: 5000 };
const require = createRequire(join(root, repositoryPath));
const hash = value => createHash('sha256').update(value).digest('hex');
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trimEnd();
const env = Object.fromEntries(Object.entries(process.env).filter(([key]) =>
  !/^(PG|AWS_|DB_|COED_|CO_ED_|TU_|AUTH_|.*DATABASE_URL$)/i.test(key)));

function repoAt(commit) {
  const source = git('show', `${commit}:${repositoryPath}`);
  const module = { exports: {} };
  compileFunction(source, ['require', 'module', 'exports'], { filename: repositoryPath })(require, module, module.exports);
  return { ...module.exports, sourceSha256: hash(source) };
}

async function reservePort() {
  const socket = createServer();
  socket.listen(0, '127.0.0.1');
  await once(socket, 'listening');
  const { port } = socket.address();
  await new Promise((resolve, reject) => socket.close(error => error ? reject(error) : resolve()));
  return port;
}

function cpuSnapshot(rootPid) {
  // Performance counters in 100 ns units, including PostgreSQL's background workers.
  const rows = JSON.parse(execFileSync('powershell.exe', [
    '-NoProfile', '-NonInteractive', '-Command',
    "ConvertTo-Json -InputObject @(Get-CimInstance Win32_Process -Filter \"Name='postgres.exe'\" | " +
      'Select-Object ProcessId,ParentProcessId,KernelModeTime,UserModeTime) -Compress'
  ], { encoding: 'utf8', windowsHide: true, timeout: 10000 }));
  assert.ok(rows.some(row => row.ProcessId === rootPid), 'Benchmark postmaster missing from CPU counters');
  const children = new Set([rootPid]);
  for (let i = 0; i < rows.length; i++) {
    const count = children.size;
    for (const row of rows) if (children.has(row.ParentProcessId)) children.add(row.ProcessId);
    if (count === children.size) break;
  }
  return Object.fromEntries(rows.filter(row => children.has(row.ProcessId)).map(row => {
    assert.ok(row.KernelModeTime != null && row.UserModeTime != null, 'CPU counter unavailable');
    return [row.ProcessId, (Number(row.KernelModeTime) + Number(row.UserModeTime)) / 10000];
  }));
}

async function loadFixture(owner) {
  await owner.query('CREATE ROLE coed_app LOGIN');
  await owner.query('CREATE TABLE schema_migrations(version text PRIMARY KEY, checksum text NOT NULL)');
  for (const row of readReviewedMigrations()) {
    await owner.query(row.sql);
    await owner.query('INSERT INTO schema_migrations VALUES ($1,$2)', [row.name, row.checksum]);
  }
  await owner.query(readFileSync(join(root, 'src/db/operations/v3-runtime-grants.sql'), 'utf8').replace(/^\\set[^\n]*\n/m, ''));
  await owner.query(readFileSync(new URL('./directory-benchmark-fixture.sql', import.meta.url), 'utf8'));
  return (await owner.query(`
    SELECT (SELECT count(*)::int FROM companies) AS companies,
           (SELECT count(*)::int FROM positions) AS positions,
           (SELECT md5(string_agg(to_jsonb(c)::text, ',' ORDER BY id)) FROM companies c) AS company_digest,
           (SELECT md5(string_agg(to_jsonb(p)::text, ',' ORDER BY id)) FROM positions p) AS position_digest
  `)).rows[0];
}

async function openApi(Repository, pool) {
  const { createApiServer } = createRequire(import.meta.url)('../../src/api/app.js');
  const server = createApiServer({ directoryRepository: new Repository({ pool }) });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return {
    url: `http://127.0.0.1:${server.address().port}/api/directory/companies?`,
    close: () => new Promise(resolve => { server.close(resolve); server.closeAllConnections(); })
  };
}

async function request(api, index, due = performance.now()) {
  try {
    const response = await fetch(api.url + cases[index][1], { signal: AbortSignal.timeout(settings.timeoutMs) });
    const body = await response.text();
    return { index, status: response.status, latencyMs: Math.round((performance.now() - due) * 1000) / 1000, body };
  } catch {
    return { index, status: 0, latencyMs: Math.round((performance.now() - due) * 1000) / 1000, body: '' };
  }
}

async function runLoad(api, seconds) {
  const start = performance.now();
  const tasks = [];
  for (let i = 0; i < seconds * settings.requestsPerSecond; i++) {
    const due = start + i * 1000 / settings.requestsPerSecond;
    if (due > performance.now()) await delay(due - performance.now());
    tasks.push(request(api, workload[i % workload.length], due));
  }
  const results = await Promise.all(tasks);
  return {
    elapsedSeconds: (performance.now() - start) / 1000,
    requests: results.map(({ index, status, latencyMs }) => [index, status, latencyMs])
  };
}

async function inspect(repo, pool) {
  const plans = {};
  for (const index of [0, 1, 2, 3, 4, 5, 6]) {
    const queries = [];
    const repository = new repo.DirectoryRepository({
      pool: { query: async (sql, params) => { queries.push({ sql, params }); return pool.query(sql, params); } }
    });
    await repository.list(repo.parseDirectoryQuery(new URLSearchParams(cases[index][1]), false));
    plans[cases[index][0]] = [];
    for (const { sql, params } of queries) {
      const { rows } = await pool.query('EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) ' + sql, params);
      plans[cases[index][0]].push({ sql, params: params ?? [], plan: rows[0]['QUERY PLAN'][0] });
    }
  }
  return plans;
}

async function main() {
  const [, , mode, candidate, evidencePath] = process.argv;
  const bin = process.env.LOADTEST_PG_BIN;
  assert.ok(process.platform === 'win32' && isAbsolute(bin ?? ''), 'Set LOADTEST_PG_BIN to a Windows PostgreSQL bin path');
  assert.ok(['pilot', 'compare'].includes(mode) && evidencePath, 'Usage: directory-benchmark.mjs pilot|compare <commit> <new-result.json>');
  assert.ok(!process.env.AWS_EXECUTION_ENV && !process.env.LAMBDA_TASK_ROOT && !/^(production|prod|staging)$/i.test(process.env.NODE_ENV ?? ''));
  const commits = [git('rev-parse', before + '^{commit}'), git('rev-parse', '--verify', candidate + '^{commit}')];
  assert.deepEqual(git('diff', '--name-only', ...commits, '--', 'src').split('\n').filter(Boolean),
    mode === 'compare' ? [repositoryPath] : []);
  assert.equal(git('diff', '--name-only', commits[1], '--', 'src'), '', 'Checkout the candidate source before benchmarking');
  const repositories = commits.map(repoAt);
  const baseDir = join(root, 'tmp', 'loadtest');
  mkdirSync(baseDir, { recursive: true });
  const cluster = mkdtempSync(join(baseDir, 'directory-bench-'));
  const data = join(cluster, 'data');
  const native = (program, args) => {
    // On Windows postgres can inherit pg_ctl's output handles.
    const log = openSync(join(cluster, program + '.log'), 'a');
    try {
      execFileSync(join(bin, program + '.exe'), args, {
        env, windowsHide: true, timeout: 60000, stdio: ['ignore', log, log]
      });
    } finally { closeSync(log); }
  };
  const port = await reservePort();
  let startAttempted = false;
  let owner, pool;
  const apis = [];
  try {
    native('initdb', ['-D', data, '--encoding=UTF8', '--locale=C', '--auth=trust', '--username=postgres']);
    startAttempted = true;
    native('pg_ctl', ['-D', data, '-l', join(cluster, 'server.log'), '-o',
      `-h 127.0.0.1 -p ${port} -c autovacuum=off -c checkpoint_timeout=30min`, '-w', 'start']);
    const postmaster = Number(readFileSync(join(data, 'postmaster.pid'), 'utf8').split('\n')[0]);
    const connection = { host: '127.0.0.1', port, database: 'postgres', ssl: false, connectionTimeoutMillis: 3000 };
    owner = new pg.Client({ ...connection, user: 'postgres' });
    await owner.connect();
    const fixture = await loadFixture(owner);
    const databaseVersion = (await owner.query('SHOW server_version')).rows[0].server_version;
    await owner.end();
    owner = undefined;
    pool = new pg.Pool({ ...connection, user: 'coed_app', max: settings.poolSize, idleTimeoutMillis: 0, query_timeout: 5000 });
    const clients = await Promise.all(Array.from({ length: settings.poolSize }, () => pool.connect()));
    for (const client of clients) client.release();
    const evidence = {
      mode, commits, sourceSha256: repositories.map(repo => repo.sourceSha256), settings, fixture,
      platform: { os: os.version(), architecture: os.arch(), cpu: os.cpus()[0].model,
        logicalCores: os.cpus().length, ramBytes: os.totalmem(), node: process.version, postgresql: databaseVersion },
      cases, workload, responseSha256: [], runs: []
    };
    for (const repo of repositories) {
      const api = await openApi(repo.DirectoryRepository, pool);
      apis.push(api);
      const digests = [];
      for (const index of cases.keys()) {
        const result = await request(api, index);
        assert.equal(result.status, 200);
        digests.push(hash(result.body));
      }
      evidence.responseSha256.push(digests);
    }
    assert.deepEqual(evidence.responseSha256[0], evidence.responseSha256[1], 'API response changed');
    evidence.plans = [];
    for (const repo of repositories.slice(0, mode === 'pilot' ? 1 : 2)) evidence.plans.push(await inspect(repo, pool));
    const order = mode === 'pilot' ? [0] : [0, 1, 1, 0, 0, 1];
    for (const index of order) {
      const api = apis[index];
      await runLoad(api, mode === 'pilot' ? 5 : settings.warmupSeconds);
      const initialCpu = cpuSnapshot(postmaster);
      const result = await runLoad(api, mode === 'pilot' ? 12 : settings.seconds);
      const finalCpu = cpuSnapshot(postmaster);
      assert.deepEqual(Object.keys(initialCpu), Object.keys(finalCpu), 'PostgreSQL process set changed during the sample');
      const cpuMs = Object.keys(initialCpu).reduce((sum, pid) => sum + finalCpu[pid] - initialCpu[pid], 0);
      assert.ok(cpuMs > 0, 'No PostgreSQL CPU activity captured');
      evidence.runs.push({ variant: index === 0 ? 'before' : 'after', initialCpuMs: Object.values(initialCpu),
        finalCpuMs: Object.values(finalCpu), cpuMs, ...result });
      const successful = result.requests.filter(([, status]) => status === 200);
      const sorted = successful.map(([, , latency]) => latency).sort((a, b) => a - b);
      console.log(JSON.stringify({ variant: index === 0 ? 'before' : 'after', count: result.requests.length,
        errors: result.requests.length - sorted.length, cpuMsPerRequest: cpuMs / sorted.length,
        p95Ms: sorted[Math.ceil(sorted.length * 0.95) - 1], throughput: sorted.length / result.elapsedSeconds }));
    }
    writeFileSync(evidencePath, JSON.stringify(evidence) + '\n', { flag: 'wx' });
  } finally {
    for (const api of apis) await api.close();
    await pool?.end();
    await owner?.end();
    if (startAttempted) {
      try { native('pg_ctl', ['-D', data, 'status']); }
      catch (error) { if (error.status !== 3) throw error; startAttempted = false; }
      if (startAttempted) native('pg_ctl', ['-D', data, '-m', 'fast', '-w', 'stop']);
    }
  }
}

main().catch(error => { console.error(error.message); process.exitCode = 1; });
