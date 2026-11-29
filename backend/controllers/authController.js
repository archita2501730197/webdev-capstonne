const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { AppError } = require('../middleware/errorMiddleware');
const {
  generateAccessToken,
  generateRefreshToken,
  hashToken,
  getRefreshCookieOptions,
} = require('../utils/generateTokens');

const sanitizeUser = (user) => ({
  _id: user._id,
  name: user.name,
  username: user.username,
  email: user.email,
  role: user.role,
  isBanned: user.isBanned,
  about: user.about,
  avatar: user.avatar,
  isOnline: user.isOnline,
  lastSeen: user.lastSeen,
  privacy: user.privacy,
  createdAt: user.createdAt,
});

const issueSessionTokens = async (user, res) => {
  const accessToken = generateAccessToken(user);
  const refreshToken = generateRefreshToken(user);
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

  const activeTokens = (user.refreshTokens || []).filter(
    (entry) => entry.expiresAt > new Date()
  );
  activeTokens.push({ tokenHash: hashToken(refreshToken), expiresAt });

  user.refreshTokens = activeTokens.slice(-10);
  await user.save({ validateBeforeSave: false });

  res.cookie('refreshToken', refreshToken, getRefreshCookieOptions());
  return { accessToken, refreshToken };
};

// POST /api/auth/register
const register = async (req, res, next) => {
  try {
    const { name, username, email, password, about } = req.body;
    if (!name || !email || !password) {
      return next(new AppError('Name, email, and password are required', 400));
    }

    const derivedUsername = (
      username ||
      email.split('@')[0].replace(/[^a-zA-Z0-9_.-]/g, '') +
        Math.floor(100 + Math.random() * 900)
    )
      .toLowerCase()
      .trim();

    const existing = await User.findOne({
      $or: [
        { email: email.toLowerCase().trim() },
        { username: derivedUsername },
      ],
    });
    if (existing) {
      return next(new AppError('Email or username is already taken', 409));
    }

    const user = await User.create({
      name: name.trim(),
      username: derivedUsername,
      email: email.toLowerCase().trim(),
      password,
      about: about?.trim() || undefined,
      role: 'user',
    });

    const { accessToken, refreshToken } = await issueSessionTokens(user, res);

    res.status(201).json({
      success: true,
      user: sanitizeUser(user),
      accessToken,
      refreshToken,
    });
  } catch (err) {
    next(err);
  }
};

// POST /api/auth/login
const login = async (req, res, next) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return next(new AppError('Email and password are required', 400));
    }

    const identifier = email.toLowerCase().trim();
    const user = await User.findOne({
      $or: [{ email: identifier }, { username: identifier }],
    }).select('+password +refreshTokens');

    if (!user || !(await user.matchPassword(password))) {
      return next(new AppError('Invalid credentials', 401));
    }
    if (user.isBanned) {
      return next(new AppError('Account suspended by administrator', 403));
    }

    user.isOnline = true;
    user.lastSeen = new Date();
    const { accessToken, refreshToken } = await issueSessionTokens(user, res);

    res.json({
      success: true,
      user: sanitizeUser(user),
      accessToken,
      refreshToken,
    });
  } catch (err) {
    next(err);
  }
};

// POST /api/auth/refresh
const refresh = async (req, res, next) => {
  try {
    const incoming = req.cookies?.refreshToken || req.body?.refreshToken;
    if (!incoming) {
      return next(new AppError('Refresh token is required', 401));
    }

    const decoded = jwt.verify(incoming, process.env.JWT_REFRESH_SECRET);
    const user = await User.findById(decoded.id).select('+refreshTokens');
    if (!user || user.isBanned) {
      return next(new AppError('Invalid session', 401));
    }

    const incomingHash = hashToken(incoming);
    const tokenIndex = (user.refreshTokens || []).findIndex(
      (t) => t.tokenHash === incomingHash && t.expiresAt > new Date()
    );

    if (tokenIndex === -1) {
      // Reuse detection: revoke all sessions if an already-rotated token is presented
      user.refreshTokens = [];
      await user.save({ validateBeforeSave: false });
      res.clearCookie('refreshToken', getRefreshCookieOptions());
      return next(new AppError('Refresh token revoked or expired', 401));
    }

    // Rotate: remove old token hash and issue fresh pair
    user.refreshTokens.splice(tokenIndex, 1);
    const { accessToken, refreshToken } = await issueSessionTokens(user, res);

    res.json({
      success: true,
      accessToken,
      refreshToken,
    });
  } catch (err) {
    next(err);
  }
};

// POST /api/auth/logout
const logout = async (req, res, next) => {
  try {
    const incoming = req.cookies?.refreshToken || req.body?.refreshToken;
    const user = await User.findById(req.user._id).select('+refreshTokens');
    if (user) {
      if (incoming) {
        const incomingHash = hashToken(incoming);
        user.refreshTokens = (user.refreshTokens || []).filter(
          (t) => t.tokenHash !== incomingHash
        );
      }
      user.isOnline = false;
      user.lastSeen = new Date();
      await user.save({ validateBeforeSave: false });
    }

    res.clearCookie('refreshToken', getRefreshCookieOptions());
    res.json({ success: true, message: 'Logged out' });
  } catch (err) {
    next(err);
  }
};

// POST /api/auth/logout-all
const logoutAllDevices = async (req, res, next) => {
  try {
    await User.findByIdAndUpdate(req.user._id, {
      refreshTokens: [],
      isOnline: false,
      lastSeen: new Date(),
    });
    res.clearCookie('refreshToken', getRefreshCookieOptions());
    res.json({ success: true, message: 'Logged out from all devices' });
  } catch (err) {
    next(err);
  }
};

// GET /api/auth/me
const getMe = async (req, res) => {
  res.json({ success: true, user: req.user });
};

module.exports = {
  register,
  login,
  refresh,
  logout,
  logoutAllDevices,
  getMe,
};
