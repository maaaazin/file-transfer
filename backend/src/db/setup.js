require('dotenv').config();
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const db = require('./index');

async function setup() {
  const keys = [process.env.TENANT_A_API_KEY, process.env.TENANT_B_API_KEY];
  if (keys.some(key => !key) || keys[0] === keys[1]) throw new Error('Set two distinct tenant API keys');
  await db.query(await fs.readFile(path.join(__dirname, 'init.sql'), 'utf8'));
  for (const [index, tenant] of ['tenant-a', 'tenant-b'].entries()) {
    const hash = crypto.createHash('sha256').update(keys[index]).digest('hex');
    await db.query('INSERT INTO tenants (id, api_key_hash, quota_bytes) VALUES ($1, $2, $3) ON CONFLICT (id) DO NOTHING', [tenant, hash, index === 0 ? 2147483648 : 5368709120]);
  }
}
setup().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => db.end());
