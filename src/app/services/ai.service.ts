import { Injectable, inject, signal } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { firstValueFrom, fromEvent, merge, mergeMap, NEVER, throwError, timeout } from 'rxjs';

import { AppConfigService } from '../core/config/app-config.service';
import { UserMode } from '../core/models/user-mode.model';
import { AiResponseModel } from '../core/models/ai-response.model';

export type { AiResponseModel };

export interface ProjectContext {
  workType: 'new' | 'existing';
  existingSystemOverview: string;
  existingComponents: string;
  changeConstraints: string;
  clarifications?: ClarificationAnswer[];

  frontend: string;
  backend: string;
  database: string;
  cloud: string;
  authentication: string;
  architecture: string[];
  language?: string;
  testingType?: string;
  automationFramework?: string;
  apiTestingTool?: string;
  performanceTool?: string;
  reportingTool?: string;
  requirement?: string;
}

export interface ClarificationQuestion {
  id: string;
  category: string;
  question: string;
  whyItMatters: string;
  options: string[];
  recommendedDefault: string;
}

export interface ClarificationResult {
  summary: string;
  detectedGaps: string[];
  questions: ClarificationQuestion[];
}

export interface ClarificationAnswer {
  id: string;
  question: string;
  answer: string;
}

export interface GenerationProgress {
  total: number;
  completed: string[];
  current: string[];
  failed: string[];
  phase: string;
  updatedAt?: number;
}

export interface AgentStatus {
  name: string;
  ready: boolean;
  model: string;
  runtime: 'local' | 'cloud';
  endpointHost: string;
  workspaceDir: string;
  tools: string[];
}

export interface ChatGptConnection {
  connected: boolean;
  sharing: boolean;
  email: string;
  name?: string;
}

export interface WorkspaceArtifactFile {
  path: string;
  label: string;
  kind: 'markdown' | 'yaml' | 'sql' | 'http' | 'typescript';
  status: 'create' | 'update' | 'unchanged';
  content: string;
  existingContent: string;
  bytes: number;
  lines: number;
}

export interface ArtifactPreviewResult {
  workspaceDir: string;
  specDir: string;
  slug: string;
  files: WorkspaceArtifactFile[];
}

export interface ArtifactApplyResult {
  workspaceDir: string;
  written: Array<{ path: string; status: 'created' | 'updated'; bytes: number }>;
  skipped: Array<{ path: string; reason: string }>;
}

export interface GeneratedTestsResult {
  framework: string;
  notes: string;
  files: WorkspaceArtifactFile[];
}

export interface VerificationCommandResult {
  ok: boolean;
  exitCode: number;
  timedOut?: boolean;
  durationMs: number;
  output: string;
}

export interface VerificationCriterionResult {
  id: string;
  criterion: string;
  status: 'PASS' | 'FAIL' | 'PARTIAL' | 'MISSING_TEST';
  evidence: string;
  gap: string;
  suggestedFix: string;
}

export interface VerificationResult {
  workspaceDir: string;
  specPath: string;
  checkedAt: string;
  overallStatus: 'PASS' | 'PARTIAL' | 'FAIL';
  summary: string;
  criteria: VerificationCriterionResult[];
  driftWarnings: string[];
  checks: {
    gitStatus: VerificationCommandResult | null;
    gitDiffStat: VerificationCommandResult | null;
    gitDiff: VerificationCommandResult | null;
    typecheck: VerificationCommandResult | null;
    tests: VerificationCommandResult | null;
  };
}

export interface RepoMapStats {
  totalFiles: number;
  stacks: string[];
  projects: number;
  endpoints: number;
  entities: number;
  services: number;
  components: number;
  tests: number;
}

export interface RepoMapResult {
  exists: boolean;
  path: string;
  workspaceDir: string;
  updatedAt: string;
  bytes?: number;
  stats?: RepoMapStats;
  markdown: string;
}

export interface GitBranchState {
  isGitRepo: boolean;
  branch: string;
  isProtected: boolean;
  dirtyCount: number;
  hasCommits: boolean;
}

export interface CodePatchFile {
  path: string;
  action: 'create' | 'update' | 'unchanged';
  rationale: string;
  content: string;
  diff: string;
  addedLines: number;
  removedLines: number;
  bytes: number;
}

export interface CodePatchPlanResult {
  workspaceDir: string;
  slug: string;
  targetBranch: string;
  git: GitBranchState;
  summary: string;
  buildCommandHint: string;
  notes: string[];
  files: CodePatchFile[];
  rejected: Array<{ path: string; reason: string }>;
}

export interface CodePatchApplyResult {
  workspaceDir: string;
  branch: string;
  branchCreated: boolean;
  branchSwitched: boolean;
  isGitRepo: boolean;
  written: Array<{ path: string; status: 'created' | 'updated'; bytes: number }>;
  skipped: Array<{ path: string; reason: string }>;
}

export interface IdeBridgeFile {
  path: string;
  label: string;
  kind: 'json' | 'markdown';
  status: 'create' | 'update' | 'unchanged';
  content: string;
  bytes: number;
}

export interface IdeBridgePreviewResult {
  workspaceDir: string;
  mcpScriptPath: string;
  files: IdeBridgeFile[];
}

export interface IdeBridgeApplyResult {
  workspaceDir: string;
  written: Array<{ path: string; status: 'created' | 'updated'; bytes: number }>;
  skipped: Array<{ path: string; reason: string }>;
}

export interface GitHubRemoteInfo {
  host: string;
  owner: string;
  repo: string;
  fullName: string;
  webUrl: string;
  isGitHub: boolean;
}

export interface GitHubReadiness {
  isGitRepo: boolean;
  branch: string;
  isProtected: boolean;
  dirtyCount: number;
  hasCommits: boolean;
  workspaceDir: string;
  remoteUrl: string;
  github: GitHubRemoteInfo | null;
  baseBranch: string;
  dirtyFiles: string[];
  ghCliAvailable: boolean;
  hasToken: boolean;
}

export interface DraftPrResult {
  branch: string;
  baseBranch: string;
  committed: boolean;
  commitHash: string;
  pushed: boolean;
  prCreated: boolean;
  alreadyExisted: boolean;
  prUrl: string;
  prNumber: number | null;
  compareUrl: string;
  changedFiles: string[];
  warning: string;
}


@Injectable({
  providedIn: 'root'
})
export class AiService {
  private http = inject(HttpClient);
  private config = inject(AppConfigService);

  readonly agentStatus = signal<AgentStatus | null>(null);

  // Compatibility shims for untouched app.ts / settings-drawer references
  readonly chatGptConnection = signal<ChatGptConnection>({ connected: false, sharing: false, email: '' });

  async refreshChatGptStatus(): Promise<ChatGptConnection> {
    return this.chatGptConnection();
  }

  async beginChatGptSignIn(): Promise<{ state: string; authorizationUrl: string; callbackOrigin: string }> {
    throw new Error('ChatGPT sign-in is disabled. ReqWise Agent handles all AI requests.');
  }

  async getChatGptTransaction(_state: string): Promise<{ complete: boolean; session?: ChatGptConnection }> {
    return { complete: true, session: this.chatGptConnection() };
  }

  async disconnectChatGpt(): Promise<void> {
    this.chatGptConnection.set({ connected: false, sharing: false, email: '' });
  }

  // Unified ReqWise Agent methods
  async refreshAgentStatus(): Promise<AgentStatus> {
    const url = this.config.resolveApiPath('/api/agent/status');
    const status = await firstValueFrom(
      this.http.get<AgentStatus>(url).pipe(timeout({ first: 10_000 }))
    );
    this.agentStatus.set(status);
    return status;
  }

  async testConnection(): Promise<void> {
    const response = await firstValueFrom(
      this.http.post<any>(
        this.config.getApiUrl(),
        {
          messages: [
            { role: 'system', content: 'Return ONLY valid JSON.' },
            { role: 'user', content: 'Return this JSON exactly: {"ok":true}.' }
          ]
        },
        { headers: this.getAgentHeaders() }
      ).pipe(timeout({ first: 30_000 }))
    );

    const raw = response?.choices?.[0]?.message?.content;
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : null;
    if (parsed?.ok !== true) {
      throw new Error('ReqWise Agent responded, but the connection check did not return {"ok":true}.');
    }
  }

  async generateBlueprint(
    mode: UserMode,
    projectName: string,
    requirement: string,
    context: ProjectContext,
    selectedModules: string[],
    options: { signal?: AbortSignal; onProgress?: (progress: GenerationProgress) => void } = {}
  ): Promise<AiResponseModel> {
    const endpoint = this.config.resolveApiPath('/api/blueprint');
    const requestId = crypto.randomUUID();
    const request = {
      operation: 'blueprint',
      requestId,
      mode,
      projectName,
      requirement,
      context,
      selectedModules,
      inspectRepo: this.config.inspectWorkspaceEnabled() && context.workType === 'existing'
    };

    const statusUrl = this.config.resolveApiPath(`/api/generation/${requestId}`);
    let polling = true;

    const pollStatus = async (): Promise<void> => {
      while (polling && !options.signal?.aborted) {
        try {
          const progress = await firstValueFrom(
            this.http.get<GenerationProgress>(statusUrl).pipe(timeout({ first: 2500 }))
          );
          options.onProgress?.(progress);
          if (
            progress.phase === 'Complete' ||
            progress.phase === 'Cancelled' ||
            progress.phase === 'Completed with missing deliverables'
          ) {
            break;
          }
        } catch {
          // Status record may not exist until the request reaches the server.
        }
        await new Promise(resolve => setTimeout(resolve, 1000));
      }
    };

    const pollTask = pollStatus();
    try {
      const response$ = this.http.post<AiResponseModel>(endpoint, request, {
        headers: this.getAgentHeaders()
      });
      if (options.signal?.aborted) throw new DOMException('Generation cancelled.', 'AbortError');
      const abort$ = options.signal
        ? fromEvent(options.signal, 'abort').pipe(
          mergeMap(() => throwError(() => new DOMException('Generation cancelled.', 'AbortError')))
        )
        : NEVER;
      return await firstValueFrom(merge(response$, abort$).pipe(timeout({ first: 900_000 })));
    } catch (error) {
      if (options.signal?.aborted) throw error;
      throw new Error(this.getRequestErrorMessage(error));
    } finally {
      polling = false;
      await pollTask;
    }
  }

  async askCopilot(
    prompt: string,
    blueprint: any,
    projectContext?: ProjectContext
  ): Promise<string> {
    const url = this.config.resolveApiPath('/api/agent/copilot');
    try {
      const response = await firstValueFrom(
        this.http.post<{ message: string }>(
          url,
          {
            prompt,
            blueprint,
            projectContext,
            inspectRepo: this.config.inspectWorkspaceEnabled() && projectContext?.workType === 'existing'
          },
          { headers: this.getAgentHeaders() }
        ).pipe(timeout({ first: 120_000 }))
      );
      if (typeof response?.message !== 'string' || !response.message.trim()) {
        throw new Error('ReqWise Agent did not return a recommendation.');
      }
      return response.message.trim();
    } catch (error) {
      throw new Error(this.getRequestErrorMessage(error));
    }
  }

  async analyzeRequirement(requirement: string): Promise<{ capabilities: string[]; recommendedModules: string[] }> {
    const url = this.config.resolveApiPath('/api/agent/analyze');
    try {
      return await firstValueFrom(
        this.http.post<{ capabilities: string[]; recommendedModules: string[] }>(
          url,
          { requirement },
          { headers: this.getAgentHeaders() }
        ).pipe(timeout({ first: 60_000 }))
      );
    } catch (error) {
      throw new Error(this.getRequestErrorMessage(error));
    }
  }

  async clarifyRequirement(
    mode: UserMode,
    projectName: string,
    requirement: string,
    context?: Partial<ProjectContext>
  ): Promise<ClarificationResult> {
    const url = this.config.resolveApiPath('/api/agent/clarify');
    try {
      return await firstValueFrom(
        this.http.post<ClarificationResult>(
          url,
          {
            mode,
            projectName,
            requirement,
            context: context ?? {},
            inspectRepo: this.config.inspectWorkspaceEnabled() && context?.workType === 'existing'
          },
          { headers: this.getAgentHeaders() }
        ).pipe(timeout({ first: 90_000 }))
      );
    } catch (error) {
      throw new Error(this.getRequestErrorMessage(error));
    }
  }

  async previewArtifacts(
    projectName: string,
    requirement: string,
    blueprint: AiResponseModel,
    context?: Partial<ProjectContext>
  ): Promise<ArtifactPreviewResult> {
    const url = this.config.resolveApiPath('/api/agent/artifacts/preview');
    try {
      return await firstValueFrom(
        this.http.post<ArtifactPreviewResult>(url, {
          projectName,
          requirement,
          blueprint,
          context: context ?? {}
        }).pipe(timeout({ first: 30_000 }))
      );
    } catch (error) {
      throw new Error(this.getRequestErrorMessage(error));
    }
  }

  async applyArtifacts(files: Array<{ path: string; content: string }>): Promise<ArtifactApplyResult> {
    const url = this.config.resolveApiPath('/api/agent/artifacts/apply');
    try {
      return await firstValueFrom(
        this.http.post<ArtifactApplyResult>(url, { files }).pipe(timeout({ first: 30_000 }))
      );
    } catch (error) {
      throw new Error(this.getRequestErrorMessage(error));
    }
  }

  async generateTestArtifacts(
    projectName: string,
    slug: string,
    blueprint: AiResponseModel,
    context?: Partial<ProjectContext>
  ): Promise<GeneratedTestsResult> {
    const url = this.config.resolveApiPath('/api/agent/artifacts/generate-tests');
    try {
      return await firstValueFrom(
        this.http.post<GeneratedTestsResult>(
          url,
          {
            projectName,
            slug,
            blueprint,
            context: context ?? {},
            inspectRepo: this.config.inspectWorkspaceEnabled()
          },
          { headers: this.getAgentHeaders() }
        ).pipe(timeout({ first: 120_000 }))
      );
    } catch (error) {
      throw new Error(this.getRequestErrorMessage(error));
    }
  }

  async verifyImplementation(payload: {
    projectName: string;
    slug: string;
    acceptanceCriteria: Array<{ id?: string; criterion: string; source?: string }>;
    includeGitDiff: boolean;
    runTypecheck: boolean;
    runTests: boolean;
    inspectRepo?: boolean;
  }): Promise<VerificationResult> {
    const url = this.config.resolveApiPath('/api/agent/verify');
    try {
      return await firstValueFrom(
        this.http.post<VerificationResult>(
          url,
          {
            ...payload,
            inspectRepo: payload.inspectRepo ?? this.config.inspectWorkspaceEnabled()
          },
          { headers: this.getAgentHeaders() }
        ).pipe(timeout({ first: 180_000 }))
      );
    } catch (error) {
      throw new Error(this.getRequestErrorMessage(error));
    }
  }

  async getRepoMap(): Promise<RepoMapResult> {
    const url = this.config.resolveApiPath('/api/agent/repo-map');
    try {
      return await firstValueFrom(
        this.http.get<RepoMapResult>(url).pipe(timeout({ first: 15_000 }))
      );
    } catch (error) {
      throw new Error(this.getRequestErrorMessage(error));
    }
  }

  async indexRepoMap(enrichWithAi = false): Promise<RepoMapResult> {
    const url = this.config.resolveApiPath('/api/agent/repo-map/index');
    try {
      return await firstValueFrom(
        this.http.post<RepoMapResult>(
          url,
          { enrichWithAi },
          { headers: this.getAgentHeaders() }
        ).pipe(timeout({ first: enrichWithAi ? 90_000 : 30_000 }))
      );
    } catch (error) {
      throw new Error(this.getRequestErrorMessage(error));
    }
  }

  async getGitBranchState(): Promise<{ workspaceDir: string; git: GitBranchState }> {
    const url = this.config.resolveApiPath('/api/agent/code/git-status');
    try {
      return await firstValueFrom(
        this.http.get<{ workspaceDir: string; git: GitBranchState }>(url).pipe(timeout({ first: 15_000 }))
      );
    } catch (error) {
      throw new Error(this.getRequestErrorMessage(error));
    }
  }

  async planCodePatches(payload: {
    projectName: string;
    slug?: string;
    requirement: string;
    blueprint: AiResponseModel;
    context?: Partial<ProjectContext>;
    focusTask?: string;
  }): Promise<CodePatchPlanResult> {
    const url = this.config.resolveApiPath('/api/agent/code/plan');
    try {
      return await firstValueFrom(
        this.http.post<CodePatchPlanResult>(
          url,
          {
            ...payload,
            context: payload.context ?? {},
            inspectRepo: this.config.inspectWorkspaceEnabled()
          },
          { headers: this.getAgentHeaders() }
        ).pipe(timeout({ first: 180_000 }))
      );
    } catch (error) {
      throw new Error(this.getRequestErrorMessage(error));
    }
  }

  async applyCodePatches(payload: {
    slug: string;
    files: Array<{ path: string; content: string }>;
    autoBranch: boolean;
  }): Promise<CodePatchApplyResult> {
    const url = this.config.resolveApiPath('/api/agent/code/apply');
    try {
      return await firstValueFrom(
        this.http.post<CodePatchApplyResult>(url, payload).pipe(timeout({ first: 45_000 }))
      );
    } catch (error) {
      throw new Error(this.getRequestErrorMessage(error));
    }
  }

  async previewIdeBridge(): Promise<IdeBridgePreviewResult> {
    const url = this.config.resolveApiPath('/api/agent/ide/preview');
    try {
      return await firstValueFrom(
        this.http.get<IdeBridgePreviewResult>(url).pipe(timeout({ first: 15_000 }))
      );
    } catch (error) {
      throw new Error(this.getRequestErrorMessage(error));
    }
  }

  async applyIdeBridge(paths: string[]): Promise<IdeBridgeApplyResult> {
    const url = this.config.resolveApiPath('/api/agent/ide/apply');
    try {
      return await firstValueFrom(
        this.http.post<IdeBridgeApplyResult>(url, { paths }).pipe(timeout({ first: 20_000 }))
      );
    } catch (error) {
      throw new Error(this.getRequestErrorMessage(error));
    }
  }

  async getGitHubStatus(githubToken = ''): Promise<GitHubReadiness> {
    const url = this.config.resolveApiPath('/api/agent/github/status');
    const headers: Record<string, string> = githubToken.trim()
      ? { 'X-GitHub-Token': githubToken.trim() }
      : {};
    try {
      return await firstValueFrom(
        this.http.get<GitHubReadiness>(url, { headers }).pipe(timeout({ first: 20_000 }))
      );
    } catch (error) {
      throw new Error(this.getRequestErrorMessage(error));
    }
  }

  async createDraftPr(payload: {
    slug: string;
    projectName: string;
    title: string;
    summary: string;
    commitMessage: string;
    baseBranch: string;
    autoBranch: boolean;
    createPr: boolean;
    verification?: VerificationResult | null;
    githubToken?: string;
  }): Promise<DraftPrResult> {
    const url = this.config.resolveApiPath('/api/agent/github/pr');
    const { githubToken, ...body } = payload;
    const headers: Record<string, string> = githubToken?.trim()
      ? { 'X-GitHub-Token': githubToken.trim() }
      : {};
    try {
      return await firstValueFrom(
        this.http.post<DraftPrResult>(url, body, { headers }).pipe(timeout({ first: 60_000 }))
      );
    } catch (error) {
      throw new Error(this.getRequestErrorMessage(error));
    }
  }

  private getRequestErrorMessage(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      const body = error.error;
      const serverMessage =
        (typeof body === 'string' ? body : '') ||
        body?.error?.message ||
        body?.message ||
        (typeof body?.error === 'string' ? body.error : '');
      if (serverMessage) return String(serverMessage);
      if (error.status === 0) return 'Could not reach the ReqWise Agent backend. Ensure `npm run start:ai-proxy` is running.';
      if (error.status === 429) return 'ReqWise Agent is receiving too many requests. Wait briefly and try again.';
      if (error.status === 504) return 'ReqWise Agent timed out while generating the response.';
      return `ReqWise Agent request failed (HTTP ${error.status}).`;
    }
    if (error instanceof Error && error.name === 'TimeoutError') {
      return 'ReqWise Agent took too long to respond.';
    }
    return error instanceof Error ? error.message : 'ReqWise Agent request failed unexpectedly.';
  }

  private getAgentHeaders(): Record<string, string> {
    const key = this.config.personalApiKey().trim();
    return key ? { 'X-ReqWise-Api-Key': key } : {};
  }
}