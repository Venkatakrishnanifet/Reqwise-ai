import { Component, input, output } from '@angular/core';
import { FluentIconComponent } from '../../../shared/fluent-icon/fluent-icon';

export interface ArchitectureOptionModel {
    id: string;
    label: string;
}

@Component({
    selector: 'app-architecture-options',
    standalone: true,
    imports: [FluentIconComponent],
    templateUrl: './architecture-options.html',
    styleUrl: './architecture-options.scss'
})
export class ArchitectureOptionsComponent {

    title = input('Architecture preferences');
    description = input('Select optional preferences.');

    options = input.required<ArchitectureOptionModel[]>();

    selected = input.required<string[]>();

    selectedChange = output<string[]>();

    toggle(id: string): void {

        const current = this.selected();

        if (current.includes(id)) {
            this.selectedChange.emit(current.filter(x => x !== id));
            return;
        }

        const deploymentShape = new Set(['Modular Monolith', 'Microservices']);
        const compatible = deploymentShape.has(id)
            ? current.filter(option => !deploymentShape.has(option))
            : current;
        this.selectedChange.emit([...compatible, id]);

    }

    iconFor(id: string): string {

        switch (id) {

            case 'Clean Architecture':
            case 'Layered Architecture':
            case 'Modular Monolith':
            case 'Event-Driven':
                return 'workflow';

            case 'REST API':
                return 'cloud';

            case 'Authentication':
                return 'shield';

            case 'Microservices':
                return 'branch';      // valid Fluent icon

            case 'Docker':
                return 'box';         // valid Fluent icon

            case 'Kubernetes':
                return 'globe';       // valid Fluent icon

            default:
                return 'workflow';

        }

    }

    descriptionFor(id: string): string {

        switch (id) {

            case 'Clean Architecture':
                return 'Separate business rules from frameworks and infrastructure';

            case 'Layered Architecture':
                return 'Organize responsibilities into clear application layers';

            case 'Modular Monolith':
                return 'Deploy together while keeping domain modules separated';

            case 'Event-Driven':
                return 'Use events to coordinate asynchronous workflows';

            case 'REST API':
                return 'HTTP service endpoints';

            case 'Authentication':
                return 'Secure user access';

            case 'Microservices':
                return 'Independent services';

            case 'Docker':
                return 'Containerized deployment';

            case 'Kubernetes':
                return 'Cluster orchestration';

            default:
                return 'Architecture capability';

        }

    }

}
