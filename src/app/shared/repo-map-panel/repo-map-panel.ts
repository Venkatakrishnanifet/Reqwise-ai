import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AiService, RepoMapResult } from '../../services/ai.service';

@Component({
  selector: 'app-repo-map-panel',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './repo-map-panel.html',
  styleUrl: './repo-map-panel.scss'
})
export class RepoMapPanelComponent implements OnInit {
  private ai = inject(AiService);

  readonly repoMap = signal<RepoMapResult | null>(null);
  readonly indexing = signal(false);
  readonly enrichWithAi = signal(false);
  readonly showPreview = signal(false);
  readonly error = signal<string | null>(null);

  async ngOnInit(): Promise<void> {
    try {
      const current = await this.ai.getRepoMap();
      this.repoMap.set(current);
    } catch {
      // Backend may not be running yet; ignore initial load failure
    }
  }

  toggleEnrich(event: Event): void {
    this.enrichWithAi.set((event.target as HTMLInputElement).checked);
  }

  async runIndex(): Promise<void> {
    this.indexing.set(true);
    this.error.set(null);
    try {
      const indexed = await this.ai.indexRepoMap(this.enrichWithAi());
      this.repoMap.set(indexed);
      this.showPreview.set(true);
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'Could not index solution.');
    } finally {
      this.indexing.set(false);
    }
  }
}