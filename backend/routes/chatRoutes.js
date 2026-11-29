const express = require('express');
const {
  accessChat,
  fetchChats,
  createGroupChat,
  renameGroup,
  addToGroup,
  removeFromGroup,
  toggleGroupAdmin,
  togglePinChat,
  toggleArchiveChat,
  toggleMuteChat,
} = require('../controllers/chatController');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(protect);
router.route('/').post(accessChat).get(fetchChats);
router.post('/group', createGroupChat);
router.put('/group/rename', renameGroup);
router.put('/group/add', addToGroup);
router.put('/group/remove', removeFromGroup);
router.put('/group/admin', toggleGroupAdmin);
router.patch('/:chatId/pin', togglePinChat);
router.patch('/:chatId/archive', toggleArchiveChat);
router.patch('/:chatId/mute', toggleMuteChat);

module.exports = router;
