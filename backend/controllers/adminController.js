const User = require('../models/User');
const Chat = require('../models/Chat');
const Message = require('../models/Message');
const Report = require('../models/Report');
const { AppError } = require('../middleware/errorMiddleware');

// GET /api/admin/stats
const getDashboardStats = async (req, res, next) => {
  try {
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

    const [
      totalUsers,
      onlineUsers,
      totalChats,
      groupChats,
      totalMessages,
      openReports,
      messagesPerDay,
    ] = await Promise.all([
      User.countDocuments(),
      User.countDocuments({ isOnline: true }),
      Chat.countDocuments(),
      Chat.countDocuments({ isGroupChat: true }),
      Message.countDocuments(),
      Report.countDocuments({ status: 'open' }),
      Message.aggregate([
        { $match: { createdAt: { $gte: sevenDaysAgo } } },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
            count: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
      ]),
    ]);

    res.json({
      success: true,
      stats: {
        totalUsers,
        onlineUsers,
        totalChats,
        groupChats,
        directChats: totalChats - groupChats,
        totalMessages,
        openReports,
        messagesPerDay,
      },
    });
  } catch (err) {
    next(err);
  }
};

// GET /api/admin/users?search=...
const getAllUsers = async (req, res, next) => {
  try {
    const keyword = (req.query.search || '').trim();
    const filter = keyword
      ? {
          $or: [
            { name: { $regex: keyword, $options: 'i' } },
            { username: { $regex: keyword, $options: 'i' } },
            { email: { $regex: keyword, $options: 'i' } },
          ],
        }
      : {};

    const users = await User.find(filter)
      .select('-password -refreshTokens')
      .sort({ createdAt: -1 });
    res.json({ success: true, users });
  } catch (err) {
    next(err);
  }
};

// PATCH /api/admin/users/:id/role
const updateUserRole = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { role } = req.body;
    if (!['user', 'admin'].includes(role)) {
      return next(new AppError('Role must be user or admin', 400));
    }
    if (String(id) === String(req.user._id) && role !== 'admin') {
      return next(new AppError('You cannot demote your own admin account', 400));
    }

    const user = await User.findByIdAndUpdate(
      id,
      { role },
      { new: true, runValidators: true }
    ).select('-password -refreshTokens');
    if (!user) return next(new AppError('User not found', 404));

    res.json({ success: true, user });
  } catch (err) {
    next(err);
  }
};

// PATCH /api/admin/users/:id/ban
const toggleBanUser = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (String(id) === String(req.user._id)) {
      return next(new AppError('You cannot ban your own admin account', 400));
    }

    const existing = await User.findById(id);
    if (!existing) return next(new AppError('User not found', 404));

    existing.isBanned = !existing.isBanned;
    if (existing.isBanned) existing.refreshTokens = [];
    await existing.save({ validateBeforeSave: false });

    const clean = existing.toObject();
    delete clean.password;
    delete clean.refreshTokens;
    res.json({ success: true, user: clean });
  } catch (err) {
    next(err);
  }
};

// DELETE /api/admin/users/:id
const deleteUser = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (String(id) === String(req.user._id)) {
      return next(new AppError('You cannot delete your own admin account', 400));
    }
    const user = await User.findByIdAndDelete(id);
    if (!user) return next(new AppError('User not found', 404));
    res.json({ success: true, message: 'User deleted' });
  } catch (err) {
    next(err);
  }
};

// GET /api/admin/chats
const getAllChats = async (req, res, next) => {
  try {
    const chats = await Chat.find()
      .populate('users', 'name username email role isOnline')
      .populate('groupAdmin', 'name username')
      .populate('latestMessage', 'content messageType createdAt')
      .sort({ updatedAt: -1 })
      .limit(100);
    res.json({ success: true, chats });
  } catch (err) {
    next(err);
  }
};

// GET /api/admin/reports
const getReports = async (req, res, next) => {
  try {
    const reports = await Report.find()
      .populate('reporter', 'name username email')
      .populate('reportedUser', 'name username email isBanned')
      .populate('reportedMessage', 'content messageType isDeleted')
      .sort({ createdAt: -1 })
      .limit(100);
    res.json({ success: true, reports });
  } catch (err) {
    next(err);
  }
};

// PATCH /api/admin/reports/:id
const resolveReport = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { status } = req.body;
    if (!['open', 'resolved', 'dismissed'].includes(status)) {
      return next(new AppError('Invalid report status', 400));
    }
    const report = await Report.findByIdAndUpdate(
      id,
      { status },
      { new: true }
    )
      .populate('reporter', 'name username email')
      .populate('reportedUser', 'name username email isBanned')
      .populate('reportedMessage', 'content messageType isDeleted');

    if (!report) return next(new AppError('Report not found', 404));
    res.json({ success: true, report });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  getDashboardStats,
  getAllUsers,
  updateUserRole,
  toggleBanUser,
  deleteUser,
  getAllChats,
  getReports,
  resolveReport,
};
