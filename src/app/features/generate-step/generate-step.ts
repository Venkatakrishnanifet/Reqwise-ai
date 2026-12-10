import {
  Component,
  input,
  output,
  signal,
  effect,
  untracked
} from '@angular/core';

import { GenerationOptionModel } from '../../core/models/generation-option-model';
import { GenerateHeroComponent } from './generate-hero/generate-hero';
import { GenerationToolbarComponent } from './generation-toolbar/generation-toolbar';
import { DeliverableCardComponent } from './deliverable-card/deliverable-card';
import { UserMode } from '../../core/models/user-mode.model';
import { FluentIconComponent } from '../../shared/fluent-icon/fluent-icon';
import { GenerationConsoleComponent } from './generation-console/generation-console';
import { ClarificationAnswer, GenerationProgress, ProjectContext } from '../../services/ai.service';
import { ClarificationGateComponent } from '../../shared/clarification-gate/clarification-gate';


@Component({
  selector: 'app-generate-step',
  standalone: true,
  imports: [
    GenerateHeroComponent,
    GenerationToolbarComponent,
    DeliverableCardComponent,
    FluentIconComponent,
    GenerationConsoleComponent,
    ClarificationGateComponent
  ],
  templateUrl: './generate-step.html',
  styleUrl: './generate-step.scss'
})
export class GenerateStep {

  loading = input(false);
  mode = input<UserMode>('business');
  projectName = input('');
  requirement = input('');
  projectContext = input<Partial<ProjectContext>>({});
  loadingMessages = input<string[]>([]);
  progress = input<GenerationProgress | null>(null);
  error = input('');
  selectedModules = input<GenerationOptionModel[]>([]);
  selectionInitialized = input(false);

  previous = output();
  generate = output<GenerationOptionModel[]>();
  selectionChange = output<GenerationOptionModel[]>();
  clarificationsChange = output<ClarificationAnswer[]>();
  cancel = output<void>();

  private readonly businessOptions: GenerationOptionModel[] = [
    { id: 'analysis', title: 'Business Analysis', icon: 'file', selected: true },
    { id: 'summary', title: 'Executive Summary', icon: 'clipboard', selected: true },
    { id: 'sprint', title: 'Sprint Roadmap', icon: 'workflow', selected: true },
    { id: 'risk', title: 'Risk Assessment', icon: 'shield', selected: true },
    { id: 'stakeholders', title: 'Stakeholder Insights', icon: 'briefcase', selected: true },
    { id: 'cost', title: 'Cost & Timeline', icon: 'rocket', selected: true }
  ];

  private readonly developerOptions: GenerationOptionModel[] = [
    { id: 'architecture', title: 'Solution Architecture', icon: 'workflow', selected: true },
    { id: 'api', title: 'REST API Design', icon: 'cloud', selected: true },
    { id: 'database', title: 'Database Design', icon: 'database', selected: true },
    { id: 'security', title: 'Security Recommendations', icon: 'shield', selected: true },
    { id: 'frontend', title: 'Frontend Structure', icon: 'code', selected: true },
    { id: 'backend', title: 'Backend Structure', icon: 'code', selected: true },
    { id: 'sql', title: 'SQL Scripts', icon: 'file', selected: true },
    { id: 'examples', title: 'API Examples', icon: 'cloud', selected: true }
  ];

  private readonly testerOptions: GenerationOptionModel[] = [
    { id: 'testCases', title: 'Functional Test Cases', icon: 'beaker', selected: true },
    { id: 'negative', title: 'Negative Test Cases', icon: 'x', selected: true },
    { id: 'boundary', title: 'Boundary Tests', icon: 'beaker', selected: true },
    { id: 'apiTesting', title: 'API Test Cases', icon: 'cloud', selected: true },
    { id: 'performance', title: 'Performance Test Scenarios', icon: 'timer', selected: true },
    { id: 'testData', title: 'Test Data', icon: 'database', selected: true },
    { id: 'regression', title: 'Regression Checklist', icon: 'workflow', selected: true },
    { id: 'uat', title: 'UAT Scenarios', icon: 'clipboard', selected: true },
    { id: 'defects', title: 'Defect Template', icon: 'shield', selected: true }
  ];

  options = signal<GenerationOptionModel[]>([]);
  preset = signal<'essentials' | 'full' | 'custom'>('essentials');

  private readonly essentialIds: Record<UserMode, string[]> = {
    business: ['analysis', 'summary', 'risk'],
    developer: ['architecture', 'api', 'security'],
    tester: ['testCases', 'negative', 'boundary']
  };

  get essentialSummary(): string {
    const essential = new Set(this.essentialIds[this.mode()]);
    const titles = this.options().filter(item => essential.has(item.id)).map(item => item.title);
    return `${titles.length} focused deliverables: ${titles.join(', ')}`;
  }

  constructor() {
    effect(() => {
      this.mode();
      this.selectionInitialized();
      this.loadOptions();
    });
  }

  private loadOptions(): void {

    const defaults = this.mode() === 'business'
      ? this.businessOptions
      : this.mode() === 'developer'
        ? this.developerOptions
        : this.testerOptions;
    const selected = new Set(untracked(() => this.selectedModules()).map(item => item.id));
    const availableSelected = defaults.filter(item => selected.has(item.id)).map(item => item.id);
    const initialSelection = availableSelected.length
      ? new Set(availableSelected)
      : this.selectionInitialized()
        ? new Set<string>()
        : new Set(this.essentialIds[this.mode()]);
    this.setPresetForSelection(defaults, initialSelection);
    this.options.set(defaults.map(item => ({
      ...item,
      selected: initialSelection.has(item.id)
    })));

  }

  private setPresetForSelection(defaults: GenerationOptionModel[], selected: Set<string>): void {
    if (defaults.every(item => selected.has(item.id))) this.preset.set('full');
    else if (defaults.filter(item => this.essentialIds[this.mode()].includes(item.id)).every(item => selected.has(item.id)) &&
      selected.size === this.essentialIds[this.mode()].length) this.preset.set('essentials');
    else this.preset.set('custom');
  }

  applyPreset(preset: 'essentials' | 'full'): void {
    this.preset.set(preset);
    const selected = preset === 'full'
      ? new Set(this.options().map(item => item.id))
      : new Set(this.essentialIds[this.mode()]);
    this.options.update(items => items.map(item => ({ ...item, selected: selected.has(item.id) })));
    this.publishSelection();
  }

  customize(): void {
    this.preset.set('custom');
  }

  toggle(id: string): void {
    this.preset.set('custom');
    this.options.update(list =>
      list.map(item =>
        item.id === id
          ? { ...item, selected: !item.selected }
          : item
      )
    );
    this.publishSelection();
  }

  selectAll(): void {
    this.preset.set('full');
    this.options.update(list =>
      list.map(item => ({ ...item, selected: true }))
    );
    this.publishSelection();
  }

  clearAll(): void {
    this.preset.set('custom');
    this.options.update(list =>
      list.map(item => ({ ...item, selected: false }))
    );
    this.publishSelection();
  }

  private publishSelection(): void {
    this.selectionChange.emit(this.options().filter(item => item.selected));
  }

  onGenerate(): void {
    this.generate.emit(
      this.options().filter(item => item.selected)
    );
  }

  getDescription(id: string): string {

    const descriptions: Record<string, string> = {

      analysis: 'Business requirement analysis with refined objectives and scope.',
      summary: 'Executive-ready project summary for stakeholders.',
      sprint: 'Business implementation roadmap with phased milestones.',
      risk: 'Project risks, assumptions, and mitigation strategies.',
      stakeholders: 'Stakeholder responsibilities and ownership matrix.',
      cost: 'Estimated delivery timeline and implementation effort.',

      architecture: 'System architecture, components, and solution flow.',
      api: 'REST endpoints, request/response contracts, and integrations.',
      database: 'Database schema, tables, and relationships.',
      security: 'Authentication, authorization, and security recommendations.',
      frontend: 'Frontend folder structure and implementation guidance.',
      backend: 'Backend project structure and service organization.',
      sql: 'SQL scripts for tables and initial setup.',
      examples: 'Sample API requests and response payloads.',

      testCases: 'Functional testing scenarios and expected results.',
      negative: 'Negative validation and error handling tests.',
      boundary: 'Boundary value and edge-case validation.',
      apiTesting: 'API request, response and contract validation.',
      performance: 'Load, stress, spike, or endurance scenarios with workload and measurable acceptance criteria.',
      testData: 'Reusable test data for execution.',
      regression: 'Regression verification checklist.',
      uat: 'User acceptance testing scenarios.',
      defects: 'Standard defect reporting template.'

    };

    return descriptions[id] ?? '';

  }

  onClarificationsChange(clarifications: ClarificationAnswer[]): void {
    this.clarificationsChange.emit(clarifications);
  }

}
