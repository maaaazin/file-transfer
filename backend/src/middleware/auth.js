const crypto = require('node:crypto');
const db = require('../db');

module.exports = async function authenticate(req, res, next) {
  try {
    const key = req.get('X-API-Key');
    if (!key) return res.status(401).json({ error: 'API key required' });
    const hash = crypto.createHash('sha256').update(key).digest('hex');
    const result = await db.query('SELECT id FROM tenants WHERE api_key_hash = $1', [hash]);
    if (!result.rowCount) return res.status(401).json({ error: 'Invalid API key' });
    req.tenantId = result.rows[0].id;
    next();
  } catch (error) { next(error); }
};
