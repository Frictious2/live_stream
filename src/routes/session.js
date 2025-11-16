const express = require('express');
const dayjs = require('dayjs');
const { getSessionBySlug } = require('../models/sessionModel');

const router = express.Router();

// GET /s/:slug
router.get('/:slug', async (req, res) => {
  const { slug } = req.params;
  const sess = await getSessionBySlug(slug);
  if (!sess) return res.status(404).render('404', { message: 'Session not found' });

  const now = dayjs();
  const starts = dayjs(sess.start_time);
  const ends = dayjs(sess.end_time);
  const status = now.isBefore(starts) ? 'upcoming' : now.isAfter(ends) ? 'ended' : 'live';

  res.render('session/viewer', { session: sess, status });
});

module.exports = router;