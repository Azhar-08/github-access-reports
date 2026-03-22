const ReportService = require("../services/reportService");
const logger = require("../utils/logger");

// Singleton service instance (shared across requests to benefit from caching)
const reportService = new ReportService();

async function getAccessReport(req, res, next) {
  try {
    const forceRefresh = req.query.refresh === "true";
    if (forceRefresh) {
      logger.info("Force refresh requested — bypassing cache");
    }

    const report = await reportService.getReport({ forceRefresh });

    res.json({
      success: true,
      data: report,
    });
  } catch (err) {
    next(err);
  }
}

async function getUserReport(req, res, next) {
  try {
    const { username } = req.params;
    const report = await reportService.getReport();

    const user = report.users.find(
      (u) => u.login.toLowerCase() === username.toLowerCase()
    );

    if (!user) {
      return res.status(404).json({
        success: false,
        error: `User '${username}' not found in organization access report`,
      });
    }

    res.json({ success: true, data: user });
  } catch (err) {
    next(err);
  }
}

async function getRepoReport(req, res, next) {
  try {
    const { repoName } = req.params;
    const report = await reportService.getReport();

    const repo = report.repositories.find(
      (r) => r.name.toLowerCase() === repoName.toLowerCase()
    );

    if (!repo) {
      return res.status(404).json({
        success: false,
        error: `Repository '${repoName}' not found in organization access report`,
      });
    }

    res.json({ success: true, data: repo });
  } catch (err) {
    next(err);
  }
}

async function invalidateCache(req, res, next) {
  try {
    reportService.invalidateCache();
    res.json({ success: true, message: "Cache invalidated. Next request will fetch fresh data." });
  } catch (err) {
    next(err);
  }
}

module.exports = { getAccessReport, getUserReport, getRepoReport, invalidateCache };
