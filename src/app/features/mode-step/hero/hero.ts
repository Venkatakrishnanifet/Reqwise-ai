import { Component, input } from '@angular/core';
import { FluentIconComponent } from '../../../shared/fluent-icon/fluent-icon';

type CapabilityIcon =
  | 'file'
  | 'workflow'
  | 'cloud'
  | 'database'
  | 'beaker';

export interface HeroCapability {
  icon: CapabilityIcon;
  label: string;
}

@Component({
  selector: 'app-mode-hero',
  standalone: true,
  imports: [FluentIconComponent],
  templateUrl: './hero.html',
  styleUrl: './hero.scss'
})
export class HeroComponent {

  title = input.required<string>();

  description = input.required<string>();

  badge = input('Enterprise AI Workspace');

  capabilities = input<HeroCapability[]>([]);

}