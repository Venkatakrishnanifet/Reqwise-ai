import { Component, input, output } from '@angular/core';
import { FluentIconComponent } from '../fluent-icon/fluent-icon';

@Component({
  selector: 'app-fluent-command-bar',
  standalone: true,
  imports: [FluentIconComponent],
  templateUrl: './fluent-command-bar.html',
  styleUrl: './fluent-command-bar.scss'
})
export class FluentCommandBarComponent {

  // Inputs
  theme = input<'light' | 'dark'>('light');

  // Outputs (keep existing app wiring working)
  toggleTheme = output<void>();
  helpClick = output<void>();
  settingsClick = output<void>();
  searchFocus = output<void>();

  onHelp(): void {
    this.helpClick.emit();
  }

  onSettings(): void {
    this.settingsClick.emit();
  }

  onSearch(): void {
    this.searchFocus.emit();
  }

  onTheme(): void {
    this.toggleTheme.emit();
  }
}