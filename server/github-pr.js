import { execFile } from 'node:child_process';
import { resolve } from 'node:path';
import { promisify } from 'node:util';
import { ensureFeatureBranch, getGitBranchState, sanitizeSlug } from './code-patcher.js';

const execFileAsync = promisify(execFile);

const EXCLUDED_GIT_PATHSPECS = [
  ':(exclude).env',
  ':(exclude).env.*',
  ':(exclude)*.pem',
  ':(exclude)*.key',
  ':(exclude)*.pfx',
  ':(exclude)*.p12',
  ':(exclude)*.crt'
];

async function runCmd(bin, args, cwd, extraEnv = {}) {
  try {
    const { stdout, stderr } = await execFileAsync(bin, args, {
      cwd,
      timeout: 30_000,
      maxBuffer: 2 * 1024 * 1024,
      windowsHide: true,
      env: { ...process.env, GIT_TERMINAL_PROMPT: '0', ...extraEnv }
    });
    return { ok: true, stdout: stdout.trim(), stderr: stderr.trim() };
  } catch (error) {
    return {
      ok: false,
      stdout: String(error?.stdout || '').trim(),
      stderr: String(error?.stderr || error?.message || '').trim()
    };
  }
}

export function parseGitHubRemote(remoteUrl) {
  const raw = String(remoteUrl || '').trim();
  if (!raw) return null;

  // Matches https://github.com/owner/repo(.git) or git@github.com:owner/repo(.git) or ssh://git@github.com/owner/repo(.git)
  const match = raw.match(/(?:https?:\/\/[^/@]+@?|ssh:\/\/[^/@]+@?|git@)([^:/]+)[:/]([^/]+)\/([^/]+?)(?:\.git)?\/?$/i);
  if (!match) return null;

  const host = match[1].toLowerCase();
  const owner = match[2];
  const repo = match[3];
  const isGitHubDotCom = host === 'github.com';
  const apiBase = isGitHubDotCom
    ? 'https://api.github.com'
    : (process.env.GITHUB_API_URL || `https://${host}/api/v3`).replace(/\/+$/, '');

  return {
    host,
    owner,
    repo,
    fullName: `${owner}/${repo}`,
    webUrl: `https://${host}/${owner}/${repo}`,
    apiBase,
    isGitHub: host.includes('github')
  };
}

async function detectBaseBranch(cwd) {
  const sym = await runCmd('git', ['symbolic-ref', 'refs/remotes/origin/HEAD'], cwd);
  if (sym.ok && sym.stdout.startsWith('refs/remotes/origin/')) {
    return sym.stdout.replace('refs/remotes/origin/', '').trim();
  }

  for (const candidate of ['main', 'master', 'develop']) {
    const exists = await runCmd('git', ['show-ref', '--verify', '--quiet', `refs/remotes/origin/${candidate}`], cwd);
    if (exists.ok) return candidate;
  }
  return 'main';
}

async function hasGhCliAuth(cwd) {
  const res = await runCmd('gh', ['auth', 'status'], cwd);
  return res.ok;
}

export async function getGitHubReadiness(workspaceDir, tokenOverride = '') {
  const cwd = resolve(workspaceDir);
  const git = await getGitBranchState(cwd);

  if (!git.isGitRepo) {
    return {
      ...git,
      workspaceDir: cwd,
      remoteUrl: '',
      github: null,
      baseBranch: 'main',
      dirtyFiles: [],
      ghCliAvailable: false,
      hasToken: false
    };
  }

  const [remoteRes, statusRes, baseBranch, ghCliAvailable] = await Promise.all([
    runCmd('git', ['remote', 'get-url', 'origin'], cwd),
    runCmd('git', ['status', '--porcelain', '-uall'], cwd),
    detectBaseBranch(cwd),
    hasGhCliAuth(cwd)
  ]);

  const remoteUrl = remoteRes.ok ? remoteRes.stdout : '';
  const github = parseGitHubRemote(remoteUrl);
  const dirtyFiles = statusRes.ok && statusRes.stdout
    ? statusRes.stdout.split(/\r?\n/).filter(Boolean).slice(0, 40)
    : [];
  const hasToken = Boolean((tokenOverride || process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '').trim());

  return {
    ...git,
    workspaceDir: cwd,
    remoteUrl,
    github,
    baseBranch,
    dirtyFiles,
    ghCliAvailable,
    hasToken
  };
}

export function formatPrBody({
  projectName = '',
  slug = '',
  summary = '',
  verification = null,
  changedFiles = []
}) {
  const sections = [];

  sections.push(`## ${projectName || slug || 'ReqWise Feature'}`);
  if (summary && summary.trim()) {
    sections.push(summary.trim());
  }

  if (slug) {
    sections.push(`**Spec Artifacts:** \`specs/${slug}/spec.md\`, \`specs/${slug}/tasks.md\`, \`specs/${slug}/openapi.yaml\``);
  }

  if (Array.isArray(changedFiles) && changedFiles.length) {
    const fileLines = changedFiles.slice(0, 25).map(f => `- \`${f}\``).join('\n');
    sections.push(`### Files Included\n\n${fileLines}`);
  }

  if (verification && Array.isArray(verification.criteria) && verification.criteria.length) {
    const rows = verification.criteria.map(c =>
      `| ${c.id || '-'} | ${String(c.status || '').replace(/\|/g, '/')} | ${String(c.criterion || '').replace(/\|/g, '/').slice(0, 90)} | ${String(c.evidence || c.gap || '').replace(/\|/g, '/').slice(0, 100)} |`
    );

    const checkBadges = [
      verification.checks?.typecheck ? `Typecheck/Build: ${verification.checks.typecheck.ok ? 'PASS' : 'FAIL'}` : null,
      verification.checks?.tests ? `Tests: ${verification.checks.tests.ok ? 'PASS' : 'FAIL'}` : null
    ].filter(Boolean).join(' · ');

    sections.push(
      `### ReqWise AC Verification Scorecard (**${verification.overallStatus}**)\n\n` +
      (checkBadges ? `${checkBadges}\n\n` : '') +
      `| ID | Status | Criterion | Evidence / Gap |\n` +
      `|---|---|---|---|\n` +
      rows.join('\n')
    );
  }

  sections.push('---\n_Draft PR generated by ReqWise Agent._');
  return sections.join('\n\n');
}

async function createPrViaGitHubApi({ github, token, title, body, head, base }) {
  const endpoint = `${github.apiBase}/repos/${github.owner}/${github.repo}/pulls`;
  const headers = {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'Content-Type': 'application/json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'ReqWise-Agent'
  };

  const res = await fetch(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify({ title, head, base, body, draft: true })
  });

  const data = await res.json().catch(() => ({}));
  if (res.ok) {
    return {
      prCreated: true,
      alreadyExisted: false,
      prUrl: data.html_url || '',
      prNumber: data.number || null,
      method: 'github-api'
    };
  }

  // If a PR already exists for this branch, look it up and return its URL cleanly
  const msg = String(data?.message || '') + ' ' + JSON.stringify(data?.errors || []);
  if (res.status === 422 && /pull request already exists/i.test(msg)) {
    const existingRes = await fetch(
      `${github.apiBase}/repos/${github.owner}/${github.repo}/pulls?head=${encodeURIComponent(`${github.owner}:${head}`)}&state=open`,
      { headers }
    );
    const existingList = await existingRes.json().catch(() => []);
    if (Array.isArray(existingList) && existingList[0]?.html_url) {
      return {
        prCreated: false,
        alreadyExisted: true,
        prUrl: existingList[0].html_url,
        prNumber: existingList[0].number || null,
        method: 'github-api'
      };
    }
  }

  throw new Error(`GitHub API PR creation failed (${res.status}): ${data?.message || 'Check token repo scope.'}`);
}

async function createPrViaGhCli({ cwd, title, body, head, base }) {
  const res = await runCmd(
    'gh',
    ['pr', 'create', '--draft', '--base', base, '--head', head, '--title', title, '--body', body],
    cwd
  );
  if (!res.ok) {
    throw new Error(res.stderr || res.stdout || 'gh pr create failed.');
  }
  const urlMatch = res.stdout.match(/https:\/\/\S+/);
  const prUrl = urlMatch ? urlMatch[0] : '';
  const numMatch = prUrl.match(/\/pull\/(\d+)/);
  return {
    prCreated: true,
    alreadyExisted: false,
    prUrl,
    prNumber: numMatch ? Number(numMatch[1]) : null,
    method: 'gh-cli'
  };
}

export async function commitPushAndCreateDraftPr(
  workspaceDir,
  {
    slug = 'reqwise-feature',
    projectName = '',
    title = '',
    summary = '',
    commitMessage = '',
    baseBranch = '',
    autoBranch = true,
    createPr = true,
    verification = null,
    githubToken = ''
  } = {}
) {
  const cwd = resolve(workspaceDir);
  const safeSlug = sanitizeSlug(slug || projectName);
  const readiness = await getGitHubReadiness(cwd, githubToken);

  if (!readiness.isGitRepo) {
    throw new Error('Target workspace is not a git repository.');
  }
  if (!readiness.remoteUrl) {
    throw new Error('No "origin" git remote is configured in this repository.');
  }

  // Ensure we never commit/push straight to main/master/develop
  let branch = readiness.branch;
  if (autoBranch || readiness.isProtected) {
    const branchInfo = await ensureFeatureBranch(cwd, safeSlug);
    branch = branchInfo.branch || branch;
  }

  const finalCheck = await getGitBranchState(cwd);
  if (finalCheck.isProtected) {
    throw new Error(`Refusing to commit or push directly from protected branch "${finalCheck.branch}".`);
  }
  branch = finalCheck.branch;

  // Stage non-secret workspace changes
  const addRes = await runCmd('git', ['add', '-A', '--', '.', ...EXCLUDED_GIT_PATHSPECS], cwd);
  if (!addRes.ok) {
    throw new Error(`git add failed: ${addRes.stderr}`);
  }

  const stagedRes = await runCmd('git', ['diff', '--cached', '--name-only'], cwd);
  const stagedFiles = stagedRes.ok && stagedRes.stdout
    ? stagedRes.stdout.split(/\r?\n/).filter(Boolean)
    : [];

  let committed = false;
  let commitHash = '';
  const finalCommitMsg = String(commitMessage || `feat(${safeSlug}): implement ReqWise story`).trim().slice(0, 160);

  if (stagedFiles.length > 0) {
    const commitRes = await runCmd('git', ['commit', '-m', finalCommitMsg], cwd);
    if (!commitRes.ok) {
      throw new Error(`git commit failed: ${commitRes.stderr || commitRes.stdout}`);
    }
    committed = true;
    const hashRes = await runCmd('git', ['rev-parse', '--short', 'HEAD'], cwd);
    commitHash = hashRes.ok ? hashRes.stdout : '';
  }

  // Verify branch has commits before pushing
  const headCheck = await runCmd('git', ['rev-parse', '--verify', 'HEAD'], cwd);
  if (!headCheck.ok) {
    throw new Error('Repository has no commits yet and no stageable changes were found.');
  }

  const pushRes = await runCmd('git', ['push', '-u', 'origin', branch], cwd);
  if (!pushRes.ok) {
    throw new Error(`git push failed: ${pushRes.stderr || pushRes.stdout}`);
  }

  const resolvedBase = (baseBranch || readiness.baseBranch || 'main').trim();
  const diffFilesRes = await runCmd('git', ['diff', '--name-only', `origin/${resolvedBase}...HEAD`], cwd);
  const changedFiles = diffFilesRes.ok && diffFilesRes.stdout
    ? diffFilesRes.stdout.split(/\r?\n/).filter(Boolean)
    : stagedFiles;

  const prTitle = String(title || `feat: ${projectName || safeSlug}`).trim().slice(0, 120);
  const prBody = formatPrBody({
    projectName: projectName || safeSlug,
    slug: safeSlug,
    summary,
    verification,
    changedFiles
  });

  const compareUrl = readiness.github
    ? `${readiness.github.webUrl}/compare/${encodeURIComponent(resolvedBase)}...${encodeURIComponent(branch)}?expand=1`
    : '';

  if (!createPr) {
    return {
      branch,
      baseBranch: resolvedBase,
      committed,
      commitHash,
      pushed: true,
      prCreated: false,
      alreadyExisted: false,
      prUrl: '',
      prNumber: null,
      compareUrl,
      changedFiles,
      warning: ''
    };
  }

  const resolvedToken = (githubToken || process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '').trim();
  let prOutcome = { prCreated: false, alreadyExisted: false, prUrl: '', prNumber: null, method: 'none' };
  let warning = '';

  try {
    if (resolvedToken && readiness.github) {
      prOutcome = await createPrViaGitHubApi({
        github: readiness.github,
        token: resolvedToken,
        title: prTitle,
        body: prBody,
        head: branch,
        base: resolvedBase
      });
    } else if (readiness.ghCliAvailable) {
      prOutcome = await createPrViaGhCli({
        cwd,
        title: prTitle,
        body: prBody,
        head: branch,
        base: resolvedBase
      });
    } else {
      warning = 'Branch pushed, but neither GITHUB_TOKEN nor authenticated `gh` CLI was found. Open the compare link below to create the Draft PR in GitHub.';
    }
  } catch (err) {
    warning = `${err instanceof Error ? err.message : 'PR creation failed.'} Branch was pushed—use the compare link below to open the PR in GitHub.`;
  }

  return {
    branch,
    baseBranch: resolvedBase,
    committed,
    commitHash,
    pushed: true,
    ...prOutcome,
    compareUrl,
    changedFiles,
    warning
  };
}