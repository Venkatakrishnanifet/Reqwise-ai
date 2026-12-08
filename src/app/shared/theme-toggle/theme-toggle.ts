import { Component, input, output, signal } from '@angular/core';

export type ThemeMode = 'light' | 'dark' | 'system';

@Component({
  selector: 'app-theme-toggle',
  standalone: true,
  templateUrl: './theme-toggle.html',
  styleUrl: './theme-toggle.scss'
})
export class ThemeToggleComponent {

  current = input<ThemeMode>('light');

  themeChange = output<ThemeMode>();

  selected = signal<ThemeMode>('light');

  ngOnInit(): void {
    this.selected.set(this.current());
  }

  setTheme(theme: ThemeMode): void {
    this.selected.set(theme);
    this.themeChange.emit(theme);
  }

}