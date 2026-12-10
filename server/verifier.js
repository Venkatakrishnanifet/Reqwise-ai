import { execFile } from 'node:child_process';
import { readdir, readFile } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{0,60}$/;
const IS_WIN = process.platform === 'win32';

function truncate(text, maxChars = 12_000) {
  const str = String(text || '').trim();
  if (str.length <= maxChars) return str;
  return `${str.slice(0, maxChars)}\n... [truncated ${str.length - maxChars} chars]`;
}

function safeResolve(workspaceDir, ...segments) {
  const root = resolve(workspaceDir);
  const target = resolve(root, ...segments);
  if (target !== root && !target.startsWith(root + sep)) {
    throw new Error('Requested path escapes workspace root.');
  }
  return target;
}

async function runAllowlistedCommand(command, args, { cwd, timeout = 60_000, maxOutput = 10_000 }) {
  const startedAt = Date.now();
  try {
    const { stdout, stderr } = await execFileAsync(command, args, {
      cwd,
      timeout,
      maxBuffer: 2 * 1024 * 1024,
      windowsHide: true,
      shell: IS_WIN && /\.(cmd|bat)$/i.test(command),
      env: { ...process.env, CI: 'true', FORCE_COLOR: '0' }
    });
    return {
      ok: true,
      exitCode: 0,
      durationMs: Date.now() - startedAt,
      output: truncate([stdout, stderr].filter(Boolean).join('\n'), maxOutput)
    };
  } catch (error) {
    const timedOut = Boolean(error?.killed && error?.signal === 'SIGTERM');
    const combined = [error?.stdout, error?.stderr, error?.message].filter(Boolean).join('\n');
    return {
      ok: false,
      exitCode: typeof error?.code === 'number' ? error.code : 1,
      timedOut,
      durationMs: Date.now() - startedAt,
      output: truncate(combined, maxOutput)
    };
  }
}

export async function listWorkspaceSpecs(workspaceDir) {
  const specsRoot = safeResolve(workspaceDir, 'specs');
  let entries = [];
  try {
    entries = await readdir(specsRoot, { withFileTypes: true });
  } catch {
    return [];
  }

  const results = [];
  for (const entry of entries) {
    if (!entry.isDirectory() || !SLUG_PATTERN.test(entry.name)) continue;
    const specPath = safeResolve(workspaceDir, 'specs', entry.name, 'spec.md');
    try {
      const content = await readFile(specPath, 'utf8');
      const titleMatch = content.match(/^#\s+(.+)$/m);
      results.push({
        slug: entry.name,
        title: titleMatch ? titleMatch[1].replace(/\s+—\s+Specification$/i, '').trim() : entry.name,
        specPath: `specs/${entry.name}/spec.md`
      });
    } catch {
      // Skip folders without spec.md
    }
  }
  return results;
}

export async function readSpecArtifacts(workspaceDir, slug) {
  if (!slug || !SLUG_PATTERN.test(slug)) {
    return { specMarkdown: '', openApiYaml: '', specPath: '' };
  }
  const readOptional = async filename => {
    try {
      return await readFile(safeResolve(workspaceDir, 'specs', slug, filename), 'utf8');
    } catch {
      return '';
    }
  };
  const [specMarkdown, openApiYaml] = await Promise.all([
    readOptional('spec.md'),
    readOptional('openapi.yaml')
  ]);
  return {
    specMarkdown: truncate(specMarkdown, 18_000),
    openApiYaml: truncate(openApiYaml, 8_000),
    specPath: specMarkdown ? `specs/${slug}/spec.md` : ''
  };
}

export async function collectVerificationEvidence(
  workspaceDir,
  { includeGitDiff = true, runTypecheck = true, runTests = false } = {}
) {
  const cwd = resolve(workspaceDir);
  const checks = {
    gitStatus: null,
    gitDiffStat: null,
    gitDiff: null,
    typecheck: null,
    tests: null
  };

  if (includeGitDiff) {
    checks.gitStatus = await runAllowlistedCommand('git', ['status', '--short'], {
      cwd,
      timeout: 15_000,
      maxOutput: 4_000
    });
    checks.gitDiffStat = await runAllowlistedCommand('git', ['diff', '--stat', 'HEAD'], {
      cwd,
      timeout: 15_000,
      maxOutput: 4_000
    });
    checks.gitDiff = await runAllowlistedCommand(
      'git',
      ['diff', 'HEAD', '--', '.', ':!package-lock.json', ':!yarn.lock', ':!pnpm-lock.yaml'],
      { cwd, timeout: 20_000, maxOutput: 18_000 }
    );
  }

  if (runTypecheck) {
    const npxBin = IS_WIN ? 'npx.cmd' : 'npx';
    checks.typecheck = await runAllowlistedCommand(npxBin, ['tsc', '--noEmit'], {
      cwd,
      timeout: 60_000,
      maxOutput: 8_000
    });
  }

  if (runTests) {
    const npmBin = IS_WIN ? 'npm.cmd' : 'npm';
    checks.tests = await runAllowlistedCommand(npmBin, ['test', '--', '--watch=false'], {
      cwd,
      timeout: 90_000,
      maxOutput: 10_000
    });
  }

  return checks;
}