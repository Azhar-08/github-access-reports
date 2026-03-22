const app = require("./app");
const config = require("./config");
const logger = require("./utils/logger");

const server = app.listen(config.server.port, () => {
  logger.info(`GitHub Access Report service started`, {
    port: config.server.port,
    env: config.server.nodeEnv,
    org: config.github.org,
    cache_ttl: `${config.cache.ttlSeconds}s`,
    concurrency: config.concurrency.limit,
    auth: config.auth.apiKey ? "API key enabled" : "No API key (open access)",
  });
});

// Graceful shutdown
process.on("SIGTERM", () => {
  logger.info("SIGTERM received — shutting down gracefully");
  server.close(() => process.exit(0));
});

process.on("SIGINT", () => {
  logger.info("SIGINT received — shutting down gracefully");
  server.close(() => process.exit(0));
});

module.exports = server;
