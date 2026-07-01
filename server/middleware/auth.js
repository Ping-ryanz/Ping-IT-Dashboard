const logger = require('../utils/logger');

// Optional API-key gate. If API_KEY is unset (e.g. local dev), auth is disabled
// and a warning is logged so it's never silently off in production by accident.
module.exports = function apiKeyAuth(req, res, next) {
  const expected = process.env.API_KEY;
  if (!expected) {
    if (process.env.NODE_ENV === 'production') {
      logger.warn('API_KEY is not set — endpoints are UNAUTHENTICATED');
    }
    return next();
  }
  const provided = req.header('x-api-key');
  if (provided && provided === expected) return next();
  return res.status(401).json({ error: 'Unauthorized' });
};
