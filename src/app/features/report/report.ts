import { Component, input, output, signal } from '@angular/core';
import { ReportHeroComponent } from './report-hero/report-hero';
import { ReportDashboardComponent } from './report-dashboard/report-dashboard';
import { ReportOverviewComponent } from './report-overview/report-overview';
import {
  ReportNavigationTabsComponent
} from './report-navigation-tabs/report-navigation-tabs';

import { GenerationOptionModel } from '../../core/models/generation-option-model';
import { ReportArchitectureComponent } from './report-architecture/report-architecture';
import { ReportApiExplorerComponent } from './report-api-explorer/report-api-explorer';
import { ReportDatabaseComponent } from './report-database/report-database';
import { ReportSecurityComponent } from './report-security/report-security';
import { ReportSprintBoardComponent } from './report-sprint-board/report-sprint-board';
import { ReportRepositoryComponent } from './report-repository/report-repository';
import { ReportTestingComponent } from './report-testing/report-testing';
import { ReportBusinessComponent } from './report-business/report-business';
import { ReportAiCopilotComponent } from './report-ai-copilot/report-ai-copilot';
import { UserMode } from '../../core/models/user-mode.model';
import { inject } from '@angular/core';
import { AiService } from '../../services/ai.service';
import { ReportTab } from './report-navigation-tabs/report-navigation-tabs';
@Component({
  selector: 'app-report',
  standalone: true,
  imports: [
    ReportHeroComponent,
    ReportDashboardComponent,
    ReportOverviewComponent,
    ReportNavigationTabsComponent,
    ReportArchitectureComponent,
    ReportApiExplorerComponent,
    ReportDatabaseComponent,
    ReportSecurityComponent,
    ReportSprintBoardComponent,
    ReportRepositoryComponent,
    ReportTestingComponent,
    ReportBusinessComponent,
    ReportAiCopilotComponent,
  ],
  templateUrl: './report.html',
  styleUrl: './report.scss'
})
export class ReportComponent {
  retryIncomplete = output<void>();

  private ai = inject(AiService);
  result = input.required<any>();
  projectName = input('');
  requirement = input('');
  blueprint = input<any>(null);
  context = input.required<any>();

  selectedModules = input<GenerationOptionModel[]>([]);
  expandedApi = signal<string | null>(null);

  copilotOpen = signal(false);
  copilotLoading = signal(false);
  copilotResponse = signal('');
  copilotPrompt = signal('');


  tab = signal<ReportTab>('summary');

  mode = input<UserMode>('developer');

  hasModule(id: string): boolean {
    const modules = this.selectedModules() ?? [];
    return modules.some(m => m.id === id);
  }

  incompleteLabels(): string[] {
    const labels: Record<string, string> = {
      analysis: 'Business analysis', summary: 'Summary', risk: 'Risk assessment', stakeholders: 'Stakeholders',
      cost: 'Cost and timeline', sprint: 'Sprint plan', architecture: 'Architecture', api: 'API design',
      database: 'Database design', security: 'Security', frontend: 'Frontend structure', backend: 'Backend structure',
      sql: 'Database script', examples: 'API examples', testCases: 'Functional tests', negative: 'Negative tests',
      boundary: 'Boundary tests', apiTesting: 'API tests', performance: 'Performance tests', testData: 'Test data',
      regression: 'Regression checklist', uat: 'UAT scenarios', defects: 'Defect template'
    };
    return (this.result()?.incompleteSections ?? []).map((id: string) => labels[id] ?? id);
  }

  private safeDownloadName(value: string): string {
    return value.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '-').replace(/\.+$/g, '').trim() || 'ReqWise Project';
  }

  availableTabs(): ReportTab[] {
    const tabs: ReportTab[] = ['summary'];
    if (this.mode() === 'developer' && this.hasModule('api')) tabs.push('api');
    if (this.mode() === 'developer' && this.hasModule('database')) tabs.push('database');
    if ((this.mode() === 'business' || this.mode() === 'developer') && this.hasModule('sprint')) tabs.push('sprint');
    return tabs;
  }

  changeReportTab(tab: ReportTab): void {
    this.tab.set(tab);
    const target = tab === 'summary' ? 'overview' : tab;
    setTimeout(() => document.getElementById(target)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 0);
  }

  scrollToSection(
    section:
      | 'overview'
      | 'analysis'
      | 'architecture'
      | 'api'
      | 'database'
      | 'security'
      | 'sprint'
      | 'testing'
      | 'deliverables'
  ): void {

    switch (section) {

      case 'analysis':
      case 'architecture':
      case 'security':
        this.tab.set('summary');
        break;

      case 'api':
        this.tab.set('api');
        break;

      case 'database':
        this.tab.set('database');
        break;

      case 'sprint':
        this.tab.set('sprint');
        break;

      case 'testing':
        this.tab.set('summary');
        break;

    }

    setTimeout(() => {

      document.getElementById(section)?.scrollIntoView({
        behavior: 'smooth',
        block: 'start'
      });

    }, 50);

  }
  async askCopilot(prompt: string): Promise<void> {

    this.copilotLoading.set(true);

    try {

      const reply = await this.ai.askCopilot(
        prompt,
        this.result(),
        { ...this.context(), requirement: this.requirement() }
      );
      this.copilotResponse.set(reply);

    } catch (err) {
      this.copilotResponse.set(err instanceof Error ? err.message : 'Unable to get a copilot response.');

    } finally {

      this.copilotLoading.set(false);

    }

  }

  openCopilot(prompt: string): void {

    this.copilotPrompt.set(prompt);
    this.copilotResponse.set('');

    this.copilotOpen.set(true);

  }

  getFrontendIcon(): string {

    const value = this.context().frontend.toLowerCase();

    if (value.includes('angular')) return '🅰️';
    if (value.includes('react')) return '⚛️';
    if (value.includes('vue')) return '💚';

    return '💻';

  }

  getBackendIcon(): string {

    const value = this.context().backend.toLowerCase();

    if (value.includes('.net')) return '🔷';
    if (value.includes('node')) return '🟢';
    if (value.includes('spring')) return '🌱';
    if (value.includes('java')) return '☕';

    return '⚙️';

  }

  getDatabaseIcon(): string {

    const value = this.context().database.toLowerCase();

    if (value.includes('sql server')) return '🗄️';
    if (value.includes('postgres')) return '🐘';
    if (value.includes('mysql')) return '🐬';
    if (value.includes('mongo')) return '🍃';

    return '💾';

  }

  getCloudIcon(): string {

    const value = this.context().cloud.toLowerCase();

    if (value.includes('azure')) return '☁️';
    if (value.includes('aws')) return '🟧';
    if (value.includes('gcp')) return '🌤️';

    return '☁️';

  }

  copy(text: string): void {
    navigator.clipboard.writeText(text);
  }
  toggleApi(endpoint: string): void {

    this.expandedApi.set(
      this.expandedApi() === endpoint
        ? null
        : endpoint
    );

  }

  async downloadStarterKit(): Promise<void> {

    const [{ default: JSZip }, { saveAs }] = await Promise.all([
      import('jszip'),
      import('file-saver')
    ]);

    const zip = new JSZip();
    const blueprint = this.blueprint() ?? {};
    const developer = this.result().developerDeliverables ?? {};
    const tester = this.result().testerDeliverables ?? {};
    const projectTitle = this.result().projectName || this.projectName() || 'ReqWise Project';
    const safeName = this.safeDownloadName(projectTitle);
    const requirementText = this.requirement().trim();
    const proposedRequirement = String(this.result().improvedRequirement ?? '').trim();
    const hasProposedRefinement = proposedRequirement.replace(/\s+/g, ' ') !== requirementText.replace(/\s+/g, ' ');

    zip.file(
      'README.md',
      `# ${projectTitle}

Generated by ReqWise as a ${this.mode()} blueprint. These files contain generated planning material and require review before implementation or execution.

${requirementText ? `## Original requirement\n\n${requirementText}\n\n` : ''}${this.result().summary ? `## Summary\n\n${this.result().summary}\n\n` : ''}${hasProposedRefinement ? `## AI-proposed requirement refinement\n\nReview this proposal against the original requirement. Any unstated scope, policy, vendor, or infrastructure choice must be confirmed before adoption.\n\n${proposedRequirement}\n\n` : ''}

## Technology and architecture context

- Frontend: ${this.context().frontend || 'Not specified'}
- Backend: ${this.context().backend || 'Not specified'}
- Database: ${this.context().database || 'Not specified'}
- Cloud: ${this.context().cloud || 'Not specified'}
- Authentication: ${this.context().authentication || 'Not specified'}
- Architecture patterns: ${(Array.isArray(this.context().architecture) ? this.context().architecture.join(', ') : this.context().architecture) || 'Not specified'}

Generated files are planning examples, not verified or executable implementation. Review assumptions, dates, sample data, security decisions, and compatibility with your selected stack before use. SQL output does not include a production migration or deployment plan.

`
    );

    if (this.mode() === 'business') {
      const businessParts = [
        blueprint.businessAnalysis ? `## Business analysis\n\n${blueprint.businessAnalysis}` : '',
        blueprint.acceptanceCriteria?.length ? `## Acceptance criteria\n\n${blueprint.acceptanceCriteria.map((item: any) => `- **${item.id || 'AC'}:** ${item.criterion}${item.source ? ` _(Source: ${item.source})_` : ''}`).join('\n')}` : '',
        blueprint.stakeholders?.length ? `## Stakeholders\n\n${blueprint.stakeholders.map((item: any) => `### ${item.name || item.role}\n\nRole: ${item.role || 'Not specified'}\n\n${item.responsibility || ''}`).join('\n\n')}` : '',
        blueprint.riskAssessment?.length ? `## Risk register\n\n${blueprint.riskAssessment.map((item: any) => `### ${item.risk}\n\nImpact: ${item.impact}\n\nMitigation: ${item.mitigation}`).join('\n\n')}` : '',
        blueprint.costTimeline ? `## Estimate and assumptions\n\n- Duration: ${blueprint.costTimeline.estimatedWeeks ?? 'Not estimated'} weeks\n- Suggested team: ${blueprint.costTimeline.teamSize ?? 'Not estimated'}\n- Complexity: ${blueprint.costTimeline.complexity || 'Not assessed'}\n- Confidence: ${blueprint.costTimeline.confidence || 'Not assessed'}\n- Basis: ${blueprint.costTimeline.estimateBasis || 'Not supplied'}\n\n### Phased plan\n\n${(blueprint.costTimeline.phaseBreakdown ?? []).map((phase: any) => `#### ${phase.phase} (${phase.weeks ?? 'duration not estimated'} weeks)\n\n${(phase.activities ?? []).map((activity: string) => `- ${activity}`).join('\n')}\n\nAssumptions: ${(phase.assumptions ?? []).join('; ') || 'None stated'}`).join('\n\n')}\n\n### Estimate assumptions\n\n${(blueprint.costTimeline.assumptions ?? []).map((item: string) => `- ${item}`).join('\n')}` : '',
        blueprint.sprintTasks?.length ? `## Planned delivery tasks\n\n${blueprint.sprintTasks.map((item: any) => `- **${item.sprint || 'Unscheduled'} — ${item.title}** (${item.hours || 'Unestimated'} hours)\n  ${item.description || ''}`).join('\n')}` : ''
      ].filter(Boolean);
      if (businessParts.length) zip.file('Business-Requirements.md', `# Business Requirements\n\n${businessParts.join('\n\n')}`);
    }

    if (this.mode() === 'tester') {
      zip.file('Test-Plan.json', JSON.stringify({
        functionalTests: tester.functionalTests ?? [],
        negativeTests: tester.negativeTests ?? [],
        boundaryTests: tester.boundaryTests ?? [],
        apiTests: tester.apiTests ?? [],
        performanceTests: tester.performanceTests ?? [],
        testData: tester.testData ?? [],
        regressionChecklist: tester.regressionChecklist ?? [],
        uatScenarios: tester.uatScenarios ?? [],
        defectTemplate: tester.defectTemplate ?? {}
      }, null, 2));
    }

    if (
      this.hasModule('architecture') &&
      blueprint.architecture
    ) {

      zip.file(
        'Architecture-Overview.md',
        blueprint.architecture
      );

    }

    if (
      this.hasModule('frontend') &&
      developer.frontendStructure
    ) {

      zip
        .folder(this.safeDownloadName(this.context().frontend))
        ?.file(
          'folder-structure.md',
          developer.frontendStructure
        );

    }

    if (
      this.hasModule('backend') &&
      developer.backendStructure
    ) {

      zip
        .folder(this.safeDownloadName(this.context().backend))
        ?.file(
          'project-structure.md',
          developer.backendStructure
        );

    }

    if (
      this.hasModule('sql') &&
      developer.databaseScript
    ) {

      zip
        .folder(this.safeDownloadName(this.context().database))
        ?.file(
          'database-script.sql',
          developer.databaseScript
        );

    }

    if (
      this.hasModule('examples') &&
      developer.apiExamples?.length
    ) {

      zip
        .folder('API')
        ?.file(
          'sample-endpoints.json',
          JSON.stringify(
            developer.apiExamples,
            null,
            2
          )
        );

    }

    const securityRecommendations = blueprint.securityRecommendations ?? [];
    if (this.hasModule('security') && securityRecommendations.length) {
      const lines = securityRecommendations.map((item: any, index: number) => [
        `## ${index + 1}. ${item.control || 'Security control'}`,
        item.priority ? `Priority: ${item.priority}` : '',
        item.riskAddressed ? `Risk addressed: ${item.riskAddressed}` : '',
        item.implementation ? `Implementation: ${item.implementation}` : ''
      ].filter(Boolean).join('\n\n'));
      zip.file('Security-Recommendations.md', `# Security recommendations\n\n${lines.join('\n\n')}`);
    }

    if (this.hasModule('api') && blueprint.apiEndpoints?.length) {
      zip.file('API-Contracts.json', JSON.stringify(blueprint.apiEndpoints, null, 2));
    }
    if (this.hasModule('database') && blueprint.databaseTables?.length) {
      zip.file('Data-Model.json', JSON.stringify(blueprint.databaseTables, null, 2));
    }
    if (this.result().openQuestions?.length) {
      zip.file('Open-Questions.md', `# Open questions\n\n${this.result().openQuestions.map((question: string) => `- ${question}`).join('\n')}`);
    }

    const blob = await zip.generateAsync({
      type: 'blob'
    });

    saveAs(
      blob,
      `${safeName}-StarterKit.zip`
    );

  }

  async downloadPdf(): Promise<void> {

    const { default: JsPDF } = await import('jspdf');
    const pdf = new JsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
    const margin = 17;
    const pageWidth = 210;
    const pageHeight = 297;
    const contentWidth = pageWidth - margin * 2;
    let y = 19;

    const nextPage = (): void => {
      pdf.addPage();
      y = 19;
    };
    const ensureSpace = (height: number): void => {
      if (y + height > pageHeight - 18) nextPage();
    };
    const addLines = (value: unknown, options: { size?: number; indent?: number; color?: [number, number, number]; font?: 'normal' | 'bold' | 'italic' } = {}): void => {
      if (value == null || value === '') return;
      const size = options.size ?? 9.5;
      const indent = options.indent ?? 0;
      const lineHeight = size * 0.48;
      const text = typeof value === 'string' ? value : JSON.stringify(value, null, 2);
      const lines = pdf.splitTextToSize(text, contentWidth - indent);
      pdf.setFont('helvetica', options.font ?? 'normal');
      pdf.setFontSize(size);
      pdf.setTextColor(...(options.color ?? [45, 57, 70]));
      for (const line of lines) {
        ensureSpace(lineHeight);
        pdf.text(line, margin + indent, y);
        y += lineHeight;
      }
      y += 1.6;
    };
    const addHeading = (title: string, level: 1 | 2 = 1): void => {
      const size = level === 1 ? 15 : 11;
      ensureSpace(size * 0.9 + 7);
      y += level === 1 ? 4 : 2;
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(size);
      pdf.setTextColor(level === 1 ? 8 : 18, level === 1 ? 104 : 69, level === 1 ? 137 : 89);
      pdf.text(title, margin, y);
      y += size * 0.52;
      if (level === 1) {
        pdf.setDrawColor(20, 160, 190);
        pdf.setLineWidth(0.45);
        pdf.line(margin, y, pageWidth - margin, y);
      }
      y += level === 1 ? 4 : 2;
    };
    const addBullet = (value: unknown): void => addLines(`- ${typeof value === 'string' ? value : JSON.stringify(value)}`, { indent: 2 });
    const addJson = (label: string, value: unknown): void => {
      if (value == null || (typeof value === 'object' && !Object.keys(value as object).length)) return;
      addLines(`${label}:`, { font: 'bold' });
      addLines(JSON.stringify(value, null, 2), { size: 8, indent: 3, color: [65, 76, 89] });
    };

    const result = this.result() ?? {};
    const blueprint = this.blueprint() ?? result.blueprint ?? {};
    const developer = result.developerDeliverables ?? {};
    const tester = result.testerDeliverables ?? {};
    const projectTitle = result.projectName || this.projectName() || 'ReqWise Project';

    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(9);
    pdf.setTextColor(8, 104, 137);
    pdf.text(`${String(this.mode()).toUpperCase()} BLUEPRINT  |  AI-GENERATED DRAFT`, margin, y);
    y += 10;
    pdf.setFontSize(23);
    pdf.setTextColor(20, 31, 43);
    pdf.text(pdf.splitTextToSize(projectTitle, contentWidth), margin, y);
    y += 14;
    addLines(`Generated ${new Date().toLocaleDateString()}  |  Frontend: ${this.context().frontend || 'Not specified'}  |  Backend: ${this.context().backend || 'Not specified'}  |  Database: ${this.context().database || 'Not specified'}`, { size: 8.5, color: [92, 104, 117] });
    addLines('Planning draft only. Review assumptions, open questions, security decisions, and examples before implementation. This document does not represent executed or validated work.', { size: 8.5, color: [92, 104, 117] });

    addHeading('Executive summary');
    addLines(result.summary || 'No summary was returned.');
    if (this.requirement().trim()) {
      addHeading('Original requirement');
      addLines(this.requirement().trim());
    }
    const refined = String(result.improvedRequirement ?? '').trim();
    if (refined && refined.replace(/\s+/g, ' ') !== this.requirement().trim().replace(/\s+/g, ' ')) {
      addHeading('AI-proposed requirement refinement');
      addLines('Review this proposal against the original requirement; confirm any added scope or decisions before adopting it.', { size: 8.5, font: 'italic', color: [115, 83, 35] });
      addLines(refined);
    }
    if (result.openQuestions?.length) {
      addHeading('Open questions');
      result.openQuestions.forEach(addBullet);
    }

    if (this.mode() === 'business') {
      if (this.hasModule('analysis') && blueprint.businessAnalysis) { addHeading('Business analysis'); addLines(blueprint.businessAnalysis); }
      if (this.hasModule('analysis') && blueprint.acceptanceCriteria?.length) { addHeading('Acceptance criteria'); blueprint.acceptanceCriteria.forEach((item: any) => addBullet(`${item.id ? `${item.id}: ` : ''}${item.criterion}${item.source ? ` [${item.source}]` : ''}`)); }
      if (this.hasModule('stakeholders') && blueprint.stakeholders?.length) { addHeading('Stakeholders'); blueprint.stakeholders.forEach((item: any) => addBullet(`${item.name || item.role}: ${item.responsibility}`)); }
      if (this.hasModule('risk') && blueprint.riskAssessment?.length) { addHeading('Risks and mitigations'); blueprint.riskAssessment.forEach((item: any) => addBullet(`${item.risk} | Impact: ${item.impact} | Mitigation: ${item.mitigation}`)); }
      if (this.hasModule('cost') && blueprint.costTimeline) {
        addHeading('Estimate and assumptions');
        addLines(`Duration: ${blueprint.costTimeline.estimatedWeeks ?? 'Not estimated'} weeks | Team: ${blueprint.costTimeline.teamSize ?? 'Not estimated'} | Complexity: ${blueprint.costTimeline.complexity || 'Not assessed'}`);
        addLines(`Confidence: ${blueprint.costTimeline.confidence || 'Not assessed'} | Basis: ${blueprint.costTimeline.estimateBasis || 'Not supplied'}`);
        (blueprint.costTimeline.phaseBreakdown ?? []).forEach((phase: any) => {
          addHeading(`${phase.phase} (${phase.weeks ?? 'duration not estimated'} weeks)`, 2);
          (phase.activities ?? []).forEach(addBullet);
          (phase.assumptions ?? []).forEach((item: string) => addLines(`Assumption: ${item}`));
        });
        (blueprint.costTimeline.assumptions ?? []).forEach(addBullet);
      }
      if (this.hasModule('sprint') && blueprint.sprintTasks?.length) { addHeading('Delivery plan'); blueprint.sprintTasks.forEach((task: any) => addBullet(`${task.sprint || 'Unscheduled'} - ${task.title} (${task.hours || 'Unestimated'} hours): ${task.description}`)); }
    }

    if (this.mode() === 'developer') {
      if (this.hasModule('architecture') && blueprint.architecture) { addHeading('Solution architecture'); addLines(blueprint.architecture); }
      if (this.hasModule('api') && blueprint.apiEndpoints?.length) {
        addHeading('API contracts');
        blueprint.apiEndpoints.forEach((api: any) => {
          addHeading(`${api.method || 'API'} ${api.endpoint || ''}`, 2);
          addLines(api.purpose);
          if (api.authentication) addLines(`Authentication: ${api.authentication}`);
          if (api.statusCodes?.length) addLines(`Status codes: ${api.statusCodes.join(', ')}`);
          if (api.validation?.length) addLines(`Validation: ${api.validation.join('; ')}`);
          addJson('Request', api.requestBody);
          addJson('Response', api.responseBody);
        });
      }
      if (this.hasModule('database') && blueprint.databaseTables?.length) {
        addHeading('Data model');
        blueprint.databaseTables.forEach((table: any) => {
          addHeading(`${table.name}${table.purpose ? ` - ${table.purpose}` : ''}`, 2);
          (table.fields ?? []).forEach((field: any) => addBullet(`${field.name}: ${field.type}${field.key ? ` (${field.key})` : ''}${field.nullable === false ? ', required' : ''}${field.notes ? ` - ${field.notes}` : ''}`));
          (table.relationships ?? []).forEach((relation: any) => addBullet(`Relationship: ${typeof relation === 'string' ? relation : JSON.stringify(relation)}`));
        });
      }
      if (this.hasModule('security') && blueprint.securityRecommendations?.length) { addHeading('Security recommendations'); blueprint.securityRecommendations.forEach((item: any) => addBullet(`${item.control}${item.priority ? ` (${item.priority})` : ''}: ${item.implementation}${item.riskAddressed ? ` Risk: ${item.riskAddressed}` : ''}`)); }
      if (this.hasModule('sprint') && blueprint.sprintTasks?.length) { addHeading('Implementation tasks'); blueprint.sprintTasks.forEach((task: any) => addBullet(`${task.sprint || 'Unscheduled'} - ${task.title}: ${task.description}`)); }
      if (this.hasModule('frontend') && developer.frontendStructure) { addHeading(`${this.context().frontend || 'Frontend'} structure`); addLines(developer.frontendStructure, { size: 8.5 }); }
      if (this.hasModule('backend') && developer.backendStructure) { addHeading(`${this.context().backend || 'Backend'} structure`); addLines(developer.backendStructure, { size: 8.5 }); }
      if (this.hasModule('sql') && developer.databaseScript) { addHeading(`${this.context().database || 'Database'} script draft`); addLines(developer.databaseScript, { size: 7.5 }); }
      if (this.hasModule('examples') && developer.apiExamples?.length) { addHeading('API examples'); developer.apiExamples.forEach((example: any) => { addHeading(example.endpoint || 'Example', 2); addLines(example.description); addJson('Request', example.request); addJson('Response', example.response); }); }
    }

    if (this.mode() === 'tester') {
      addHeading('Test plan');
      const testGroups: Array<[string, any[]]> = [
        ['Functional tests', tester.functionalTests], ['Negative tests', tester.negativeTests],
        ['Boundary tests', tester.boundaryTests], ['API tests', tester.apiTests],
        ['Performance tests', tester.performanceTests], ['UAT scenarios', tester.uatScenarios]
      ];
      for (const [label, items] of testGroups) {
        if (!Array.isArray(items) || !items.length) continue;
        addHeading(label, 2);
        items.forEach((item: any) => addLines(JSON.stringify(item, null, 2), { size: 8.5 }));
      }
      if (tester.regressionChecklist?.length) {
        addHeading('Regression checklist', 2);
        tester.regressionChecklist.forEach((item: any) => {
          addLines(`${item.area || 'Regression check'}${item.requirementRef ? ` [${item.requirementRef}]` : ''}: ${item.check}`, { font: 'bold' });
          (item.procedure ?? []).forEach((step: string, index: number) => addLines(`${index + 1}. ${step}`, { indent: 3 }));
          if (item.expected) addLines(`Expected: ${item.expected}`);
        });
      }
      if (tester.testData?.length) { addHeading('Test data', 2); tester.testData.forEach((item: any) => addLines(JSON.stringify(item, null, 2), { size: 8.5 })); }
      if (tester.defectTemplate) {
        addHeading('Defect report template', 2);
        for (const field of ['title', 'severity', 'environment', 'reproducibility', 'steps', 'expected', 'actual', 'evidence']) {
          if (tester.defectTemplate[field]) addLines(`${field}: ${tester.defectTemplate[field]}`);
        }
      }
    }

    const totalPages = pdf.getNumberOfPages();
    for (let page = 1; page <= totalPages; page++) {
      pdf.setPage(page);
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(8);
      pdf.setTextColor(120, 130, 140);
      pdf.text('ReqWise - AI-generated planning draft', margin, pageHeight - 8);
      pdf.text(`${page} / ${totalPages}`, pageWidth - margin, pageHeight - 8, { align: 'right' });
    }

    pdf.save(`${this.safeDownloadName(projectTitle)}-Report.pdf`);

  }

  saveProject(): void {

    const project = {
      version: '1.0',
      savedAt: new Date().toISOString(),
      mode: this.mode(),
      projectName: this.projectName() || this.result().projectName || '',
      context: { ...this.context(), requirement: this.requirement() },
      result: this.result(),
      blueprint: this.blueprint(),
      selectedModules: this.selectedModules()
    };

    // Download .reqwise file
    const blob = new Blob(
      [JSON.stringify(project, null, 2)],
      { type: 'application/json' }
    );

    void import('file-saver').then(({ saveAs }) => saveAs(
      blob,
      `${this.safeDownloadName(this.projectName() || this.result().projectName || 'ReqWise')}.reqwise`
    ));

    // Save recent projects (SSR-safe)
    if (typeof window !== 'undefined') {

      const storageKey = 'reqwise-recent-projects';

      let existing: any[] = [];
      try {
        const stored = JSON.parse(localStorage.getItem(storageKey) ?? '[]');
        if (Array.isArray(stored)) existing = stored;
      } catch {
        // Recover from invalid local recent-project data.
      }

      const recent = [
        project,
        ...existing.filter(
          (x: any) =>
            x.result?.projectName !== project.result?.projectName
        )
      ].slice(0, 5);

      try {
        localStorage.setItem(storageKey, JSON.stringify(recent));
      } catch {
        // The downloaded project remains available when browser storage is blocked.
      }

    }

  }

}
