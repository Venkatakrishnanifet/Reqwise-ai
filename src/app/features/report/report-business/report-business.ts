import { Component, input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FluentIconComponent } from '../../../shared/fluent-icon/fluent-icon';
import { GenerationOptionModel } from '../../../core/models/generation-option-model';

@Component({
  selector: 'app-report-business',
  standalone: true,
  imports: [CommonModule, FluentIconComponent],
  templateUrl: './report-business.html',
  styleUrl: './report-business.scss'
})
export class ReportBusinessComponent {

  blueprint = input.required<any>();
  modules = input<GenerationOptionModel[]>([]);

  hasModule(id: string): boolean {
    return this.modules().some(module => module.id === id);
  }

}
