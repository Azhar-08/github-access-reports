const express = require("express");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const { apiKeyAuth } = require("./middleware/auth");
const { errorHandler } = require("./middleware/errorHandler");
const {
  getAccessReport,
  getUserReport,
  getRepoReport,
  invalidateCache,
} = require("./controllers/reportController");

const app = express();

// Security headers
app.use(helmet());
app.use(express.json());

// Rate limiting: 30 report requests per minute per IP
const reportLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, error: "Too many requests — please wait and retry" },
});

// Health check (no auth required)
app.get("/health", (req, res) => {
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

// All report routes require auth + rate limiting
app.use("/api", apiKeyAuth, reportLimiter);

/**
 * GET /api/report
 * Returns the full access report (user->repos and repo->users).
 * Query params:
 *   ?refresh=true  — bypass cache and fetch fresh data
 */
app.get("/api/report", getAccessReport);

/**
 * GET /api/report/users/:username
 * Returns repo access info for a specific user.
 */
app.get("/api/report/users/:username", getUserReport);

/**
 * GET /api/report/repos/:repoName
 * Returns collaborator info for a specific repository.
 */
app.get("/api/report/repos/:repoName", getRepoReport);

/**
 * DELETE /api/report/cache
 * Invalidates the cached report.
 */
app.delete("/api/report/cache", invalidateCache);

// 404 handler
app.use((req, res) => {
  res.status(404).json({ success: false, error: `Route ${req.method} ${req.path} not found` });
});

// Global error handler
app.use(errorHandler);

module.exports = app;
