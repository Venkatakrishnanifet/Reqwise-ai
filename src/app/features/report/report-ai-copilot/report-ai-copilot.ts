import { Component, input, output, signal, effect } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { FluentIconComponent } from '../../../shared/fluent-icon/fluent-icon';

@Component({
    selector: 'app-report-ai-copilot',
    standalone: true,
    imports: [
        FormsModule,
        FluentIconComponent
    ],
    templateUrl: './report-ai-copilot.html',
    styleUrl: './report-ai-copilot.scss'
})
export class ReportAiCopilotComponent {

    constructor() {

        effect(() => {

            if (this.open() && this.initialPrompt()) {

                this.prompt.set(this.initialPrompt());

            }

        });

    }

    open = input(false);
    loading = input(false);

    prompt = signal('');
    response = input('');

    close = output<void>();
    ask = output<string>();
    apply = output<string>();
    initialPrompt = input('');

    quickAction(value: string): void {
        this.prompt.set(value);
    }

    submit(): void {
        if (!this.prompt().trim()) return;
        this.ask.emit(this.prompt());
    }

}
