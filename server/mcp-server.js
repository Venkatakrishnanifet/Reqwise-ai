import { readFile } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import { McpServer } from '@modelcontextprotocol/server';
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import { z } from 'zod';
import { getAgentRuntimeConfig } from './agent-runtime.js';
import { ReqWiseAgent } from './reqwise-agent.js';
import {
  collectVerificationEvidence,
  listWorkspaceSpecs,
  readSpecArtifacts
} from './verifier.js';

try {
  process.loadEnvFile?.();
} catch {
  // Ignore when .env is absent and env vars are provided by the host
}

const SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{0,60}$/;
const agent = new ReqWiseAgent();

function readOptionalSpecFile(workspaceDir, slug, filename) {
  const root = resolve(workspaceDir);
  const fullPath = resolve(root, 'specs', slug, filename);
  if (!fullPath.startsWith(root + sep)) return Promise.resolve('');
  return readFile(fullPath, 'utf8').catch(() => '');
}

function buildReqWiseMcpServer() {
  const server = new McpServer({
    name: 'reqwise-agent',
    version: '1.0.0'
  });

  server.registerTool(
    'reqwise_list_specs',
    {
      description: 'List all ReqWise specifications saved under specs/<slug>/spec.md in the active workspace.',
      inputSchema: z.object({})
    },
    async () => {
      const { workspaceDir } = getAgentRuntimeConfig();
      const specs = await listWorkspaceSpecs(workspaceDir);
      return {
        content: [{ type: 'text', text: JSON.stringify({ workspaceDir, specs }, null, 2) }]
      };
    }
  );

  server.registerTool(
    'reqwise_get_spec',
    {
      description: 'Read spec.md, tasks.md, and openapi.yaml for a ReqWise feature slug before writing code.',
      inputSchema: z.object({
        slug: z.string().regex(SLUG_PATTERN, 'Use a valid lowercase spec slug from reqwise_list_specs')
      })
    },
    async ({ slug }) => {
      const { workspaceDir } = getAgentRuntimeConfig();
      const [spec, tasks, openapi] = await Promise.all([
        readOptionalSpecFile(workspaceDir, slug, 'spec.md'),
        readOptionalSpecFile(workspaceDir, slug, 'tasks.md'),
        readOptionalSpecFile(workspaceDir, slug, 'openapi.yaml')
      ]);

      if (!spec && !tasks && !openapi) {
        return {
          isError: true,
          content: [{ type: 'text', text: `No spec artifacts found under specs/${slug}/.` }]
        };
      }

      return {
        content: [{ type: 'text', text: JSON.stringify({ slug, spec, tasks, openapi }, null, 2) }]
      };
    }
  );

  server.registerTool(
    'reqwise_verify_spec',
    {
      description: 'Run allowlisted workspace checks (git diff, tsc --noEmit, optional npm test) and grade each Acceptance Criterion against specs/<slug>/spec.md.',
      inputSchema: z.object({
        slug: z.string().regex(SLUG_PATTERN),
        runTypecheck: z.boolean().default(true),
        runTests: z.boolean().default(false)
      })
    },
    async ({ slug, runTypecheck, runTests }) => {
      const { workspaceDir } = getAgentRuntimeConfig();
      const { specMarkdown, openApiYaml } = await readSpecArtifacts(workspaceDir, slug);
      if (!specMarkdown) {
        return {
          isError: true,
          content: [{ type: 'text', text: `specs/${slug}/spec.md not found. Export the spec first.` }]
        };
      }

      const checks = await collectVerificationEvidence(workspaceDir, {
        includeGitDiff: true,
        runTypecheck,
        runTests
      });

      const verdict = await agent.verifyImplementation({
        projectName: slug,
        specMarkdown,
        openApiYaml,
        checks,
        inspectRepo: true
      });

      return {
        content: [{ type: 'text', text: JSON.stringify({ slug, verdict, checks }, null, 2) }]
      };
    }
  );

  return server;
}

serveStdio(() => buildReqWiseMcpServer());
console.error('[ReqWise MCP] Ready on stdio');