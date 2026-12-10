import { Component, computed, inject, input, output, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AiService, VerificationResult } from '../../services/ai.service';
import { AiResponseModel } from '../../core/models/ai-response.model';

@Component({
  selector: 'app-spec-verifier-panel',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './spec-verifier-panel.html',
  styleUrl: './spec-verifier-panel.scss'
})
export class SpecVerifierPanelComponent {
  private ai = inject(AiService);

  readonly projectName = input<string>('');
  readonly blueprint = input<AiResponseModel | null>(null);

  readonly includeGitDiff = signal(true);
  readonly runTypecheck = signal(true);
  readonly runTests = signal(false);
  readonly running = signal(false);
  readonly error = signal<string | null>(null);
  readonly result = signal<VerificationResult | null>(null);

  readonly verifiedChange = output<VerificationResult>();

  readonly slug = computed(() => {
    const raw = (this.projectName() || this.blueprint()?.projectName || 'reqwise-feature').trim();
    return raw.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48) || 'reqwise-feature';
  });

  readonly stats = computed(() => {
    const list = this.result()?.criteria ?? [];
    return {
      total: list.length,
      pass: list.filter(c => c.status === 'PASS').length,
      missingTest: list.filter(c => c.status === 'MISSING_TEST').length,
      partial: list.filter(c => c.status === 'PARTIAL').length,
      fail: list.filter(c => c.status === 'FAIL').length
    };
  });

  toggleOption(target: 'git' | 'typecheck' | 'tests', event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    if (target === 'git') this.includeGitDiff.set(checked);
    if (target === 'typecheck') this.runTypecheck.set(checked);
    if (target === 'tests') this.runTests.set(checked);
  }

  async runVerification(): Promise<void> {
    const bp = this.blueprint();
    const criteria = (bp?.blueprint?.acceptanceCriteria ?? []) as Array<{
      id?: string;
      criterion: string;
      source?: string;
    }>;

    this.running.set(true);
    this.error.set(null);

    try {
      const response = await this.ai.verifyImplementation({
        projectName: this.projectName() || bp?.projectName || 'ReqWise Feature',
        slug: this.slug(),
        acceptanceCriteria: criteria,
        includeGitDiff: this.includeGitDiff(),
        runTypecheck: this.runTypecheck(),
        runTests: this.runTests()
      });
      this.result.set(response);
      this.verifiedChange.emit(response);
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'Spec verification failed.');
    } finally {
      this.running.set(false);
    }
  }
}