import { Component, input, output } from '@angular/core';
import { FluentIconComponent } from '../../../shared/fluent-icon/fluent-icon';

export type ReportTab =
  | 'summary'
  | 'api'
  | 'database'
  | 'sprint';

@Component({
  selector: 'app-report-navigation-tabs',
  standalone: true,
  imports: [FluentIconComponent],
  templateUrl: './report-navigation-tabs.html',
  styleUrl: './report-navigation-tabs.scss'
})
export class ReportNavigationTabsComponent {

  tab = input<ReportTab>('summary');
  available = input<ReportTab[]>(['summary', 'api', 'database', 'sprint']);

  readonly options: Array<{ id: ReportTab; title: string; icon: string }> = [
    { id: 'summary', title: 'Summary', icon: 'file' },
    { id: 'api', title: 'API', icon: 'cloud' },
    { id: 'database', title: 'Database', icon: 'database' },
    { id: 'sprint', title: 'Sprint', icon: 'kanban' }
  ];

  visibleTabs() { return this.options.filter(option => this.available().includes(option.id)); }

  tabChange = output<ReportTab>();

  select(tab: ReportTab): void {
    this.tabChange.emit(tab);
  }

}
