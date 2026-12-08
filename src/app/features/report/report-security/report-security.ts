import { Component, input, output } from '@angular/core';
import { FluentIconComponent } from '../../../shared/fluent-icon/fluent-icon';

@Component({
  selector: 'app-report-security',
  standalone: true,
  imports: [FluentIconComponent],
  templateUrl: './report-security.html',
  styleUrl: './report-security.scss'
})
export class ReportSecurityComponent {
    recommendations = input<any[]>([]);
    improve = output<void>();
}
