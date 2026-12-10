import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { dirname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const START_MARKER = '<!-- REQWISE:START -->';
const END_MARKER = '<!-- REQWISE:END -->';

const ALLOWED_IDE_FILES = new Set([
  '.mcp.json',
  '.vscode/mcp.json',
  '.github/copilot-instructions.md'
]);

function getMcpServerScriptPath() {
  const here = dirname(fileURLToPath(import.meta.url));
  return resolve(here, 'mcp-server.js');
}

function safeIdePath(workspaceDir, relPath) {
  const normalized = String(relPath || '').replaceAll('\\', '/').replace(/^\/+/, '');
  if (!ALLOWED_IDE_FILES.has(normalized)) {
    throw new Error(`Disallowed IDE bridge path: "${relPath}"`);
  }
  const root = resolve(workspaceDir);
  const fullPath = resolve(root, normalized);
  if (fullPath !== root && !fullPath.startsWith(root + sep)) {
    throw new Error(`Path escapes workspace root: "${relPath}"`);
  }
  return { relPath: normalized, fullPath };
}

async function readExistingText(fullPath) {
  try {
    const info = await stat(fullPath);
    if (!info.isFile()) return null;
    return await readFile(fullPath, 'utf8');
  } catch {
    return null;
  }
}

function mergeMcpJson(existingRaw, workspaceDir) {
  let parsed = {};
  if (existingRaw && existingRaw.trim()) {
    try {
      parsed = JSON.parse(existingRaw);
    } catch {
      throw new Error('Existing MCP config is not valid JSON. Fix syntax errors before merging.');
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('Existing MCP config must be a JSON object.');
    }
  }

  const next = {
    ...parsed,
    servers: {
      ...(parsed.servers && typeof parsed.servers === 'object' ? parsed.servers : {}),
      reqwise: {
        type: 'stdio',
        command: 'node',
        args: [getMcpServerScriptPath()],
        env: {
          REQWISE_WORKSPACE_DIR: resolve(workspaceDir)
        }
      }
    }
  };

  return `${JSON.stringify(next, null, 2)}\n`;
}

function buildCopilotInstructionsBlock() {
  return `${START_MARKER}
## ReqWise Spec-Anchored Engineering Rules

This repository is connected to **ReqWise Agent** for spec-anchored development.

1. **Read Architecture Memory First:** Before creating or modifying files, inspect \`specs/_repo-map.md\` (if present) to match existing namespaces, project folders, API route prefixes, services, and \`DbContext\` entities.
2. **Pull Active Feature Specs via MCP:** Use the \`reqwise\` MCP server tools (\`reqwise_list_specs\`, \`reqwise_get_spec\`) or read \`specs/<slug>/spec.md\`, \`tasks.md\`, and \`openapi.yaml\` before writing code.
3. **Stay on Feature Branches:** Never implement story changes directly on \`main\`, \`master\`, or \`develop\`. Use a \`reqwise/<slug>\` branch.
4. **Verify Every Acceptance Criterion:** After implementing changes, run \`reqwise_verify_spec\` (or the ReqWise Spec Verifier) to confirm \`AC-01\`... criteria pass build and test checks.
${END_MARKER}`;
}

function mergeCopilotInstructions(existingRaw) {
  const block = buildCopilotInstructionsBlock();
  if (!existingRaw || !existingRaw.trim()) {
    return `# GitHub Copilot Instructions\n\n${block}\n`;
  }

  const startIdx = existingRaw.indexOf(START_MARKER);
  const endIdx = existingRaw.indexOf(END_MARKER);
  if (startIdx !== -1 && endIdx !== -1 && endIdx > startIdx) {
    const before = existingRaw.slice(0, startIdx).trimEnd();
    const after = existingRaw.slice(endIdx + END_MARKER.length).trimStart();
    return [before, block, after].filter(Boolean).join('\n\n') + '\n';
  }

  return `${existingRaw.trimEnd()}\n\n${block}\n`;
}

export async function previewIdeBridgeFiles(workspaceDir) {
  const specs = [
    {
      path: '.mcp.json',
      label: 'Visual Studio MCP Config (.mcp.json)',
      kind: 'json',
      build: existing => mergeMcpJson(existing, workspaceDir)
    },
    {
      path: '.vscode/mcp.json',
      label: 'VS Code MCP Config (.vscode/mcp.json)',
      kind: 'json',
      build: existing => mergeMcpJson(existing, workspaceDir)
    },
    {
      path: '.github/copilot-instructions.md',
      label: 'Copilot Instructions (.github/copilot-instructions.md)',
      kind: 'markdown',
      build: existing => mergeCopilotInstructions(existing)
    }
  ];

  const files = [];
  for (const item of specs) {
    const { relPath, fullPath } = safeIdePath(workspaceDir, item.path);
    const existing = await readExistingText(fullPath);
    const content = item.build(existing);
    const normalizedExisting = existing === null ? '' : existing.replace(/\r\n/g, '\n');
    const normalizedNext = content.replace(/\r\n/g, '\n');
    const status = existing === null ? 'create' : (normalizedExisting === normalizedNext ? 'unchanged' : 'update');

    files.push({
      path: relPath,
      label: item.label,
      kind: item.kind,
      status,
      content,
      bytes: Buffer.byteLength(content, 'utf8')
    });
  }

  return {
    workspaceDir: resolve(workspaceDir),
    mcpScriptPath: getMcpServerScriptPath(),
    files
  };
}

export async function applyIdeBridgeFiles(workspaceDir, selectedPaths = []) {
  const preview = await previewIdeBridgeFiles(workspaceDir);
  const targetSet = Array.isArray(selectedPaths) && selectedPaths.length
    ? new Set(selectedPaths.map(p => String(p || '').replaceAll('\\', '/').replace(/^\/+/, '')))
    : new Set(preview.files.map(f => f.path));

  const written = [];
  const skipped = [];

  for (const file of preview.files) {
    if (!targetSet.has(file.path)) continue;
    if (file.status === 'unchanged') {
      skipped.push({ path: file.path, reason: 'unchanged' });
      continue;
    }

    const { fullPath } = safeIdePath(workspaceDir, file.path);
    await mkdir(dirname(fullPath), { recursive: true });
    await writeFile(fullPath, file.content, 'utf8');
    written.push({
      path: file.path,
      status: file.status === 'create' ? 'created' : 'updated',
      bytes: file.bytes
    });
  }

  return {
    workspaceDir: preview.workspaceDir,
    written,
    skipped
  };
}