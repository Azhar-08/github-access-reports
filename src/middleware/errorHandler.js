const logger = require("../utils/logger");

function errorHandler(err, req, res, _next) {
  // GitHub API errors
  if (err.status) {
    const statusMap = {
      401: "GitHub authentication failed — check your GITHUB_TOKEN",
      403: "GitHub permission denied — token may lack required scopes",
      404: "GitHub resource not found — check your GITHUB_ORG",
      422: "GitHub validation error",
      429: "GitHub rate limit exceeded — please retry later",
    };
    const message = statusMap[err.status] || err.message;
    logger.error(`GitHub API error ${err.status}: ${message}`);
    return res.status(err.status >= 500 ? 502 : err.status).json({
      success: false,
      error: message,
      details: err.response?.data?.message,
    });
  }

  // Config / startup errors
  if (err.message?.startsWith("Missing required environment variable")) {
    logger.error(`Configuration error: ${err.message}`);
    return res.status(500).json({
      success: false,
      error: "Server configuration error",
      details: err.message,
    });
  }

  // Generic
  logger.error("Unexpected error:", err);
  res.status(500).json({
    success: false,
    error: "Internal server error",
  });
}

module.exports = { errorHandler };
