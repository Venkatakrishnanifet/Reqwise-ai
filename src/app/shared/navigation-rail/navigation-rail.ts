import { Component, input, output } from '@angular/core';
import { FluentIconComponent } from '../fluent-icon/fluent-icon';

export type NavigationItem =
  | 'mode'
  | 'requirement'
  | 'technology'
  | 'generate'
  | 'report';

interface RailItem {
  id: NavigationItem;
  label: string;
  icon:
  | 'briefcase'
  | 'clipboard'
  | 'code'
  | 'sparkles'
  | 'file';
}

@Component({
  selector: 'app-navigation-rail',
  standalone: true,
  imports: [FluentIconComponent],
  templateUrl: './navigation-rail.html',
  styleUrl: './navigation-rail.scss'
})
export class NavigationRailComponent {

  active = input<NavigationItem>('mode');

  unlocked = input<NavigationItem[]>(['mode']);

  navigate = output<NavigationItem>();

  readonly items: RailItem[] = [
    {
      id: 'mode',
      label: 'Mode',
      icon: 'briefcase'
    },
    {
      id: 'requirement',
      label: 'Requirement',
      icon: 'clipboard'
    },
    {
      id: 'technology',
      label: 'Technology',
      icon: 'code'
    },
    {
      id: 'generate',
      label: 'Generate',
      icon: 'sparkles'
    },
    {
      id: 'report',
      label: 'Report',
      icon: 'file'
    }
  ];

  isUnlocked(item: NavigationItem): boolean {
    return this.unlocked().includes(item);
  }

  go(item: NavigationItem): void {

    if (!this.isUnlocked(item)) {
      return;
    }

    this.navigate.emit(item);

  }

}