import {
  Component,
  inject,
  OnInit,
  PLATFORM_ID,
  signal,
  HostListener,
} from '@angular/core';

import { isPlatformBrowser } from '@angular/common';
import { NavigationStep } from './core/models/navigation.model';
import { AiService, GenerationProgress, VerificationResult } from './services/ai.service';
import { AppConfigService } from './core/config/app-config.service';
import { NavigationRailComponent } from './shared/navigation-rail/navigation-rail';
import { AppStep } from './core/models/app-step';
import { UserMode } from './core/models/user-mode.model';
import { ProjectContextModel } from './core/models/project-context.model';
import { GenerationOptionModel } from './core/models/generation-option-model';
import { SettingsDrawerComponent } from './shared/settings-drawer/settings-drawer';
import { FluentCommandBarComponent } from './shared/fluent-command-bar/fluent-command-bar';
import { CommandPaletteComponent } from './shared/command-palette/command-palette';
import { HelpCenterComponent } from './shared/help-center/help-center';

import { ModeStepComponent } from './features/mode-step/mode-step';
import { RequirementStep } from './features/requirement-step/requirement-step';
import { TechnologyStep } from './features/technology-step/technology-step';
import { GenerateStep } from './features/generate-step/generate-step';
import { ReportComponent } from './features/report/report';

import { ToastComponent } from './shared/toast/toast';
import { ProviderModel } from './features/mode-step/provider-card/provider-card';
import { ProductWalkthroughComponent } from './shared/product-walkthrough/product-walkthrough';
import { ClarificationAnswer } from './services/ai.service';
import { WorkspaceArtifactsPanelComponent } from './shared/workspace-artifacts-panel/workspace-artifacts-panel';
import { SpecVerifierPanelComponent } from './shared/spec-verifier-panel/spec-verifier-panel';
import { RepoMapPanelComponent } from './shared/repo-map-panel/repo-map-panel';
import { CodePatcherPanelComponent } from './shared/code-patcher-panel/code-patcher-panel';
import { GithubPrPanelComponent } from './shared/github-pr-panel/github-pr-panel';
  

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [
    ModeStepComponent,
    //WorkspaceShellComponent,
    HelpCenterComponent,
    SettingsDrawerComponent,
    NavigationRailComponent,
    FluentCommandBarComponent,
    CommandPaletteComponent,
    RequirementStep,
    TechnologyStep,
    GenerateStep,
    ReportComponent,
    ToastComponent,
    ProductWalkthroughComponent,
    WorkspaceArtifactsPanelComponent,
    SpecVerifierPanelComponent,
    RepoMapPanelComponent,
    CodePatcherPanelComponent,
    GithubPrPanelComponent
  ],
  templateUrl: './app.html',
  styleUrl: './app.scss'
})
export class App implements OnInit {

  readonly ai = inject(AiService);
  readonly latestVerification = signal<VerificationResult | null>(null);
  private config = inject(AppConfigService);
  private platformId = inject(PLATFORM_ID);
  commandPaletteOpen = signal(false);
  settingsOpen = signal(false);
  helpOpen = signal(false);
  walkthroughOpen = signal(false);
  clarifications: ClarificationAnswer[] = [];

  isBrowser = isPlatformBrowser(this.platformId);

  steps = AppStep;

  currentStep = signal(AppStep.Mode);

  mode = signal<UserMode>('business');

  theme = signal<'light' | 'dark'>('dark');

  projectName = 'New Project';

  apiKey = '';

  selectedProvider = 'local';
  modelOverride = '';
  providerConnectionTested = false;
  readonly providers: ProviderModel[] = [
    { id: 'local', name: 'Local model (no API key)', connected: false },
    { id: 'openai', name: 'ChatGPT (your plan)', connected: false },
    { id: 'groq', name: 'Groq', connected: false },
    { id: 'cerebras', name: 'Cerebras', connected: false },
    { id: 'google', name: 'Google Gemini', connected: false }
  ];

  requirement = '';

  loading = signal(false);

  result = signal<any>(null);

  blueprint = signal<any>(null);

  selectedModules = signal<GenerationOptionModel[]>([]);
  reportModules = signal<GenerationOptionModel[]>([]);
  generationSelectionInitialized = false;
  draftAvailable = signal(false);
  draftSaveState = signal<'idle' | 'saving' | 'saved' | 'error'>('idle');
  draftSavedAtLabel = signal('');
  generationError = signal('');
  generationProgress = signal<GenerationProgress | null>(null);
  private generationAbortController: AbortController | null = null;
  private retryingIncomplete = false;
  private clearingLocalData = false;
  private draftSaveTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly draftStorageKey = 'reqwise-work-in-progress';

  toastMessage = signal('');

  toastType = signal<'success' | 'error' | 'warning' | 'info'>('info');

  loadingMessages = signal<string[]>([
    'Preparing AI generation...'
  ]);

  context: ProjectContextModel = {
    workType: 'new',
    existingSystemOverview: '',
    existingComponents: '',
    changeConstraints: '',
    language: '',
    frontend: '',
    backend: '',
    database: '',
    cloud: '',
    authentication: '',
    architecture: [],
    testingType: 'UI',
    automationFramework: 'Playwright',
    apiTestingTool: 'Postman',
    performanceTool: 'JMeter',
    reportingTool: 'Allure',
  };

  ngOnInit(): void {

    this.apiKey = this.config.getApiKey();

    this.selectedProvider = this.config.getProvider();
    this.modelOverride = this.config.getModel(this.selectedProvider as any);
    this.config.setApiKey(this.apiKey);

    if (this.isBrowser) {
      try {
        const storedTheme = localStorage.getItem('reqwise-theme');
        if (storedTheme === 'light' || storedTheme === 'dark') this.theme.set(storedTheme);
      } catch {
        // Keep the default theme if browser storage is unavailable.
      }

      document.body.classList.toggle(
        'dark-theme',
        this.theme() === 'dark'
      );

      const draft = this.readDraft();
      this.draftAvailable.set(draft !== null);
      if (draft) {
        this.draftSaveState.set('saved');
        this.draftSavedAtLabel.set(this.formatSavedAt(draft.savedAt));
      }

      try {
        if (localStorage.getItem('reqwise-walkthrough-seen') !== 'true') {
          this.walkthroughOpen.set(true);
        }
      } catch {
        // The walkthrough remains available from its button if storage is blocked.
      }

    }

  }

  openWalkthrough(): void {
    this.walkthroughOpen.set(true);
  }

  closeWalkthrough(): void {
    this.walkthroughOpen.set(false);
    if (!this.isBrowser) return;
    try { localStorage.setItem('reqwise-walkthrough-seen', 'true'); } catch { /* Closing the tour still works without storage. */ }
  }

  @HostListener('document:keydown', ['$event'])
  onShortcut(event: KeyboardEvent) {

    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {

      event.preventDefault();

      this.commandPaletteOpen.set(true);

    }

  }

  @HostListener('window:beforeunload')
  flushPendingDraft(): void {
    if (!this.draftSaveTimer) return;
    clearTimeout(this.draftSaveTimer);
    this.draftSaveTimer = null;
    this.saveDraft(false);
  }
  openSettings(): void {
    this.settingsOpen.set(true);
  }

  closeSettings(): void {
    this.settingsOpen.set(false);
  }

  openHelp(): void {
    this.helpOpen.set(true);
  }

  closeHelp(): void {
    this.helpOpen.set(false);
  }

  onHelpNavigate(step: NavigationStep): void {
    this.closeHelp();
    this.onNavigate(step);
  }

  openCommandSearch(): void {
    this.commandPaletteOpen.set(true);
  }

  changeTheme(theme: 'light' | 'dark'): void {
    this.toggleTheme(theme);
  }

  canAccessStep(
    step: 'mode' | 'requirement' | 'technology' | 'generate' | 'report'
  ): boolean {

    switch (step) {

      case 'mode':
        return true;

      case 'requirement':
        return this.mode() !== undefined;

      case 'technology':
        return this.mode() !== 'business' &&
          this.projectName.trim().length > 0 &&
          this.requirement.trim().length > 0;

      case 'generate':

        if (this.mode() === 'business') {

          return this.projectName.trim().length > 0 &&
            this.requirement.trim().length > 0;

        }

        return this.projectName.trim().length > 0 &&
          this.requirement.trim().length > 0;

      case 'report':
        return this.result() !== null;

    }

  }

  private hasProviderAccess(): boolean {
    return this.selectedProvider === 'local'
      ? this.providerConnectionTested
      : this.selectedProvider === 'openai'
        ? this.ai.chatGptConnection().connected && this.ai.chatGptConnection().sharing
        : this.apiKey.trim().length > 0;
  }

  workflowProgress(): { current: number; total: number; label: string; percent: number } {
    const steps = this.mode() === 'business'
      ? [
        { id: this.steps.Mode, label: 'Workspace' },
        { id: this.steps.Requirement, label: 'Requirement' },
        { id: this.steps.Roadmap, label: 'Generate' },
        { id: this.steps.Report, label: 'Report' }
      ]
      : [
        { id: this.steps.Mode, label: 'Workspace' },
        { id: this.steps.Requirement, label: 'Requirement' },
        { id: this.steps.Technology, label: 'Technology' },
        { id: this.steps.Roadmap, label: 'Generate' },
        { id: this.steps.Report, label: 'Report' }
      ];
    const index = Math.max(0, steps.findIndex(step => step.id === this.currentStep()));
    return {
      current: index + 1,
      total: steps.length,
      label: steps[index].label,
      percent: ((index + 1) / steps.length) * 100
    };
  }

  providerReadiness(): { state: 'missing' | 'configured' | 'verified'; label: string; description: string } {
    if (this.selectedProvider === 'local') {
      return this.providerConnectionTested
        ? { state: 'verified', label: 'Local model connection tested', description: 'ReqWise reached your local model runtime successfully.' }
        : { state: 'configured', label: 'Local model selected', description: 'No API key is needed. Set up a local model runtime, enter its model ID in Settings, then test the connection.' };
    }
    if (this.selectedProvider === 'openai') {
      const connection = this.ai.chatGptConnection();
      if (!connection.connected) return { state: 'missing', label: 'ChatGPT is not connected', description: 'Connect your ChatGPT account in Settings to generate with your plan.' };
      if (!connection.sharing) return { state: 'configured', label: 'ChatGPT usage is not allowed', description: 'Your account is connected. Allow ReqWise to use your ChatGPT plan in the OpenAI authorization screen.' };
      if (this.providerConnectionTested) return { state: 'verified', label: 'ChatGPT connection tested', description: 'ReqWise verified that ChatGPT can generate a response.' };
      return { state: 'configured', label: 'ChatGPT connected; not tested', description: 'Your account is connected. Test the connection in Settings before generating.' };
    }
    const provider = this.providers.find(item => item.id === this.selectedProvider)?.name ?? 'AI provider';
    if (!this.apiKey.trim()) return { state: 'missing', label: `${provider} key is missing`, description: 'Add a provider API key in Settings to generate AI deliverables.' };
    return this.providerConnectionTested
      ? { state: 'verified', label: `${provider} connection tested`, description: 'ReqWise verified that this provider can generate a response.' }
      : { state: 'configured', label: `${provider} key added; not tested`, description: 'Your key is held in memory for this browser session. Test the connection in Settings before generating.' };
  }

  toggleTheme(mode?: 'light' | 'dark' | 'system'): void {

    let next = this.theme();

    if (mode === 'light') {

      next = 'light';

    } else if (mode === 'dark') {

      next = 'dark';

    } else {

      next = this.theme() === 'light'
        ? 'dark'
        : 'light';

    }

    this.theme.set(next);

    if (this.isBrowser) {
      try { localStorage.setItem('reqwise-theme', next); } catch { /* Theme still changes for this session. */ }

      document.body.classList.toggle(
        'dark-theme',
        next === 'dark'
      );

    }

  }
  onModeSelected(mode: UserMode): void {

    this.mode.set(mode);

    this.currentStep.set(AppStep.Requirement);

  }

  next(): void {

    // Mode -> Requirement
    if (this.currentStep() === AppStep.Mode) {

      this.currentStep.set(AppStep.Requirement);
      this.queueDraftSave();
      return;

    }

    // Requirement -> Generate (Business)
    // Requirement -> Technology (Developer & Tester)
    if (this.currentStep() === AppStep.Requirement) {

      if (!this.projectName.trim()) {

        this.showToast('Enter a project name.', 'warning');
        return;

      }

      if (!this.requirement.trim()) {

        this.showToast('Enter your requirement.', 'warning');
        return;

      }

      if (this.mode() === 'business') {

        this.currentStep.set(AppStep.Roadmap);

      } else {

        this.currentStep.set(AppStep.Technology);

      }
      this.queueDraftSave();

      return;

    }

    // Technology -> Generate
    if (this.currentStep() === AppStep.Technology) {

      this.currentStep.set(AppStep.Roadmap);
      this.queueDraftSave();

    }

  }

  previous(): void {

    if (this.currentStep() === AppStep.Roadmap) {

      if (this.mode() === 'business') {

        this.currentStep.set(AppStep.Requirement);

      } else {

        this.currentStep.set(AppStep.Technology);

      }
      this.queueDraftSave();

      return;

    }

    if (this.currentStep() === AppStep.Technology) {

      this.currentStep.set(AppStep.Requirement);
      this.queueDraftSave();

      return;

    }

    if (this.currentStep() === AppStep.Requirement) {

      this.currentStep.set(AppStep.Mode);
      this.queueDraftSave();

    }

  }

  showToast(
    message: string,
    type: 'success' | 'error' | 'warning' | 'info'
  ): void {

    this.toastMessage.set(message);

    this.toastType.set(type);

    setTimeout(() => {

      this.toastMessage.set('');

    }, 4000);

  }

  async analyze(
    selected: GenerationOptionModel[]
  ): Promise<void> {

    this.selectedModules.set(selected);
    this.generationSelectionInitialized = true;
    this.queueDraftSave();

    if (!selected.length) {
      this.showToast('Select at least one deliverable to generate.', 'warning');
      return;
    }

    if (!this.requirement.trim()) {

      this.showToast(
        'Please enter a requirement.',
        'warning'
      );

      return;

    }


    this.loadingMessages.set([
      `Requesting ${selected.length} selected deliverable${selected.length === 1 ? '' : 's'} from ${this.selectedProvider}.`,
      'ReqWise checks the response for completeness and may send focused follow-up requests.'
    ]);

    this.loading.set(true);
    this.generationError.set('');
    this.generationProgress.set({ total: selected.length, completed: [], current: [], failed: [], phase: 'Starting generation' });
    const abortController = new AbortController();
    this.generationAbortController = abortController;

    this.config.setApiKey(this.apiKey);
    this.config.setProvider(this.selectedProvider as any);

    try {

      const response =
        await this.ai.generateBlueprint(
          this.mode(),
          this.projectName,
          this.requirement,
          {
            workType: this.context.workType,
            existingSystemOverview: this.context.existingSystemOverview,
            existingComponents: this.context.existingComponents,
            changeConstraints: this.context.changeConstraints,
            language: this.context.language,
            frontend: this.context.frontend,
            backend: this.context.backend,
            database: this.context.database,
            cloud: this.context.cloud,
            authentication: this.context.authentication,
            architecture: this.context.architecture,
            testingType: this.context.testingType,
            automationFramework: this.context.automationFramework,
            apiTestingTool: this.context.apiTestingTool,
            performanceTool: this.context.performanceTool,
            reportingTool: this.context.reportingTool,
            clarifications: this.clarifications
          },
          selected.map(item => item.id),
          { signal: abortController.signal, onProgress: progress => this.generationProgress.set(progress) }
        );

      const normalized = {
        ...response,
        summary: response.summary ?? '',
        improvedRequirement: response.improvedRequirement ?? '',
        blueprint: response.blueprint ?? {},
        developerDeliverables: response.developerDeliverables ?? {},
        testerDeliverables: response.testerDeliverables ?? {}
      };

      const merged = this.retryingIncomplete
        ? this.mergeGenerationResult(this.result(), normalized, selected.map(item => item.id))
        : normalized;
      this.result.set(merged);
      this.blueprint.set(merged.blueprint);
      this.reportModules.set(this.retryingIncomplete
        ? this.mergeModuleSelection(this.reportModules(), selected)
        : selected);
      this.retryingIncomplete = false;
      this.currentStep.set(AppStep.Report);
      this.queueDraftSave();

      this.showToast(
        merged.incompleteSections?.length
          ? `Generated available sections. ${merged.incompleteSections.length} deliverable${merged.incompleteSections.length === 1 ? '' : 's'} need retrying.`
          : 'Project blueprint generated successfully!',
        merged.incompleteSections?.length ? 'warning' : 'success'
      );

    } catch (err) {

      if (abortController.signal.aborted) {
        this.generationError.set('');
        if (!this.clearingLocalData) this.showToast('Generation cancelled. Your project details and completed report remain available.', 'info');
        return;
      }

      this.generationError.set(err instanceof Error ? err.message : 'Failed to build project blueprint.');

      this.showToast(
        this.generationError(),
        'error'
      );

    } finally {

      this.loading.set(false);
      this.generationAbortController = null;
      this.generationProgress.set(null);

    }

  }

  cancelGeneration(): void {
    this.generationAbortController?.abort();
  }

  retryIncompleteSections(): void {
    const missing = new Set<string>(this.result()?.incompleteSections ?? []);
    const retryModules = this.reportModules().filter(item => missing.has(item.id));
    if (!retryModules.length) {
      this.showToast('There are no retryable incomplete deliverables.', 'info');
      return;
    }
    this.selectedModules.set(retryModules);
    this.retryingIncomplete = true;
    this.generationSelectionInitialized = true;
    this.currentStep.set(AppStep.Roadmap);
    this.queueDraftSave();
  }

  private mergeModuleSelection(current: GenerationOptionModel[], added: GenerationOptionModel[]): GenerationOptionModel[] {
    const byId = new Map(current.map(item => [item.id, item]));
    for (const item of added) byId.set(item.id, { ...item, selected: true });
    return [...byId.values()];
  }

  private mergeGenerationResult(existing: any, incoming: any, requested: string[]): any {
    if (!existing) return incoming;
    const merged = structuredClone(existing);
    const paths: Record<string, string> = {
      summary: 'summary', analysis: 'blueprint.businessAnalysis', risk: 'blueprint.riskAssessment',
      stakeholders: 'blueprint.stakeholders', cost: 'blueprint.costTimeline', sprint: 'blueprint.sprintTasks',
      architecture: 'blueprint.architecture', api: 'blueprint.apiEndpoints', database: 'blueprint.databaseTables',
      security: 'blueprint.securityRecommendations', frontend: 'developerDeliverables.frontendStructure',
      backend: 'developerDeliverables.backendStructure', sql: 'developerDeliverables.databaseScript',
      examples: 'developerDeliverables.apiExamples', testCases: 'testerDeliverables.functionalTests',
      negative: 'testerDeliverables.negativeTests', boundary: 'testerDeliverables.boundaryTests',
      apiTesting: 'testerDeliverables.apiTests', performance: 'testerDeliverables.performanceTests',
      testData: 'testerDeliverables.testData', regression: 'testerDeliverables.regressionChecklist',
      uat: 'testerDeliverables.uatScenarios', defects: 'testerDeliverables.defectTemplate'
    };
    const hasContent = (value: any): boolean => typeof value === 'string' ? !!value.trim()
      : Array.isArray(value) ? value.length > 0
        : value && typeof value === 'object' ? Object.values(value).some(hasContent) : value != null;
    for (const id of requested) {
      const path = paths[id];
      if (!path) continue;
      const keys = path.split('.');
      let source = incoming;
      let target = merged;
      for (const key of keys.slice(0, -1)) { source = source?.[key]; target[key] ??= {}; target = target[key]; }
      const leaf = keys.at(-1)!;
      if (hasContent(source?.[leaf])) target[leaf] = source[leaf];
    }
    for (const key of ['summary', 'improvedRequirement', 'openQuestions']) {
      if (hasContent(incoming[key])) merged[key] = incoming[key];
    }
    merged.incompleteSections = incoming.incompleteSections ?? [];
    merged.generationWarnings = incoming.generationWarnings ?? [];
    return merged;
  }

  onModeChange(mode: UserMode): void {
    if (this.mode() !== mode) {
      this.selectedModules.set([]);
      this.generationSelectionInitialized = false;
    }
    this.mode.set(mode);
    this.queueDraftSave();
  }

  onGenerationSelectionChange(selected: GenerationOptionModel[]): void {
    this.selectedModules.set(selected);
    this.generationSelectionInitialized = true;
    this.queueDraftSave();
  }

  onProjectNameChange(value: string): void {
    this.projectName = value;
    this.queueDraftSave();
  }

  onRequirementChange(value: string): void {
    this.requirement = value;
    this.queueDraftSave();
  }

  onContextChange(value: ProjectContextModel): void {
    this.context = value;
    this.queueDraftSave();
  }

  onApiKeyChange(value: string): void {
    this.apiKey = value;
    this.config.setApiKey(value);
    this.providerConnectionTested = false;
  }

  onProviderTested(connected: boolean): void {
    this.providerConnectionTested = connected;
  }

  onProviderChange(value: string): void {
    this.selectedProvider = value;
    this.providerConnectionTested = false;
    this.config.setProvider(value as any);
    this.modelOverride = this.config.getModel(value as any);
  }

  onModelOverrideChange(value: string): void {
    this.modelOverride = value.slice(0, 200);
    this.config.setModel(this.modelOverride, this.selectedProvider as any);
  }
  onNavigate(step: NavigationStep): void {

    if (!this.getUnlockedSteps().includes(step)) {
      return;
    }

    switch (step) {

      case 'mode':
        this.currentStep.set(this.steps.Mode);
        break;

      case 'requirement':
        this.currentStep.set(this.steps.Requirement);
        break;

      case 'technology':
        this.currentStep.set(this.steps.Technology);
        break;

      case 'generate':
        this.currentStep.set(this.steps.Roadmap);
        break;

      case 'report':
        this.currentStep.set(this.steps.Report);
        break;

    }

    this.queueDraftSave();

  }

  runCommand(command: string): void {

    this.commandPaletteOpen.set(false);

    switch (command) {

      case 'settings':
        this.settingsOpen.set(true);
        return;

      case 'help':
        this.helpOpen.set(true);
        return;

      case 'theme':
        this.toggleTheme();
        return;

    }

    this.onNavigate(command as NavigationStep);

  }

  getUnlockedSteps(): NavigationStep[] {

    const unlocked: NavigationStep[] = ['mode'];

    if (this.canAccessStep('requirement')) {
      unlocked.push('requirement');
    }

    if (this.canAccessStep('technology')) {
      unlocked.push('technology');
    }

    if (this.canAccessStep('generate')) {
      unlocked.push('generate');
    }

    if (this.canAccessStep('report')) {
      unlocked.push('report');
    }

    return unlocked;

  }
  restoreProject(project: any): void {
    if (!project || typeof project !== 'object' || !this.isRecord(project.result) || !this.isRecord(project.blueprint)) {
      this.showToast('This project file is incomplete or invalid.', 'error');
      return;
    }

    this.context = this.normalizeContext(project.context);
    this.result.set(project.result);
    this.blueprint.set(project.blueprint);
    this.selectedModules.set(this.normalizeSelectedModules(project.selectedModules));
    this.reportModules.set(this.normalizeSelectedModules(project.reportModules ?? project.selectedModules));
    this.generationSelectionInitialized = Array.isArray(project.selectedModules);
    this.mode.set(project.mode === 'developer' || project.mode === 'tester' || project.mode === 'business'
      ? project.mode
      : 'business');
    this.projectName = typeof project.projectName === 'string' && project.projectName.trim()
      ? project.projectName.slice(0, 300)
      : typeof project.result.projectName === 'string' && project.result.projectName.trim()
        ? project.result.projectName.slice(0, 300)
        : 'New Project';
    this.requirement = typeof project.context?.requirement === 'string' ? project.context.requirement : '';
    this.currentStep.set(this.steps.Report);
    this.queueDraftSave();

  }

  saveDraft(showToast = true): void {
    if (!this.isBrowser) return;
    const draft = {
      version: 1,
      savedAt: new Date().toISOString(),
      currentStep: this.currentStep(),
      mode: this.mode(),
      projectName: this.projectName,
      requirement: this.requirement,
      context: this.context,
      selectedModules: this.selectedModules(),
      reportModules: this.reportModules(),
      result: this.result(),
      blueprint: this.blueprint()
    };
    try {
      localStorage.setItem(this.draftStorageKey, JSON.stringify(draft));
      this.draftAvailable.set(true);
      this.draftSaveState.set('saved');
      this.draftSavedAtLabel.set(this.formatSavedAt(draft.savedAt));
      if (showToast) this.showToast('Draft saved on this device. Provider credentials are not included.', 'success');
    } catch {
      this.draftSaveState.set('error');
      if (showToast) this.showToast('Could not save draft. Browser storage may be full or unavailable.', 'error');
    }
  }

  private queueDraftSave(): void {
    if (!this.isBrowser || !this.hasDraftWork()) return;
    this.draftSaveState.set('saving');
    if (this.draftSaveTimer) clearTimeout(this.draftSaveTimer);
    this.draftSaveTimer = setTimeout(() => {
      this.draftSaveTimer = null;
      this.saveDraft(false);
    }, 700);
  }

  private hasDraftWork(): boolean {
    const context = this.context;
    const hasText = (...values: unknown[]) => values.some(value => typeof value === 'string' && !!value.trim());
    return this.mode() !== 'business' || this.projectName.trim() !== 'New Project' ||
      !!this.requirement.trim() || !!this.result() || this.selectedModules().length > 0 ||
      context.workType !== 'new' || hasText(context.existingSystemOverview, context.existingComponents,
        context.changeConstraints, context.language, context.frontend, context.backend, context.database,
        context.cloud, context.authentication) ||
      (Array.isArray(context.architecture) && context.architecture.length > 0) || context.testingType !== 'UI' ||
      context.automationFramework !== 'Playwright' || context.apiTestingTool !== 'Postman' ||
      context.performanceTool !== 'JMeter' || context.reportingTool !== 'Allure';
  }

  private formatSavedAt(value: string): string {
    const date = new Date(value);
    if (!value || Number.isNaN(date.getTime())) return '';
    return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
  }

  private isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
  }

  private normalizeSelectedModules(value: unknown): GenerationOptionModel[] {
    const ids = new Set<GenerationOptionModel['id']>([
      'analysis', 'summary', 'risk', 'stakeholders', 'cost', 'sprint', 'architecture',
      'api', 'database', 'security', 'frontend', 'backend', 'sql', 'examples',
      'testCases', 'negative', 'boundary', 'apiTesting', 'performance', 'testData',
      'regression', 'uat', 'defects'
    ]);
    if (!Array.isArray(value)) return [];
    return value.filter((item): item is Record<string, unknown> =>
      this.isRecord(item) && typeof item['id'] === 'string' && ids.has(item['id'] as GenerationOptionModel['id']) && item['selected'] !== false
    ).slice(0, 30).map(item => ({
      id: item['id'] as GenerationOptionModel['id'],
      title: typeof item['title'] === 'string' ? item['title'].slice(0, 120) : String(item['id']),
      icon: typeof item['icon'] === 'string' ? item['icon'].slice(0, 50) : 'file',
      selected: item['selected'] !== false
    }));
  }

  private normalizeContext(value: unknown): ProjectContextModel {
    const source = this.isRecord(value) ? value : {};
    const text = (key: string, fallback: string, max = 1000) =>
      typeof source[key] === 'string' ? (source[key] as string).slice(0, max) : fallback;
    return {
      workType: source['workType'] === 'existing' ? 'existing' : 'new',
      existingSystemOverview: text('existingSystemOverview', '', 20_000),
      existingComponents: text('existingComponents', '', 12_000),
      changeConstraints: text('changeConstraints', '', 8_000),
      language: text('language', ''),
      frontend: text('frontend', ''),
      backend: text('backend', ''),
      database: text('database', ''),
      cloud: text('cloud', ''),
      authentication: text('authentication', ''),
      architecture: Array.isArray(source['architecture'])
        ? source['architecture'].filter((item): item is string => typeof item === 'string').slice(0, 30).map(item => item.slice(0, 100))
        : [],
      testingType: text('testingType', 'UI'),
      automationFramework: text('automationFramework', 'Playwright'),
      apiTestingTool: text('apiTestingTool', 'Postman'),
      performanceTool: text('performanceTool', 'JMeter'),
      reportingTool: text('reportingTool', 'Allure')
    };
  }

  resumeDraft(): void {
    const draft = this.readDraft();
    if (!draft) {
      this.draftAvailable.set(false);
      this.showToast('No valid local draft was found.', 'warning');
      return;
    }
    this.mode.set(draft.mode);
    this.projectName = draft.projectName;
    this.requirement = draft.requirement;
    this.context = this.normalizeContext(draft.context);
    this.selectedModules.set(this.normalizeSelectedModules(draft.selectedModules));
    this.reportModules.set(this.normalizeSelectedModules(draft.reportModules ?? draft.selectedModules));
    this.generationSelectionInitialized = true;
    this.result.set(draft.result ?? null);
    this.blueprint.set(draft.blueprint ?? null);
    const target = draft.currentStep === AppStep.Report && !draft.result
      ? AppStep.Roadmap
      : draft.currentStep;
    let resumeNotice = 'Draft resumed from this device.';
    if (target === AppStep.Report && draft.result) {
      this.currentStep.set(AppStep.Report);
    } else {
      this.currentStep.set(target);
    }
    this.showToast(resumeNotice, resumeNotice.startsWith('Draft restored') ? 'info' : 'success');
  }

  clearDraft(): void {
    if (!this.isBrowser) return;
    if (this.draftSaveTimer) clearTimeout(this.draftSaveTimer);
    this.draftSaveTimer = null;
    try {
      localStorage.removeItem(this.draftStorageKey);
      this.draftAvailable.set(false);
      this.draftSaveState.set('idle');
      this.draftSavedAtLabel.set('');
      this.showToast('Local draft deleted.', 'success');
    } catch {
      this.showToast('Could not remove the local draft.', 'error');
    }
  }

  clearAllLocalData(): void {
    if (!this.isBrowser) return;
    this.clearingLocalData = true;
    setTimeout(() => this.clearingLocalData = false, 0);
    this.cancelGeneration();
    if (this.draftSaveTimer) clearTimeout(this.draftSaveTimer);
    this.draftSaveTimer = null;
    let storageCleared = true;
    try {
      for (const key of Object.keys(localStorage)) {
        if (key.startsWith('reqwise-')) localStorage.removeItem(key);
      }
    } catch {
      storageCleared = false;
    }
    this.apiKey = '';
    this.config.setApiKey('');
    this.selectedProvider = 'local';
    this.modelOverride = '';
    this.config.clearApiPreferences();
    this.providerConnectionTested = false;
    this.projectName = 'New Project';
    this.requirement = '';
    this.context = this.normalizeContext({});
    this.mode.set('business');
    this.currentStep.set(AppStep.Mode);
    this.result.set(null);
    this.blueprint.set(null);
    this.selectedModules.set([]);
    this.reportModules.set([]);
    this.generationSelectionInitialized = false;
    this.retryingIncomplete = false;
    this.loading.set(false);
    this.generationProgress.set(null);
    this.draftAvailable.set(false);
    this.draftSaveState.set('idle');
    this.draftSavedAtLabel.set('');
    this.theme.set('dark');
    document.body.classList.add('dark-theme');
    window.dispatchEvent(new Event('reqwise-local-data-cleared'));
    this.closeSettings();
    this.showToast(storageCleared
      ? 'Local ReqWise data deleted from this browser.'
      : 'In-memory project data was cleared, but some browser storage could not be removed.', storageCleared ? 'success' : 'warning');
  }

  private readDraft(): {
    currentStep: AppStep;
    savedAt: string;
    mode: UserMode;
    projectName: string;
    requirement: string;
    context: ProjectContextModel;
    selectedModules: GenerationOptionModel[];
    reportModules?: GenerationOptionModel[];
    result: any;
    blueprint: any;
  } | null {
    if (!this.isBrowser) return null;
    try {
      const raw = localStorage.getItem(this.draftStorageKey);
      if (!raw) return null;
      const draft = JSON.parse(raw);
      if (draft?.version !== 1 || typeof draft.projectName !== 'string' ||
        typeof draft.requirement !== 'string' || ![0, 1, 2, 3, 4].includes(draft.currentStep) ||
        !['business', 'developer', 'tester'].includes(draft.mode) ||
        !draft.context || typeof draft.context !== 'object') return null;
      return {
        currentStep: draft.currentStep,
        savedAt: typeof draft.savedAt === 'string' ? draft.savedAt : '',
        mode: draft.mode,
        projectName: draft.projectName,
        requirement: draft.requirement,
        context: draft.context,
        selectedModules: Array.isArray(draft.selectedModules) ? draft.selectedModules : [],
        reportModules: Array.isArray(draft.reportModules) ? draft.reportModules : undefined,
        result: draft.result ?? null,
        blueprint: draft.blueprint ?? null
      };
    } catch {
      return null;
    }
  }

  onClarificationsChange(clarifications: ClarificationAnswer[]): void {
    this.clarifications = clarifications;
  }

}
