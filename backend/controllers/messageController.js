const Chat = require('../models/Chat');
const Message = require('../models/Message');
const { AppError } = require('../middleware/errorMiddleware');
const { fetchSafeLinkPreview } = require('../utils/linkPreview');

const ensureChatParticipant = async (chatId, userId) => {
  const chat = await Chat.findById(chatId);
  if (!chat) throw new AppError('Chat not found', 404);
  const isParticipant = chat.users.some((u) => String(u) === String(userId));
  if (!isParticipant) {
    throw new AppError('You are not a participant of this chat', 403);
  }
  return chat;
};

const populateMessage = (query) =>
  query
    .populate('sender', 'name username email avatar isOnline lastSeen privacy')
    .populate('forwardedFrom', 'name username')
    .populate({
      path: 'replyTo',
      select: 'content messageType sender isDeleted',
      populate: { path: 'sender', select: 'name username' },
    })
    .populate('reactions.user', 'name username')
    .populate('readBy', 'name username');

// POST /api/messages/upload
const uploadMedia = async (req, res, next) => {
  try {
    if (!req.file) return next(new AppError('No file uploaded', 400));

    const mime = req.file.mimetype || '';
    let messageType = 'document';
    if (mime.startsWith('image/')) messageType = 'image';
    else if (mime.startsWith('video/')) messageType = 'video';
    else if (mime.startsWith('audio/')) messageType = 'audio';

    res.status(201).json({
      success: true,
      mediaUrl: `/uploads/${req.file.filename}`,
      mediaName: req.file.originalname,
      mediaMime: mime,
      messageType,
    });
  } catch (err) {
    next(err);
  }
};

// POST /api/messages
const sendMessage = async (req, res, next) => {
  try {
    const {
      chatId,
      content = '',
      messageType = 'text',
      mediaUrl = '',
      mediaName = '',
      mediaMime = '',
      mediaDuration = 0,
      replyTo = null,
      forwardedFrom = null,
    } = req.body;

    if (!chatId) return next(new AppError('chatId is required', 400));
    if (messageType === 'text' && !content.trim()) {
      return next(new AppError('Message content cannot be empty', 400));
    }

    await ensureChatParticipant(chatId, req.user._id);

    let linkPreview = null;
    if (messageType === 'text') {
      const urlMatch = content.match(/https?:\/\/[^\s]+/i);
      if (urlMatch) {
        linkPreview = await fetchSafeLinkPreview(urlMatch[0]);
      }
    }

    const created = await Message.create({
      sender: req.user._id,
      chat: chatId,
      messageType,
      content: content.trim(),
      mediaUrl,
      mediaName,
      mediaMime,
      mediaDuration,
      linkPreview,
      replyTo: replyTo || null,
      forwardedFrom: forwardedFrom || null,
      readBy: [req.user._id],
      deliveredTo: [req.user._id],
    });

    await Chat.findByIdAndUpdate(chatId, { latestMessage: created._id });

    const message = await populateMessage(
      Message.findById(created._id).populate({
        path: 'chat',
        populate: { path: 'users', select: 'name username email avatar isOnline lastSeen' },
      })
    );

    res.status(201).json({ success: true, message });
  } catch (err) {
    next(err);
  }
};

// GET /api/messages/:chatId?cursor=<id>&limit=35  (cursor-based pagination)
const allMessages = async (req, res, next) => {
  try {
    const { chatId } = req.params;
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 40, 1), 100);
    const { cursor } = req.query;

    await ensureChatParticipant(chatId, req.user._id);

    const filter = {
      chat: chatId,
      deletedFor: { $ne: req.user._id },
    };

    if (cursor) {
      const cursorMsg = await Message.findById(cursor).select('createdAt');
      if (cursorMsg) {
        filter.createdAt = { $lt: cursorMsg.createdAt };
      }
    }

    const docs = await populateMessage(
      Message.find(filter).sort({ createdAt: -1 }).limit(limit + 1)
    );

    const hasMore = docs.length > limit;
    const sliced = hasMore ? docs.slice(0, limit) : docs;
    const ordered = sliced.reverse();
    const nextCursor = hasMore ? String(ordered[0]._id) : null;

    res.json({ success: true, messages: ordered, nextCursor, hasMore });
  } catch (err) {
    next(err);
  }
};

// PATCH /api/messages/:chatId/read
const markChatAsRead = async (req, res, next) => {
  try {
    const { chatId } = req.params;
    await ensureChatParticipant(chatId, req.user._id);

    if (req.user.privacy?.showReadReceipts === false) {
      return res.json({
        success: true,
        chatId,
        userId: req.user._id,
        modifiedCount: 0,
        privacySuppressed: true,
      });
    }

    const result = await Message.updateMany(
      {
        chat: chatId,
        sender: { $ne: req.user._id },
        readBy: { $ne: req.user._id },
      },
      {
        $addToSet: { readBy: req.user._id, deliveredTo: req.user._id },
      }
    );

    res.json({
      success: true,
      chatId,
      userId: req.user._id,
      modifiedCount: result.modifiedCount,
    });
  } catch (err) {
    next(err);
  }
};

// PATCH /api/messages/:messageId/edit  (15-minute window)
const editMessage = async (req, res, next) => {
  try {
    const { messageId } = req.params;
    const { content } = req.body;
    if (!content || !content.trim()) {
      return next(new AppError('Updated content is required', 400));
    }

    const message = await Message.findById(messageId);
    if (!message) return next(new AppError('Message not found', 404));
    if (String(message.sender) !== String(req.user._id)) {
      return next(new AppError('You can only edit your own messages', 403));
    }
    if (message.isDeleted || message.messageType !== 'text') {
      return next(new AppError('Only active text messages can be edited', 400));
    }

    const fifteenMinMs = 15 * 60 * 1000;
    if (Date.now() - new Date(message.createdAt).getTime() > fifteenMinMs) {
      return next(new AppError('Messages can only be edited within 15 minutes', 400));
    }

    message.content = content.trim();
    message.isEdited = true;
    message.editedAt = new Date();
    await message.save();

    const updated = await populateMessage(Message.findById(messageId));
    res.json({ success: true, message: updated });
  } catch (err) {
    next(err);
  }
};

// DELETE /api/messages/:messageId?mode=everyone|me
const deleteMessage = async (req, res, next) => {
  try {
    const { messageId } = req.params;
    const mode = req.query.mode === 'me' ? 'me' : 'everyone';

    const message = await Message.findById(messageId);
    if (!message) return next(new AppError('Message not found', 404));
    await ensureChatParticipant(message.chat, req.user._id);

    if (mode === 'me') {
      await Message.findByIdAndUpdate(messageId, {
        $addToSet: { deletedFor: req.user._id },
      });
      return res.json({ success: true, mode: 'me', messageId });
    }

    if (
      String(message.sender) !== String(req.user._id) &&
      req.user.role !== 'admin'
    ) {
      return next(new AppError('You can only delete your own messages for everyone', 403));
    }

    message.isDeleted = true;
    message.content = 'This message was deleted';
    message.mediaUrl = '';
    message.reactions = [];
    message.starredBy = [];
    message.linkPreview = null;
    await message.save();

    const updated = await populateMessage(Message.findById(messageId));
    res.json({ success: true, mode: 'everyone', message: updated });
  } catch (err) {
    next(err);
  }
};

// POST /api/messages/:messageId/forward
const forwardMessage = async (req, res, next) => {
  try {
    const { messageId } = req.params;
    const { targetChatId } = req.body;
    if (!targetChatId) return next(new AppError('targetChatId is required', 400));

    const source = await Message.findById(messageId);
    if (!source || source.isDeleted) {
      return next(new AppError('Original message not found', 404));
    }

    await ensureChatParticipant(source.chat, req.user._id);
    await ensureChatParticipant(targetChatId, req.user._id);

    const created = await Message.create({
      sender: req.user._id,
      chat: targetChatId,
      messageType: source.messageType,
      content: source.content,
      mediaUrl: source.mediaUrl,
      mediaName: source.mediaName,
      mediaMime: source.mediaMime,
      mediaDuration: source.mediaDuration,
      forwardedFrom: source.sender,
      readBy: [req.user._id],
      deliveredTo: [req.user._id],
    });

    await Chat.findByIdAndUpdate(targetChatId, { latestMessage: created._id });

    const message = await populateMessage(
      Message.findById(created._id).populate({
        path: 'chat',
        populate: { path: 'users', select: 'name username email avatar isOnline' },
      })
    );
    res.status(201).json({ success: true, message });
  } catch (err) {
    next(err);
  }
};

// PATCH /api/messages/:messageId/star
const toggleStarMessage = async (req, res, next) => {
  try {
    const { messageId } = req.params;
    const message = await Message.findById(messageId);
    if (!message) return next(new AppError('Message not found', 404));
    await ensureChatParticipant(message.chat, req.user._id);

    const alreadyStarred = message.starredBy.some(
      (id) => String(id) === String(req.user._id)
    );

    const updated = await populateMessage(
      Message.findByIdAndUpdate(
        messageId,
        alreadyStarred
          ? { $pull: { starredBy: req.user._id } }
          : { $addToSet: { starredBy: req.user._id } },
        { new: true }
      ).populate('chat', 'chatName isGroupChat')
    );

    res.json({ success: true, starred: !alreadyStarred, message: updated });
  } catch (err) {
    next(err);
  }
};

// PATCH /api/messages/:messageId/react
const reactToMessage = async (req, res, next) => {
  try {
    const { messageId } = req.params;
    const { emoji } = req.body;
    if (!emoji || typeof emoji !== 'string') {
      return next(new AppError('Emoji is required', 400));
    }

    const message = await Message.findById(messageId);
    if (!message) return next(new AppError('Message not found', 404));
    await ensureChatParticipant(message.chat, req.user._id);
    if (message.isDeleted) {
      return next(new AppError('Cannot react to a deleted message', 400));
    }

    const existingIndex = message.reactions.findIndex(
      (r) => String(r.user) === String(req.user._id)
    );

    if (existingIndex >= 0) {
      if (message.reactions[existingIndex].emoji === emoji) {
        message.reactions.splice(existingIndex, 1);
      } else {
        message.reactions[existingIndex].emoji = emoji;
      }
    } else {
      message.reactions.push({ emoji, user: req.user._id });
    }

    await message.save();
    const updated = await populateMessage(Message.findById(messageId));
    res.json({ success: true, message: updated });
  } catch (err) {
    next(err);
  }
};

// GET /api/messages/starred/all
const getStarredMessages = async (req, res, next) => {
  try {
    const messages = await Message.find({
      starredBy: req.user._id,
      isDeleted: { $ne: true },
      deletedFor: { $ne: req.user._id },
    })
      .populate('sender', 'name username email avatar')
      .populate({
        path: 'chat',
        select: 'chatName isGroupChat users',
        populate: { path: 'users', select: 'name username email' },
      })
      .sort({ createdAt: -1 });

    res.json({ success: true, messages });
  } catch (err) {
    next(err);
  }
};

// GET /api/messages/:chatId/search?q=...
const searchMessagesInChat = async (req, res, next) => {
  try {
    const { chatId } = req.params;
    const query = (req.query.q || '').trim();
    if (!query) return next(new AppError('Search query "q" is required', 400));

    await ensureChatParticipant(chatId, req.user._id);

    const messages = await Message.find(
      {
        chat: chatId,
        isDeleted: { $ne: true },
        deletedFor: { $ne: req.user._id },
        $text: { $search: query },
      },
      { score: { $meta: 'textScore' } }
    )
      .populate('sender', 'name username email avatar')
      .sort({ score: { $meta: 'textScore' }, createdAt: -1 })
      .limit(50);

    res.json({ success: true, messages });
  } catch (err) {
    next(err);
  }
};

module.exports = {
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
};
