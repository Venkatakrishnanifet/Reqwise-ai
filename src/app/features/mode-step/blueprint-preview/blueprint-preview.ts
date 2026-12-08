import { Component, input } from '@angular/core';
import { FluentIconComponent } from '../../../shared/fluent-icon/fluent-icon';

export interface BlueprintItemModel {

  id: string;

  icon: string;

  title: string;

  status: 'completed' | 'processing' | 'pending';

}

@Component({
  selector: 'app-blueprint-preview',
  standalone: true,
  imports: [FluentIconComponent],
  templateUrl: './blueprint-preview.html',
  styleUrl: './blueprint-preview.scss'
})
export class BlueprintPreviewComponent {

  items = input.required<BlueprintItemModel[]>();

}