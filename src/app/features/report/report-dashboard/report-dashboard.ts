import { Component, input } from '@angular/core';
import { FluentIconComponent } from '../../../shared/fluent-icon/fluent-icon';
import { UserMode } from '../../../core/models/user-mode.model';

@Component({
  selector: 'app-report-dashboard',
  standalone: true,
  imports: [FluentIconComponent],
  templateUrl: './report-dashboard.html',
  styleUrl: './report-dashboard.scss'
})
export class ReportDashboardComponent {

  mode = input<UserMode>('developer');
  apiCount = input(0);
  entityCount = input(0);
  taskCount = input(0);
  securityCount = input(0);
  stakeholderCount = input(0);
  riskCount = input(0);
  criteriaCount = input(0);
  functionalCount = input(0);
  apiTestCount = input(0);
  testDataCount = input(0);
  uatCount = input(0);

}
