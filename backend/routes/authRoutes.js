const express = require('express');
const {
  register,
  login,
  refresh,
  logout,
  logoutAllDevices,
  getMe,
} = require('../controllers/authController');
const { protect } = require('../middleware/authMiddleware');
const { authLimiter } = require('../middleware/rateLimiter');
const { verifyCsrfOrigin } = require('../middleware/sanitize');

const router = express.Router();

router.post('/register', authLimiter, register);
router.post('/login', authLimiter, login);
router.post('/refresh', authLimiter, verifyCsrfOrigin, refresh);
router.post('/logout', protect, logout);
router.post('/logout-all', protect, logoutAllDevices);
router.get('/me', protect, getMe);

module.exports = router;
