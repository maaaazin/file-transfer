const express = require('express');
const { randomUUID } = require('node:crypto');
const db = require('../db');
const router = express.Router();

router.post('/', async (req, res, next) => {
  const { tenant, filename, size_bytes, sha256, chunk_size } = req.body || {};
  if (tenant !== req.tenantId) return res.status(404).json({ error: 'Tenant not found' });
  if (typeof filename !== 'string' || !filename.trim() || filename.length > 255 || !Number.isSafeInteger(size_bytes) || size_bytes <= 0 || !Number.isInteger(chunk_size) || chunk_size < 1048576 || chunk_size > 16777216 || typeof sha256 !== 'string' || !/^[a-fA-F0-9]{64}$/.test(sha256)) {
    return res.status(400).json({ error: 'Invalid transfer metadata' });
  }
  const client = await db.connect().catch(next);
  if (!client) return;
  try {
    await client.query('BEGIN');
    const reservation = await client.query('UPDATE tenants SET reserved_bytes = reserved_bytes + $1 WHERE id = $2 AND used_bytes + reserved_bytes + $1 <= quota_bytes RETURNING id', [size_bytes, req.tenantId]);
    if (!reservation.rowCount) {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'Quota exceeded' });
    }
    const id = randomUUID();
    const total = Math.ceil(size_bytes / chunk_size);
    await client.query('INSERT INTO transfers (id, tenant_id, filename, size_bytes, sha256, chunk_size, total_chunks) VALUES ($1,$2,$3,$4,$5,$6,$7)', [id, req.tenantId, filename, size_bytes, sha256.toLowerCase(), chunk_size, total]);
    await client.query('COMMIT');
    return res.status(201).json({ transfer_id: id, total_chunks: total });
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    next(error);
  } finally { client.release(); }
});
module.exports = router;
