import { execFile } from 'node:child_process';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { dirname, extname, relative, resolve, sep } from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

const PROTECTED_BRANCH_RE = /^(main|master|develop|dev|prod|production|release\/.*)$/i;
const MAX_PATCH_FILES = 10;
const MAX_FILE_BYTES = 250_000;

const BLOCKED_SEGMENTS = new Set([
  '.git', '.vs', '.idea', 'node_modules', 'bin', 'obj', 'dist', 'build', 'coverage', 'packages'
]);

const BLOCKED_FILENAMES = new Set([
  'package-lock.json', 'yarn.lock', 'pnpm-lock.yaml', '.env', '.env.local', '.env.production'
]);

const BLOCKED_EXTENSIONS = new Set([
  '.pem', '.key', '.pfx', '.p12', '.crt', '.cer', '.exe', '.dll', '.pdb', '.zip', '.png', '.jpg', '.jpeg', '.pdf'
]);

const ALLOWED_EXTENSIONS = new Set([
  '.cs', '.csproj', '.razor', '.cshtml', '.ts', '.tsx', '.js', '.mjs', '.cjs',
  '.html', '.scss', '.css', '.json', '.sql', '.yaml', '.yml', '.xml', '.md', '.http', '.config'
]);

function toPosix(p) {
  return String(p || '').replaceAll('\\', '/').replace(/^\.\//, '').replace(/^\/+/, '');
}

export function sanitizeSlug(raw) {
  return String(raw || 'reqwise-feature')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || 'reqwise-feature';
}

export function validateCodePatchPath(workspaceDir, rawPath) {
  const relPath = toPosix(rawPath).trim();
  if (!relPath || relPath.includes('\0') || relPath.includes('..')) {
    throw new Error(`Invalid or unsafe file path: "${rawPath}"`);
  }

  const segments = relPath.split('/').filter(Boolean);
  if (segments.length === 0) {
    throw new Error(`Empty file path: "${rawPath}"`);
  }

  for (const seg of segments) {
    if (BLOCKED_SEGMENTS.has(seg)) {
      throw new Error(`Writing inside "${seg}/" is blocked for safety: ${relPath}`);
    }
  }

  const filename = segments[segments.length - 1].toLowerCase();
  if (BLOCKED_FILENAMES.has(filename) || filename.startsWith('.env.')) {
    throw new Error(`Modifying sensitive or lock file "${filename}" is blocked.`);
  }

  const ext = extname(filename);
  if (BLOCKED_EXTENSIONS.has(ext) || !ALLOWED_EXTENSIONS.has(ext)) {
    throw new Error(`File extension "${ext || '(none)'}" is not allowed for code patching: ${relPath}`);
  }

  const root = resolve(workspaceDir);
  const fullPath = resolve(root, relPath);
  if (fullPath !== root && !fullPath.startsWith(root + sep)) {
    throw new Error(`Path escapes workspace root: ${relPath}`);
  }

  return { relPath: toPosix(relative(root, fullPath)), fullPath };
}

async function runGit(cwd, args) {
  try {
    const { stdout, stderr } = await execFileAsync('git', args, {
      cwd,
      timeout: 15_000,
      maxBuffer: 1024 * 1024,
      windowsHide: true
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

export async function getGitBranchState(workspaceDir) {
  const cwd = resolve(workspaceDir);
  const inside = await runGit(cwd, ['rev-parse', '--is-inside-work-tree']);
  if (!inside.ok || inside.stdout !== 'true') {
    return {
      isGitRepo: false,
      branch: '',
      isProtected: false,
      dirtyCount: 0,
      hasCommits: false
    };
  }

  const [branchRes, statusRes, headRes] = await Promise.all([
    runGit(cwd, ['symbolic-ref', '--short', 'HEAD']),
    runGit(cwd, ['status', '--porcelain']),
    runGit(cwd, ['rev-parse', '--verify', 'HEAD'])
  ]);

  let branch = branchRes.ok ? branchRes.stdout : '';
  if (!branch) {
    const fallback = await runGit(cwd, ['rev-parse', '--abbrev-ref', 'HEAD']);
    branch = fallback.ok ? fallback.stdout : 'HEAD';
  }

  const dirtyLines = statusRes.ok && statusRes.stdout
    ? statusRes.stdout.split(/\r?\n/).filter(Boolean)
    : [];

  return {
    isGitRepo: true,
    branch,
    isProtected: PROTECTED_BRANCH_RE.test(branch),
    dirtyCount: dirtyLines.length,
    hasCommits: headRes.ok
  };
}

export async function ensureFeatureBranch(workspaceDir, slug) {
  const cwd = resolve(workspaceDir);
  const targetBranch = `reqwise/${sanitizeSlug(slug)}`;
  const state = await getGitBranchState(cwd);

  if (!state.isGitRepo) {
    return { switched: false, created: false, branch: '', isGitRepo: false };
  }

  if (state.branch === targetBranch) {
    return { switched: false, created: false, branch: targetBranch, isGitRepo: true };
  }

  // Check if target branch already exists
  const exists = await runGit(cwd, ['show-ref', '--verify', '--quiet', `refs/heads/${targetBranch}`]);
  if (exists.ok) {
    const checkout = await runGit(cwd, ['checkout', targetBranch]);
    if (!checkout.ok) {
      throw new Error(`Could not switch to existing branch "${targetBranch}": ${checkout.stderr}`);
    }
    return { switched: true, created: false, branch: targetBranch, isGitRepo: true };
  }

  // Create new branch from current HEAD (preserves uncommitted working tree files)
  const create = await runGit(cwd, ['checkout', '-b', targetBranch]);
  if (!create.ok) {
    throw new Error(`Could not create feature branch "${targetBranch}": ${create.stderr}`);
  }
  return { switched: true, created: true, branch: targetBranch, isGitRepo: true };
}

function splitLines(text) {
  if (!text) return [];
  const normalized = text.replace(/\r\n/g, '\n');
  const lines = normalized.split('\n');
  if (lines.length && lines[lines.length - 1] === '') lines.pop();
  return lines;
}

export function buildUnifiedDiff(relPath, oldContent, newContent) {
  const oldLines = splitLines(oldContent);
  const newLines = splitLines(newContent);

  if (!oldLines.length) {
    const body = newLines.map(l => `+${l}`).join('\n');
    return {
      added: newLines.length,
      removed: 0,
      diff: `--- /dev/null\n+++ b/${relPath}\n@@ -0,0 +1,${newLines.length} @@\n${body}`
    };
  }

  // Trim common prefix and suffix to keep LCS matrix small and fast
  let start = 0;
  while (start < oldLines.length && start < newLines.length && oldLines[start] === newLines[start]) {
    start++;
  }
  let oldEnd = oldLines.length - 1;
  let newEnd = newLines.length - 1;
  while (oldEnd >= start && newEnd >= start && oldLines[oldEnd] === newLines[newEnd]) {
    oldEnd--;
    newEnd--;
  }

  const a = oldLines.slice(start, oldEnd + 1);
  const b = newLines.slice(start, newEnd + 1);
  const ops = [];

  if (a.length * b.length > 1_500_000) {
    // Fallback for very large files
    for (const line of a) ops.push({ type: '-', text: line });
    for (const line of b) ops.push({ type: '+', text: line });
  } else {
    const m = a.length;
    const n = b.length;
    const dp = Array.from({ length: m + 1 }, () => new Int32Array(n + 1));

    for (let i = m - 1; i >= 0; i--) {
      for (let j = n - 1; j >= 0; j--) {
        dp[i][j] = a[i] === b[j]
          ? dp[i + 1][j + 1] + 1
          : Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }

    let i = 0;
    let j = 0;
    while (i < m && j < n) {
      if (a[i] === b[j]) {
        ops.push({ type: ' ', text: a[i++] });
        j++;
      } else if (dp[i + 1][j] >= dp[i][j + 1]) {
        ops.push({ type: '-', text: a[i++] });
      } else {
        ops.push({ type: '+', text: b[j++] });
      }
    }
    while (i < m) ops.push({ type: '-', text: a[i++] });
    while (j < n) ops.push({ type: '+', text: b[j++] });
  }

  const fullOps = [
    ...oldLines.slice(0, start).map(text => ({ type: ' ', text })),
    ...ops,
    ...oldLines.slice(oldEnd + 1).map(text => ({ type: ' ', text }))
  ];

  let added = 0;
  let removed = 0;
  const changedIndices = [];
  fullOps.forEach((op, idx) => {
    if (op.type === '+') { added++; changedIndices.push(idx); }
    if (op.type === '-') { removed++; changedIndices.push(idx); }
  });

  if (changedIndices.length === 0) {
    return { added: 0, removed: 0, diff: `--- a/${relPath}\n+++ b/${relPath}\n(No changes)` };
  }

  // Group into compact hunks with 3 lines of surrounding context
  const CONTEXT = 3;
  const ranges = [];
  for (const idx of changedIndices) {
    const lo = Math.max(0, idx - CONTEXT);
    const hi = Math.min(fullOps.length - 1, idx + CONTEXT);
    if (ranges.length && lo <= ranges[ranges.length - 1][1] + 1) {
      ranges[ranges.length - 1][1] = Math.max(ranges[ranges.length - 1][1], hi);
    } else {
      ranges.push([lo, hi]);
    }
  }

  const out = [`--- a/${relPath}`, `+++ b/${relPath}`];
  for (const [lo, hi] of ranges) {
    let oldLineNum = 1;
    let newLineNum = 1;
    for (let k = 0; k < lo; k++) {
      if (fullOps[k].type !== '+') oldLineNum++;
      if (fullOps[k].type !== '-') newLineNum++;
    }
    let oldSpan = 0;
    let newSpan = 0;
    const hunkLines = [];
    for (let k = lo; k <= hi; k++) {
      const op = fullOps[k];
      if (op.type !== '+') oldSpan++;
      if (op.type !== '-') newSpan++;
      hunkLines.push(`${op.type}${op.text}`);
    }
    out.push(`@@ -${oldLineNum},${oldSpan} +${newLineNum},${newSpan} @@`);
    out.push(...hunkLines);
  }

  return { added, removed, diff: out.join('\n') };
}

export async function prepareCodePatchPreview(workspaceDir, proposedFiles = []) {
  const results = [];
  const rejected = [];

  for (const item of (proposedFiles || []).slice(0, MAX_PATCH_FILES)) {
    const rawPath = item?.path;
    const content = typeof item?.content === 'string' ? item.content : '';
    if (!rawPath || !content.trim()) continue;

    if (Buffer.byteLength(content, 'utf8') > MAX_FILE_BYTES) {
      rejected.push({ path: String(rawPath), reason: `Exceeds max size (${MAX_FILE_BYTES} bytes).` });
      continue;
    }

    let validated;
    try {
      validated = validateCodePatchPath(workspaceDir, rawPath);
    } catch (err) {
      rejected.push({ path: String(rawPath), reason: err.message });
      continue;
    }

    let existingContent = '';
    let exists = false;
    try {
      const info = await stat(validated.fullPath);
      if (info.isFile()) {
        exists = true;
        existingContent = await readFile(validated.fullPath, 'utf8');
      }
    } catch {
      exists = false;
    }

    const normalizedNew = content.endsWith('\n') ? content : `${content}\n`;
    const normalizedOld = existingContent.replace(/\r\n/g, '\n');
    const isUnchanged = exists && normalizedOld === normalizedNew.replace(/\r\n/g, '\n');
    const status = !exists ? 'create' : (isUnchanged ? 'unchanged' : 'update');
    const { added, removed, diff } = buildUnifiedDiff(validated.relPath, existingContent, normalizedNew);

    results.push({
      path: validated.relPath,
      action: status,
      rationale: String(item?.rationale || '').trim(),
      content: normalizedNew,
      diff,
      addedLines: added,
      removedLines: removed,
      bytes: Buffer.byteLength(normalizedNew, 'utf8')
    });
  }

  return { files: results, rejected };
}

export async function applyCodePatches(
  workspaceDir,
  { slug = 'reqwise-feature', files = [], autoBranch = true, allowProtectedBranch = false } = {}
) {
  if (!Array.isArray(files) || files.length === 0) {
    throw new Error('Select at least one code file to apply.');
  }
  if (files.length > MAX_PATCH_FILES) {
    throw new Error(`Cannot apply more than ${MAX_PATCH_FILES} code files in a single pass.`);
  }

  const gitBefore = await getGitBranchState(workspaceDir);
  let branchInfo = { switched: false, created: false, branch: gitBefore.branch, isGitRepo: gitBefore.isGitRepo };

  if (gitBefore.isGitRepo) {
    if (autoBranch) {
      branchInfo = await ensureFeatureBranch(workspaceDir, slug);
    } else if (gitBefore.isProtected && !allowProtectedBranch) {
      throw new Error(
        `Refusing to write code directly onto protected branch "${gitBefore.branch}". Enable auto-branch to apply safely on reqwise/${sanitizeSlug(slug)}.`
      );
    }
  }

  const written = [];
  const skipped = [];

  for (const item of files) {
    const content = typeof item?.content === 'string' ? item.content : '';
    if (Buffer.byteLength(content, 'utf8') > MAX_FILE_BYTES) {
      throw new Error(`File "${item?.path}" exceeds ${MAX_FILE_BYTES} bytes.`);
    }

    const { relPath, fullPath } = validateCodePatchPath(workspaceDir, item?.path);
    const normalizedNew = content.endsWith('\n') ? content : `${content}\n`;

    let existing = null;
    try {
      existing = await readFile(fullPath, 'utf8');
    } catch {
      existing = null;
    }

    if (existing !== null && existing.replace(/\r\n/g, '\n') === normalizedNew.replace(/\r\n/g, '\n')) {
      skipped.push({ path: relPath, reason: 'unchanged' });
      continue;
    }

    await mkdir(dirname(fullPath), { recursive: true });
    await writeFile(fullPath, normalizedNew, 'utf8');

    written.push({
      path: relPath,
      status: existing === null ? 'created' : 'updated',
      bytes: Buffer.byteLength(normalizedNew, 'utf8')
    });
  }

  return {
    workspaceDir: resolve(workspaceDir),
    branch: branchInfo.branch,
    branchCreated: branchInfo.created,
    branchSwitched: branchInfo.switched,
    isGitRepo: branchInfo.isGitRepo,
    written,
    skipped
  };
}