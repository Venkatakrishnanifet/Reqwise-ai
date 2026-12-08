import {
  Component,
  input,
  output,
  inject,
  PLATFORM_ID,
  effect,
  HostListener,
  OnInit,
  signal
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { FluentIconComponent } from '../../shared/fluent-icon/fluent-icon';
import { ProviderCardComponent, ProviderModel } from '../../features/mode-step/provider-card/provider-card';
import { AiService, ChatGptConnection } from '../../services/ai.service';

@Component({
  selector: 'app-settings-drawer',
  standalone: true,
  imports: [
    FluentIconComponent,
    ProviderCardComponent
  ],
  templateUrl: './settings-drawer.html',
  styleUrl: './settings-drawer.scss'
})
export class SettingsDrawerComponent implements OnInit {

  open = input(false);
  theme = input<'light' | 'dark'>('light');
  apiKey = input('');
  providers = input<ProviderModel[]>([]);
  selectedProvider = input('local');
  modelOverride = input('');
  chatGptConnection = input<ChatGptConnection>({ connected: false, sharing: false, email: '' });

  apiKeyChange = output<string>();
  selectedProviderChange = output<string>();
  modelOverrideChange = output<string>();
  providerTested = output<boolean>();
  themeChange = output<'light' | 'dark'>();
  close = output<void>();
  clearLocalData = output<void>();

  readonly testing = signal(false);
  readonly connectionMessage = signal('');
  readonly connectionError = signal('');
  readonly chatGptBusy = signal(false);
  readonly chatGptError = signal('');
  private readonly ai = inject(AiService);
  private activeSignInState = '';

  private readonly platformId = inject(PLATFORM_ID);
  private readonly isBrowser = isPlatformBrowser(this.platformId);

  constructor() {

    effect(() => {

      if (!this.isBrowser) return;

      document.body.style.overflow = this.open()
        ? 'hidden'
        : '';

    });

  }

  ngOnInit(): void {
    if (this.isBrowser) {
      void this.ai.refreshChatGptStatus().catch(() => this.chatGptError.set('Start the ReqWise AI service to connect ChatGPT.'));
    }
  }

  async testConnection(): Promise<void> {
    if (this.selectedProvider() === 'openai' && (!this.chatGptConnection().connected || !this.chatGptConnection().sharing)) {
      this.connectionError.set('Connect ChatGPT and allow ReqWise to use your ChatGPT plan first.');
      return;
    }
    if (this.selectedProvider() !== 'openai' && this.selectedProvider() !== 'local' && !this.apiKey().trim()) {
      this.connectionError.set('Enter an API key before testing.');
      return;
    }
    this.testing.set(true);
    this.connectionError.set('');
    this.connectionMessage.set('');
    try {
      await this.ai.testConnection();
      this.connectionMessage.set('Provider connection verified.');
      this.providerTested.emit(true);
    } catch (error) {
      this.connectionError.set(error instanceof Error ? error.message : 'Provider connection failed.');
      this.providerTested.emit(false);
    } finally {
      this.testing.set(false);
    }
  }

  changeProvider(value: string): void {
    this.connectionMessage.set('');
    this.connectionError.set('');
    this.selectedProviderChange.emit(value);
    this.providerTested.emit(false);
  }

  changeApiKey(value: string): void {
    this.connectionMessage.set('');
    this.connectionError.set('');
    this.apiKeyChange.emit(value);
    this.providerTested.emit(false);
  }

  @HostListener('window:message', ['$event'])
  async onChatGptAuthMessage(event: MessageEvent): Promise<void> {
    if (event.origin !== 'http://127.0.0.1:3000' || event.data?.type !== 'reqwise-chatgpt-auth' ||
        !this.activeSignInState || event.data.state !== this.activeSignInState) return;
    if (event.data.error) {
      this.chatGptError.set(String(event.data.error));
      this.chatGptBusy.set(false);
      return;
    }
    try {
      const result = await this.ai.getChatGptTransaction(this.activeSignInState);
      if (!result.complete) throw new Error('Sign in is still processing. Please try again.');
      await this.ai.refreshChatGptStatus();
      this.providerTested.emit(false);
      this.chatGptError.set('');
    } catch (error) {
      this.chatGptError.set(error instanceof Error ? error.message : 'ChatGPT sign in failed.');
    } finally {
      this.activeSignInState = '';
      this.chatGptBusy.set(false);
    }
  }

  async beginChatGptConnection(): Promise<void> {
    this.chatGptError.set('');
    const popup = window.open('about:blank', 'reqwise-chatgpt-signin', 'popup,width=600,height=760');
    if (!popup) {
      this.chatGptError.set('Allow popups for ReqWise, then try connecting again.');
      return;
    }
    this.chatGptBusy.set(true);
    try {
      const start = await this.ai.beginChatGptSignIn();
      this.activeSignInState = start.state;
      if (start.callbackOrigin !== 'http://127.0.0.1:3000') throw new Error('Unexpected local sign in callback.');
      popup.location.href = start.authorizationUrl;
      popup.focus();
    } catch (error) {
      popup.close();
      this.chatGptBusy.set(false);
      this.chatGptError.set(error instanceof Error ? error.message : 'Could not start ChatGPT sign in.');
    }
  }

  async endChatGptConnection(): Promise<void> {
    this.chatGptBusy.set(true);
    try {
      await this.ai.disconnectChatGpt();
      this.providerTested.emit(false);
      this.chatGptError.set('');
    } catch (error) {
      this.chatGptError.set(error instanceof Error ? error.message : 'Could not disconnect ChatGPT.');
    } finally {
      this.chatGptBusy.set(false);
    }
  }

  async eraseLocalData(): Promise<void> {
    if (!this.isBrowser || !window.confirm('Delete all ReqWise data saved in this browser and disconnect the local ChatGPT session? Exported project files will not be deleted.')) return;
    this.chatGptBusy.set(true);
    try {
      await this.ai.disconnectChatGpt();
      this.clearLocalData.emit();
      this.chatGptError.set('');
    } catch (error) {
      this.chatGptError.set(error instanceof Error ? error.message : 'Could not disconnect ChatGPT. Local data was not cleared.');
    } finally {
      this.chatGptBusy.set(false);
    }
  }

  onThemeChange(value: 'light' | 'dark'): void {
    this.themeChange.emit(value);
  }

}
