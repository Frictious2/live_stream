const pool = require('../db/pool');

async function ensureStats(sessionId) {
  await pool.query(
    'INSERT IGNORE INTO session_stats (session_id) VALUES (?)',
    [sessionId]
  );
}

async function updateViewerCount(sessionId, currentCount) {
  await ensureStats(sessionId);
  await pool.query(
    'UPDATE session_stats SET last_viewer_count = ?, peak_viewers = GREATEST(peak_viewers, ?), updated_at = NOW() WHERE session_id = ?',
    [currentCount, currentCount, sessionId]
  );
}

async function incrementMessageCount(sessionId) {
  await ensureStats(sessionId);
  await pool.query(
    'UPDATE session_stats SET total_messages = total_messages + 1, updated_at = NOW() WHERE session_id = ?',
    [sessionId]
  );
}

async function getStats(sessionId) {
  const [rows] = await pool.query('SELECT * FROM session_stats WHERE session_id = ?', [sessionId]);
  return rows[0] || { last_viewer_count: 0, peak_viewers: 0, total_messages: 0 };
}

module.exports = { ensureStats, updateViewerCount, incrementMessageCount, getStats };