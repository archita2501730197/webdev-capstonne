const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Chat = require('../models/Chat');
const Message = require('../models/Message');

const onlineSockets = new Map();

const getOnlineUserIds = () => Array.from(onlineSockets.keys());

const isChatMember = async (chatId, userId) => {
  if (!chatId) return false;
  const chat = await Chat.findOne({
    _id: chatId,
    users: { $elemMatch: { $eq: userId } },
  }).select('_id users');
  return chat;
};

const initSocket = (io) => {
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (!token) return next(new Error('Authentication token required'));

      const decoded = jwt.verify(token, process.env.JWT_ACCESS_SECRET);
      const user = await User.findById(decoded.id).select(
        'name username email role isBanned privacy'
      );
      if (!user || user.isBanned) {
        return next(new Error('Unauthorized socket connection'));
      }
      socket.user = user;
      return next();
    } catch {
      return next(new Error('Invalid or expired socket token'));
    }
  });

  io.on('connection', async (socket) => {
    const userId = String(socket.user._id);
    socket.join(userId);

    if (!onlineSockets.has(userId)) {
      onlineSockets.set(userId, new Set());
    }
    onlineSockets.get(userId).add(socket.id);

    await User.findByIdAndUpdate(userId, {
      isOnline: true,
      lastSeen: new Date(),
    });

    io.emit('online-users', getOnlineUserIds());

    socket.on('join-chat', async (chatId) => {
      const chat = await isChatMember(chatId, userId);
      if (chat) socket.join(String(chatId));
    });

    socket.on('leave-chat', (chatId) => {
      if (chatId) socket.leave(String(chatId));
    });

    socket.on('typing', async ({ chatId }) => {
      const chat = await isChatMember(chatId, userId);
      if (!chat) return;
      socket.to(String(chatId)).emit('typing', {
        chatId: String(chatId),
        userId,
        userName: socket.user.name,
      });
    });

    socket.on('stop-typing', async ({ chatId }) => {
      const chat = await isChatMember(chatId, userId);
      if (!chat) return;
      socket.to(String(chatId)).emit('stop-typing', {
        chatId: String(chatId),
        userId,
      });
    });

    socket.on('new-message', async (message) => {
      const chatId = message?.chat?._id || message?.chat;
      const chat = await isChatMember(chatId, userId);
      if (!chat) return;

      const deliveredIds = [];
      chat.users.forEach((participant) => {
        const pid = String(participant);
        if (pid === userId) return;
        io.to(pid).emit('message-received', message);
        if (onlineSockets.has(pid)) {
          deliveredIds.push(pid);
        }
      });

      if (deliveredIds.length > 0 && message?._id) {
        await Message.findByIdAndUpdate(message._id, {
          $addToSet: { deliveredTo: { $each: deliveredIds } },
        });
        io.to(userId).emit('message-delivered', {
          chatId: String(chatId),
          messageId: String(message._id),
          deliveredTo: deliveredIds,
        });
      }
    });

    socket.on('messages-read', async ({ chatId }) => {
      if (socket.user.privacy?.showReadReceipts === false) return;
      const chat = await isChatMember(chatId, userId);
      if (!chat) return;

      chat.users.forEach((pid) => {
        const targetId = String(pid);
        if (targetId === userId) return;
        io.to(targetId).emit('messages-seen', {
          chatId: String(chatId),
          readerId: userId,
        });
      });
    });

    socket.on('message-updated', async ({ chatId, message }) => {
      const chat = await isChatMember(chatId, userId);
      if (!chat || !message) return;
      socket.to(String(chatId)).emit('message-updated', {
        chatId: String(chatId),
        message,
      });
    });

    // WebRTC Voice & Video Call Signaling
    socket.on('call-user', ({ toUserId, offer, callType, chatId }) => {
      if (!toUserId || !offer) return;
      io.to(String(toUserId)).emit('incoming-call', {
        fromUser: {
          _id: userId,
          name: socket.user.name,
          username: socket.user.username,
        },
        offer,
        callType: callType === 'video' ? 'video' : 'audio',
        chatId,
      });
    });

    socket.on('answer-call', ({ toUserId, answer }) => {
      if (!toUserId || !answer) return;
      io.to(String(toUserId)).emit('call-answered', {
        fromUserId: userId,
        answer,
      });
    });

    socket.on('ice-candidate', ({ toUserId, candidate }) => {
      if (!toUserId || !candidate) return;
      io.to(String(toUserId)).emit('ice-candidate', {
        fromUserId: userId,
        candidate,
      });
    });

    socket.on('reject-call', ({ toUserId }) => {
      if (!toUserId) return;
      io.to(String(toUserId)).emit('call-rejected', { fromUserId: userId });
    });

    socket.on('end-call', ({ toUserId }) => {
      if (!toUserId) return;
      io.to(String(toUserId)).emit('call-ended', { fromUserId: userId });
    });

    socket.on('disconnect', async () => {
      const sockets = onlineSockets.get(userId);
      if (sockets) {
        sockets.delete(socket.id);
        if (sockets.size === 0) {
          onlineSockets.delete(userId);
          await User.findByIdAndUpdate(userId, {
            isOnline: false,
            lastSeen: new Date(),
          });
        }
      }
      io.emit('online-users', getOnlineUserIds());
    });
  });
};

module.exports = initSocket;
