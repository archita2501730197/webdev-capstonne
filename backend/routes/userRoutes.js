const express = require('express');
const {
  searchUsers,
  updateProfile,
  changePassword,
  uploadAvatar,
  submitReport,
} = require('../controllers/userController');
const { protect } = require('../middleware/authMiddleware');
const upload = require('../middleware/uploadMiddleware');

const router = express.Router();

router.use(protect);
router.get('/', searchUsers);
router.put('/profile', updateProfile);
router.put('/password', changePassword);
router.post('/avatar', upload.single('avatar'), uploadAvatar);
router.post('/reports', submitReport);

module.exports = router;
