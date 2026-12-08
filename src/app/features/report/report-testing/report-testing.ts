import { Component, input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FluentIconComponent } from '../../../shared/fluent-icon/fluent-icon';
import { GenerationOptionModel } from '../../../core/models/generation-option-model';

@Component({
  selector: 'app-report-testing',
  standalone: true,
  imports: [CommonModule, FluentIconComponent],
  templateUrl: './report-testing.html',
  styleUrl: './report-testing.scss'
})
export class ReportTestingComponent {

  deliverables = input.required<any>();
  modules = input<GenerationOptionModel[]>([]);
  performanceTool = input('');

  hasModule(id: string): boolean {
    return this.modules().some(module => module.id === id);
  }

}
