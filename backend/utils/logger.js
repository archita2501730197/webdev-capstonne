const format = (level, message, meta = {}) => {
  const entry = {
    ts: new Date().toISOString(),
    level,
    message,
    ...meta,
  };
  return process.env.NODE_ENV === 'production'
    ? JSON.stringify(entry)
    : `[${entry.ts}] ${level.toUpperCase()}: ${message}${
        Object.keys(meta).length ? ` ${JSON.stringify(meta)}` : ''
      }`;
};

module.exports = {
  info: (msg, meta) => console.log(format('info', msg, meta)),
  warn: (msg, meta) => console.warn(format('warn', msg, meta)),
  error: (msg, meta) => console.error(format('error', msg, meta)),
};
