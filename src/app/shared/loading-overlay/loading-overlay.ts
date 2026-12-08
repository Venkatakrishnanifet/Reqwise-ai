import {
  Component,
  effect,
  input,
  OnDestroy,
  signal
} from '@angular/core';

@Component({
  selector: 'app-loading-overlay',
  standalone: true,
  imports: [],
  templateUrl: './loading-overlay.html',
  styleUrl: './loading-overlay.scss'
})
export class LoadingOverlayComponent implements OnDestroy {

  loading = input(false);

  messages = input<string[]>(['Preparing AI generation...']);

  currentMessage = signal('');

  private timer?: number;
  private index = 0;

  constructor() {

    effect(() => {

      if (this.loading()) {

        const list = this.messages();

        this.index = 0;

        this.currentMessage.set(list[0] || 'Loading...');

        if (this.timer) {
          clearInterval(this.timer);
        }

        this.timer = window.setInterval(() => {

          const items = this.messages();

          if (!items.length) {
            return;
          }

          this.index = (this.index + 1) % items.length;

          this.currentMessage.set(items[this.index]);

        }, 2000);

      } else {

        if (this.timer) {
          clearInterval(this.timer);
          this.timer = undefined;
        }

      }

    });

  }

  ngOnDestroy(): void {

    if (this.timer) {
      clearInterval(this.timer);
    }

  }

}