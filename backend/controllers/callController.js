const CallSignal = require('../models/CallSignal');
const User = require('../models/User');
const { AppError } = require('../middleware/errorMiddleware');

// POST /api/calls/signal
const sendSignal = async (req, res, next) => {
  try {
    const { toUserId, chatId, callType, signalType, payload } = req.body;
    if (!toUserId || !signalType) {
      return next(new AppError('toUserId and signalType are required', 400));
    }

    const signal = await CallSignal.create({
      fromUser: req.user._id,
      toUser: toUserId,
      chatId: chatId || null,
      callType: callType === 'video' ? 'video' : 'audio',
      signalType,
      payload: payload || null,
    });

    res.status(201).json({ success: true, signalId: signal._id });
  } catch (err) {
    next(err);
  }
};

// GET /api/calls/poll
const pollSignals = async (req, res, next) => {
  try {
    await User.findByIdAndUpdate(req.user._id, {
      isOnline: true,
      lastSeen: new Date(),
    });

    const signals = await CallSignal.find({
      toUser: req.user._id,
      consumed: false,
    })
      .populate('fromUser', 'name username avatar')
      .sort({ createdAt: 1 })
      .limit(20);

    if (signals.length > 0) {
      await CallSignal.updateMany(
        { _id: { $in: signals.map((s) => s._id) } },
        { consumed: true }
      );
    }

    res.json({ success: true, signals });
  } catch (err) {
    next(err);
  }
};

module.exports = { sendSignal, pollSignals };
