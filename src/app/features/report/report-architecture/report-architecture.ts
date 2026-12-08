import { Component, input, output } from '@angular/core';
import { FluentIconComponent } from '../../../shared/fluent-icon/fluent-icon';

@Component({
  selector: 'app-report-architecture',
  standalone: true,
  imports: [FluentIconComponent],
  templateUrl: './report-architecture.html',
  styleUrl: './report-architecture.scss'
})
export class ReportArchitectureComponent {

  architecture = input('');
  frontend = input.required<string>();
  backend = input.required<string>();
  database = input.required<string>();
  cloud = input.required<string>();
  improve = output<void>();

}
