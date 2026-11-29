const express = require('express');
const {
  getDashboardStats,
  getAllUsers,
  updateUserRole,
  toggleBanUser,
  deleteUser,
  getAllChats,
  getReports,
  resolveReport,
} = require('../controllers/adminController');
const { protect, authorizeRoles } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(protect, authorizeRoles('admin'));
router.get('/stats', getDashboardStats);
router.get('/users', getAllUsers);
router.patch('/users/:id/role', updateUserRole);
router.patch('/users/:id/ban', toggleBanUser);
router.delete('/users/:id', deleteUser);
router.get('/chats', getAllChats);
router.get('/reports', getReports);
router.patch('/reports/:id', resolveReport);

module.exports = router;
