const express = require('express');
const cors = require('cors');
const authenticate = require('./middleware/auth');
const transfers = require('./routes/transfers');
const db = require('./db');
const app = express();

app.use(cors({ origin: process.env.CORS_ORIGIN || false }));
app.use(express.json({ limit: '16kb' }));
app.use(authenticate);
app.use('/transfers', transfers);
app.get('/tenants/me/usage', async (req, res, next) => {
  try {
    const result = await db.query('SELECT quota_bytes, used_bytes, reserved_bytes FROM tenants WHERE id = $1', [req.tenantId]);
    const row = result.rows[0];
    res.json(Object.fromEntries(Object.entries(row).map(([key, value]) => [key, Number(value)])));
  } catch (error) { next(error); }
});
app.use((error, req, res, next) => {
  console.error(error);
  res.status(error.status === 400 ? 400 : 500).json({ error: error.status === 400 ? 'Invalid request body' : 'Internal server error' });
});
module.exports = app;
