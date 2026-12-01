const express = require('express');
const { sendSignal, pollSignals } = require('../controllers/callController');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(protect);
router.post('/signal', sendSignal);
router.get('/poll', pollSignals);

module.exports = router;
