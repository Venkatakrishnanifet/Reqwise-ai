import { Component, input, output, signal, inject, OnDestroy } from '@angular/core';
import { UserMode } from '../../core/models/user-mode.model';
import { ProjectContextModel } from '../../core/models/project-context.model';
import { FluentIconComponent } from '../../shared/fluent-icon/fluent-icon';
import { RequirementQualityComponent } from './requirement-quality/requirement-quality';

import { RequirementHeroComponent } from './requirement-hero/requirement-hero';
import { ProjectDetailsCardComponent } from './project-details-card/project-details-card';
import { RequirementEditorCardComponent } from './requirement-editor-card/requirement-editor-card';
import { TemplateCardsComponent } from './template-cards/template-cards';
import { RequirementInsightsComponent } from './requirement-insights/requirement-insights';
import { AiService } from '../../services/ai.service';

@Component({
  selector: 'app-requirement-step',
  standalone: true,
  imports: [
    FluentIconComponent,
    RequirementHeroComponent,
    ProjectDetailsCardComponent,
    RequirementEditorCardComponent,
    TemplateCardsComponent,
    RequirementInsightsComponent,
    RequirementQualityComponent
  ],
  templateUrl: './requirement-step.html',
  styleUrl: './requirement-step.scss'
})
export class RequirementStep implements OnDestroy {

  private ai = inject(AiService);

  mode = input<UserMode>('business');

  projectName = input.required<string>();
  requirement = input.required<string>();
  context = input.required<ProjectContextModel>();

  projectNameChange = output<string>();
  requirementChange = output<string>();
  contextChange = output<ProjectContextModel>();

  previous = output<void>();
  next = output<void>();

  capabilities = signal<string[]>([]);
  recommended = signal<string[]>([]);
  analyzing = signal(false);
  analysisError = signal('');
  readonly projectError = signal('');
  readonly requirementError = signal('');
  readonly existingContextImportMessage = signal('');
  readonly existingContextImportError = signal('');
  readonly importingExistingContext = signal(false);

  continue(): void {

    this.projectError.set('');
    this.requirementError.set('');

    let hasError = false;

    if (!this.projectName().trim()) {
      this.projectError.set('Enter a project name.');
      hasError = true;
    }

    if (!this.requirement().trim()) {
      this.requirementError.set('Enter a requirement.');
      hasError = true;
    }

    if (this.context().workType === 'existing' && !this.context().existingSystemOverview.trim()) {
      this.requirementError.set('Describe the existing system architecture or implementation before continuing.');
      hasError = true;
    }

    if (hasError) {
      return;
    }

    this.next.emit();

  }

  setWorkType(workType: 'new' | 'existing'): void {
    this.contextChange.emit({ ...this.context(), workType });
  }

  updateExistingContext(field: 'existingSystemOverview' | 'existingComponents' | 'changeConstraints', event: Event): void {
    const value = (event.target as HTMLTextAreaElement).value;
    this.contextChange.emit({ ...this.context(), [field]: value });
  }

  async importExistingSystemFile(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    this.existingContextImportMessage.set('');
    this.existingContextImportError.set('');
    if (!file) return;

    const supportedExtension = /\.(md|txt|json|ya?ml)$/i.test(file.name);
    if (!supportedExtension) {
      this.existingContextImportError.set('Import a Markdown, text, JSON, or YAML file.');
      return;
    }
    if (file.size > 100_000) {
      this.existingContextImportError.set('This file is over 100 KB. Import a smaller architecture excerpt.');
      return;
    }

    this.importingExistingContext.set(true);
    try {
      const contents = (await file.text()).trim();
      if (!contents) throw new Error('The selected file is empty.');
      const current = this.context().existingSystemOverview.trim();
      const imported = current
        ? `${current}\n\n--- Imported reference: ${file.name} ---\n${contents}`
        : contents;
      if (imported.length > 20_000) {
        throw new Error('The combined system description exceeds 20,000 characters. Remove some text before importing this file.');
      }
      this.contextChange.emit({ ...this.context(), existingSystemOverview: imported });
      this.existingContextImportMessage.set(`Imported ${file.name}. Review it and remove secrets or unrelated content before sending it to the AI provider.`);
    } catch (error) {
      this.existingContextImportError.set(error instanceof Error ? error.message : 'Could not read this file.');
    } finally {
      this.importingExistingContext.set(false);
    }
  }

  useSample(type: 'ecommerce' | 'hr' | 'banking'): void {

    const samples = {

      ecommerce:
        'Build an eCommerce platform where customers can browse products, add items to cart, complete secure online payments, track orders, and administrators can manage inventory, pricing, and promotions.',

      hr:
        'Build an HR Portal where employees can apply for leave, managers can approve requests, HR can manage employee records, and administrators can generate attendance reports.',

      banking:
        'Build a banking application where customers can view accounts, transfer funds, pay bills, receive transaction notifications, and administrators can monitor suspicious activities.'

    };

    this.onRequirementChange(samples[type]);

  }

  private analyzeTimer?: ReturnType<typeof setTimeout>;
  private analysisRevision = 0;

  ngOnDestroy(): void {
    clearTimeout(this.analyzeTimer);
    this.analysisRevision++;
  }

  onRequirementChange(value: string): void {

    this.requirementChange.emit(value);
    const revision = ++this.analysisRevision;
    clearTimeout(this.analyzeTimer);

    if (value.trim().length < 20) {

      this.capabilities.set([]);
      this.recommended.set([]);
      this.analysisError.set('');
      this.analyzing.set(false);

      return;

    }

    this.analyzeTimer = setTimeout(async () => {

      this.analyzing.set(true);
      this.analysisError.set('');

      try {

        const result =
          await this.ai.analyzeRequirement(value);

        if (revision === this.analysisRevision) {
          this.capabilities.set(Array.isArray(result.capabilities) ? result.capabilities : []);
          this.recommended.set(Array.isArray(result.recommendedModules) ? result.recommendedModules : []);
        }

      } catch (error) {
        if (revision === this.analysisRevision) {
          this.analysisError.set(error instanceof Error ? error.message : 'Unable to analyze this requirement right now.');
        }
      }

      if (revision === this.analysisRevision) this.analyzing.set(false);

    }, 700);

  }

}
