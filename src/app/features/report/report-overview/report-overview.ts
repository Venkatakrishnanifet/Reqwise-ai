import { Component, input, output } from '@angular/core';
import { TitleCasePipe } from '@angular/common';
import { FluentIconComponent } from '../../../shared/fluent-icon/fluent-icon';
import { GenerationOptionModel } from '../../../core/models/generation-option-model';

@Component({
  selector: 'app-report-overview',
  standalone: true,
  imports: [FluentIconComponent, TitleCasePipe],
  templateUrl: './report-overview.html',
  styleUrl: './report-overview.scss'
})
export class ReportOverviewComponent {

  projectName = input.required<string>();
  summary = input('');
  requirement = input('');
  improvedRequirement = input('');
  openQuestions = input<string[]>([]);
  mode = input<'business' | 'developer' | 'tester'>('developer');
  modules = input<GenerationOptionModel[]>([]);
  context = input<any>({});

  hasModule(id: string): boolean { return this.modules().some(module => module.id === id); }

  hasMeaningfulRefinement(): boolean {
    const normalize = (value: string) => value.trim().replace(/\s+/g, ' ');
    const proposed = normalize(this.improvedRequirement());
    return !!proposed && proposed !== normalize(this.requirement());
  }

  goToArchitecture = output<void>();
  goToApi = output<void>();
  goToDatabase = output<void>();
  goToSecurity = output<void>();
  goToSprint = output<void>();
  goToTesting = output<void>();
  goToDeliverables = output<void>();

}
