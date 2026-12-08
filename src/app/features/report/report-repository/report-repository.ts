import { Component, computed, input, signal } from '@angular/core';
import { FluentIconComponent } from '../../../shared/fluent-icon/fluent-icon';
import { GenerationOptionModel } from '../../../core/models/generation-option-model';

interface DeliverableDocument {
  id: string;
  title: string;
  kind: string;
  content: string;
}

@Component({
  selector: 'app-report-repository',
  standalone: true,
  imports: [FluentIconComponent],
  templateUrl: './report-repository.html',
  styleUrl: './report-repository.scss'
})
export class ReportRepositoryComponent {
  deliverables = input.required<any>();
  frontend = input.required<string>();
  backend = input.required<string>();
  database = input.required<string>();
  modules = input<GenerationOptionModel[]>([]);
  selected = signal('frontend');

  readonly documents = computed<DeliverableDocument[]>(() => {
    const output = this.deliverables() ?? {};
    const enabled = new Set(this.modules().map(item => item.id));
    return [
      { id: 'frontend', title: `${this.frontend()} structure`, kind: 'Implementation outline', content: output.frontendStructure },
      { id: 'backend', title: `${this.backend()} structure`, kind: 'Implementation outline', content: output.backendStructure },
      { id: 'sql', title: `${this.database()} schema script`, kind: 'SQL script', content: output.databaseScript },
      { id: 'examples', title: 'API examples', kind: 'JSON examples', content: JSON.stringify(output.apiExamples ?? [], null, 2) }
    ].filter(document => enabled.has(document.id as any) && typeof document.content === 'string' && document.content.trim());
  });

  readonly activeDocument = computed(() =>
    this.documents().find(document => document.id === this.selected()) ?? this.documents()[0]
  );

  select(id: string): void {
    this.selected.set(id);
  }
}
