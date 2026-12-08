import { Injectable, inject, signal } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { firstValueFrom, fromEvent, merge, mergeMap, NEVER, throwError, timeout } from 'rxjs';

import { AppConfigService } from '../core/config/app-config.service';
import { UserMode } from '../core/models/user-mode.model';
import { AiResponseModel } from '../core/models/ai-response.model';

export interface ProjectContext {
  workType: 'new' | 'existing';
  existingSystemOverview: string;
  existingComponents: string;
  changeConstraints: string;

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
      this.http.post<any>(this.config.getApiUrl(), {
        messages: [
          { role: 'system', content: 'Return ONLY valid JSON.' },
          { role: 'user', content: 'Return this JSON exactly: {"ok":true}.' }
        ]
      }).pipe(timeout({ first: 30_000 }))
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
      const response$ = this.http.post<AiResponseModel>(endpoint, request);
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
        this.http.post<{ message: string }>(url, {
          prompt,
          blueprint,
          projectContext,
          inspectRepo: this.config.inspectWorkspaceEnabled() && projectContext?.workType === 'existing'
        }).pipe(timeout({ first: 120_000 }))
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
        this.http.post<{ capabilities: string[]; recommendedModules: string[] }>(url, { requirement })
          .pipe(timeout({ first: 60_000 }))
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
}