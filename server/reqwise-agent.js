import { AIMessage, HumanMessage, SystemMessage, ToolMessage } from '@langchain/core/messages';
import { END, MessagesValue, ReducedValue, START, StateGraph, StateSchema } from '@langchain/langgraph';
import { z } from 'zod';
import { createReqWiseModel, getAgentRuntimeConfig, runWithRateLimit } from './agent-runtime.js';
import { createWorkspaceTools } from './workspace-tools.js';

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

export class ReqWiseAgent {
    constructor(workspaceDir = getAgentRuntimeConfig().workspaceDir) {
        this.workspaceDir = workspaceDir;
        this.tools = createWorkspaceTools(workspaceDir);
        this.toolsByName = Object.fromEntries(this.tools.map(t => [t.name, t]));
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
}