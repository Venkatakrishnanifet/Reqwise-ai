import { Component, computed, inject, input, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  AiService,
  ArtifactApplyResult,
  ProjectContext,
  WorkspaceArtifactFile
} from '../../services/ai.service';
import { AiResponseModel } from '../../core/models/ai-response.model';


@Component({
  selector: 'app-workspace-artifacts-panel',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './workspace-artifacts-panel.html',
  styleUrl: './workspace-artifacts-panel.scss'
})
export class WorkspaceArtifactsPanelComponent {
  private ai = inject(AiService);

  readonly projectName = input<string>('');
  readonly requirement = input<string>('');
  readonly blueprint = input<AiResponseModel | null>(null);
  readonly context = input<Partial<ProjectContext>>({});

  readonly workspaceDir = signal<string>('');
  readonly specSlug = signal<string>('reqwise-feature');
  readonly files = signal<WorkspaceArtifactFile[]>([]);
  readonly selectedPaths = signal<Set<string>>(new Set());
  readonly activePath = signal<string>('');

  readonly loadingPreview = signal(false);
  readonly generatingTests = signal(false);
  readonly applying = signal(false);
  readonly testRunNotes = signal<string>('');
  readonly error = signal<string | null>(null);
  readonly applyResult = signal<ArtifactApplyResult | null>(null);

  readonly activeFile = computed(() => {
    const currentPath = this.activePath();
    return this.files().find(f => f.path === currentPath) ?? this.files()[0] ?? null;
  });

  readonly selectedCount = computed(() => {
    const selected = this.selectedPaths();
    return this.files().filter(f => selected.has(f.path)).length;
  });

  async loadPreview(): Promise<void> {
    const bp = this.blueprint();
    if (!bp) return;

    this.loadingPreview.set(true);
    this.error.set(null);
    this.applyResult.set(null);

    try {
      const preview = await this.ai.previewArtifacts(
        this.projectName() || bp.projectName || 'ReqWise Feature',
        this.requirement(),
        bp,
        this.context()
      );
      this.workspaceDir.set(preview.workspaceDir);
      this.specSlug.set(preview.slug);
      this.files.set(preview.files);

      const defaultSelected = new Set(
        preview.files.filter(f => f.status !== 'unchanged').map(f => f.path)
      );
      this.selectedPaths.set(defaultSelected.size ? defaultSelected : new Set(preview.files.map(f => f.path)));
      this.activePath.set(preview.files[0]?.path ?? '');
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'Failed to preview workspace files.');
    } finally {
      this.loadingPreview.set(false);
    }
  }

  async generateRunnableTests(): Promise<void> {
    const bp = this.blueprint();
    if (!bp) return;

    if (this.files().length === 0) {
      await this.loadPreview();
    }

    this.generatingTests.set(true);
    this.error.set(null);

    try {
      const result = await this.ai.generateTestArtifacts(
        this.projectName() || bp.projectName || 'ReqWise Feature',
        this.specSlug(),
        bp,
        this.context()
      );

      if (result.files.length === 0) {
        this.error.set('Agent did not return any runnable test files. Try again.');
        return;
      }

      const merged = [...this.files()];
      const nextSelected = new Set(this.selectedPaths());

      for (const file of result.files) {
        const existingIdx = merged.findIndex(f => f.path === file.path);
        if (existingIdx >= 0) {
          merged[existingIdx] = file;
        } else {
          merged.push(file);
        }
        nextSelected.add(file.path);
      }

      this.files.set(merged);
      this.selectedPaths.set(nextSelected);
      this.activePath.set(result.files[0].path);
      this.testRunNotes.set(
        result.notes
          ? `Detected ${result.framework}: ${result.notes}`
          : `Generated ${result.files.length} runnable ${result.framework} test file(s).`
      );
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'Failed to generate runnable tests.');
    } finally {
      this.generatingTests.set(false);
    }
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

  async writeSelectedToWorkspace(): Promise<void> {
    const selected = this.selectedPaths();
    const toWrite = this.files()
      .filter(f => selected.has(f.path))
      .map(f => ({ path: f.path, content: f.content }));

    if (toWrite.length === 0) return;

    this.applying.set(true);
    this.error.set(null);

    try {
      const result = await this.ai.applyArtifacts(toWrite);
      this.applyResult.set(result);

      const writtenPaths = new Set(result.written.map(w => w.path));
      this.files.update(list =>
        list.map(f => (writtenPaths.has(f.path) ? { ...f, status: 'unchanged' as const } : f))
      );
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'Failed to write files to workspace.');
    } finally {
      this.applying.set(false);
    }
  }
}