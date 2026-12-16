// Fetch real GitHub numbers for the profile cards.
// Uses PROFILE_TOKEN (fine-grained PAT, read-only public repos) or GITHUB_TOKEN.
// With no token, exits quietly so render.mjs falls back to labelled sample data.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const config = JSON.parse(await readFile(path.join(root, 'config.json'), 'utf8'));
const token = process.env.PROFILE_TOKEN || process.env.GITHUB_TOKEN;

if (!token) {
  console.log('No PROFILE_TOKEN/GITHUB_TOKEN set — keeping existing/sample data.');
  process.exit(0);
}

const query = `
query ($login: String!) {
  user(login: $login) {
    followers { totalCount }
    allRepositories: repositories(ownerAffiliations: OWNER, privacy: PUBLIC) { totalCount }
    repositories(first: 100, ownerAffiliations: OWNER, privacy: PUBLIC, isFork: false) {
      totalCount
      nodes {
        stargazerCount
        languages(first: 10, orderBy: { field: SIZE, direction: DESC }) {
          edges { size node { name color } }
        }
      }
    }
    pullRequests { totalCount }
    issues { totalCount }
    contributionsCollection {
      totalCommitContributions
      totalPullRequestContributions
      totalIssueContributions
      contributionCalendar {
        totalContributions
        weeks { contributionDays { date contributionCount } }
      }
    }
  }
}`;

const res = await fetch('https://api.github.com/graphql', {
  method: 'POST',
  headers: {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
    'User-Agent': 'profile-cards',
  },
  body: JSON.stringify({ query, variables: { login: config.username } }),
});

if (!res.ok) {
  console.error(`GitHub GraphQL failed: ${res.status} ${await res.text()}`);
  process.exit(1);
}

const json = await res.json();
if (json.errors?.length) {
  console.error('GitHub GraphQL errors:', JSON.stringify(json.errors));
  process.exit(1);
}

const user = json.data.user;
const repos = user.repositories.nodes;
const languages = {};
for (const repo of repos) {
  for (const edge of repo.languages.edges) {
    languages[edge.node.name] ??= { name: edge.node.name, color: edge.node.color, size: 0 };
    languages[edge.node.name].size += edge.size;
  }
}

const calendar = user.contributionsCollection.contributionCalendar;
const days = calendar.weeks.flatMap((w) => w.contributionDays);

// Streaks from the contribution calendar.
let longest = 0;
let run = 0;
let runStart = null;
let longestStart = null;
let longestEnd = null;
for (const day of days) {
  if (day.contributionCount > 0) { if (!run) runStart = day.date; run++; }
  else run = 0;
  if (run > longest) {
    longest = run;
    longestStart = runStart;
    longestEnd = day.date;
  }
}
let current = 0;
let currentEnd = null;
let currentStart = null;
for (let i = days.length - 1; i >= 0; i--) {
  if (days[i].contributionCount > 0) {
    current++;
    currentEnd ??= days[i].date;
    currentStart = days[i].date;
  }
  else if (i === days.length - 1) continue; // today may simply have none yet
  else break;
}

const data = {
  sample: false,
  fetchedAt: new Date().toISOString(),
  stats: {
    commits: user.contributionsCollection.totalCommitContributions,
    pullRequests: user.pullRequests.totalCount,
    issues: user.issues.totalCount,
    stars: repos.reduce((sum, r) => sum + r.stargazerCount, 0),
    repos: user.allRepositories.totalCount, // incl. forks, matches profile sidebar
    followers: user.followers.totalCount,
  },
  languages: Object.values(languages).sort((a, b) => b.size - a.size),
  contributions: {
    total: calendar.totalContributions,
    currentStreak: current,
    longestStreak: longest,
    longestStreakStart: longestStart,
    longestStreakEnd: longestEnd,
    currentStreakStart: currentStart,
    currentStreakEnd: currentEnd,
    days: days.map((d) => ({ date: d.date, count: d.contributionCount })),
  },
};

await mkdir(path.join(root, 'data'), { recursive: true });
await writeFile(path.join(root, 'data', 'github.json'), JSON.stringify(data, null, 2));
console.log(`Fetched real data for ${config.username}:`, data.stats);
