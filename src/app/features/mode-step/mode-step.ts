import { Component, computed, input, output, signal } from '@angular/core';

import { UserMode } from '../../core/models/user-mode.model';
import { FluentIconComponent } from '../../shared/fluent-icon/fluent-icon';
import {
  RecentProjectsComponent
} from './recent-projects/recent-projects';

import {
  WorkspaceSelectorComponent,
  WorkspaceModeModel
} from './workspace-selector/workspace-selector';

import { BlueprintPreviewComponent, BlueprintItemModel } from './blueprint-preview/blueprint-preview';


@Component({
  selector: 'app-mode-step',
  standalone: true,
  imports: [
    FluentIconComponent,
    RecentProjectsComponent,
    WorkspaceSelectorComponent,
    BlueprintPreviewComponent,
  ],
  templateUrl: './mode-step.html',
  styleUrl: './mode-step.scss'
})
export class ModeStepComponent {

  mode = input<UserMode>('business');
  projectOpened = output<any>();

  modeChange = output<UserMode>();
  next = output<void>();
  openSettings = output<void>();
  recentOpen = output<any>();

  readonly modeError = signal('');
  readonly projectFileError = signal('');

  readonly blueprintPreview: BlueprintItemModel[] = [
    { id: '1', icon: 'file', title: 'Requirement', status: 'completed' },
    { id: '2', icon: 'sparkles', title: 'AI Analysis', status: 'completed' },
    { id: '3', icon: 'workflow', title: 'Architecture', status: 'processing' },
    { id: '4', icon: 'cloud', title: 'REST API', status: 'pending' },
    { id: '5', icon: 'database', title: 'Database', status: 'pending' },
    { id: '6', icon: 'beaker', title: 'Testing', status: 'pending' }
  ];

  readonly workspaceModes: WorkspaceModeModel[] = [
    {
      id: 'business',
      icon: 'briefcase',
      title: 'Business Analyst',
      description: 'Requirements, user stories and planning.',
      footer: 'Requirements',
      color: 'business'
    },
    {
      id: 'developer',
      icon: 'code',
      title: 'Developer',
      description: 'Backend APIs and implementation.',
      footer: 'Implementation',
      color: 'developer'
    },
    {
      id: 'tester',
      icon: 'beaker',
      title: 'Tester',
      description: 'Functional, API and regression testing.',
      footer: 'Quality',
      color: 'tester'
    }
  ];

  readonly workspaceDetails: Record<UserMode, {
    title: string;
    icon: WorkspaceModeModel['icon'];
    description: string;
    time: string;
    deliverables: string[];
  }> = {
      business: {
        title: 'Business Analyst Workspace',
        icon: 'briefcase',
    description: 'Create business analysis and planning drafts for your team to review.',
        time: 'Provider-dependent',
        deliverables: [
          'Executive Summary',
          'Business Analysis',
          'Sprint Roadmap',
          'Risk Assessment',
          'Stakeholder Insights',
          'Business Documentation'
        ]
      },
      developer: {
        title: 'Developer Workspace',
        icon: 'code',
        description: 'Create technical design and implementation outline drafts.',
        time: 'Provider-dependent',
        deliverables: [
          'Solution Architecture',
          'REST API Design',
          'Database Design',
          'Frontend Structure',
          'Backend Structure',
          'SQL Scripts'
        ]
      },
      tester: {
        title: 'Tester Workspace',
        icon: 'beaker',
        description: 'Create requirement-based test planning drafts for QA review.',
        time: 'Provider-dependent',
        deliverables: [
          'Functional Test Cases',
          'Negative Scenarios',
          'Boundary Tests',
          'API Testing',
          'UAT Scenarios',
          'Regression Checklist'
        ]
      }
    };

  readonly selectedWorkspace = computed(() =>
    this.workspaceDetails[this.mode()]
  );

  select(mode: UserMode): void {
    this.modeChange.emit(mode);
    this.modeError.set('');
  }

  continue(): void {
    this.modeError.set('');
    if (!this.mode()) {
      this.modeError.set('Select a workspace.');
      return;
    }
    this.next.emit();
  }

  openProject(event: Event): void {

    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];

    if (!file) {
      return;
    }

    this.projectFileError.set('');

    if (file.size > 20 * 1024 * 1024) {
      this.projectFileError.set('This project file is larger than 20 MB.');
      input.value = '';
      return;
    }

    const extension =
      file.name.split('.').pop()?.toLowerCase();

    if (extension !== 'reqwise' && extension !== 'json') {
      this.projectFileError.set('Choose a ReqWise project file with a .reqwise or .json extension.');
      input.value = '';
      return;
    }

    const reader = new FileReader();

    reader.onload = () => {

      try {

        if (typeof reader.result !== 'string') throw new Error('Project file could not be read as text.');
        const project = JSON.parse(reader.result);

        // Validate required structure
        const isValid =
          project &&
          project.version &&
          project.context && typeof project.context === 'object' && !Array.isArray(project.context) &&
          project.result && typeof project.result === 'object' && !Array.isArray(project.result) &&
          project.blueprint && typeof project.blueprint === 'object' && !Array.isArray(project.blueprint) &&
          Array.isArray(project.selectedModules);

        if (!isValid) {
          throw new Error('This file is missing required ReqWise project data.');
        }

        this.projectOpened.emit(project);

      } catch (error) {
        this.projectFileError.set(error instanceof SyntaxError
          ? 'This file is not valid JSON.'
          : error instanceof Error ? error.message : 'This project file could not be opened.');

      } finally {

        input.value = '';

      }

    };

    reader.onerror = () => {
      this.projectFileError.set('The selected project file could not be read.');

      input.value = '';

    };

    reader.readAsText(file);

  }

}
