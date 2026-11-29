const User = require('../models/User');
const Report = require('../models/Report');
const { AppError } = require('../middleware/errorMiddleware');

// GET /api/users?search=...
const searchUsers = async (req, res, next) => {
  try {
    const keyword = (req.query.search || '').trim();
    const filter = {
      _id: { $ne: req.user._id },
      isBanned: { $ne: true },
      ...(keyword && {
        $or: [
          { name: { $regex: keyword, $options: 'i' } },
          { username: { $regex: keyword, $options: 'i' } },
          { email: { $regex: keyword, $options: 'i' } },
        ],
      }),
    };

    const users = await User.find(filter)
      .select('-password -refreshTokens')
      .sort({ isOnline: -1, name: 1 })
      .limit(50);

    res.json({ success: true, users });
  } catch (err) {
    next(err);
  }
};

// PUT /api/users/profile
const updateProfile = async (req, res, next) => {
  try {
    const { name, about, avatar, privacy } = req.body;
    const updates = {};
    if (name !== undefined) updates.name = name.trim();
    if (about !== undefined) updates.about = about.trim();
    if (avatar !== undefined) updates.avatar = avatar;
    if (privacy && typeof privacy === 'object') {
      if (typeof privacy.showLastSeen === 'boolean') {
        updates['privacy.showLastSeen'] = privacy.showLastSeen;
      }
      if (typeof privacy.showReadReceipts === 'boolean') {
        updates['privacy.showReadReceipts'] = privacy.showReadReceipts;
      }
      if (['everyone', 'nobody'].includes(privacy.groupAddPermission)) {
        updates['privacy.groupAddPermission'] = privacy.groupAddPermission;
      }
    }

    const updated = await User.findByIdAndUpdate(req.user._id, updates, {
      new: true,
      runValidators: true,
    }).select('-password -refreshTokens');

    if (!updated) return next(new AppError('User not found', 404));
    res.json({ success: true, user: updated });
  } catch (err) {
    next(err);
  }
};

// PUT /api/users/password
const changePassword = async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword || newPassword.length < 6) {
      return next(
        new AppError('Current password and new password (min 6 chars) are required', 400)
      );
    }

    const user = await User.findById(req.user._id).select('+password');
    if (!user || !(await user.matchPassword(currentPassword))) {
      return next(new AppError('Current password is incorrect', 401));
    }

    user.password = newPassword;
    await user.save();
    res.json({ success: true, message: 'Password updated successfully' });
  } catch (err) {
    next(err);
  }
};

// POST /api/users/avatar
const uploadAvatar = async (req, res, next) => {
  try {
    if (!req.file) {
      return next(new AppError('Avatar image file is required', 400));
    }
    const avatarUrl = `/uploads/${req.file.filename}`;
    const updated = await User.findByIdAndUpdate(
      req.user._id,
      { avatar: avatarUrl },
      { new: true }
    ).select('-password -refreshTokens');

    res.json({ success: true, user: updated, avatarUrl });
  } catch (err) {
    next(err);
  }
};

// POST /api/users/reports
const submitReport = async (req, res, next) => {
  try {
    const { reportedUser, reportedMessage, reason } = req.body;
    if (!reason || (!reportedUser && !reportedMessage)) {
      return next(
        new AppError('Reason and target user or message are required', 400)
      );
    }
    const report = await Report.create({
      reporter: req.user._id,
      reportedUser: reportedUser || null,
      reportedMessage: reportedMessage || null,
      reason: reason.trim(),
    });
    res.status(201).json({ success: true, report });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  searchUsers,
  updateProfile,
  changePassword,
  uploadAvatar,
  submitReport,
};
