const pLimit = require("p-limit");
const { createGitHubClient } = require("./githubClient");
const config = require("../config");
const logger = require("../utils/logger");

class GitHubService {
  constructor() {
    this.octokit = createGitHubClient();
    this.org = config.github.org;
    this.limit = pLimit(config.concurrency.limit);
  }

  /**
   * Fetch all repositories in the org using pagination.
   * Returns array of { id, name, full_name, private, visibility, html_url }
   */
  async listOrgRepos() {
    logger.debug(`Fetching repositories for org: ${this.org}`);
    const repos = await this.octokit.paginate(
      this.octokit.repos.listForOrg,
      { org: this.org, type: "all", per_page: 100 },
      (response) =>
        response.data.map((r) => ({
          id: r.id,
          name: r.name,
          full_name: r.full_name,
          private: r.private,
          visibility: r.visibility,
          html_url: r.html_url,
          default_branch: r.default_branch,
        }))
    );
    logger.info(`Found ${repos.length} repositories in org: ${this.org}`);
    return repos;
  }

  /**
   * Fetch all collaborators for a single repo with their permission level.
   * Returns array of { login, id, avatar_url, html_url, role_name, permissions }
   */
  async listRepoCollaborators(repoName) {
    try {
      const collaborators = await this.octokit.paginate(
        this.octokit.repos.listCollaborators,
        { owner: this.org, repo: repoName, affiliation: "all", per_page: 100 },
        (response) =>
          response.data.map((u) => ({
            login: u.login,
            id: u.id,
            avatar_url: u.avatar_url,
            html_url: u.html_url,
            role_name: u.role_name || null,
            permissions: u.permissions || {},
          }))
      );
      return collaborators;
    } catch (err) {
      // 403 means token lacks collaborator-read access on this specific repo; skip gracefully
      if (err.status === 403 || err.status === 404) {
        logger.warn(`Skipping collaborators for ${repoName}: ${err.message}`);
        return [];
      }
      throw err;
    }
  }

  /**
   * Fetch all teams in the org with their repos and members.
   * Returns a Map: login -> Set<repoName>
   * This is used to supplement direct-collaborator data (teams grant access too).
   */
  async buildTeamAccessMap() {
    logger.debug("Building team-based access map...");
    const teamAccessMap = new Map(); // login -> Set<repoFullName>

    let teams;
    try {
      teams = await this.octokit.paginate(
        this.octokit.teams.list,
        { org: this.org, per_page: 100 }
      );
    } catch (err) {
      logger.warn(`Could not fetch teams (may lack org read permission): ${err.message}`);
      return teamAccessMap;
    }

    logger.info(`Found ${teams.length} teams — fetching their repos and members in parallel`);

    await Promise.all(
      teams.map((team) =>
        this.limit(async () => {
          const [teamRepos, teamMembers] = await Promise.all([
            this._listTeamRepos(team.slug),
            this._listTeamMembers(team.slug),
          ]);

          for (const member of teamMembers) {
            if (!teamAccessMap.has(member.login)) {
              teamAccessMap.set(member.login, new Set());
            }
            for (const repo of teamRepos) {
              teamAccessMap.get(member.login).add(repo.name);
            }
          }
        })
      )
    );

    return teamAccessMap;
  }

  async _listTeamRepos(teamSlug) {
    try {
      return await this.octokit.paginate(
        this.octokit.teams.listReposInOrg,
        { org: this.org, team_slug: teamSlug, per_page: 100 },
        (r) => r.data
      );
    } catch {
      return [];
    }
  }

  async _listTeamMembers(teamSlug) {
    try {
      return await this.octokit.paginate(
        this.octokit.teams.listMembersInOrg,
        { org: this.org, team_slug: teamSlug, per_page: 100 },
        (r) => r.data
      );
    } catch {
      return [];
    }
  }

  /**
   * Core method: fetches collaborators for all repos in parallel (bounded by concurrency limit).
   * Returns { repoCollaborators: Map<repoName, collaborator[]> }
   */
  async fetchAllRepoCollaborators(repos) {
    logger.info(`Fetching collaborators for ${repos.length} repos (concurrency: ${config.concurrency.limit})...`);

    const repoCollaborators = new Map();
    const errors = [];

    await Promise.all(
      repos.map((repo) =>
        this.limit(async () => {
          try {
            const collaborators = await this.listRepoCollaborators(repo.name);
            repoCollaborators.set(repo.name, collaborators);
            logger.debug(`${repo.name}: ${collaborators.length} collaborators`);
          } catch (err) {
            logger.error(`Failed to fetch collaborators for ${repo.name}: ${err.message}`);
            errors.push({ repo: repo.name, error: err.message });
            repoCollaborators.set(repo.name, []);
          }
        })
      )
    );

    if (errors.length > 0) {
      logger.warn(`${errors.length} repos had errors during collaborator fetch`);
    }

    return { repoCollaborators, errors };
  }
}

module.exports = GitHubService;
