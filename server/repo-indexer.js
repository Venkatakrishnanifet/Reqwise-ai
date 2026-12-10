import { mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises';
import { dirname, extname, relative, resolve, sep } from 'node:path';

const REPO_MAP_REL_PATH = 'specs/_repo-map.md';
const MAX_SCANNED_FILES = 2500;
const MAX_CODE_FILE_BYTES = 128_000;

const IGNORED_DIRS = new Set([
  '.git', '.vs', '.vscode', '.idea', '.angular', '.next', '.nuxt',
  'node_modules', 'bin', 'obj', 'dist', 'build', 'out', 'coverage',
  'packages', 'TestResults', 'specs', '__pycache__', '.venv', 'venv'
]);

const CODE_EXTENSIONS = new Set(['.cs', '.ts', '.tsx', '.js', '.mjs', '.cjs']);

function toPosix(filePath) {
  return String(filePath || '').replaceAll('\\', '/');
}

function safeWorkspacePath(workspaceDir, relPath) {
  const root = resolve(workspaceDir);
  const fullPath = resolve(root, relPath);
  if (fullPath !== root && !fullPath.startsWith(root + sep)) {
    throw new Error(`Path escapes workspace root: ${relPath}`);
  }
  return fullPath;
}

async function readTextSafe(fullPath, maxBytes = MAX_CODE_FILE_BYTES) {
  try {
    const info = await stat(fullPath);
    if (!info.isFile() || info.size > maxBytes) return '';
    return await readFile(fullPath, 'utf8');
  } catch {
    return '';
  }
}

async function walkWorkspace(workspaceDir) {
  const root = resolve(workspaceDir);
  const files = [];
  const folderCounts = new Map();

  async function visit(currentDir, depth) {
    if (files.length >= MAX_SCANNED_FILES || depth > 7) return;
    let entries;
    try {
      entries = await readdir(currentDir, { withFileTypes: true });
    } catch {
      return;
    }

    entries.sort((a, b) => a.name.localeCompare(b.name));

    for (const entry of entries) {
      if (files.length >= MAX_SCANNED_FILES) break;
      if (entry.isDirectory()) {
        if (IGNORED_DIRS.has(entry.name)) continue;
        await visit(resolve(currentDir, entry.name), depth + 1);
      } else if (entry.isFile()) {
        const fullPath = resolve(currentDir, entry.name);
        const relPath = toPosix(relative(root, fullPath));
        files.push({ relPath, fullPath, name: entry.name, ext: extname(entry.name).toLowerCase() });

        const segments = relPath.split('/');
        const folderKey = segments.length > 1 ? segments.slice(0, Math.min(3, segments.length - 1)).join('/') : '.';
        folderCounts.set(folderKey, (folderCounts.get(folderKey) || 0) + 1);
      }
    }
  }

  await visit(root, 0);
  return { files, folderCounts };
}

function parseSlnFile(content) {
  const projects = [];
  const regex = /Project\("[^"]+"\)\s*=\s*"([^"]+)",\s*"([^"]+)"/g;
  let match;
  while ((match = regex.exec(content)) !== null) {
    const [, name, projectPath] = match;
    if (/\.(csproj|vbproj|fsproj)$/i.test(projectPath)) {
      projects.push({ name, path: toPosix(projectPath) });
    }
  }
  return projects;
}

function parseCsprojFile(relPath, content) {
  const tfm = content.match(/<TargetFramework(?:s)?>([^<]+)<\/TargetFramework(?:s)?>/i)?.[1]?.trim() || '';
  const sdk = content.match(/<Project\s+Sdk="([^"]+)"/i)?.[1]?.trim() || '';
  const packages = [];
  const pkgRegex = /<PackageReference\s+Include="([^"]+)"(?:\s+Version="([^"]+)")?/gi;
  let m;
  while ((m = pkgRegex.exec(content)) !== null) {
    packages.push(m[2] ? `${m[1]} (${m[2]})` : m[1]);
  }
  const refs = [];
  const refRegex = /<ProjectReference\s+Include="([^"]+)"/gi;
  while ((m = refRegex.exec(content)) !== null) {
    refs.push(toPosix(m[1]));
  }
  return { path: relPath, sdk, targetFramework: tfm, packages: packages.slice(0, 18), projectReferences: refs };
}

function parsePackageJson(relPath, raw) {
  try {
    const pkg = JSON.parse(raw);
    const deps = Object.keys(pkg.dependencies || {});
    const devDeps = Object.keys(pkg.devDependencies || {});
    const scripts = Object.keys(pkg.scripts || {});
    return {
      path: relPath,
      name: pkg.name || relPath,
      deps: deps.slice(0, 25),
      devDeps: devDeps.slice(0, 20),
      scripts: scripts.slice(0, 15)
    };
  } catch {
    return null;
  }
}

function extractCSharpSignals(relPath, content, signals) {
  // Controllers & attribute routes
  const classMatch = content.match(/class\s+(\w+)\s*(?::\s*([^{]+))?/);
  const className = classMatch?.[1] || '';
  const baseList = classMatch?.[2] || '';

  const isController = /\[ApiController\]|:\s*[^{]*Controller(?:Base)?\b/.test(content);
  if (isController) {
    const routePrefix = content.match(/\[Route\("([^"]+)"\)\]/)?.[1] || '';
    const actions = [];
    const httpRegex = /\[Http(Get|Post|Put|Patch|Delete)(?:\("([^"]*)"\))?\]/gi;
    let m;
    while ((m = httpRegex.exec(content)) !== null) {
      const sub = m[2] ? `/${m[2].replace(/^\/+/, '')}` : '';
      actions.push(`${m[1].toUpperCase()} ${routePrefix}${sub}`.trim());
    }
    signals.apiRoutes.push({
      file: relPath,
      owner: className || relPath,
      routes: actions.length ? actions.slice(0, 12) : [routePrefix || 'Controller actions']
    });
    if (signals.sampleFiles.length < 3 && !signals.sampleKinds.has('controller')) {
      signals.sampleKinds.add('controller');
      signals.sampleFiles.push({ path: relPath, role: 'C# Controller', snippet: content.slice(0, 2200) });
    }
  }

  // Minimal APIs (app.MapGet / MapPost ...)
  const minimalRegex = /\b(?:app|group|endpoints)\.Map(Get|Post|Put|Patch|Delete)\s*\(\s*"([^"]+)"/g;
  let mm;
  const minimalRoutes = [];
  while ((mm = minimalRegex.exec(content)) !== null) {
    minimalRoutes.push(`${mm[1].toUpperCase()} ${mm[2]}`);
  }
  if (minimalRoutes.length) {
    signals.apiRoutes.push({ file: relPath, owner: className || 'Minimal API', routes: minimalRoutes.slice(0, 15) });
  }

  // EF Core DbContext & DbSet<Entity>
  if (/:\s*[^{]*DbContext\b/.test(content) || /\bDbSet<[^>]+>/.test(content)) {
    const dbSets = [];
    const dbSetRegex = /DbSet<([^>]+)>\s+(\w+)/g;
    let dm;
    while ((dm = dbSetRegex.exec(content)) !== null) {
      dbSets.push(`${dm[2]} (${dm[1].trim()})`);
    }
    if (dbSets.length) {
      signals.entities.push({ file: relPath, context: className || 'DbContext', sets: dbSets.slice(0, 30) });
    }
  }

  // Services / Repositories / Handlers
  if (/(?:Service|Repository|Handler|Manager)\.cs$/i.test(relPath) && className) {
    signals.services.push(`${className}${baseList ? ` : ${baseList.trim().slice(0, 60)}` : ''} (${relPath})`);
    if (signals.sampleFiles.length < 3 && !signals.sampleKinds.has('service')) {
      signals.sampleKinds.add('service');
      signals.sampleFiles.push({ path: relPath, role: 'C# Service/Repository', snippet: content.slice(0, 2200) });
    }
  }

  // C# test files
  if (/\[Fact\]|\[Theory\]|\[Test\]|\[TestMethod\]/.test(content)) {
    signals.testFiles.push(relPath);
  }
}

function extractTsJsSignals(relPath, content, signals) {
  // Express / Fastify / Hono routes
  const routeRegex = /\b(?:app|router)\.(get|post|put|patch|delete)\s*\(\s*['"`]([^'"`]+)['"`]/gi;
  const foundRoutes = [];
  let rm;
  while ((rm = routeRegex.exec(content)) !== null) {
    foundRoutes.push(`${rm[1].toUpperCase()} ${rm[2]}`);
  }
  if (foundRoutes.length) {
    signals.apiRoutes.push({ file: relPath, owner: 'HTTP Router', routes: [...new Set(foundRoutes)].slice(0, 20) });
    if (signals.sampleFiles.length < 3 && !signals.sampleKinds.has('route')) {
      signals.sampleKinds.add('route');
      signals.sampleFiles.push({ path: relPath, role: 'Backend Route', snippet: content.slice(0, 2200) });
    }
  }

  // Angular components & services
  const selectorMatch = content.match(/@Component\s*\(\s*\{[\s\S]{0,400}?selector\s*:\s*['"`]([^'"`]+)['"`]/);
  if (selectorMatch) {
    const cls = content.match(/export\s+class\s+(\w+)/)?.[1] || '';
    signals.components.push(`${cls || selectorMatch[1]} <${selectorMatch[1]}> (${relPath})`);
    if (signals.sampleFiles.length < 3 && !signals.sampleKinds.has('component')) {
      signals.sampleKinds.add('component');
      signals.sampleFiles.push({ path: relPath, role: 'Angular Component', snippet: content.slice(0, 2200) });
    }
  }

  if (/@Injectable\s*\(/.test(content)) {
    const cls = content.match(/export\s+class\s+(\w+)/)?.[1] || relPath;
    signals.services.push(`${cls} (${relPath})`);
    if (signals.sampleFiles.length < 3 && !signals.sampleKinds.has('ts-service')) {
      signals.sampleKinds.add('ts-service');
      signals.sampleFiles.push({ path: relPath, role: 'TypeScript Service', snippet: content.slice(0, 2200) });
    }
  }

  if (/\.(spec|test)\.(ts|tsx|js|mjs|cjs)$/i.test(relPath)) {
    signals.testFiles.push(relPath);
  }
}

function detectStacks({ slnFiles, csprojList, packageJsons, angularConfigs }) {
  const stacks = new Set();
  if (slnFiles.length || csprojList.length) stacks.add('.NET / Visual Studio');
  for (const proj of csprojList) {
    if (/Microsoft\.NET\.Sdk\.Web/i.test(proj.sdk)) stacks.add('ASP.NET Core');
    if (proj.packages.some(p => /EntityFrameworkCore/i.test(p))) stacks.add('Entity Framework Core');
    if (proj.packages.some(p => /xunit|nunit|MSTest/i.test(p))) stacks.add('.NET Unit Testing');
  }
  if (angularConfigs.length) stacks.add('Angular');
  for (const pkg of packageJsons) {
    const all = new Set([...pkg.deps, ...pkg.devDeps]);
    if (all.has('@angular/core')) stacks.add('Angular');
    if (all.has('react')) stacks.add('React');
    if (all.has('express')) stacks.add('Express / Node.js');
    if (all.has('@nestjs/core')) stacks.add('NestJS');
    if (all.has('typescript')) stacks.add('TypeScript');
    if (all.has('vitest')) stacks.add('Vitest');
    if (all.has('jest')) stacks.add('Jest');
    if (all.has('@playwright/test') || all.has('playwright')) stacks.add('Playwright');
  }
  return [...stacks];
}

function renderRepoMapMarkdown({
  workspaceDir,
  updatedAt,
  stacks,
  slnFiles,
  csprojList,
  packageJsons,
  folderCounts,
  signals,
  totalFiles,
  aiConventionSummary
}) {
  const sections = [];

  sections.push('# Workspace Solution & Architecture Map');
  sections.push(
    `> Indexed by ReqWise Agent on \`${updatedAt}\` | Root: \`${toPosix(workspaceDir)}\` | Scanned files: ${totalFiles}`
  );
  sections.push(`## Detected Stack\n\n${stacks.length ? stacks.map(s => `- ${s}`).join('\n') : '- General workspace'}`);

  if (slnFiles.length || csprojList.length) {
    const lines = [];
    for (const sln of slnFiles) {
      lines.push(`### Solution: \`${sln.path}\``);
      for (const p of sln.projects) {
        lines.push(`- **${p.name}** → \`${p.path}\``);
      }
    }
    if (csprojList.length) {
      lines.push('', '### .NET Projects');
      for (const proj of csprojList) {
        const meta = [proj.targetFramework, proj.sdk].filter(Boolean).join(' | ');
        lines.push(`- \`${proj.path}\`${meta ? ` (${meta})` : ''}`);
        if (proj.projectReferences.length) {
          lines.push(`  - Project refs: ${proj.projectReferences.join(', ')}`);
        }
        if (proj.packages.length) {
          lines.push(`  - Key packages: ${proj.packages.slice(0, 10).join(', ')}`);
        }
      }
    }
    sections.push(`## Visual Studio / .NET Solution Structure\n\n${lines.join('\n')}`);
  }

  if (packageJsons.length) {
    const lines = packageJsons.map(pkg => {
      const keyDeps = pkg.deps.slice(0, 14).join(', ');
      const scripts = pkg.scripts.slice(0, 10).join(', ');
      return [
        `- **${pkg.name}** (\`${pkg.path}\`)`,
        keyDeps ? `  - Dependencies: ${keyDeps}` : '',
        scripts ? `  - Scripts: ${scripts}` : ''
      ].filter(Boolean).join('\n');
    });
    sections.push(`## Node / Frontend Packages\n\n${lines.join('\n')}`);
  }

  const topFolders = [...folderCounts.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .slice(0, 45)
    .map(([folder, count]) => `- \`${folder}/\` (${count} files)`);
  if (topFolders.length) {
    sections.push(`## Folder Structure\n\n${topFolders.join('\n')}`);
  }

  if (signals.apiRoutes.length) {
    const rows = signals.apiRoutes.slice(0, 25).map(
      item => `- **${item.owner}** (\`${item.file}\`): ${item.routes.join(', ')}`
    );
    sections.push(`## Existing API Endpoints\n\n${rows.join('\n')}`);
  }

  if (signals.entities.length) {
    const rows = signals.entities.slice(0, 15).map(
      item => `- **${item.context}** (\`${item.file}\`): ${item.sets.join(', ')}`
    );
    sections.push(`## Existing Data Entities / DbSets\n\n${rows.join('\n')}`);
  }

  if (signals.services.length) {
    const rows = signals.services.slice(0, 30).map(s => `- ${s}`);
    sections.push(`## Services & Repositories\n\n${rows.join('\n')}`);
  }

  if (signals.components.length) {
    const rows = signals.components.slice(0, 30).map(c => `- ${c}`);
    sections.push(`## Frontend Components\n\n${rows.join('\n')}`);
  }

  if (signals.testFiles.length) {
    const rows = signals.testFiles.slice(0, 20).map(t => `- \`${t}\``);
    sections.push(`## Existing Test Suite Locations\n\n${rows.join('\n')}`);
  }

  if (aiConventionSummary && aiConventionSummary.trim()) {
    sections.push(`## Coding Conventions & Placement Rules (AI-Synthesized)\n\n${aiConventionSummary.trim()}`);
  }

  return `${sections.join('\n\n')}\n`;
}

export async function scanWorkspaceStructure(workspaceDir) {
  const { files, folderCounts } = await walkWorkspace(workspaceDir);

  const slnFiles = [];
  const csprojList = [];
  const packageJsons = [];
  const angularConfigs = [];
  const signals = {
    apiRoutes: [],
    entities: [],
    services: [],
    components: [],
    testFiles: [],
    sampleFiles: [],
    sampleKinds: new Set()
  };

  for (const file of files) {
    if (file.ext === '.sln') {
      const content = await readTextSafe(file.fullPath);
      if (content) slnFiles.push({ path: file.relPath, projects: parseSlnFile(content) });
    } else if (file.ext === '.csproj') {
      const content = await readTextSafe(file.fullPath);
      if (content) csprojList.push(parseCsprojFile(file.relPath, content));
    } else if (file.name === 'package.json' && file.relPath.split('/').length <= 3) {
      const content = await readTextSafe(file.fullPath);
      const parsed = content ? parsePackageJson(file.relPath, content) : null;
      if (parsed) packageJsons.push(parsed);
    } else if (file.name === 'angular.json') {
      angularConfigs.push(file.relPath);
    } else if (CODE_EXTENSIONS.has(file.ext)) {
      const content = await readTextSafe(file.fullPath);
      if (!content) continue;
      if (file.ext === '.cs') {
        extractCSharpSignals(file.relPath, content, signals);
      } else {
        extractTsJsSignals(file.relPath, content, signals);
      }
    }
  }

  const stacks = detectStacks({ slnFiles, csprojList, packageJsons, angularConfigs });

  return {
    workspaceDir: resolve(workspaceDir),
    totalFiles: files.length,
    stacks,
    slnFiles,
    csprojList,
    packageJsons,
    folderCounts,
    signals
  };
}

export async function writeRepoMap({ workspaceDir, scan, aiConventionSummary = '' }) {
  const updatedAt = new Date().toISOString();
  const markdown = renderRepoMapMarkdown({
    workspaceDir: scan.workspaceDir,
    updatedAt,
    stacks: scan.stacks,
    slnFiles: scan.slnFiles,
    csprojList: scan.csprojList,
    packageJsons: scan.packageJsons,
    folderCounts: scan.folderCounts,
    signals: scan.signals,
    totalFiles: scan.totalFiles,
    aiConventionSummary
  });

  const fullPath = safeWorkspacePath(workspaceDir, REPO_MAP_REL_PATH);
  await mkdir(dirname(fullPath), { recursive: true });
  await writeFile(fullPath, markdown, 'utf8');

  return {
    exists: true,
    path: REPO_MAP_REL_PATH,
    workspaceDir: scan.workspaceDir,
    updatedAt,
    stats: {
      totalFiles: scan.totalFiles,
      stacks: scan.stacks,
      projects: scan.csprojList.length + scan.packageJsons.length,
      endpoints: scan.signals.apiRoutes.length,
      entities: scan.signals.entities.length,
      services: scan.signals.services.length,
      components: scan.signals.components.length,
      tests: scan.signals.testFiles.length
    },
    markdown
  };
}

export async function readRepoMap(workspaceDir) {
  const fullPath = safeWorkspacePath(workspaceDir, REPO_MAP_REL_PATH);
  try {
    const [info, markdown] = await Promise.all([stat(fullPath), readFile(fullPath, 'utf8')]);
    return {
      exists: true,
      path: REPO_MAP_REL_PATH,
      workspaceDir: resolve(workspaceDir),
      updatedAt: info.mtime.toISOString(),
      bytes: info.size,
      markdown
    };
  } catch {
    return {
      exists: false,
      path: REPO_MAP_REL_PATH,
      workspaceDir: resolve(workspaceDir),
      updatedAt: '',
      bytes: 0,
      markdown: ''
    };
  }
}

export async function loadRepoMapForPrompt(workspaceDir, maxChars = 7500) {
  const map = await readRepoMap(workspaceDir);
  if (!map.exists || !map.markdown) return '';
  if (map.markdown.length <= maxChars) return map.markdown;
  return `${map.markdown.slice(0, maxChars)}\n... [repo map truncated for prompt budget]`;
}