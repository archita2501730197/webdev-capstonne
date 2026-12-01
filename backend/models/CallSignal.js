const mongoose = require('mongoose');

const callSignalSchema = new mongoose.Schema(
  {
    fromUser: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    toUser: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    chatId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Chat',
      default: null,
    },
    callType: {
      type: String,
      enum: ['audio', 'video'],
      default: 'audio',
    },
    signalType: {
      type: String,
      enum: ['offer', 'answer', 'ice', 'reject', 'end'],
      required: true,
    },
    payload: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    consumed: {
      type: Boolean,
      default: false,
    },
    createdAt: {
      type: Date,
      default: Date.now,
      expires: 120,
    },
  },
  { versionKey: false }
);

callSignalSchema.index({ toUser: 1, consumed: 1, createdAt: 1 });

module.exports = mongoose.model('CallSignal', callSignalSchema);
