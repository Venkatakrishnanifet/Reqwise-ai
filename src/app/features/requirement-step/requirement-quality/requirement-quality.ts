import { Component, computed, input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FluentIconComponent } from '../../../shared/fluent-icon/fluent-icon';

@Component({
  selector: 'app-requirement-quality',
  standalone: true,
  imports: [
    CommonModule,
    FluentIconComponent
  ],
  templateUrl: './requirement-quality.html',
  styleUrl: './requirement-quality.scss'
})
export class RequirementQualityComponent {

  requirement = input('');

  readonly analysis = computed(() => {

    const text = this.requirement().toLowerCase();

    const checks = [
      {
        label: 'Actor or user',
        done: /customer|user|business|employee|admin|operator|staff|member|patient|student/.test(text)
      },
      {
        label: 'Action or workflow',
        done: /create|manage|track|generate|build|allow|submit|approve|search|update|delete|view|send|receive/.test(text)
      },
      {
        label: 'Domain data',
        done: /order|payment|inventory|report|dashboard|account|booking|product|record|request|profile|document/.test(text)
      },
      {
        label: 'Constraints or access',
        done: /login|authentication|jwt|oauth|role|permission|secure|must|only|limit|within|maximum|minimum/.test(text)
      },
      {
        label: 'Observable outcome',
        done: /should|must|when|then|so that|result|success|failure|within \d|at least|no more than/.test(text)
      }
    ];

    const matched = checks.filter(check => check.done).length;
    const score = Math.round((matched / checks.length) * 100);
    const message = `${matched} of ${checks.length} common requirement signals found. Review the text for completeness; this check is only a heuristic.`;

    return {
      score,
      checks,
      message
    };

  });

}
