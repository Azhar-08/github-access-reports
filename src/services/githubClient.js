const { Octokit } = require("@octokit/rest");
const { throttling } = require("@octokit/plugin-throttling");
const { retry } = require("@octokit/plugin-retry");
const config = require("../config");
const logger = require("../utils/logger");

const ThrottledOctokit = Octokit.plugin(throttling, retry);

/**
 * Creates and returns a configured Octokit instance with:
 * - Automatic rate-limit throttling (waits and retries)
 * - Automatic retry on transient server errors (5xx)
 */
function createGitHubClient() {
  return new ThrottledOctokit({
    auth: config.github.token,
    request: { retries: 3 },
    throttle: {
      onRateLimit(retryAfter, options, octokit, retryCount) {
        logger.warn(`Rate limit hit for ${options.method} ${options.url}. Retry #${retryCount} after ${retryAfter}s`);
        return retryCount < 3; // retry up to 3 times
      },
      onSecondaryRateLimit(retryAfter, options, octokit, retryCount) {
        logger.warn(`Secondary rate limit hit for ${options.method} ${options.url}. Retry #${retryCount}`);
        return retryCount < 2;
      },
    },
  });
}

module.exports = { createGitHubClient };
