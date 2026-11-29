const { AppError } = require('./errorMiddleware');

const stripDangerousKeys = (obj) => {
  if (!obj || typeof obj !== 'object') return obj;
  if (Array.isArray(obj)) return obj.map(stripDangerousKeys);

  const clean = {};
  for (const [key, value] of Object.entries(obj)) {
    if (key.startsWith('$') || key.includes('.')) continue;
    clean[key] = stripDangerousKeys(value);
  }
  return clean;
};

const sanitizeInputs = (req, res, next) => {
  if (req.body && typeof req.body === 'object') {
    req.body = stripDangerousKeys(req.body);
  }
  if (req.query && typeof req.query === 'object') {
    req.query = stripDangerousKeys(req.query);
  }
  next();
};

const verifyCsrfOrigin = (req, res, next) => {
  if (process.env.NODE_ENV === 'test') return next();
  const origin = req.headers.origin;
  if (!origin) return next();
  const allowed = (process.env.CLIENT_URL || 'http://localhost:5173')
    .split(',')
    .map((o) => o.trim());
  if (process.env.VERCEL_URL) {
    allowed.push(`https://${process.env.VERCEL_URL}`);
  }
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    allowed.push(`https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`);
  }
  if (!allowed.includes(origin)) {
    return next(new AppError('Origin not allowed for token refresh', 403));
  }
  return next();
};

module.exports = { sanitizeInputs, verifyCsrfOrigin };
