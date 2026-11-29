const mongoose = require('mongoose');
const logger = require('../utils/logger');

const connectDB = async (retries = 5, delayMs = 2000) => {
  const uri = process.env.MONGO_URI;
  if (!uri) {
    throw new Error('MONGO_URI is not defined in environment variables');
  }

  for (let attempt = 1; attempt <= retries; attempt += 1) {
    try {
      const conn = await mongoose.connect(uri);
      logger.info('MongoDB connected', {
        host: conn.connection.host,
        db: conn.connection.name,
      });
      return conn;
    } catch (err) {
      logger.error(`MongoDB connection attempt ${attempt}/${retries} failed`, {
        error: err.message,
      });
      if (attempt === retries) throw err;
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  return null;
};

module.exports = connectDB;
