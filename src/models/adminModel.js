const pool = require('../db/pool');

async function getAdminByUsername(username) {
  const [rows] = await pool.query('SELECT * FROM admins WHERE username = ?', [username]);
  return rows[0] || null;
}

async function createAdmin(username, passwordHash) {
  const [res] = await pool.query(
    'INSERT INTO admins (username, password_hash) VALUES (?, ?)',
    [username, passwordHash]
  );
  return res.insertId;
}

module.exports = {
  getAdminByUsername,
  createAdmin
};