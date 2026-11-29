const express = require('express');
const {
  uploadMedia,
  sendMessage,
  allMessages,
  markChatAsRead,
  editMessage,
  deleteMessage,
  forwardMessage,
  toggleStarMessage,
  reactToMessage,
  getStarredMessages,
  searchMessagesInChat,
} = require('../controllers/messageController');
const { protect } = require('../middleware/authMiddleware');
const { messageLimiter } = require('../middleware/rateLimiter');
const upload = require('../middleware/uploadMiddleware');

const router = express.Router();

router.use(protect);
router.post('/upload', messageLimiter, upload.single('file'), uploadMedia);
router.post('/', messageLimiter, sendMessage);
router.get('/starred/all', getStarredMessages);
router.get('/:chatId/search', searchMessagesInChat);
router.patch('/:chatId/read', markChatAsRead);
router.patch('/:messageId/edit', editMessage);
router.patch('/:messageId/star', toggleStarMessage);
router.patch('/:messageId/react', reactToMessage);
router.post('/:messageId/forward', forwardMessage);
router.delete('/:messageId', deleteMessage);
router.get('/:chatId', allMessages);

module.exports = router;
