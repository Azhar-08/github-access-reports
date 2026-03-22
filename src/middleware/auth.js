const config = require("../config");
const logger = require("../utils/logger");

/**
 * Optional API key middleware.
 * If API_KEY is set in env, all requests must include:
 *   Header: x-api-key: <your_key>
 * If API_KEY is not set, this middleware is a no-op (useful for local dev).
 */
function apiKeyAuth(req, res, next) {
  if (!config.auth.apiKey) {
    // No API key configured — allow all requests (log a warning in production)
    if (config.server.nodeEnv === "production") {
      logger.warn("No API_KEY configured — endpoint is unprotected!");
    }
    return next();
  }

  const providedKey = req.headers["x-api-key"];
  if (!providedKey || providedKey !== config.auth.apiKey) {
    logger.warn(`Unauthorized request from ${req.ip} — invalid or missing API key`);
    return res.status(401).json({
      success: false,
      error: "Unauthorized: missing or invalid x-api-key header",
    });
  }

  next();
}

module.exports = { apiKeyAuth };
