import { JsonOutputParser } from '@langchain/core/output_parsers';
import { END, START, StateGraph, StateSchema } from '@langchain/langgraph';
import { z } from 'zod';
import { createReqWiseModel, DEFAULT_MAX_OUTPUT_TOKENS, runWithRateLimit } from './agent-runtime.js';

export const BLUEPRINT_MAX_OUTPUT_TOKENS = DEFAULT_MAX_OUTPUT_TOKENS;

const jsonOutputParser = new JsonOutputParser();
const stringField = z.string();
const optionalText = z.string().nullish();
const optionalList = z.array(z.unknown()).nullish();
const flexibleObject = z.object({}).passthrough();

const responseEnvelope = {
  projectName: optionalText,
  summary: optionalText,
  improvedRequirement: optionalText,
  openQuestions: optionalList
};

const businessResponseSchema = z.object({
  ...responseEnvelope,
  blueprint: z.object({
    businessAnalysis: optionalText,
    acceptanceCriteria: z.array(z.object({ id: optionalText, criterion: optionalText, source: optionalText }).passthrough()).nullish(),
    stakeholders: z.array(z.object({ name: stringField, role: stringField, responsibility: stringField }).passthrough()).nullish(),
    riskAssessment: z.array(z.object({ risk: stringField, impact: stringField, mitigation: stringField }).passthrough()).nullish(),
    costTimeline: flexibleObject.nullish(),
    sprintTasks: z.array(z.object({ title: stringField, description: stringField }).passthrough()).nullish()
  }).passthrough().nullish()
}).passthrough();

const developerResponseSchema = z.object({
  ...responseEnvelope,
  blueprint: z.object({
    architecture: optionalText,
    apiEndpoints: z.array(z.object({ method: stringField, endpoint: stringField, purpose: stringField }).passthrough()).nullish(),
    databaseTables: z.array(z.object({
      name: stringField,
      fields: z.array(z.object({ name: stringField, type: stringField }).passthrough()).nullish()
    }).passthrough()).nullish(),
    securityRecommendations: z.array(z.object({ control: stringField, implementation: stringField }).passthrough()).nullish()
  }).passthrough().nullish(),
  developerDeliverables: z.object({
    frontendStructure: optionalText,
    backendStructure: optionalText,
    databaseScript: optionalText,
    apiExamples: z.array(z.object({ endpoint: stringField, description: stringField }).passthrough()).nullish()
  }).passthrough().nullish()
}).passthrough();

const testerResponseSchema = z.object({
  ...responseEnvelope,
  testerDeliverables: z.object({
    functionalTests: z.array(z.object({ id: stringField, title: stringField, expected: stringField }).passthrough()).nullish(),
    negativeTests: z.array(z.object({ id: stringField, title: stringField, expected: stringField }).passthrough()).nullish(),
    boundaryTests: z.array(z.object({ id: stringField, title: stringField, expected: stringField }).passthrough()).nullish(),
    apiTests: z.array(z.object({ id: stringField, title: stringField, endpoint: stringField, method: stringField }).passthrough()).nullish(),
    performanceTests: z.array(z.object({ title: stringField, scenario: stringField }).passthrough()).nullish(),
    testData: z.array(z.object({ name: stringField, purpose: stringField }).passthrough()).nullish(),
    regressionChecklist: z.array(z.object({ check: stringField }).passthrough()).nullish(),
    uatScenarios: z.array(z.object({ scenario: stringField, actor: stringField }).passthrough()).nullish(),
    defectTemplate: flexibleObject.nullish()
  }).passthrough().nullish()
}).passthrough();

const genericResponseSchema = z.object({}).passthrough();
const responseSchemas = {
  business: businessResponseSchema,
  developer: developerResponseSchema,
  tester: testerResponseSchema
};

function getMessageText(message) {
  if (typeof message === 'string') return message;
  if (typeof message?.content === 'string') return message.content;
  if (Array.isArray(message?.content)) {
    return message.content.map(part => (typeof part === 'string' ? part : part?.text || '')).join('');
  }
  return '';
}

export async function invokeLangChainProvider({ messages, invokeModel, mode = 'generic', signal }) {
  const llm = invokeModel
    ? undefined
    : createReqWiseModel({
      maxTokens: mode === 'generic' ? undefined : BLUEPRINT_MAX_OUTPUT_TOKENS
    });
  const invoke = invokeModel ?? (messagesToSend =>
    runWithRateLimit(() => llm.invoke(messagesToSend, { signal }), signal)
  );

  const requestMessages = messages.map(message => ({
    ...message,
    content: message.role === 'system'
      ? `${message.content}\n\n${jsonOutputParser.getFormatInstructions()}`
      : message.content
  }));

  const State = new StateSchema({
    mode: z.string().default('generic'),
    messages: z.array(z.object({ role: z.string(), content: z.string() })),
    raw: z.string().default(''),
    parsed: z.unknown().optional(),
    parseError: z.string().default(''),
    finishReason: z.string().default(''),
    repairAttempts: z.number().default(0)
  });

  const graph = new StateGraph(State)
    .addNode('invoke_model', async state => {
      const answer = await invoke(state.messages);
      return {
        raw: getMessageText(answer),
        finishReason: String(answer.response_metadata?.finish_reason || '')
      };
    })
    .addNode('parse_json', async state => {
      try {
        const parsed = await jsonOutputParser.parse(state.raw);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          throw new Error('The response must be a JSON object.');
        }
        const schema = responseSchemas[state.mode] || genericResponseSchema;
        const validation = schema.safeParse(parsed);
        if (!validation.success) {
          const details = validation.error.issues.slice(0, 8)
            .map(issue => `${issue.path.join('.') || 'response'}: ${issue.message}`).join('; ');
          throw new Error(`The response did not match the ${state.mode} output schema. ${details}`);
        }
        return { parsed: validation.data, parseError: '' };
      } catch (error) {
        return { parsed: undefined, parseError: error instanceof Error ? error.message : 'Invalid JSON response.' };
      }
    })
    .addNode('prepare_repair', async state => ({
      messages: [
        ...state.messages,
        { role: 'assistant', content: state.raw.slice(0, 12_000) },
        {
          role: 'user',
          content: `The previous answer was not a valid JSON object (${state.parseError}). Return the complete requested object again as valid JSON only. Preserve every requested field and do not add commentary.`
        }
      ],
      repairAttempts: state.repairAttempts + 1
    }))
    .addEdge(START, 'invoke_model')
    .addEdge('invoke_model', 'parse_json')
    .addConditionalEdges('parse_json', state =>
      state.parseError && state.repairAttempts < 1 ? 'repair' : 'finish',
      { repair: 'prepare_repair', finish: END })
    .addEdge('prepare_repair', 'invoke_model')
    .compile();

  const result = await graph.invoke({ messages: requestMessages, mode }, { signal });
  if (result.parseError || !result.parsed) {
    if (/length|max[_ ]tokens/i.test(result.finishReason)) {
      throw new Error('ReqWise Agent reached its output limit before returning complete valid JSON. Reduce selected deliverables or increase the model context limit.');
    }
    throw new Error(`ReqWise Agent returned invalid ${mode} JSON after an automatic repair. Verify your configured model supports structured JSON output.`);
  }

  return {
    choices: [{
      message: { content: JSON.stringify(result.parsed) },
      finish_reason: result.finishReason || 'stop'
    }]
  };
}