import {
  Component,
  output,
  signal,
  OnInit,
  HostListener
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FluentIconComponent } from '../../../shared/fluent-icon/fluent-icon';

@Component({
  selector: 'app-recent-projects',
  standalone: true,
  imports: [
    CommonModule,
    FluentIconComponent
  ],
  templateUrl: './recent-projects.html',
  styleUrl: './recent-projects.scss'
})
export class RecentProjectsComponent implements OnInit {

  readonly projects = signal<any[]>([]);

  open = output<any>();

  ngOnInit(): void {
    this.loadProjects();
  }

  @HostListener('window:reqwise-local-data-cleared')
  onLocalDataCleared(): void { this.projects.set([]); }

 loadProjects(): void {

  if (typeof window === 'undefined') {
    return;
  }

  try {
    const items: unknown = JSON.parse(localStorage.getItem('reqwise-recent-projects') ?? '[]');
    this.projects.set(Array.isArray(items) ? items : []);
  } catch {
    this.projects.set([]);
  }

}

  continueProject(project: any): void {
    this.open.emit(project);
  }

 removeProject(project: any): void {

  const updated =
    this.projects().filter(
      x => x.savedAt !== project.savedAt
    );

  this.projects.set(updated);

  if (typeof window !== 'undefined') {

    try {
      localStorage.setItem('reqwise-recent-projects', JSON.stringify(updated));
    } catch {
      // Keep the in-memory list usable when browser storage is unavailable.
    }

  }

}

}
