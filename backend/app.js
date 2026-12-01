const path = require('path');
const os = require('os');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const cookieParser = require('cookie-parser');
const morgan = require('morgan');

const mongoose = require('mongoose');
const connectDB = require('./config/db');
const { notFound, errorHandler } = require('./middleware/errorMiddleware');
const { sanitizeInputs } = require('./middleware/sanitize');

const authRoutes = require('./routes/authRoutes');
const userRoutes = require('./routes/userRoutes');
const chatRoutes = require('./routes/chatRoutes');
const messageRoutes = require('./routes/messageRoutes');
const adminRoutes = require('./routes/adminRoutes');
const callRoutes = require('./routes/callRoutes');

const app = express();

const allowedOrigins = (process.env.CLIENT_URL || 'http://localhost:5173')
  .split(',')
  .map((o) => o.trim());

if (process.env.VERCEL_URL) {
  allowedOrigins.push(`https://${process.env.VERCEL_URL}`);
}
if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
  allowedOrigins.push(`https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`);
}

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);
app.use(
  cors({
    origin: allowedOrigins,
    credentials: true,
  })
);
app.use(compression());
app.use(cookieParser());
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true, limit: '2mb' }));
app.use(sanitizeInputs);

if (process.env.NODE_ENV !== 'test') {
  app.use(morgan('dev'));
}

const uploadsPath = process.env.VERCEL
  ? path.join(os.tmpdir(), 'chatbuddy-uploads')
  : path.join(__dirname, 'uploads');
app.use('/uploads', express.static(uploadsPath));

app.get('/api/health', (req, res) => {
  res.json({ success: true, status: 'ok', service: 'ChatBuddy API' });
});

// Ensure MongoDB is connected in serverless environments (e.g. Vercel)
app.use(async (req, res, next) => {
  try {
    if (!process.env.MONGO_URI) {
      return res.status(503).json({
        success: false,
        message: 'Database not configured: MONGO_URI environment variable is missing on Vercel.',
      });
    }
    if (mongoose.connection.readyState === 0) {
      await connectDB(2, 500);
    }
    next();
  } catch (err) {
    next(err);
  }
});

app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/chats', chatRoutes);
app.use('/api/messages', messageRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/calls', callRoutes);

app.use(notFound);
app.use(errorHandler);

module.exports = app;
