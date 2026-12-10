import { Component, computed, inject, input, output, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  AiService,
  ClarificationAnswer,
  ClarificationResult,
  ProjectContext
} from '../../services/ai.service';
import { UserMode } from '../../core/models/user-mode.model';

@Component({
  selector: 'app-clarification-gate',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './clarification-gate.html',
  styleUrl: './clarification-gate.scss'
})
export class ClarificationGateComponent {
  private ai = inject(AiService);

  readonly mode = input<UserMode>('developer');
  readonly projectName = input<string>('');
  readonly requirement = input<string>('');
  readonly context = input<Partial<ProjectContext>>({});

  readonly clarificationsChange = output<ClarificationAnswer[]>();

  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly result = signal<ClarificationResult | null>(null);
  readonly answers = signal<Record<string, string>>({});
  readonly locked = signal(false);

  readonly canRun = computed(() => !this.loading() && this.requirement().trim().length >= 15);

  readonly answeredCount = computed(() => {
    const data = this.result();
    if (!data) return 0;
    const current = this.answers();
    return data.questions.filter(q => (current[q.id] ?? '').trim().length > 0).length;
  });

  async runInterview(): Promise<void> {
    if (!this.canRun()) return;
    this.loading.set(true);
    this.error.set(null);
    this.locked.set(false);

    try {
      const response = await this.ai.clarifyRequirement(
        this.mode(),
        this.projectName(),
        this.requirement(),
        this.context()
      );
      this.result.set(response);

      const initialAnswers: Record<string, string> = {};
      for (const q of response.questions) {
        initialAnswers[q.id] = (q.recommendedDefault || q.options[0] || '').trim();
      }
      this.answers.set(initialAnswers);
      this.emitAnswers();
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'Clarification interview failed.');
    } finally {
      this.loading.set(false);
    }
  }

  selectOption(questionId: string, option: string): void {
    this.answers.update(prev => ({ ...prev, [questionId]: option }));
    this.locked.set(false);
    this.emitAnswers();
  }

  onCustomInput(questionId: string, event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.answers.update(prev => ({ ...prev, [questionId]: value }));
    this.locked.set(false);
    this.emitAnswers();
  }

  applyRecommendedDefaults(): void {
    const data = this.result();
    if (!data) return;
    const next: Record<string, string> = {};
    for (const q of data.questions) {
      next[q.id] = (q.recommendedDefault || q.options[0] || '').trim();
    }
    this.answers.set(next);
    this.locked.set(true);
    this.emitAnswers();
  }

  toggleLock(): void {
    this.locked.update(v => !v);
    this.emitAnswers();
  }

  clearInterview(): void {
    this.result.set(null);
    this.answers.set({});
    this.locked.set(false);
    this.error.set(null);
    this.clarificationsChange.emit([]);
  }

  private emitAnswers(): void {
    const data = this.result();
    if (!data) {
      this.clarificationsChange.emit([]);
      return;
    }
    const current = this.answers();
    const payload: ClarificationAnswer[] = data.questions
      .map(q => ({
        id: q.id,
        question: q.question,
        answer: (current[q.id] ?? '').trim()
      }))
      .filter(item => item.answer.length > 0);

    this.clarificationsChange.emit(payload);
  }
}