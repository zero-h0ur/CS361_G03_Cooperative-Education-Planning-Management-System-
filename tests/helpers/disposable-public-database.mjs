import { randomUUID } from 'node:crypto';

// Fresh migrations create objects in public, so each fixture needs its own database.
export async function createDisposablePublicDatabase(admin, sourceUrl, prefix) {
  const url = new URL(sourceUrl);
  if (!['postgres:', 'postgresql:'].includes(url.protocol)
    || !['localhost', '127.0.0.1'].includes(url.hostname)
    || !/^\/[a-z][a-z0-9_]*_test$/.test(url.pathname)
    || url.search || url.href === process.env.DATABASE_URL
    || !/^[a-z][a-z0-9_]{0,19}$/.test(prefix)) {
    throw new Error('An explicitly disposable loopback PostgreSQL test database is required');
  }
  const name = `${prefix}_${randomUUID().replaceAll('-', '')}_test`;
  url.pathname = '/' + name;
  await admin.query(`CREATE DATABASE "${name}" TEMPLATE template0`);
  return {
    connectionString: url.href,
    drop: () => admin.query(`DROP DATABASE "${name}"`)
  };
}
