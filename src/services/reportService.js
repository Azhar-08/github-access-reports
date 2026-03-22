const GitHubService = require("./githubService");
const Cache = require("../utils/cache");
const config = require("../config");
const logger = require("../utils/logger");

const CACHE_KEY = "access_report";

class ReportService {
  constructor() {
    this.githubService = new GitHubService();
    this.cache = new Cache(config.cache.ttlSeconds);
  }

  /**
   * Returns a cached report if available; otherwise generates a fresh one.
   */
  async getReport({ forceRefresh = false } = {}) {
    if (!forceRefresh) {
      const cached = this.cache.get(CACHE_KEY);
      if (cached) {
        logger.debug("Returning cached access report");
        const ttl = this.cache.ttlRemaining(CACHE_KEY);
        return { ...cached, cached: true, cache_ttl_remaining_seconds: ttl };
      }
    }

    const report = await this._generateReport();
    this.cache.set(CACHE_KEY, report);
    return { ...report, cached: false, cache_ttl_remaining_seconds: config.cache.ttlSeconds };
  }

  /**
   * Builds the full access report:
   * - Lists all org repos
   * - Fetches collaborators per repo (in parallel)
   * - Aggregates into user->repos and repo->users views
   */
  async _generateReport() {
    const startTime = Date.now();
    logger.info("Generating fresh access report...");

    // Step 1: Get all repos
    const repos = await this.githubService.listOrgRepos();

    // Step 2: Fetch collaborators per repo in parallel
    const { repoCollaborators, errors } = await this.githubService.fetchAllRepoCollaborators(repos);

    // Step 3: Build normalized data structures
    const userMap = new Map();   // login -> { user info, repos: [] }
    const repoReport = [];       // array of { repo info, collaborators: [] }

    for (const repo of repos) {
      const collaborators = repoCollaborators.get(repo.name) || [];

      const repoEntry = {
        name: repo.name,
        full_name: repo.full_name,
        visibility: repo.visibility,
        html_url: repo.html_url,
        collaborator_count: collaborators.length,
        collaborators: collaborators.map((u) => ({
          login: u.login,
          role_name: u.role_name,
          permissions: u.permissions,
        })),
      };
      repoReport.push(repoEntry);

      // Build user-centric map
      for (const user of collaborators) {
        if (!userMap.has(user.login)) {
          userMap.set(user.login, {
            login: user.login,
            id: user.id,
            avatar_url: user.avatar_url,
            html_url: user.html_url,
            repo_count: 0,
            repositories: [],
          });
        }
        const userEntry = userMap.get(user.login);
        userEntry.repo_count += 1;
        userEntry.repositories.push({
          name: repo.name,
          full_name: repo.full_name,
          visibility: repo.visibility,
          role_name: user.role_name,
          permissions: user.permissions,
        });
      }
    }

    // Sort for deterministic output
    const userReport = Array.from(userMap.values()).sort((a, b) =>
      a.login.localeCompare(b.login)
    );
    repoReport.sort((a, b) => a.name.localeCompare(b.name));

    const durationMs = Date.now() - startTime;
    logger.info(`Report generated in ${durationMs}ms — ${repos.length} repos, ${userReport.length} users`);

    return {
      generated_at: new Date().toISOString(),
      organization: config.github.org,
      duration_ms: durationMs,
      summary: {
        total_repositories: repos.length,
        total_users: userReport.length,
        errors: errors.length,
      },
      errors: errors.length > 0 ? errors : undefined,
      // User-centric view: which repos each user can access
      users: userReport,
      // Repo-centric view: which users have access to each repo
      repositories: repoReport,
    };
  }

  invalidateCache() {
    this.cache.invalidate(CACHE_KEY);
    logger.info("Access report cache invalidated");
  }
}

module.exports = ReportService;
