import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  AiResponseModel,
  AiService,
  CodePatchApplyResult,
  CodePatchFile,
  CodePatchPlanResult,
  GitBranchState,
  ProjectContext
} from '../../services/ai.service';

@Component({
  selector: 'app-code-patcher-panel',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './code-patcher-panel.html',
  styleUrl: './code-patcher-panel.scss'
})
export class CodePatcherPanelComponent implements OnInit {
  private ai = inject(AiService);

  readonly projectName = input<string>('');
  readonly requirement = input<string>('');
  readonly blueprint = input<AiResponseModel | null>(null);
  readonly context = input<Partial<ProjectContext>>({});

  readonly git = signal<GitBranchState | null>(null);
  readonly workspaceDir = signal<string>('');
  readonly focusTask = signal<string>('');
  readonly autoBranch = signal<boolean>(true);
  readonly viewMode = signal<'diff' | 'full'>('diff');

  readonly plan = signal<CodePatchPlanResult | null>(null);
  readonly files = signal<CodePatchFile[]>([]);
  readonly selectedPaths = signal<Set<string>>(new Set());
  readonly activePath = signal<string>('');

  readonly planning = signal(false);
  readonly applying = signal(false);
  readonly error = signal<string | null>(null);
  readonly applyResult = signal<CodePatchApplyResult | null>(null);

  readonly sprintTasks = computed(() => {
    const tasks = this.blueprint()?.blueprint?.sprintTasks ?? [];
    return tasks.map(t => `${t.title}${t.description ? ` — ${t.description.slice(0, 90)}` : ''}`);
  });

  readonly activeFile = computed<CodePatchFile | null>(() => {
    const current = this.activePath();
    return this.files().find(f => f.path === current) ?? this.files()[0] ?? null;
  });

  readonly activeDiffLines = computed(() => {
    const file = this.activeFile();
    if (!file) return [];
    return file.diff.split('\n').map((text, index) => {
      let kind: 'add' | 'del' | 'meta' | 'ctx' = 'ctx';
      if (text.startsWith('+++') || text.startsWith('---') || text.startsWith('@@')) kind = 'meta';
      else if (text.startsWith('+')) kind = 'add';
      else if (text.startsWith('-')) kind = 'del';
      return { index, kind, text };
    });
  });

  readonly selectedCount = computed(() => {
    const selected = this.selectedPaths();
    return this.files().filter(f => selected.has(f.path)).length;
  });

  readonly slug = computed(() => {
    const raw = (this.projectName() || this.blueprint()?.projectName || 'reqwise-feature').trim();
    return raw.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48) || 'reqwise-feature';
  });

  async ngOnInit(): Promise<void> {
    try {
      const res = await this.ai.getGitBranchState();
      this.workspaceDir.set(res.workspaceDir);
      this.git.set(res.git);
    } catch {
      // Backend may be starting up
    }
  }

  onFocusTaskInput(event: Event): void {
    this.focusTask.set((event.target as HTMLInputElement).value);
  }

  pickSprintTask(event: Event): void {
    const val = (event.target as HTMLSelectElement).value;
    if (val) this.focusTask.set(val);
  }

  toggleAutoBranch(event: Event): void {
    this.autoBranch.set((event.target as HTMLInputElement).checked);
  }

  toggleFile(path: string): void {
    this.selectedPaths.update(prev => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  }

  isSelected(path: string): boolean {
    return this.selectedPaths().has(path);
  }

  selectFile(path: string): void {
    this.activePath.set(path);
  }

  async generatePlan(): Promise<void> {
    const bp = this.blueprint();
    if (!bp) return;

    this.planning.set(true);
    this.error.set(null);
    this.applyResult.set(null);

    try {
      const res = await this.ai.planCodePatches({
        projectName: this.projectName() || bp.projectName || 'ReqWise Feature',
        slug: this.slug(),
        requirement: this.requirement(),
        blueprint: bp,
        context: this.context(),
        focusTask: this.focusTask().trim()
      });

      this.plan.set(res);
      this.git.set(res.git);
      this.workspaceDir.set(res.workspaceDir);
      this.files.set(res.files);
      this.activePath.set(res.files[0]?.path ?? '');

      const defaultSelected = new Set(
        res.files.filter(f => f.action !== 'unchanged').map(f => f.path)
      );
      this.selectedPaths.set(defaultSelected);
      this.viewMode.set('diff');

      if (res.files.length === 0) {
        this.error.set('Agent did not return any valid code files. Narrow the Focus Task and try again.');
      }
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'Could not generate solution code plan.');
    } finally {
      this.planning.set(false);
    }
  }

  async applySelected(): Promise<void> {
    const currentPlan = this.plan();
    if (!currentPlan) return;

    const selected = this.selectedPaths();
    const toWrite = this.files()
      .filter(f => selected.has(f.path))
      .map(f => ({ path: f.path, content: f.content }));

    if (toWrite.length === 0) return;

    this.applying.set(true);
    this.error.set(null);

    try {
      const result = await this.ai.applyCodePatches({
        slug: currentPlan.slug,
        files: toWrite,
        autoBranch: this.autoBranch()
      });
      this.applyResult.set(result);

      if (result.branch) {
        this.git.update(prev => (prev ? { ...prev, branch: result.branch, isProtected: false } : prev));
      }

      const writtenPaths = new Set(result.written.map(w => w.path));
      this.files.update(list =>
        list.map(f => (writtenPaths.has(f.path) ? { ...f, action: 'unchanged' as const } : f))
      );
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'Failed to apply code to solution.');
    } finally {
      this.applying.set(false);
    }
  }
}