import { Component, computed, input } from '@angular/core';
import { FluentIconComponent } from '../../../shared/fluent-icon/fluent-icon';

interface RoadmapTask {
  sprint?: string;
  title: string;
  description?: string;
  hours?: number;
  dependencies?: string[];
  acceptanceCriteria?: string[];
}

@Component({
  selector: 'app-report-sprint-board',
  standalone: true,
  imports: [FluentIconComponent],
  templateUrl: './report-sprint-board.html',
  styleUrl: './report-sprint-board.scss'
})
export class ReportSprintBoardComponent {
  tasks = input<RoadmapTask[]>([]);

  readonly sprints = computed(() => {
    const groups = new Map<string, RoadmapTask[]>();
    for (const task of this.tasks()) {
      const sprint = task.sprint || 'Unassigned';
      groups.set(sprint, [...(groups.get(sprint) ?? []), task]);
    }
    return [...groups.entries()].map(([name, tasks]) => ({ name, tasks }));
  });

  readonly totalHours = computed(() => this.tasks().reduce((sum, task) => sum + (Number(task.hours) || 0), 0));
}
