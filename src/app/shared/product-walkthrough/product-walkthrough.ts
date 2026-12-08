import { isPlatformBrowser } from '@angular/common';
import { AfterViewInit, Component, ElementRef, HostListener, OnDestroy, OnInit, PLATFORM_ID, ViewChild, inject, output, signal } from '@angular/core';

@Component({
  selector: 'app-product-walkthrough',
  standalone: true,
  templateUrl: './product-walkthrough.html',
})
export class ProductWalkthroughComponent implements AfterViewInit, OnInit, OnDestroy {
  readonly finished = output<void>();
  readonly elapsedSeconds = signal(0);
  readonly activeStep = signal(0);
  @ViewChild('skipButton') private skipButton?: ElementRef<HTMLButtonElement>;

  readonly steps = [
    { label: 'Choose a mode', title: 'Start with the kind of work.', description: 'Pick Business Analyst, Developer, or Testing. ReqWise shapes the workspace around that role.' },
    { label: 'Describe the need', title: 'Bring the requirement into focus.', description: 'Write a new idea or describe a change to an existing system. Add only the context that matters.' },
    { label: 'Set the technology', title: 'Choose only what applies.', description: 'Select frontend, backend, data, and cloud independently. Skip areas outside your project.' },
    { label: 'Choose deliverables', title: 'Ask for the detail you need.', description: 'Select the blueprint sections for your mode, then generate them with your connected AI provider.' },
    { label: 'Review and export', title: 'Turn the result into working material.', description: 'Review the structured report, refine incomplete sections, and export it for your team.' }
  ];

  private readonly platformId = inject(PLATFORM_ID);
  private timer: ReturnType<typeof setInterval> | undefined;

  ngAfterViewInit(): void {
    this.skipButton?.nativeElement.focus();
  }

  ngOnInit(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    this.timer = setInterval(() => {
      const next = this.elapsedSeconds() + 1;
      this.elapsedSeconds.set(next);
      this.activeStep.set(Math.min(this.steps.length - 1, Math.floor(next / 6)));
      if (next >= 30) this.finish();
    }, 1000);
  }

  ngOnDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  finish(): void {
    if (this.timer) clearInterval(this.timer);
    this.finished.emit();
  }

  @HostListener('document:keydown', ['$event'])
  onDialogKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') this.finish();
  }
}
