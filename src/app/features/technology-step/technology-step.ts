import { Component, computed, input, output } from '@angular/core';
import { ProjectContextModel } from '../../core/models/project-context.model';
import { TechnologyHeroComponent } from './technology-hero/technology-hero';
import { UserMode } from '../../core/models/user-mode.model';
import { FluentIconComponent } from '../../shared/fluent-icon/fluent-icon';
import {
  TechnologySelectorComponent,
  TechnologyOptionModel
} from './technology-selector/technology-selector';
import {
  ArchitectureOptionsComponent,
  ArchitectureOptionModel
} from './architecture-options/architecture-options';
import { TechnologySummaryComponent } from './technology-summary/technology-summary';
import {
  TechnologyCardSelectorComponent,
  TechnologyCardOptionModel
} from './technology-card-selector/technology-card-selector';
import {
  TechnologySegmentedSelectorComponent,
  SegmentedOptionModel
} from './technology-segmented-selector/technology-segmented-selector';
@Component({
  selector: 'app-technology-step',
  standalone: true, imports: [FluentIconComponent, TechnologyHeroComponent, TechnologySelectorComponent, TechnologyCardSelectorComponent, TechnologySegmentedSelectorComponent, ArchitectureOptionsComponent, TechnologySummaryComponent],
  templateUrl: './technology-step.html',
  styleUrl: './technology-step.scss'
})
export class TechnologyStep {
  readonly frontendOptions: TechnologyCardOptionModel[] = [
    { value: '', label: 'Not specified', icon: 'code' },
    {
      value: 'Angular',
      label: 'Angular',
      icon: 'code'
    },
    {
      value: 'React',
      label: 'React',
      icon: 'code'
    },
    {
      value: 'Vue',
      label: 'Vue',
      icon: 'code'
    }
  ];
  readonly backendOptions: TechnologyCardOptionModel[] = [
    { value: '', label: 'Not specified', icon: 'code' },
    {
      value: '.NET',
      label: '.NET',
      icon: 'code'
    },
    {
      value: 'Spring Boot',
      label: 'Spring Boot',
      icon: 'code'
    },
    {
      value: 'Node.js',
      label: 'Node.js',
      icon: 'code'
    },
    {
      value: 'Python',
      label: 'Python',
      icon: 'code'
    }
  ];
  readonly languageOptions: TechnologyCardOptionModel[] = [
    {
      value: 'C#',
      label: 'C#',
      icon: 'code'
    },
    {
      value: 'Java',
      label: 'Java',
      icon: 'code'
    },
    {
      value: 'Python',
      label: 'Python',
      icon: 'code'
    },
    {
      value: 'TypeScript',
      label: 'TypeScript',
      icon: 'code'
    }
  ];
  readonly databaseOptions: TechnologyOptionModel[] = [
    { value: '', label: 'Not specified' },
    { value: 'SQL Server', label: 'SQL Server' },
    { value: 'PostgreSQL', label: 'PostgreSQL' },
    { value: 'MySQL', label: 'MySQL' },
    { value: 'MongoDB', label: 'MongoDB' }
  ];
  readonly cloudOptions: TechnologyOptionModel[] = [
    { value: '', label: 'Not specified' },
    { value: 'Azure', label: 'Azure' },
    { value: 'AWS', label: 'AWS' },
    { value: 'On-Premise', label: 'On-Premise' }
  ];
  readonly authenticationOptions: SegmentedOptionModel[] = [
    { value: '', label: 'Not specified' },
    { value: 'JWT', label: 'JWT' },
    { value: 'Azure AD', label: 'Azure AD' },
    { value: 'OAuth 2.0', label: 'OAuth 2.0' },
    { value: 'Basic Auth', label: 'Basic Auth' }
  ];
  readonly architectureOptions: ArchitectureOptionModel[] = [
    { id: 'Clean Architecture', label: 'Clean Architecture' },
    { id: 'Layered Architecture', label: 'Layered Architecture' },
    { id: 'Modular Monolith', label: 'Modular Monolith' },
    { id: 'Microservices', label: 'Microservices' },
    { id: 'Event-Driven', label: 'Event-Driven' }
  ];
  readonly devOpsOptions: ArchitectureOptionModel[] = [
    { id: 'Docker', label: 'Docker' },
    { id: 'Kubernetes', label: 'Kubernetes' }
  ];
  readonly testingTypeOptions: TechnologyCardOptionModel[] = [
    {
      value: 'UI',
      label: 'UI Testing',
      icon: 'beaker'
    },
    {
      value: 'API',
      label: 'API Testing',
      icon: 'beaker'
    },
    {
      value: 'Performance',
      label: 'Performance',
      icon: 'beaker'
    },
    {
      value: 'Regression',
      label: 'Regression',
      icon: 'beaker'
    }
  ];

  readonly automationFrameworkOptions: TechnologyCardOptionModel[] = [
    {
      value: 'Playwright',
      label: 'Playwright',
      icon: 'beaker'
    },
    {
      value: 'Cypress',
      label: 'Cypress',
      icon: 'beaker'
    },
    {
      value: 'Selenium',
      label: 'Selenium',
      icon: 'beaker'
    },
    {
      value: 'Appium',
      label: 'Appium',
      icon: 'beaker'
    }
  ];

  readonly apiTestingOptions: TechnologyCardOptionModel[] = [
    {
      value: 'Postman',
      label: 'Postman',
      icon: 'beaker'
    },
    {
      value: 'Rest Assured',
      label: 'Rest Assured',
      icon: 'beaker'
    },
    {
      value: 'Newman',
      label: 'Newman',
      icon: 'beaker'
    },
    {
      value: 'Bruno',
      label: 'Bruno',
      icon: 'beaker'
    }
  ];

  readonly performanceOptions: TechnologyCardOptionModel[] = [
    {
      value: 'JMeter',
      label: 'JMeter',
      icon: 'beaker'
    },
    {
      value: 'k6',
      label: 'k6',
      icon: 'beaker'
    },
    {
      value: 'Gatling',
      label: 'Gatling',
      icon: 'beaker'
    },
    {
      value: 'Locust',
      label: 'Locust',
      icon: 'beaker'
    }
  ];

  readonly reportingOptions: TechnologyCardOptionModel[] = [
    {
      value: 'Allure',
      label: 'Allure',
      icon: 'beaker'
    },
    {
      value: 'Extent Reports',
      label: 'Extent',
      icon: 'beaker'
    },
    {
      value: 'ReportPortal',
      label: 'ReportPortal',
      icon: 'beaker'
    },
    {
      value: 'HTML Report',
      label: 'HTML',
      icon: 'beaker'
    }
  ];
  mode = input<UserMode>('business');
  context = input.required<ProjectContextModel>();
  contextChange = output<ProjectContextModel>();
  next = output<void>();
  previous = output<void>();
  architecture = computed(() => this.context().architecture ?? []);
  softwareArchitecture = computed(() => this.architecture().filter(item => !['Docker', 'Kubernetes'].includes(item)));
  devOps = computed(() => this.architecture().filter(item => ['Docker', 'Kubernetes'].includes(item)));
  backendDataSummary = computed(() => [this.selectionSummary(this.context().backend), this.selectionSummary(this.context().database), this.selectionSummary(this.context().authentication)].filter(Boolean).join(' · ') || 'Not selected');
  cloudDevOpsSummary = computed(() => [this.selectionSummary(this.context().cloud), ...this.devOps()].filter(Boolean).join(' · ') || 'Not selected');
  architectureSummary = computed(() => this.softwareArchitecture().join(' · ') || 'Not selected');
  testingToolsSummary = computed(() => [this.selectionSummary(this.context().automationFramework), this.selectionSummary(this.context().apiTestingTool), this.selectionSummary(this.context().performanceTool), this.selectionSummary(this.context().reportingTool)].filter(Boolean).join(' · ') || 'Not selected');
  targetStackSummary = computed(() => [this.selectionSummary(this.context().frontend), this.selectionSummary(this.context().backend), this.selectionSummary(this.context().database), this.selectionSummary(this.context().authentication)].filter(Boolean).join(' · ') || 'Not selected');

  selectionSummary(value: string): string {
    const selected = value.split(',').map(item => item.trim()).filter(Boolean);
    if (!selected.length) return '';
    return selected.length > 1 ? `${selected[0]} (+${selected.length - 1})` : selected[0];
  }

  updateArchitectureGroup(value: string[], group: 'software' | 'devops'): void {
    const groupOptions = group === 'software' ? this.architectureOptions : this.devOpsOptions;
    const groupIds = new Set(groupOptions.map(option => option.id));
    const otherGroup = this.architecture().filter(option => !groupIds.has(option));
    this.update('architecture', [...otherGroup, ...value]);
  }
  update(key: keyof ProjectContextModel, value: string | string[]): void {

    const updatedContext: ProjectContextModel = {
      ...this.context(),
      [key]: value
    };

    if (key === 'backend' && typeof value === 'string') {

      const languageMap: Record<string, string> = {
        '.NET': 'C#',
        'Spring Boot': 'Java',
        'Node.js': 'TypeScript',
        'Python': 'Python'
      };

      updatedContext.language = value
        ? [...new Set(value.split(',').map(backend => languageMap[backend.trim()]).filter(Boolean))].join(', ')
        : '';

    }

    if (key === 'architecture' && Array.isArray(value)) {
      updatedContext.architecture = value;
    }

    this.contextChange.emit(updatedContext);

  }
}
