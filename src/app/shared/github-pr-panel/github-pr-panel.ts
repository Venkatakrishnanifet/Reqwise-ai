import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  AiResponseModel,
  AiService,
  DraftPrResult,
  GitHubReadiness,
  IdeBridgeApplyResult,
  IdeBridgeFile,
  VerificationResult
} from '../../services/ai.service';

@Component({
  selector: 'app-github-pr-panel',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './github-pr-panel.html',
  styleUrl: './github-pr-panel.scss'
})
export class GithubPrPanelComponent implements OnInit {
  private ai = inject(AiService);

  readonly projectName = input<string>('');
  readonly blueprint = input<AiResponseModel | null>(null);
  readonly verification = input<VerificationResult | null>(null);

  // IDE Bridge state
  readonly ideFiles = signal<IdeBridgeFile[]>([]);
  readonly selectedIdePaths = signal<Set<string>>(new Set());
  readonly ideApplying = signal(false);
  readonly ideApplyResult = signal<IdeBridgeApplyResult | null>(null);

  // GitHub PR state
  readonly status = signal<GitHubReadiness | null>(null);
  readonly loadingStatus = signal(false);
  readonly prTitle = signal('');
  readonly commitMessage = signal('');
  readonly baseBranch = signal('main');
  readonly githubToken = signal('');
  readonly autoBranch = signal(true);
  readonly createPr = signal(true);

  readonly pushing = signal(false);
  readonly prResult = signal<DraftPrResult | null>(null);
  readonly error = signal<string | null>(null);

  readonly slug = computed(() => {
    const raw = (this.projectName() || this.blueprint()?.projectName || 'reqwise-feature').trim();
    return raw.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48) || 'reqwise-feature';
  });

  readonly selectedIdeCount = computed(() => {
    const selected = this.selectedIdePaths();
    return this.ideFiles().filter(f => selected.has(f.path)).length;
  });

  async ngOnInit(): Promise<void> {
    const name = this.projectName() || this.blueprint()?.projectName || this.slug();
    this.prTitle.set(`feat: ${name}`);
    this.commitMessage.set(`feat(${this.slug()}): implement ${name}`);
    await Promise.all([this.refreshIdePreview(), this.refreshStatus()]);
  }

  async refreshIdePreview(): Promise<void> {
    try {
      const preview = await this.ai.previewIdeBridge();
      this.ideFiles.set(preview.files);
      this.selectedIdePaths.set(
        new Set(preview.files.filter(f => f.status !== 'unchanged').map(f => f.path))
      );
    } catch {
      // Backend may still be booting
    }
  }

  async refreshStatus(): Promise<void> {
    this.loadingStatus.set(true);
    try {
      const res = await this.ai.getGitHubStatus(this.githubToken());
      this.status.set(res);
      if (res.baseBranch) this.baseBranch.set(res.baseBranch);
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'Could not inspect git status.');
    } finally {
      this.loadingStatus.set(false);
    }
  }

  toggleIdePath(path: string): void {
    this.selectedIdePaths.update(prev => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  }

  isIdeSelected(path: string): boolean {
    return this.selectedIdePaths().has(path);
  }

  async installIdeBridge(): Promise<void> {
    const paths = [...this.selectedIdePaths()];
    if (!paths.length) return;
    this.ideApplying.set(true);
    this.error.set(null);
    try {
      const res = await this.ai.applyIdeBridge(paths);
      this.ideApplyResult.set(res);
      await Promise.all([this.refreshIdePreview(), this.refreshStatus()]);
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'Failed to write IDE bridge files.');
    } finally {
      this.ideApplying.set(false);
    }
  }

  onPrTitleInput(event: Event): void {
    this.prTitle.set((event.target as HTMLInputElement).value);
  }

  onCommitMsgInput(event: Event): void {
    this.commitMessage.set((event.target as HTMLInputElement).value);
  }

  onBaseBranchInput(event: Event): void {
    this.baseBranch.set((event.target as HTMLInputElement).value);
  }

  onTokenInput(event: Event): void {
    this.githubToken.set((event.target as HTMLInputElement).value);
  }

  toggleAutoBranch(event: Event): void {
    this.autoBranch.set((event.target as HTMLInputElement).checked);
  }

  toggleCreatePr(event: Event): void {
    this.createPr.set((event.target as HTMLInputElement).checked);
  }

  async pushAndOpenPr(): Promise<void> {
    this.pushing.set(true);
    this.error.set(null);
    this.prResult.set(null);
    try {
      const res = await this.ai.createDraftPr({
        slug: this.slug(),
        projectName: this.projectName() || this.blueprint()?.projectName || this.slug(),
        title: this.prTitle().trim() || `feat: ${this.slug()}`,
        summary: this.blueprint()?.summary || '',
        commitMessage: this.commitMessage().trim() || `feat(${this.slug()}): implement story`,
        baseBranch: this.baseBranch().trim() || 'main',
        autoBranch: this.autoBranch(),
        createPr: this.createPr(),
        verification: this.verification(),
        githubToken: this.githubToken().trim()
      });
      this.prResult.set(res);
      await this.refreshStatus();
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'GitHub push/PR failed.');
    } finally {
      this.pushing.set(false);
    }
  }
}