import { Component, input, output, signal } from '@angular/core';
import { JsonPipe } from '@angular/common';
import { FluentIconComponent } from '../../../shared/fluent-icon/fluent-icon';

@Component({
    selector: 'app-report-api-explorer',
    standalone: true,
    imports: [JsonPipe, FluentIconComponent],
    templateUrl: './report-api-explorer.html',
    styleUrl: './report-api-explorer.scss'
})
export class ReportApiExplorerComponent {

    apis = input<any[]>([]);
    expanded = input<string | null>(null);
    improve = output<void>();

    toggle = output<string>();
    readonly copyState = signal<'idle' | 'copied' | 'error'>('idle');

    async copyRequest(value: unknown): Promise<void> {
        try {
            if (!navigator.clipboard?.writeText) throw new Error('Clipboard access is unavailable.');
            await navigator.clipboard.writeText(JSON.stringify(value ?? {}, null, 2));
            this.copyState.set('copied');
        } catch {
            this.copyState.set('error');
        }
        window.setTimeout(() => this.copyState.set('idle'), 1800);
    }

    async downloadOpenApi(): Promise<void> {

        const paths: any = {};
        const usesBearerAuth = this.apis().some(api => /bearer|jwt/i.test(String(api.authentication || '')));

        for (const api of this.apis()) {

        paths[api.endpoint] = {
                    [String(api.method || 'GET').toLowerCase()]: {
                    summary: api.purpose,
                    ...(usesBearerAuth && /bearer|jwt/i.test(String(api.authentication || '')) ? { security: [{ bearerAuth: [] }] } : {}),
                    ...(!['GET', 'DELETE'].includes(api.method.toUpperCase()) && Object.keys(api.requestBody ?? {}).length
                        ? { requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', example: api.requestBody } } } } }
                        : {}),
                    responses: Object.fromEntries((api.statusCodes ?? [200]).map((code: number) => [String(code), {
                        description: code >= 400 ? 'Error response' : 'Successful response',
                        content: { 'application/json': { schema: { type: 'object', example: code >= 400 ? {} : api.responseBody } } }
                    }]))
                }
            };

        }

        const openApi = {
            openapi: '3.0.3',
            info: {
                title: 'ReqWise Generated API',
                version: '1.0.0'
            },
            components: usesBearerAuth ? {
                securitySchemes: {
                    bearerAuth: { type: 'http', scheme: 'bearer' }
                }
            } : {},
            paths
        };

        const blob = new Blob(
            [JSON.stringify(openApi, null, 2)],
            { type: 'application/json' }
        );

        const { saveAs } = await import('file-saver');
        saveAs(blob, 'openapi.json');

    }

}
