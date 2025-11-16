const express = require('express');
const bcrypt = require('bcrypt');
const { v4: uuidv4 } = require('uuid');
const dayjs = require('dayjs');

const { getAdminByUsername, createAdmin } = require('../models/adminModel');
const { createSession, listSessionsByAdmin, getSessionBySlug } = require('../models/sessionModel');
const { requireAdmin } = require('../middleware/auth');

const router = express.Router();

// GET /admin/login
router.get('/login', (req, res) => {
  if (req.session.admin) return res.redirect('/admin/sessions');
  res.render('admin/login', { error: null });
});

// POST /admin/login
router.post('/login', async (req, res) => {
  const { username, password } = req.body;
  const admin = await getAdminByUsername(username);
  if (!admin) return res.render('admin/login', { error: 'Invalid credentials' });

  const ok = await bcrypt.compare(password, admin.password_hash);
  if (!ok) return res.render('admin/login', { error: 'Invalid credentials' });

  req.session.admin = { id: admin.id, username: admin.username };
  res.redirect('/admin/sessions');
});

// GET /admin/logout
router.get('/logout', (req, res) => {
  req.session.destroy(() => res.redirect('/admin/login'));
});

// Seed helper (optional): create first admin
router.post('/seed-admin', async (req, res) => {
  const { username, password } = req.body;
  const existing = await getAdminByUsername(username);
  if (existing) return res.status(400).json({ error: 'Admin exists' });
  const hash = await bcrypt.hash(password, 10);
  const id = await createAdmin(username, hash);
  res.json({ id });
});

// GET /admin/sessions
router.get('/sessions', requireAdmin, async (req, res) => {
  const sessions = await listSessionsByAdmin(req.session.admin.id);
  res.render('admin/sessions', { sessions });
});

// POST /admin/sessions (create)
router.post('/sessions', requireAdmin, async (req, res) => {
  const { title, start_time, end_time, description } = req.body;
  const slug = uuidv4().split('-')[0] + '-' + dayjs().format('YYMMDDHHmm');
  const access_code = Math.random().toString(36).slice(2, 8).toUpperCase();

  const id = await createSession({
    title,
    slug,
    start_time: dayjs(start_time).format('YYYY-MM-DD HH:mm:ss'),
    end_time: dayjs(end_time).format('YYYY-MM-DD HH:mm:ss'),
    description,
    created_by: req.session.admin.id,
    access_code
  });

  res.redirect('/admin/sessions');
});

// GET /admin/live/:slug - Live control panel
router.get('/live/:slug', requireAdmin, async (req, res) => {
  const { slug } = req.params;
  const sess = await getSessionBySlug(slug);
  if (!sess) return res.status(404).render('404', { message: 'Session not found' });
  if (sess.created_by !== req.session.admin.id) return res.status(403).render('404', { message: 'Not authorized' });

  const now = dayjs();
  const status = now.isBefore(dayjs(sess.start_time))
    ? 'upcoming'
    : now.isAfter(dayjs(sess.end_time))
    ? 'ended'
    : 'live';

  res.render('admin/live', { session: sess, status });
});

module.exports = router;