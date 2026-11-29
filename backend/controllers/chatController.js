const Chat = require('../models/Chat');
const Message = require('../models/Message');
const User = require('../models/User');
const { AppError } = require('../middleware/errorMiddleware');

const populateChatQuery = (query) =>
  query
    .populate('users', '-password -refreshTokens')
    .populate('admins', '-password -refreshTokens')
    .populate('groupAdmin', '-password -refreshTokens')
    .populate({
      path: 'latestMessage',
      populate: { path: 'sender', select: 'name username email avatar isOnline' },
    });

// POST /api/chats
const accessChat = async (req, res, next) => {
  try {
    const { userId } = req.body;
    if (!userId) return next(new AppError('userId is required', 400));
    if (String(userId) === String(req.user._id)) {
      return next(new AppError('Cannot start a direct chat with yourself', 400));
    }

    const target = await User.findById(userId);
    if (!target || target.isBanned) {
      return next(new AppError('User not found', 404));
    }

    let chat = await populateChatQuery(
      Chat.findOne({
        isGroupChat: false,
        users: { $all: [req.user._id, userId], $size: 2 },
      })
    );

    if (chat) return res.json({ success: true, chat });

    const created = await Chat.create({
      chatName: 'Direct Chat',
      isGroupChat: false,
      users: [req.user._id, userId],
    });

    chat = await populateChatQuery(Chat.findById(created._id));
    res.status(201).json({ success: true, chat });
  } catch (err) {
    next(err);
  }
};

// GET /api/chats (includes MongoDB aggregation for unreadCount)
const fetchChats = async (req, res, next) => {
  try {
    const chats = await populateChatQuery(
      Chat.find({ users: { $elemMatch: { $eq: req.user._id } } }).sort({
        updatedAt: -1,
      })
    ).lean();

    const chatIds = chats.map((c) => c._id);

    const unreadStats = await Message.aggregate([
      {
        $match: {
          chat: { $in: chatIds },
          sender: { $ne: req.user._id },
          readBy: { $ne: req.user._id },
          deletedFor: { $ne: req.user._id },
          isDeleted: { $ne: true },
        },
      },
      {
        $group: {
          _id: '$chat',
          unreadCount: { $sum: 1 },
        },
      },
    ]);

    const unreadMap = new Map(
      unreadStats.map((item) => [String(item._id), item.unreadCount])
    );

    const uid = String(req.user._id);
    const enriched = chats
      .map((chat) => ({
        ...chat,
        unreadCount: unreadMap.get(String(chat._id)) || 0,
        isPinned: (chat.pinnedBy || []).some((id) => String(id) === uid),
        isArchived: (chat.archivedBy || []).some((id) => String(id) === uid),
        isMuted: (chat.mutedBy || []).some((id) => String(id) === uid),
      }))
      .sort((a, b) => {
        if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
        return new Date(b.updatedAt) - new Date(a.updatedAt);
      });

    res.json({ success: true, chats: enriched });
  } catch (err) {
    next(err);
  }
};

// POST /api/chats/group
const createGroupChat = async (req, res, next) => {
  try {
    const { name, description, users } = req.body;
    if (!name || !name.trim()) {
      return next(new AppError('Group name is required', 400));
    }
    if (!Array.isArray(users) || users.length < 1) {
      return next(new AppError('Select at least 1 other member', 400));
    }

    const candidates = await User.find({ _id: { $in: users } }).select('privacy name');
    const blocked = candidates.find(
      (u) => u.privacy?.groupAddPermission === 'nobody'
    );
    if (blocked) {
      return next(
        new AppError(`${blocked.name}'s privacy settings prevent adding to groups`, 403)
      );
    }

    const uniqueUserIds = Array.from(
      new Set([...users.map(String), String(req.user._id)])
    );
    if (uniqueUserIds.length < 2) {
      return next(new AppError('A group requires at least 2 members', 400));
    }

    const created = await Chat.create({
      chatName: name.trim(),
      description: description?.trim() || '',
      isGroupChat: true,
      users: uniqueUserIds,
      admins: [req.user._id],
      groupAdmin: req.user._id,
    });

    const chat = await populateChatQuery(Chat.findById(created._id));
    res.status(201).json({ success: true, chat });
  } catch (err) {
    next(err);
  }
};

const isUserGroupAdmin = (chat, user) => {
  const uid = String(user._id);
  if (user.role === 'admin') return true;
  if (String(chat.groupAdmin) === uid) return true;
  return (chat.admins || []).some((id) => String(id) === uid);
};

// PUT /api/chats/group/rename
const renameGroup = async (req, res, next) => {
  try {
    const { chatId, chatName, description } = req.body;
    if (!chatId || (!chatName?.trim() && description === undefined)) {
      return next(new AppError('chatId and updated details are required', 400));
    }

    const chat = await Chat.findById(chatId);
    if (!chat || !chat.isGroupChat) {
      return next(new AppError('Group chat not found', 404));
    }
    if (!chat.users.some((u) => String(u) === String(req.user._id))) {
      return next(new AppError('You are not a member of this group', 403));
    }

    if (chatName?.trim()) chat.chatName = chatName.trim();
    if (description !== undefined) chat.description = String(description).trim();
    await chat.save();

    const updated = await populateChatQuery(Chat.findById(chatId));
    res.json({ success: true, chat: updated });
  } catch (err) {
    next(err);
  }
};

// PUT /api/chats/group/add
const addToGroup = async (req, res, next) => {
  try {
    const { chatId, userId } = req.body;
    const chat = await Chat.findById(chatId);
    if (!chat || !chat.isGroupChat) {
      return next(new AppError('Group chat not found', 404));
    }
    if (!isUserGroupAdmin(chat, req.user)) {
      return next(new AppError('Only group admins can add members', 403));
    }

    const target = await User.findById(userId).select('privacy name');
    if (!target) return next(new AppError('User not found', 404));
    if (target.privacy?.groupAddPermission === 'nobody') {
      return next(
        new AppError(`${target.name}'s privacy settings prevent adding to groups`, 403)
      );
    }

    const updated = await populateChatQuery(
      Chat.findByIdAndUpdate(chatId, { $addToSet: { users: userId } }, { new: true })
    );
    res.json({ success: true, chat: updated });
  } catch (err) {
    next(err);
  }
};

// PUT /api/chats/group/remove
const removeFromGroup = async (req, res, next) => {
  try {
    const { chatId, userId } = req.body;
    const chat = await Chat.findById(chatId);
    if (!chat || !chat.isGroupChat) {
      return next(new AppError('Group chat not found', 404));
    }

    const isSelfLeave = String(userId) === String(req.user._id);
    if (!isSelfLeave && !isUserGroupAdmin(chat, req.user)) {
      return next(new AppError('Only group admins can remove other members', 403));
    }
    if (chat.users.length <= 2) {
      return next(new AppError('A group must keep at least 2 participants', 400));
    }

    const updated = await populateChatQuery(
      Chat.findByIdAndUpdate(
        chatId,
        { $pull: { users: userId, admins: userId } },
        { new: true }
      )
    );
    res.json({ success: true, chat: updated });
  } catch (err) {
    next(err);
  }
};

// PUT /api/chats/group/admin
const toggleGroupAdmin = async (req, res, next) => {
  try {
    const { chatId, userId } = req.body;
    const chat = await Chat.findById(chatId);
    if (!chat || !chat.isGroupChat) {
      return next(new AppError('Group chat not found', 404));
    }
    if (!isUserGroupAdmin(chat, req.user)) {
      return next(new AppError('Only group admins can manage admin roles', 403));
    }

    const alreadyAdmin = (chat.admins || []).some(
      (id) => String(id) === String(userId)
    );
    const updateOp = alreadyAdmin
      ? { $pull: { admins: userId } }
      : { $addToSet: { admins: userId } };

    const updated = await populateChatQuery(
      Chat.findByIdAndUpdate(chatId, updateOp, { new: true })
    );
    res.json({ success: true, chat: updated });
  } catch (err) {
    next(err);
  }
};

// PATCH /api/chats/:chatId/pin
const togglePinChat = async (req, res, next) => {
  try {
    const { chatId } = req.params;
    const chat = await Chat.findById(chatId);
    if (!chat) return next(new AppError('Chat not found', 404));

    const isPinned = (chat.pinnedBy || []).some(
      (id) => String(id) === String(req.user._id)
    );
    if (!isPinned) {
      const pinnedCount = await Chat.countDocuments({ pinnedBy: req.user._id });
      if (pinnedCount >= 3) {
        return next(new AppError('You can pin at most 3 chats', 400));
      }
    }

    await Chat.findByIdAndUpdate(
      chatId,
      isPinned
        ? { $pull: { pinnedBy: req.user._id } }
        : { $addToSet: { pinnedBy: req.user._id } }
    );
    res.json({ success: true, pinned: !isPinned });
  } catch (err) {
    next(err);
  }
};

// PATCH /api/chats/:chatId/archive
const toggleArchiveChat = async (req, res, next) => {
  try {
    const { chatId } = req.params;
    const chat = await Chat.findById(chatId);
    if (!chat) return next(new AppError('Chat not found', 404));

    const isArchived = (chat.archivedBy || []).some(
      (id) => String(id) === String(req.user._id)
    );
    await Chat.findByIdAndUpdate(
      chatId,
      isArchived
        ? { $pull: { archivedBy: req.user._id } }
        : { $addToSet: { archivedBy: req.user._id } }
    );
    res.json({ success: true, archived: !isArchived });
  } catch (err) {
    next(err);
  }
};

// PATCH /api/chats/:chatId/mute
const toggleMuteChat = async (req, res, next) => {
  try {
    const { chatId } = req.params;
    const chat = await Chat.findById(chatId);
    if (!chat) return next(new AppError('Chat not found', 404));

    const isMuted = (chat.mutedBy || []).some(
      (id) => String(id) === String(req.user._id)
    );
    await Chat.findByIdAndUpdate(
      chatId,
      isMuted
        ? { $pull: { mutedBy: req.user._id } }
        : { $addToSet: { mutedBy: req.user._id } }
    );
    res.json({ success: true, muted: !isMuted });
  } catch (err) {
    next(err);
  }
};

module.exports = {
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
};
