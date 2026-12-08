import { Component, input, output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FluentIconComponent } from '../../../shared/fluent-icon/fluent-icon';

@Component({
  selector: 'app-requirement-insights',
  standalone: true,
  imports: [
    CommonModule,
    FluentIconComponent
  ],
  templateUrl: './requirement-insights.html',
  styleUrl: './requirement-insights.scss'
})
export class RequirementInsightsComponent {

  capabilities = input<string[]>([]);
  recommended = input<string[]>([]);
  loading = input(false);
  error = input('');
  retry = output<void>();

}
