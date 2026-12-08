import { Component, computed, input, output } from '@angular/core';
import { ProjectContextModel } from '../../core/models/project-context.model';

@Component({
  selector: 'app-blueprint-step',
  standalone: true,
  imports: [],
  templateUrl: './blueprint-step.html',
  styleUrl: './blueprint-step.scss'
})
export class BlueprintStep {

  context = input.required<ProjectContextModel>();

  previous = output<void>();
  next = output<void>();

  architecture = computed(() => ({
    frontend: this.context().frontend,
    backend: this.context().backend,
    database: this.context().database,
    cloud: this.context().cloud,
    authentication: this.context().authentication
  }));
}