import { Component, input, output } from '@angular/core';
import { FluentIconComponent } from '../../../shared/fluent-icon/fluent-icon';
import { GenerationProgress } from '../../../services/ai.service';

@Component({
  selector: 'app-generation-console',
  standalone: true,
  imports: [FluentIconComponent],
  templateUrl: './generation-console.html',
  styleUrl: './generation-console.scss'
})
export class GenerationConsoleComponent {

  messages = input<string[]>([]);
  progress = input<GenerationProgress | null>(null);
  cancel = output<void>();

  progressPercent(): number {
    const progress = this.progress();
    if (!progress || progress.total < 1) return 0;
    return Math.min(100, Math.round(((progress.completed.length + progress.failed.length) / progress.total) * 100));
  }

}
