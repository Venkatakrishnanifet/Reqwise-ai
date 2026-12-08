import { tool } from '@langchain/core/tools';
import { readdir, readFile } from 'node:fs/promises';
import { relative, resolve, sep } from 'node:path';
import { z } from 'zod';

const IGNORED = new Set(['node_modules', '.git', 'dist', 'build', '.angular', 'coverage', '.env']);

function safeResolve(rootDir, relPath = '.') {
  const root = resolve(rootDir);
  const target = resolve(root, relPath);
  if (target !== root && !target.startsWith(root + sep)) {
    throw new Error(`Access denied: "${relPath}" is outside workspace.`);
  }
  return target;
}

async function walk(dir, root, maxDepth, depth = 0) {
  if (depth > maxDepth) return [];
  const entries = await readdir(dir, { withFileTypes: true });
  const results = [];
  for (const entry of entries) {
    if (IGNORED.has(entry.name) || entry.name.startsWith('.env')) continue;
    const full = resolve(dir, entry.name);
    const rel = relative(root, full);
    if (entry.isDirectory()) {
      results.push(`${rel}/`);
      results.push(...(await walk(full, root, maxDepth, depth + 1)));
    } else {
      results.push(rel);
    }
  }
  return results;
}

export function createWorkspaceTools(workspaceRoot) {
  const listFiles = tool(
    async ({ dir = '.', maxDepth = 3 }) => {
      const target = safeResolve(workspaceRoot, dir);
      const files = await walk(target, resolve(workspaceRoot), Math.min(maxDepth, 5));
      return JSON.stringify({ files: files.slice(0, 200), truncated: files.length > 200 });
    },
    {
      name: 'list_files',
      description: 'List directories and files in the repository to understand project structure.',
      schema: z.object({
        dir: z.string().optional().describe('Relative directory path, defaults to "."'),
        maxDepth: z.number().int().min(1).max(5).optional().describe('Folder recursion depth (1-5)')
      })
    }
  );

  const readWorkspaceFile = tool(
    async ({ filePath }) => {
      if (/(^|[\\/])\.env(\.|$)/i.test(filePath)) {
        throw new Error('Reading .env files is blocked for security.');
      }
      const target = safeResolve(workspaceRoot, filePath);
      const content = await readFile(target, 'utf8');
      return JSON.stringify({
        filePath,
        content: content.length > 30_000 ? `${content.slice(0, 30_000)}\n...[truncated]` : content
      });
    },
    {
      name: 'read_file',
      description: 'Read source code, configs, schemas, or docs from the repository.',
      schema: z.object({
        filePath: z.string().describe('Relative path to the file inside the workspace')
      })
    }
  );

  const searchCode = tool(
    async ({ query, dir = '.' }) => {
      const target = safeResolve(workspaceRoot, dir);
      const files = await walk(target, resolve(workspaceRoot), 4);
      const needle = query.toLowerCase();
      const matches = [];
      for (const rel of files) {
        if (rel.endsWith('/')) continue;
        try {
          const text = await readFile(safeResolve(workspaceRoot, rel), 'utf8');
          const lines = text.split('\n');
          lines.forEach((line, idx) => {
            if (line.toLowerCase().includes(needle) && matches.length < 40) {
              matches.push({ file: rel, line: idx + 1, snippet: line.trim().slice(0, 160) });
            }
          });
        } catch {
          // Skip binary or unreadable files
        }
      }
      return JSON.stringify({ query, matchCount: matches.length, matches });
    },
    {
      name: 'search_code',
      description: 'Search across repository files for symbols, endpoints, models, or keywords.',
      schema: z.object({
        query: z.string().describe('Case-insensitive keyword or symbol name'),
        dir: z.string().optional().describe('Optional relative subdirectory')
      })
    }
  );

  return [listFiles, readWorkspaceFile, searchCode];
}