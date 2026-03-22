require("dotenv").config();

function requireEnv(name) {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

const config = {
  github: {
    token: requireEnv("GITHUB_TOKEN"),
    org: requireEnv("GITHUB_ORG"),
  },
  server: {
    port: parseInt(process.env.PORT || "3000", 10),
    nodeEnv: process.env.NODE_ENV || "development",
  },
  cache: {
    ttlSeconds: parseInt(process.env.CACHE_TTL_SECONDS || "300", 10),
  },
  concurrency: {
    limit: parseInt(process.env.CONCURRENCY_LIMIT || "10", 10),
  },
  auth: {
    // apiKey: process.env.API_KEY || null,
  },
};

module.exports = config;
