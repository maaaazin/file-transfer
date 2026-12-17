require('dotenv').config();
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID, createHash } = require('node:crypto');
const db = require('../src/db');
const fs = require('node:fs/promises');
const app = require('../src/app');

test('tenant authentication and concurrent quota reservations', async () => {
  const tenant = `test-${randomUUID()}`;
  const key = randomUUID();
  const hash = createHash('sha256').update(key).digest('hex');
  const quota = 2 * 1024 ** 3;
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  let inserted = false;
  try {
    await db.query('INSERT INTO tenants (id, api_key_hash, quota_bytes) VALUES ($1, $2, $3)', [tenant, hash, quota]);
    inserted = true;
    const missingKey = await fetch(`${base}/tenants/me/usage`);
    assert.equal(missingKey.status, 401);
    const headers = { 'X-API-Key': key, 'Content-Type': 'application/json' };
    const input = { tenant, filename: 'sample.bin', size_bytes: 256 * 1024 ** 2, sha256: 'a'.repeat(64), chunk_size: 1024 ** 2 };
    const wrongTenant = await fetch(`${base}/transfers`, { method: 'POST', headers, body: JSON.stringify({ ...input, tenant: 'another-tenant' }) });
    assert.equal(wrongTenant.status, 404);
    const invalid = await fetch(`${base}/transfers`, { method: 'POST', headers, body: JSON.stringify({ ...input, chunk_size: 1 }) });
    assert.equal(invalid.status, 400);
    const results = await Promise.all(Array.from({ length: 20 }, () => fetch(`${base}/transfers`, { method: 'POST', headers, body: JSON.stringify(input) })));
    assert.equal(results.filter(result => result.status === 201).length, 8);
    assert.equal(results.filter(result => result.status === 409).length, 12);
    const accepted = results.find(result => result.status === 201);
    const { transfer_id: transferId } = await accepted.json();
    const bytes = Buffer.alloc(1024 ** 2, 7);
    const digest = createHash('sha256').update(bytes).digest('hex');
    const upload = (index, body, chunkHash = digest) => fetch(`${base}/transfers/${transferId}/chunks/${index}`, {
      method: 'PUT', headers: { 'X-API-Key': key, 'X-Chunk-SHA256': chunkHash, 'Content-Type': 'application/octet-stream' }, body
    });
    assert.equal((await upload(2, bytes, '0'.repeat(64))).status, 422);
    assert.equal((await upload(2, bytes.subarray(1))).status, 422);
    const parallel = await Promise.all([upload(2, bytes), upload(2, bytes), upload(0, bytes)]);
    assert.deepEqual(parallel.map(response => response.status), [200, 200, 200]);
    const different = Buffer.alloc(1024 ** 2, 8);
    const differentHash = createHash('sha256').update(different).digest('hex');
    assert.equal((await upload(2, different, differentHash)).status, 409);
    const status = await fetch(`${base}/transfers/${transferId}`, { headers });
    assert.equal((await status.json()).received_chunks, '0,2');
    const usage = await fetch(`${base}/tenants/me/usage`, { headers });
    assert.deepEqual(await usage.json(), { quota_bytes: quota, used_bytes: 0, reserved_bytes: quota });
  } finally {
    if (inserted) {
      const files = await db.query('SELECT storage_path FROM chunks WHERE transfer_id IN (SELECT id FROM transfers WHERE tenant_id = $1)', [tenant]);
      for (const file of files.rows) await fs.rm(file.storage_path, { force: true });
      await db.query('DELETE FROM transfers WHERE tenant_id = $1', [tenant]);
      await db.query('DELETE FROM tenants WHERE id = $1', [tenant]);
    }
    await new Promise(resolve => server.close(resolve));
    await db.end();
  }
});
