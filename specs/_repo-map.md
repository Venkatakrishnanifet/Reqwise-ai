# Workspace Solution & Architecture Map

> Indexed by ReqWise Agent on `2026-12-10T12:37:05.702Z` | Root: `C:/Users/venkatakrishnan.elan/Desktop/Reqwise-ai` | Scanned files: 244

## Detected Stack

- Angular
- Express / Node.js
- TypeScript
- Vitest

## Node / Frontend Packages

- **reqwise-ai** (`package.json`)
  - Dependencies: @angular/common, @angular/compiler, @angular/core, @angular/forms, @angular/platform-browser, @angular/platform-server, @angular/router, @angular/ssr, @langchain/core, @langchain/langgraph, @langchain/openai, @modelcontextprotocol/server, dotenv, express
  - Scripts: ng, start, start:ai-proxy, build, watch, test, test:server, serve:ssr:reqwise-ai, start:team-ui, start:mcp

## Folder Structure

- `./` (17 files)
- `deploy/` (2 files)
- `deploy/nginx/` (1 files)
- `docs/` (1 files)
- `public/` (2 files)
- `public/assets/` (3 files)
- `public/assets/logos/` (4 files)
- `scripts/` (1 files)
- `server/` (10 files)
- `src/` (6 files)
- `src/app/` (8 files)
- `src/app/core/` (10 files)
- `src/app/features/` (120 files)
- `src/app/services/` (1 files)
- `src/app/shared/` (52 files)
- `src/styles/` (6 files)

## Existing API Endpoints

- **HTTP Router** (`server.js`): GET /health, GET /api/agent/status, POST /api/agent/copilot, POST /api/agent/analyze, POST /api/chat, POST /api/agent/clarify, GET /api/generation/:id, POST /api/blueprint, POST /api/agent/artifacts/preview, POST /api/agent/artifacts/apply, POST /api/agent/artifacts/generate-tests, GET /api/agent/specs, GET /api/agent/repo-map, POST /api/agent/repo-map/index, POST /api/agent/verify
- **HTTP Router** (`src/server.ts`): GET /api/{*splat}

## Services & Repositories

- AppConfigService (src/app/core/config/app-config.service.ts)
- Prompt (src/app/core/services/prompt.ts)
- AiService (src/app/services/ai.service.ts)

## Frontend Components

- App <app-root> (src/app/app.ts)
- BlueprintStep <app-blueprint-step> (src/app/features/blueprint-step/blueprint-step.ts)
- DeliverableCardComponent <app-deliverable-card> (src/app/features/generate-step/deliverable-card/deliverable-card.ts)
- GenerateHeroComponent <app-generate-hero> (src/app/features/generate-step/generate-hero/generate-hero.ts)
- GenerateStep <app-generate-step> (src/app/features/generate-step/generate-step.ts)
- GenerationConsoleComponent <app-generation-console> (src/app/features/generate-step/generation-console/generation-console.ts)
- GenerationToolbarComponent <app-generation-toolbar> (src/app/features/generate-step/generation-toolbar/generation-toolbar.ts)
- BlueprintPreviewComponent <app-blueprint-preview> (src/app/features/mode-step/blueprint-preview/blueprint-preview.ts)
- HeroComponent <app-mode-hero> (src/app/features/mode-step/hero/hero.ts)
- ModeStepComponent <app-mode-step> (src/app/features/mode-step/mode-step.ts)
- ProviderCardComponent <app-provider-card> (src/app/features/mode-step/provider-card/provider-card.ts)
- RecentProjectsComponent <app-recent-projects> (src/app/features/mode-step/recent-projects/recent-projects.ts)
- WorkspaceSelectorComponent <app-workspace-selector> (src/app/features/mode-step/workspace-selector/workspace-selector.ts)
- ReportAiCopilotComponent <app-report-ai-copilot> (src/app/features/report/report-ai-copilot/report-ai-copilot.ts)
- ReportApiExplorerComponent <app-report-api-explorer> (src/app/features/report/report-api-explorer/report-api-explorer.ts)
- ReportArchitectureComponent <app-report-architecture> (src/app/features/report/report-architecture/report-architecture.ts)
- ReportBusinessComponent <app-report-business> (src/app/features/report/report-business/report-business.ts)
- ReportDashboardComponent <app-report-dashboard> (src/app/features/report/report-dashboard/report-dashboard.ts)
- ReportDatabaseComponent <app-report-database> (src/app/features/report/report-database/report-database.ts)
- ReportHeroComponent <app-report-hero> (src/app/features/report/report-hero/report-hero.ts)
- ReportNavigationTabsComponent <app-report-navigation-tabs> (src/app/features/report/report-navigation-tabs/report-navigation-tabs.ts)
- ReportOverviewComponent <app-report-overview> (src/app/features/report/report-overview/report-overview.ts)
- ReportRepositoryComponent <app-report-repository> (src/app/features/report/report-repository/report-repository.ts)
- ReportSecurityComponent <app-report-security> (src/app/features/report/report-security/report-security.ts)
- ReportSprintBoardComponent <app-report-sprint-board> (src/app/features/report/report-sprint-board/report-sprint-board.ts)
- ReportTestingComponent <app-report-testing> (src/app/features/report/report-testing/report-testing.ts)
- ReportComponent <app-report> (src/app/features/report/report.ts)
- ProjectDetailsCardComponent <app-project-details-card> (src/app/features/requirement-step/project-details-card/project-details-card.ts)
- RequirementEditorCardComponent <app-requirement-editor-card> (src/app/features/requirement-step/requirement-editor-card/requirement-editor-card.ts)
- RequirementHeroComponent <app-requirement-hero> (src/app/features/requirement-step/requirement-hero/requirement-hero.ts)

## Existing Test Suite Locations

- `server/blueprint-generation.test.js`
- `src/app/app.spec.ts`
- `src/app/shared/loading-overlay/loading-overlay.spec.ts`
- `src/app/shared/toast/toast.spec.ts`
