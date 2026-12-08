import { Component, input, output } from '@angular/core';
import { FluentIconComponent } from '../../../shared/fluent-icon/fluent-icon';

@Component({
  selector: 'app-report-database',
  standalone: true,
  imports: [FluentIconComponent],
  templateUrl: './report-database.html',
  styleUrl: './report-database.scss'
})
export class ReportDatabaseComponent {

  tables = input<any[]>([]);
  improve = output<void>();

}