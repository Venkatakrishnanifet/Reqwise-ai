import { Component, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { FluentIconComponent } from '../fluent-icon/fluent-icon';

@Component({
  selector: 'app-settings-panel',
  standalone: true,
  imports: [
    FormsModule,
    FluentIconComponent
  ],
  templateUrl: './settings-panel.html',
  styleUrl: './settings-panel.scss'
})
export class SettingsPanelComponent {

  open = input(false);

  theme = input<'light' | 'dark'>('light');
  apiKey = input('');

  themeChange = output<'light' | 'dark'>();
  apiKeyChange = output<string>();
  close = output<void>();

  showApiKey = false;

}