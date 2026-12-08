import { Component, OnInit, inject, input, output, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AiService, ChatGptConnection } from '../../../services/ai.service';
import { AppConfigService } from '../../../core/config/app-config.service';

export interface ProviderModel {
  id: string;
  name: string;
  description?: string;
  model?: string;
  defaultModel?: string;
  badge?: string;
  keyUrl?: string;
  local?: boolean;
  requiresKey?: boolean;
  [key: string]: any;
}

@Component({
  selector: 'app-provider-card',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './provider-card.html',
  styleUrl: './provider-card.scss'
})
export class ProviderCardComponent implements OnInit {
  private ai = inject(AiService);
  protected config = inject(AppConfigService);

  // Compatibility bindings for settings-drawer.html
  readonly providers = input<ProviderModel[]>([]);
  readonly selectedProvider = input<string>('local');
  readonly modelOverride = input<string>('');
  readonly apiKey = input<string>('');
  readonly testing = input<boolean>(false);
  readonly connectionMessage = input<string>('');
  readonly chatGptConnection = input<ChatGptConnection | null>(null);
  readonly chatGptBusy = input<boolean>(false);
  readonly chatGptError = input<string>('');

  readonly selectedProviderChange = output<string>();
  readonly providerChange = output<string>();
  readonly modelOverrideChange = output<string>();
  readonly apiKeyChange = output<string>();
  readonly testConnection = output<void>();
  readonly chatGptConnect = output<void>();
  readonly chatGptDisconnect = output<void>();

  readonly status = this.ai.agentStatus;
  readonly loading = signal(true);
  readonly isTesting = signal(false);
  readonly feedback = signal<{ type: 'ok' | 'error'; text: string } | null>(null);

  async ngOnInit(): Promise<void> {
    await this.loadStatus();
  }

  async loadStatus(): Promise<void> {
    this.loading.set(true);
    this.feedback.set(null);
    try {
      await this.ai.refreshAgentStatus();
    } catch (error) {
      this.feedback.set({
        type: 'error',
        text: error instanceof Error ? error.message : 'Unable to reach ReqWise Agent server.'
      });
    } finally {
      this.loading.set(false);
    }
  }

  async runConnectionTest(): Promise<void> {
    this.isTesting.set(true);
    this.feedback.set(null);
    try {
      await this.ai.testConnection();
      this.feedback.set({ type: 'ok', text: 'ReqWise Agent is online and responding with valid JSON.' });
    } catch (error) {
      this.feedback.set({
        type: 'error',
        text: error instanceof Error ? error.message : 'Agent connection check failed.'
      });
    } finally {
      this.isTesting.set(false);
    }
  }

  toggleWorkspaceInspection(event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    this.config.setInspectWorkspace(checked);
  }
}