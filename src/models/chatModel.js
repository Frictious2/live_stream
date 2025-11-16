const pool = require('../db/pool');

async function addMessage(sessionId, author, message) {
  await pool.query(
    'INSERT INTO chat_messages (session_id, author, message) VALUES (?, ?, ?)',
    [sessionId, author, message]
  );
}

async function getRecentMessages(sessionId, limit = 50) {
  const [rows] = await pool.query(
    'SELECT author, message, created_at FROM chat_messages WHERE session_id = ? ORDER BY id DESC LIMIT ?',
    [sessionId, limit]
  );
  return rows.reverse();
}

module.exports = { addMessage, getRecentMessages };