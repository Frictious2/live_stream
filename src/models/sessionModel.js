const pool = require('../db/pool');

async function createSession({ title, slug, start_time, end_time, description, created_by, access_code }) {
  const [res] = await pool.query(
    `INSERT INTO sessions (title, slug, start_time, end_time, description, created_by, access_code)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [title, slug, start_time, end_time, description || null, created_by, access_code]
  );
  return res.insertId;
}

async function listSessionsByAdmin(adminId) {
  const [rows] = await pool.query(
    'SELECT * FROM sessions WHERE created_by = ? ORDER BY start_time DESC',
    [adminId]
  );
  return rows;
}

async function getSessionBySlug(slug) {
  const [rows] = await pool.query('SELECT * FROM sessions WHERE slug = ?', [slug]);
  return rows[0] || null;
}

module.exports = {
  createSession,
  listSessionsByAdmin,
  getSessionBySlug
};