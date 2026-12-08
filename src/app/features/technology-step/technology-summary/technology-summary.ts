import { Component, input } from '@angular/core';
import { UserMode } from '../../../core/models/user-mode.model';
import { FluentIconComponent } from '../../../shared/fluent-icon/fluent-icon';

@Component({
    selector: 'app-technology-summary',
    standalone: true,
    imports: [FluentIconComponent],
    templateUrl: './technology-summary.html',
    styleUrl: './technology-summary.scss'
})
export class TechnologySummaryComponent {

    mode = input<UserMode>('business');

    language = input('');
    frontend = input('');
    backend = input('');
    database = input('');
    cloud = input('');
    authentication = input('');
    testingType = input('');
    automationFramework = input('');
    apiTestingTool = input('');
    performanceTool = input('');
    reportingTool = input('');

    architecture = input<string[]>([]);

}