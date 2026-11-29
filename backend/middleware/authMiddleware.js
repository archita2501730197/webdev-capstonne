const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { AppError } = require('./errorMiddleware');

const protect = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return next(new AppError('Not authorized, access token missing', 401));
    }

    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, process.env.JWT_ACCESS_SECRET);

    const user = await User.findById(decoded.id).select('-password -refreshTokens');
    if (!user) {
      return next(new AppError('Not authorized, user no longer exists', 401));
    }
    if (user.isBanned) {
      return next(new AppError('Your account has been suspended by an administrator', 403));
    }

    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
};

const authorizeRoles = (...roles) => (req, res, next) => {
  if (!req.user || !roles.includes(req.user.role)) {
    return next(
      new AppError(`Access denied: requires ${roles.join(' or ')} role`, 403)
    );
  }
  next();
};

module.exports = { protect, authorizeRoles };
