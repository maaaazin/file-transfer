const express = require('express');
const { randomUUID } = require('node:crypto');
const db = require('../db');
const fs = require('node:fs/promises');
const path = require('node:path');
const { stageChunk, chunkPath, ranges } = require('../services/chunks');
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
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

router.get('/:id', async (req, res, next) => {
  if (!uuidPattern.test(req.params.id)) return res.status(404).json({ error: 'Transfer not found' });
  try {
    const result = await db.query('SELECT id, status, total_chunks FROM transfers WHERE id = $1 AND tenant_id = $2', [req.params.id, req.tenantId]);
    if (!result.rowCount) return res.status(404).json({ error: 'Transfer not found' });
    const chunks = await db.query('SELECT chunk_index FROM chunks WHERE transfer_id = $1 ORDER BY chunk_index', [req.params.id]);
    return res.json({ transfer_id: result.rows[0].id, status: result.rows[0].status, total_chunks: Number(result.rows[0].total_chunks), received_chunks: ranges(chunks.rows.map(row => Number(row.chunk_index))) });
  } catch (error) { next(error); }
});

router.put('/:id/chunks/:index', async (req, res, next) => {
  const { id, index } = req.params;
  const suppliedHash = req.get('X-Chunk-SHA256');
  if (!uuidPattern.test(id)) return res.status(404).json({ error: 'Transfer not found' });
  if (!/^(0|[1-9][0-9]*)$/.test(index) || !Number.isSafeInteger(Number(index)) || !suppliedHash || !/^[a-f0-9]{64}$/i.test(suppliedHash)) {
    return res.status(400).json({ error: 'Invalid chunk index or hash' });
  }
  let staged;
  try {
    const transfer = await db.query('SELECT * FROM transfers WHERE id = $1 AND tenant_id = $2', [id, req.tenantId]);
    if (!transfer.rowCount) return res.status(404).json({ error: 'Transfer not found' });
    const row = transfer.rows[0];
    const chunkIndex = Number(index);
    if (row.status !== 'open') return res.status(409).json({ error: 'Transfer is not open' });
    if (chunkIndex >= Number(row.total_chunks)) return res.status(400).json({ error: 'Chunk index out of range' });
    const expectedSize = chunkIndex === Number(row.total_chunks) - 1 ? Number(row.size_bytes) - chunkIndex * row.chunk_size : row.chunk_size;
    staged = await stageChunk(req, expectedSize);
    if (staged.size !== expectedSize || staged.sha256 !== suppliedHash.toLowerCase()) return res.status(422).json({ error: 'Chunk size or hash mismatch' });
    const client = await db.connect();
    try {
      await client.query('BEGIN');
      const current = await client.query('SELECT status FROM transfers WHERE id = $1 AND tenant_id = $2 FOR UPDATE', [id, req.tenantId]);
      if (!current.rowCount || current.rows[0].status !== 'open') {
        await client.query('ROLLBACK');
        return res.status(404).json({ error: 'Transfer not found or no longer open' });
      }
      const existing = await client.query('SELECT sha256, size_bytes FROM chunks WHERE transfer_id = $1 AND chunk_index = $2', [id, chunkIndex]);
      if (existing.rowCount) {
        await client.query('UPDATE transfers SET updated_at = NOW() WHERE id = $1', [id]);
        await client.query('COMMIT');
        if (existing.rows[0].sha256 !== staged.sha256 || Number(existing.rows[0].size_bytes) !== staged.size) return res.status(409).json({ error: 'Chunk already exists with different bytes' });
        return res.status(200).json({ message: 'Chunk already received' });
      }
      const destination = chunkPath(id, randomUUID());
      await fs.mkdir(path.dirname(destination), { recursive: true });
      await fs.rename(staged.stagedPath, destination);
      await client.query('INSERT INTO chunks (transfer_id, chunk_index, size_bytes, sha256, storage_path) VALUES ($1, $2, $3, $4, $5)', [id, chunkIndex, staged.size, staged.sha256, destination]);
      await client.query('UPDATE transfers SET updated_at = NOW() WHERE id = $1', [id]);
      await client.query('COMMIT');
      return res.status(200).json({ message: 'Chunk received' });
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      throw error;
    } finally { client.release(); }
  } catch (error) { next(error); }
  finally { if (staged) await fs.rm(staged.stagedPath, { force: true }).catch(() => {}); }
});
module.exports = router;
