import { AIMessage, HumanMessage, SystemMessage, ToolMessage } from '@langchain/core/messages';
import { END, MessagesValue, ReducedValue, START, StateGraph, StateSchema } from '@langchain/langgraph';
import { z } from 'zod';
import { createReqWiseModel, getAgentRuntimeConfig, runWithRateLimit } from './agent-runtime.js';
import { createWorkspaceTools } from './workspace-tools.js';
import { loadRepoMapForPrompt } from './repo-indexer.js';
import { readSpecArtifacts } from './verifier.js';

const MAX_TOOL_ROUNDS = 10;

function extractText(message) {
    if (!message) return '';
    if (typeof message.content === 'string') return message.content;
    if (Array.isArray(message.content)) {
        return message.content.map(part => (typeof part === 'string' ? part : part?.text || '')).join('');
    }
    return '';
}

function parseJsonResponse(raw, fallback) {
    const cleaned = raw.replace(/```(?:json)?/gi, '').trim();
    const match = cleaned.match(/\{[\s\S]*\}/);
    if (!match) return fallback;
    try {
        return JSON.parse(match[0]);
    } catch {
        return fallback;
    }
}

const clarificationResponseSchema = z.object({
    summary: z.string().default(''),
    detectedGaps: z.array(z.string()).default([]),
    questions: z.array(z.object({
        id: z.string(),
        category: z.enum(['scope', 'actors', 'data', 'api', 'security', 'edge-cases', 'testing', 'nfr']).catch('scope'),
        question: z.string(),
        whyItMatters: z.string().default(''),
        options: z.array(z.string()).default([]),
        recommendedDefault: z.string().default('')
    })).default([])
});

const generatedTestsSchema = z.object({
    framework: z.string().default('vitest'),
    notes: z.string().default(''),
    files: z.array(z.object({
        filename: z.string(),
        label: z.string().default('Runnable Test Suite'),
        content: z.string()
    })).default([])
});

const verificationResponseSchema = z.object({
    overallStatus: z.enum(['PASS', 'PARTIAL', 'FAIL']).catch('PARTIAL'),
    summary: z.string().default(''),
    criteria: z.array(z.object({
        id: z.string(),
        criterion: z.string(),
        status: z.enum(['PASS', 'FAIL', 'PARTIAL', 'MISSING_TEST']).catch('PARTIAL'),
        evidence: z.string().default(''),
        gap: z.string().default(''),
        suggestedFix: z.string().default('')
    })).default([]),
    driftWarnings: z.array(z.string()).default([])
});

const codePatchPlanSchema = z.object({
  summary: z.string().default(''),
  buildCommandHint: z.string().default(''),
  notes: z.array(z.string()).default([]),
  files: z.array(z.object({
    path: z.string(),
    rationale: z.string().default(''),
    content: z.string()
  })).default([])
});

export class ReqWiseAgent {
    constructor(workspaceDir = getAgentRuntimeConfig().workspaceDir) {
        this.workspaceDir = workspaceDir;
        this.tools = createWorkspaceTools(workspaceDir);
        this.toolsByName = Object.fromEntries(this.tools.map(t => [t.name, t]));
    }

    async summarizeRepoConventions({ stacks = [], folderSummary = '', sampleFiles = [] }, signal) {
        if (!sampleFiles.length) return '';

        const systemPrompt = `You are a Principal Software Architect documenting coding conventions for future feature stories.
Given a repo's detected stack, folder layout, and 1-3 sample source files, write a concise Markdown bullet list (max 12 bullets) covering:
- Where new controllers/routes, services/repositories, DTOs/models, frontend components, and tests should be placed.
- Naming, dependency injection, validation, and error-handling conventions observed in the sample files.
Be concrete and cite real folders/patterns from the input. No intro or closing fluff.`;

        const userPrompt = `Stacks: ${stacks.join(', ')}

Folders:
${folderSummary}

Sample Files:
${sampleFiles.map(f => `--- ${f.path} (${f.role}) ---\n${f.snippet}`).join('\n\n')}`;

        const text = await this.run(systemPrompt, userPrompt, { allowTools: false, signal });
        return String(text || '').trim();
    }

    async generateCodePatches(
    {
      projectName = '',
      slug = 'reqwise-feature',
      requirement = '',
      blueprint = {},
      context = {},
      focusTask = '',
      inspectRepo = true
    },
    signal
  ) {
    const { workspaceDir } = getAgentRuntimeConfig();
    const [repoMap, specArtifacts] = await Promise.all([
      loadRepoMapForPrompt(workspaceDir, 7000),
      readSpecArtifacts(workspaceDir, slug)
    ]);

    const bp = blueprint?.blueprint ?? {};
    const dev = blueprint?.developerDeliverables ?? {};

    const compactBlueprint = {
      projectName: projectName || blueprint?.projectName || 'ReqWise Feature',
      summary: blueprint?.summary || '',
      requirement: String(requirement || '').slice(0, 3000),
      focusTask: String(focusTask || '').trim(),
      stack: {
        frontend: context?.frontend || '',
        backend: context?.backend || '',
        language: context?.language || '',
        database: context?.database || '',
        authentication: context?.authentication || ''
      },
      acceptanceCriteria: (bp.acceptanceCriteria || []).slice(0, 15),
      apiEndpoints: (bp.apiEndpoints || []).slice(0, 10),
      databaseTables: (bp.databaseTables || []).slice(0, 8),
      sprintTasks: (bp.sprintTasks || []).slice(0, 10),
      backendStructure: String(dev.backendStructure || '').slice(0, 1800),
      frontendStructure: String(dev.frontendStructure || '').slice(0, 1800)
    };

    const systemPrompt = `You are the ReqWise Senior Solution Engineer.
Your job is to generate real, compilable, idiomatic application code ready to be written directly into the target solution.
${inspectRepo ? 'BEFORE writing code, use list_files, search_code, and read_file to inspect at least 1-2 existing files in the target layer (such as an existing Controller, Service, DbContext, Program.cs, Express route, or Angular component) so your namespaces, imports, DI registration, naming conventions, and folder paths match the real codebase exactly.' : ''}

STRICT RULES:
1. Scope cleanly to 1–6 files per pass. If focusTask is provided, implement ONLY that task/layer cleanly instead of trying to dump an entire app.
2. When editing an EXISTING file (e.g., DbContext, Program.cs, app.routes.ts, server.js), you MUST call read_file on it first and return the COMPLETE updated file content. NEVER use placeholders like "// ... existing code ..." or omit untouched lines.
3. For .NET / Visual Studio SDK-style projects, place new C# files in the exact project folders listed in the solution map with matching root namespaces. Do NOT modify .sln files or lockfiles.
4. Never hardcode secrets, connection strings, or API keys. Never write outside workspace source folders.
5. Use forward slashes in every file path relative to the workspace root.

Return ONLY valid JSON matching this schema:
{
  "summary": "2-sentence overview of what this patch implements",
  "buildCommandHint": "e.g. dotnet build or npx tsc --noEmit",
  "notes": ["Any manual step needed, such as EF Core migration command or DI verification"],
  "files": [
    {
      "path": "relative/path/to/File.cs",
      "rationale": "Why this file is created or modified (tie to AC IDs)",
      "content": "COMPLETE file source code"
    }
  ]
}`;

    const userPrompt = `Generate a scoped, compilable code patch for this story.

${repoMap ? `--- INDEXED SOLUTION ARCHITECTURE (specs/_repo-map.md) ---\n${repoMap}\n` : ''}
${specArtifacts.specMarkdown ? `--- FEATURE SPEC (specs/${slug}/spec.md) ---\n${specArtifacts.specMarkdown.slice(0, 8000)}\n` : ''}
${specArtifacts.openApiYaml ? `--- OPENAPI CONTRACT ---\n${specArtifacts.openApiYaml.slice(0, 4000)}\n` : ''}
--- BLUEPRINT & TASK CONTEXT ---
${JSON.stringify(compactBlueprint, null, 2)}`;

    const raw = await this.run(systemPrompt, userPrompt, { allowTools: Boolean(inspectRepo), signal });
    const parsed = parseJsonResponse(raw, { summary: '', buildCommandHint: '', notes: [], files: [] });
    const validated = codePatchPlanSchema.safeParse(parsed);

    if (!validated.success) {
      return { summary: '', buildCommandHint: '', notes: [], files: [] };
    }

    return validated.data;
  }

    buildGraph(systemPrompt, allowTools) {
        const baseModel = createReqWiseModel({ temperature: 0.2 });
        const llm = allowTools ? baseModel.bindTools(this.tools) : baseModel;

        const AgentState = new StateSchema({
            messages: MessagesValue,
            steps: new ReducedValue(z.number().default(0), { reducer: (a, b) => a + b })
        });

        return new StateGraph(AgentState)
            .addNode('agent', async (state, config) => {
                const response = await runWithRateLimit(
                    () => llm.invoke([new SystemMessage(systemPrompt), ...state.messages], { signal: config?.signal }),
                    config?.signal
                );
                return { messages: [response], steps: 1 };
            })
            .addNode('tools', async state => {
                const last = state.messages.at(-1);
                if (!last || !AIMessage.isInstance(last)) return { messages: [] };
                const toolMessages = [];
                for (const call of last.tool_calls ?? []) {
                    const selectedTool = this.toolsByName[call.name];
                    if (!selectedTool) {
                        toolMessages.push(new ToolMessage({
                            tool_call_id: call.id,
                            name: call.name,
                            content: JSON.stringify({ error: `Unknown tool: ${call.name}` })
                        }));
                        continue;
                    }
                    try {
                        const output = await selectedTool.invoke(call.args ?? {});
                        toolMessages.push(new ToolMessage({
                            tool_call_id: call.id,
                            name: call.name,
                            content: typeof output === 'string' ? output : JSON.stringify(output)
                        }));
                    } catch (error) {
                        toolMessages.push(new ToolMessage({
                            tool_call_id: call.id,
                            name: call.name,
                            content: JSON.stringify({ error: error instanceof Error ? error.message : String(error) })
                        }));
                    }
                }
                return { messages: toolMessages };
            })
            .addEdge(START, 'agent')
            .addConditionalEdges('agent', state => {
                if (!allowTools) return 'done';
                const last = state.messages.at(-1);
                const hasCalls = AIMessage.isInstance(last) && (last.tool_calls?.length ?? 0) > 0;
                return hasCalls && state.steps < MAX_TOOL_ROUNDS ? 'tools' : 'done';
            }, { tools: 'tools', done: END })
            .addEdge('tools', 'agent')
            .compile();
    }

    async generateExecutableTests({ projectName = '', slug = 'reqwise-feature', blueprint = {}, context = {}, inspectRepo = true }, signal) {
        const { workspaceDir } = getAgentRuntimeConfig();
        const repoMap = await loadRepoMapForPrompt(workspaceDir, 6000);
        const repoMapSection = repoMap
            ? `\n\n--- INDEXED SOLUTION ARCHITECTURE (specs/_repo-map.md) ---\n${repoMap}\n`
            : '';
        const bp = blueprint?.blueprint ?? {};
        const qa = blueprint?.testerDeliverables ?? {};

        const compactSpec = {
            projectName: projectName || blueprint?.projectName || 'ReqWise Feature',
            summary: blueprint?.summary || '',
            stack: {
                frontend: context?.frontend || '',
                backend: context?.backend || '',
                language: context?.language || '',
                automationFramework: context?.automationFramework || '',
                apiTestingTool: context?.apiTestingTool || ''
            },
            acceptanceCriteria: (bp.acceptanceCriteria || []).slice(0, 15),
            apiEndpoints: (bp.apiEndpoints || []).slice(0, 12),
            functionalTests: (qa.functionalTests || []).slice(0, 10),
            negativeTests: (qa.negativeTests || []).slice(0, 8),
            boundaryTests: (qa.boundaryTests || []).slice(0, 6),
            apiTests: (qa.apiTests || []).slice(0, 10)
        };

        const systemPrompt = `You are the ReqWise Executable QA Engineer.
${inspectRepo ? 'First read package.json (using read_file) to detect the exact test runner installed in this workspace (e.g., vitest, jest, playwright, mocha, or node:test) and match its import syntax.' : ''}
Your job:
1. Generate 1 to 2 clean, syntactically valid, runnable test files covering the acceptance criteria, API endpoints, and negative/boundary cases.
2. Tag each test with its Acceptance Criterion or Test Case ID in the test title (e.g., "[AC-01] submits valid expense claim").
3. Use environment variables (e.g., process.env.API_BASE_URL || 'http://localhost:3000') for live HTTP calls so the test file runs immediately against a local dev server without broken relative imports.
4. Use simple lowercase filenames ending in .spec.ts or .test.mjs (letters, numbers, dots, hyphens only — no slashes).

Return ONLY valid JSON matching this schema:
{
  "framework": "vitest|jest|playwright|node:test",
  "notes": "1-sentence command showing how to run the generated tests",
  "files": [
    {
      "filename": "api-contract.spec.ts",
      "label": "Runnable API & AC Test Suite",
      "content": "full file source code"
    }
  ]
}`;

        const userPrompt = `Generate runnable test files for:\n${JSON.stringify(compactSpec, null, 2)} ${repoMapSection}`;

        const raw = await this.run(systemPrompt, userPrompt, { allowTools: Boolean(inspectRepo), signal });
        const parsed = parseJsonResponse(raw, { framework: 'vitest', notes: '', files: [] });
        const validated = generatedTestsSchema.safeParse(parsed);

        if (!validated.success) {
            return { framework: 'vitest', notes: '', files: [] };
        }

        const safeSlug = String(slug || 'reqwise-feature')
            .toLowerCase()
            .replace(/[^a-z0-9-]+/g, '-')
            .replace(/^-+|-+$/g, '')
            .slice(0, 48) || 'reqwise-feature';

        const files = validated.data.files
            .filter(f => f.filename.trim() && f.content.trim())
            .slice(0, 2)
            .map((f, idx) => {
                const cleanName = f.filename
                    .split(/[\\/]/)
                    .pop()
                    .toLowerCase()
                    .replace(/[^a-z0-9._-]+/g, '-')
                    .replace(/^[._-]+/, '')
                    .slice(0, 64) || `generated-suite-${idx + 1}.spec.ts`;

                return {
                    path: `specs/${safeSlug}/${cleanName}`,
                    label: f.label || 'Runnable Test Suite',
                    kind: 'typescript',
                    status: 'create',
                    content: f.content.endsWith('\n') ? f.content : `${f.content}\n`,
                    existingContent: '',
                    bytes: Buffer.byteLength(f.content, 'utf8'),
                    lines: f.content.split('\n').length
                };
            });

        return {
            framework: validated.data.framework,
            notes: validated.data.notes,
            files
        };
    }

    async run(systemPrompt, userPrompt, { allowTools = false, signal } = {}) {
        const graph = this.buildGraph(systemPrompt, allowTools);
        const result = await graph.invoke(
            { messages: [new HumanMessage(userPrompt)] },
            { recursionLimit: 30, signal }
        );
        return extractText(result.messages.at(-1)).trim();
    }

    async inspectWorkspaceForContext(requirement, signal) {
        const systemPrompt = `You are the ReqWise Codebase Discovery Agent.
Use list_files, search_code, and read_file to inspect the repository before answering.
Return ONLY valid JSON:
{"existingSystemOverview":"concise summary of tech stack, entry points, and architecture","existingComponents":"key modules, services, routes, and schemas relevant to the requirement"}`;

        const raw = await this.run(
            systemPrompt,
            `Inspect this repository and summarize current-state architecture relevant to this change request:\n\n${requirement}`,
            { allowTools: true, signal }
        );
        return parseJsonResponse(raw, { existingSystemOverview: '', existingComponents: '' });
    }

    async runCopilot({ prompt, blueprint, projectContext, inspectRepo = false }, signal) {
        const systemPrompt = `You are the ReqWise SDLC Copilot covering Business Analysis, Development, and Testing.
${inspectRepo ? 'You may call list_files, search_code, and read_file to verify claims against the actual repository.' : 'Ground your advice strictly in the provided blueprint and project context.'}
For an existing-system change, preserve stated current decisions and clearly distinguish known facts, proposals, and assumptions.
Respond with clear, actionable advice in plain prose or concise bullet points.`;

        const userPrompt = `Current Blueprint:\n${JSON.stringify(blueprint ?? {})}\n\nProject Context:\n${JSON.stringify(projectContext ?? {})}\n\nUser Question:\n${prompt}`;
        const message = await this.run(systemPrompt, userPrompt, { allowTools: inspectRepo, signal });
        if (!message) throw new Error('ReqWise Agent returned an empty response.');
        return { message };
    }

    async analyzeRequirement(requirement, signal) {
        const systemPrompt = `You are the ReqWise Requirement Analyst.
Extract only explicitly stated capabilities and matching ReqWise modules (analysis, summary, sprint, risk, stakeholders, cost, architecture, api, database, security, frontend, backend, sql, examples, testCases, negative, boundary, apiTesting, performance, testData, regression, uat, defects).
Do not add capabilities or modules that are not supported by the requirement text.
Return ONLY valid JSON: {"capabilities":[],"recommendedModules":[]}`;

        const raw = await this.run(systemPrompt, `Requirement:\n${requirement}`, { allowTools: false, signal });
        const parsed = parseJsonResponse(raw, { capabilities: [], recommendedModules: [] });
        return {
            capabilities: Array.isArray(parsed.capabilities) ? parsed.capabilities : [],
            recommendedModules: Array.isArray(parsed.recommendedModules) ? parsed.recommendedModules : []
        };
    }

    async clarifyRequirement({ mode = 'developer', projectName = '', requirement, context = {}, inspectRepo = false }, signal) {
        const { workspaceDir } = getAgentRuntimeConfig();
        const repoMap = await loadRepoMapForPrompt(workspaceDir, 6000);
        const repoMapSection = repoMap
            ? `\n\n--- INDEXED SOLUTION ARCHITECTURE (specs/_repo-map.md) ---\n${repoMap}\n`
            : '';
        const useTools = Boolean(inspectRepo && context?.workType === 'existing');

        const systemPrompt = `You are the ReqWise Pre-Generation Clarification Agent preparing a ${mode} specification.
${useTools ? 'First inspect the local repository with list_files, search_code, and read_file so you do NOT ask questions already answered by the existing codebase.' : ''}
Your job:
1. Identify the highest-impact ambiguities that would force guessing during Business Analysis, Architecture/API design, or QA test creation (e.g., auth/roles, failure & retry behavior, data ownership, validation boundaries, sync vs. async processing, backward compatibility).
2. Generate 4 to 6 sharp, concrete questions. Never ask fluff questions or questions already answered in the requirement or technology context.
3. For each question, provide 2 to 4 concrete answer options plus a recommendedDefault so the user can answer fast.

Return ONLY valid JSON matching this exact flat schema:
{
  "summary": "1-2 sentence restatement of the core goal",
  "detectedGaps": ["short list of missing decisions"],
  "questions": [
    {
      "id": "Q1",
      "category": "scope|actors|data|api|security|edge-cases|testing|nfr",
      "question": "Specific decision question",
      "whyItMatters": "1 sentence on how this changes the design or tests",
      "options": ["Concrete option A", "Concrete option B", "Concrete option C"],
      "recommendedDefault": "Concrete option A"
    }
  ]
}`;

        const userPrompt = `Mode: ${mode}
Project Name: ${projectName || 'Untitled Project'}
Technology & Work Context:
${JSON.stringify(context ?? {})}

Business Requirement:
${requirement} ${repoMapSection}`;

        const raw = await this.run(systemPrompt, userPrompt, { allowTools: useTools, signal });
        const parsed = parseJsonResponse(raw, { summary: '', detectedGaps: [], questions: [] });
        const validated = clarificationResponseSchema.safeParse(parsed);

        if (!validated.success) {
            return { summary: '', detectedGaps: [], questions: [] };
        }

        return {
            ...validated.data,
            questions: validated.data.questions
                .filter(q => q.question.trim().length > 0)
                .slice(0, 6)
                .map((q, index) => ({
                    ...q,
                    id: q.id?.trim() || `Q${index + 1}`
                }))
        };
    }

    async verifyImplementation(
        {
            projectName = '',
            specMarkdown = '',
            openApiYaml = '',
            acceptanceCriteria = [],
            checks = {},
            inspectRepo = true
        },
        signal
    ) {
        const { workspaceDir } = getAgentRuntimeConfig();
        const repoMap = await loadRepoMapForPrompt(workspaceDir, 6000);
        const repoMapSection = repoMap
            ? `\n\n--- INDEXED SOLUTION ARCHITECTURE (specs/_repo-map.md) ---\n${repoMap}\n`
            : '';
        const systemPrompt = `You are the ReqWise Spec Verification & Drift-Check Agent.
${inspectRepo ? 'You may use list_files, search_code, and read_file to inspect actual source files and test files in the workspace to confirm whether each Acceptance Criterion is truly implemented and tested.' : ''}
Rules:
1. Evaluate EVERY Acceptance Criterion strictly against real code, git diff, typecheck output, and test results. Never mark PASS without concrete file/line or test evidence.
2. Status definitions:
   - PASS: Implemented in code AND verified by passing tests (or build/typecheck when purely structural).
   - MISSING_TEST: Implemented in code, but no automated test covers it yet (or tests were not run).
   - PARTIAL: Partially implemented or has edge-case gaps.
   - FAIL: Missing implementation, contradicts the spec, or fails typecheck/tests.
3. Report any spec drift (code changes that violate or diverge from spec.md / openapi.yaml) in driftWarnings.

Return ONLY valid JSON matching this schema:
{
  "overallStatus": "PASS|PARTIAL|FAIL",
  "summary": "2-3 sentence executive verdict",
  "criteria": [
    {
      "id": "AC-01",
      "criterion": "Exact criterion text",
      "status": "PASS|FAIL|PARTIAL|MISSING_TEST",
      "evidence": "Specific files, routes, or test results inspected",
      "gap": "What is missing or broken (empty string if PASS)",
      "suggestedFix": "Concrete next step to turn this green (empty string if PASS)"
    }
  ],
  "driftWarnings": ["Any undocumented endpoint, schema mismatch, or broken contract"]
}`;

        const compactChecks = {
            gitStatus: checks.gitStatus?.output || '(not collected)',
            gitDiffStat: checks.gitDiffStat?.output || '(no diff)',
            gitDiff: checks.gitDiff?.output || '(no diff)',
            typecheck: checks.typecheck
                ? { ok: checks.typecheck.ok, exitCode: checks.typecheck.exitCode, output: checks.typecheck.output }
                : 'skipped',
            tests: checks.tests
                ? { ok: checks.tests.ok, exitCode: checks.tests.exitCode, output: checks.tests.output }
                : 'skipped'
        };

        const userPrompt = `Project: ${projectName || 'ReqWise Feature'}

--- SPEC.MD ---
${specMarkdown || '(No spec.md on disk; use acceptanceCriteria below)'}

${openApiYaml ? `--- OPENAPI.YAML ---\n${openApiYaml}\n` : ''}
--- ACCEPTANCE CRITERIA ---
${JSON.stringify(acceptanceCriteria, null, 2)} ${repoMapSection}

--- WORKSPACE VERIFICATION EVIDENCE ---
${JSON.stringify(compactChecks, null, 2)}`;

        const raw = await this.run(systemPrompt, userPrompt, { allowTools: Boolean(inspectRepo), signal });
        const parsed = parseJsonResponse(raw, {
            overallStatus: 'PARTIAL',
            summary: 'Verification completed with partial output.',
            criteria: [],
            driftWarnings: []
        });
        const validated = verificationResponseSchema.safeParse(parsed);

        if (!validated.success) {
            return {
                overallStatus: 'PARTIAL',
                summary: 'Unable to parse structured verification verdict.',
                criteria: [],
                driftWarnings: []
            };
        }

        return validated.data;
    }
}