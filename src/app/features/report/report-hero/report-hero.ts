import { Component, input, output } from '@angular/core';
import { UserMode } from '../../../core/models/user-mode.model';
import { FluentIconComponent } from '../../../shared/fluent-icon/fluent-icon';

@Component({
  selector: 'app-report-hero',
  standalone: true,
  imports: [FluentIconComponent],
  templateUrl: './report-hero.html',
  styleUrl: './report-hero.scss'
})
export class ReportHeroComponent {

  mode = input<UserMode>('developer');

  projectName = input('');
  frontend = input('');
  backend = input('');
  database = input('');
  cloud = input('');
  save = output<void>();
  open = output<void>();

  export = output<void>();
  dashboard = output<void>();
  copilot = output<void>();
  pdf = output<void>();

}