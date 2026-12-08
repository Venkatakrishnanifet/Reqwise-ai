# ReqWise: AI Expert Presentation and Product Walkthrough

**Prepared:** December 5, 2026  
**Audience:** AI practitioners, solution architects, product and engineering leaders  
**Purpose:** A presentation talk track, live-demo guide, technical overview, roadmap framing, and anticipated Q&A.

> **Status discipline:** “Available today” describes behavior in the current local codebase. “Planned” or “candidate” describes a direction to evaluate, not a promised release. ReqWise produces AI-assisted planning drafts; it does not implement, execute, or verify the designs it generates.

---

## 1. The short explanation

**ReqWise turns a software requirement into a structured, reviewable planning package.** A user chooses a working mode, describes a new system or a change to an existing one, adds relevant technology context, selects deliverables, and sends the request to an AI provider. ReqWise organizes the response into business, engineering, or testing views that a team can review and export.

ReqWise is intended to help teams get from an incomplete idea to a useful first draft faster. It makes assumptions and unanswered questions visible, lets users select the scope of the requested output, and preserves the selected technology and existing-system context as generation constraints.

### A 30-second introduction

> “ReqWise is an AI-assisted requirements and solution-planning workspace. It supports Business Analyst, Developer, and Tester workflows, and it handles both new-system planning and changes to existing systems. Users choose the relevant technology areas and deliverables, then ReqWise generates a structured planning draft through a provider they select. The result can include business analysis, technical design, or test assets, and can be saved as a project file, PDF, or starter kit. The key boundary is that the output is a draft for expert review; ReqWise does not inspect a codebase, execute the plan, or certify its correctness.”

---

## 2. Suggested presentation flow

For a 20–25 minute meeting, use the following sequence. Leave at least 10 minutes for technical questions.

| Segment | Time | Purpose |
| --- | ---: | --- |
| Product framing | 2 min | State the problem, audience, and output boundary |
| Five-page journey | 5 min | Walk from role selection to report |
| Three modes | 4 min | Show how the deliverables change by role |
| AI and architecture | 4 min | Explain provider abstraction, LangChain, and LangGraph |
| Security and limitations | 3 min | Be candid about identity, data flow, and deployment status |
| Live demo | 5–7 min | Run one existing-system-change example |
| Q&A | Remaining time | Use the prepared answers below |

### Opening question to engage the room

> “How much time does your team spend turning an ambiguous request into requirements, a technical design, and a test plan—and how often do those artifacts drift apart?”

Use the question to frame ReqWise as a way to create a consistent first draft across those roles, not as a replacement for domain experts or engineering review.

---

## 3. Product principles and boundaries

### Product principles visible in the current implementation

1. **Role-specific outputs:** Business, Developer, and Tester modes each have their own deliverables and report sections.
2. **User-selected scope:** Users can choose an Essentials set, a full plan, or individual deliverables.
3. **Optional technology context:** Frontend, backend, database, cloud/DevOps, and architecture choices can be set independently. A user is not required to specify a complete stack.
4. **Existing-system awareness:** A user can describe an existing architecture and the change constraints so the draft can focus on the requested delta.
5. **Visible uncertainty:** The generation instructions favor open questions and labeled assumptions over silently inventing missing facts.
6. **Provider choice:** Users can choose among supported AI provider paths and optionally specify a model ID.
7. **Review before adoption:** The UI and exported artifacts identify generated work as draft planning material.

### Important boundary

ReqWise is not currently a repository-aware coding agent. It does not clone or inspect a Git repository, infer the real architecture from source code, run SQL, execute tests, create cloud resources, open pull requests, or synchronize tickets. Existing-system support relies on context a user provides, such as an architecture description, affected components, and compatibility constraints.

---

## 4. Walkthrough: the five pages

The application is an Angular single-page workspace. The five workflow pages are rendered by the root application as steps rather than separate URL routes. The left navigation rail and Help panel expose the workflow steps that have been unlocked. Business Analyst mode skips technology selection in the active progress sequence because that mode does not require technology input.

### Page 1 — Workspace / Mode

**Purpose:** Choose the lens ReqWise will use to shape the workflow and generated deliverables.

**What the user can do:**

- Choose **Business Analyst**, **Developer**, or **Tester**.
- Open a saved `.reqwise` or compatible project JSON file.
- Reopen a recent project stored in this browser profile.
- Open AI settings to configure a provider.
- Expand a short preview of the blueprint flow.
- Continue into the requirement page.

**Presentation point:** The mode changes the requested output and the report presentation; it is not a separate user account or access-control role.

**What it does not do:** Mode selection does not validate a user's professional role, grant permissions, or guarantee that a deliverable is complete.

### Page 2 — Requirement

**Purpose:** Capture the project goal, requirement, and enough context to orient the AI request.

**Inputs and behaviors:**

- Project name and requirement description.
- **New system** or **Change an existing system** work type.
- For an existing system, a current-system and architecture description is required. A user can optionally add affected components and compatibility/change constraints.
- Existing-system context can be imported from Markdown, TXT, JSON, or YAML files up to 100 KB; imported text is editable before it is sent.
- Requirement starter examples are available for eCommerce, HR, and banking.
- Requirement suggestions and module recommendations can be generated asynchronously after text is entered. These suggestions depend on an available provider; the local heuristic quality check is not an AI correctness score.
- A local quality heuristic checks for common signals such as an actor, action, domain data, constraints, and observable outcomes. It is a writing prompt, not a validated requirement-quality metric.

**New-system path:** The generated draft is based on the requirement and the technology choices supplied later.

**Existing-system-change path:** The user describes what is known about the current system. The generation instructions ask the model to preserve stated architecture and interfaces, focus on affected components, address compatibility and migration where relevant, and identify unknowns rather than pretending the complete system is known.

**Privacy reminder for the demo:** Requirement text, imported system context, and selected context are included in AI requests. Do not enter credentials, personal data, or information the presenter is not authorized to share.

### Page 3 — Technology

**Purpose:** Let users add only the technical context that is relevant to their mode and project.

**Developer mode areas:**

- Frontend frameworks.
- Backend/server technologies and databases.
- Authentication strategies.
- Cloud or hosting targets.
- DevOps/container/orchestration preferences.
- Software architecture patterns.

Selections are multi-select in several groups. The interface treats the first selected item as primary and lets the user promote another selection. Empty fields mean “not specified”; ReqWise should not treat an omission as permission to invent a technology choice.

**Tester mode areas:**

- Testing focus.
- Automation framework.
- API testing tool.
- Performance testing tool.
- Reporting tool.
- Optional frontend, backend, database, and authentication context for the system under test.

**Business Analyst mode:** No technology choices are required. The user can continue without selecting frontend or backend technologies.

**Presentation point:** Technology is optional and independent by area. A user can provide only a backend choice, only cloud/DevOps context, or no stack context where the selected mode allows it.

**Current technology catalog:** Frontend: Angular, React, Vue. Backend: .NET, Spring Boot, Node.js, Python. Database: SQL Server, PostgreSQL, MySQL, MongoDB. Cloud/hosting: Azure, AWS, On-Premise. Authentication: JWT, Azure AD, OAuth 2.0, Basic Auth. Software architecture: Clean Architecture, Layered Architecture, Modular Monolith, Microservices, Event-Driven. DevOps: Docker, Kubernetes. Tester focus: UI, API, Performance, Regression. Automation: Playwright, Cypress, Selenium, Appium. API test tools: Postman, Rest Assured, Newman, Bruno. Performance tools: JMeter, k6, Gatling, Locust. Reporting: Allure, Extent Reports, ReportPortal, HTML Report. Backend choices infer a related language label (for example .NET → C#); the current user-facing page does not offer a separate language selector.

### Page 4 — Generate

**Purpose:** Choose output scope and start the AI workflow.

**Selection controls:**

- **Essentials:** A focused mode-specific default set.
- **Full plan:** All deliverables available for the mode.
- **Customize:** Select individual deliverables; select all and clear controls are available.

Generation is disabled if no deliverable is selected. A provider must be configured for AI generation, but users can explore the preceding pages without connecting one. The top workflow area displays provider readiness and opens settings.

**Generation experience:**

- Shows an in-progress console with phase and selected-section progress.
- Allows cancellation.
- Retains project details and deliverable choices when a generation attempt fails so the user can retry.
- Reports incomplete deliverables separately and offers a retry for only the missing sections.

**Important output-size point:** Blueprint work is split into mode-specific batches. The workflow validates expected content and can attempt repair for missing sections. Batching reduces the size of each model response, but provider output limits and model quality still apply. Full-plan generation can take longer and can still return incomplete sections.

### Page 5 — Report

**Purpose:** Present generated planning content in a reviewable form and provide export actions.

**Shared report content:**

- Project name, mode, and selected technology summary.
- Summary/overview, original requirement, proposed refinement, and open questions.
- Deliverable counts dashboard.
- An explicit “AI-generated planning draft” notice.
- Incomplete-section notice and retry control when applicable.
- AI Copilot panel for follow-up recommendations about the current result.

**Mode-specific sections:**

- Business mode: business analysis, acceptance criteria, stakeholder map, risk register, estimates/assumptions, and sprint planning when selected.
- Developer mode: architecture, API explorer, database design, security recommendations, sprint board where selected, and repository/structure assets such as frontend/backend structures, SQL, and API examples.
- Tester mode: functional, negative, and boundary cases; API tests; performance scenarios; test data; regression checks; UAT scenarios; and a defect template, subject to selected modules.

**Report navigation:** Summary is always present. Developer reports can show API and Database tabs when those deliverables were selected. Business and Developer reports can show Sprint when Sprint was selected. Other sections are available within the report summary view.

**Export actions:**

- Save a `.reqwise` project file and add the project to local recent projects.
- Download a PDF report.
- Download a ZIP starter kit containing generated planning files and a README with review cautions.

Exports are planning artifacts. A starter kit can include proposed SQL or technical structures, but the content is not executed, compiled, or verified against a live system.

### Shared workspace controls

- **Command bar:** Help, Settings, light/dark theme toggle, and search/jump control. `Ctrl+K` opens command search.
- **Navigation rail:** Shows Mode, Requirement, Technology, Generate, and Report. Locked steps remain unavailable until the required preceding project information is present.
- **Draft menu:** Work autosaves to the current browser profile, shows a saved date/time, and offers Save now, Resume saved work, and Delete draft.
- **Help panel:** Quick links to search/settings and to unlocked workflow steps, plus a keyboard-shortcut reminder.
- **First-run tour:** A 30-second animated introduction appears on first visit, can be skipped, and can be replayed using **How it works** in the workflow bar.
- **Appearance:** Light and dark themes are available and the selected theme is remembered in the browser.

---

## 5. The three working modes

### Business Analyst mode

**Audience:** Product owners, business analysts, operations leads, and stakeholders who need a structured view of scope and outcomes.

**Available deliverables:**

| Deliverable | What the draft aims to provide |
| --- | --- |
| Business Analysis | Context, objectives, scope, capabilities, workflows, rules, dependencies, assumptions, and open decisions |
| Executive Summary | Concise stakeholder-facing project summary |
| Sprint Roadmap | Sequenced planning tasks and phases tied to the request |
| Risk Assessment | Project-specific risks, impact, and mitigations |
| Stakeholder Insights | Relevant stakeholder roles and responsibilities |
| Cost & Timeline | Estimate basis, confidence, assumptions, and phased breakdown where facts support it |

**Essential set:** Business Analysis, Executive Summary, Risk Assessment.

**Useful nuance:** Numeric estimates should remain unknown or qualified when the input does not support them. The generated estimate is not a delivery commitment.

### Developer mode

**Audience:** Developers, technical leads, architects, and engineering teams preparing a design draft.

**Available deliverables:**

| Deliverable | What the draft aims to provide |
| --- | --- |
| Solution Architecture | Components, boundaries, flows, responsibilities, and trade-offs grounded in the input |
| REST API Design | Proposed routes, methods, request/response contracts, validation, and relevant behavior |
| Database Design | Entities, fields, relationships, keys, and relevant constraints/indexing |
| Security Recommendations | Controls connected to stated context and risks; unknowns remain questions |
| Frontend Structure | Proposed frontend structure aligned with selected technologies |
| Backend Structure | Proposed backend structure aligned with selected technologies |
| SQL Scripts | Draft relational SQL where relevant to the selected database |
| API Examples | Representative request/response examples aligned with the proposed API |

**Essential set:** Solution Architecture, REST API Design, Security Recommendations.

**Existing-system change behavior:** Preserve stated architecture and contracts, focus on affected/new paths, discuss compatibility and migration where relevant, and label assumptions. This is based on the user's description; ReqWise does not discover the current architecture from source code.

### Tester mode

**Audience:** QA engineers, SDETs, testers, and product teams preparing test coverage.

**Available deliverables:**

| Deliverable | What the draft aims to provide |
| --- | --- |
| Functional Test Cases | Preconditions, data, steps, expected behavior, and requirement references where possible |
| Negative Test Cases | Invalid or failure-path scenarios and expected behavior |
| Boundary Tests | Edge-value scenarios, input, steps, and expected behavior |
| API Test Cases | Contract-oriented requests, methods, statuses, and expected outcomes |
| Performance Test Scenarios | Workload, measurements, and acceptance criteria to be reviewed |
| Test Data | Reusable data sets and field values, avoiding real personal data |
| Regression Checklist | Checks for existing behavior and changed boundaries |
| UAT Scenarios | Actor-oriented acceptance scenarios and expected outcomes |
| Defect Template | Fields for severity, environment, reproduction, expected/actual, and evidence |

**Essential set:** Functional, Negative, and Boundary tests.

**Boundary:** The app generates test-planning content; it does not run the test cases or connect to Playwright, Postman, JMeter, Allure, or another test execution environment.

---

## 6. Technical architecture

### High-level view

```mermaid
flowchart LR
  U[User] --> A[Angular 21 standalone app]
  A -->|/api/chat: analyze, copilot, test connection| P[Node.js Express AI proxy]
  A -->|/api/chat operation=blueprint| P
  A --> B[(Browser storage and downloaded files)]
  P --> V[Provider adapter: LangChain ChatOpenAI]
  V --> G[Groq API]
  V --> C[Cerebras API]
  V --> M[Gemini API, OpenAI-compatible endpoint]
  P --> W[Local ChatGPT OAuth/session path]
  W --> O[OpenAI Responses API]
  P --> L[LangGraph blueprint workflow]
  L --> V
```

### Frontend

- Angular 21, standalone components, TypeScript, signals, and RxJS HTTP calls.
- Root app owns workflow state and switches among the five pages. Angular routes are currently empty; this is primarily a single-workspace UI rather than five separately addressable route pages.
- Feature areas are split into mode, requirement, technology, generate, and report components. Shared UI includes navigation rail, command bar, settings, help, icons, toast, and walkthrough.
- Angular SSR/hydration is configured for the application build. Browser-only persistence is guarded so server rendering does not access `localStorage`.

### AI proxy and orchestration

- `server.js` is a Node/Express local AI proxy and request-validation boundary.
- The browser sends AI work to `/api/chat`; blueprint requests use `operation: "blueprint"`. The proxy also exposes `/api/blueprint` for direct blueprint calls, generation progress polling, and local OpenAI sign-in endpoints.
- `server/ai-provider.js` uses LangChain's `ChatOpenAI` adapter for OpenAI-compatible provider endpoints, plus LangChain's JSON output parser, Zod schemas, and a small LangGraph parse/repair workflow.
- `server/blueprint-generation.js` uses a LangGraph `StateGraph` for mode-specific batching, normalization, missing-content checks, selective repair, and finalization.
- Progress is polled through `/api/generation/:id`; cancellation is propagated with abort signals.
- The blueprint workflow currently uses a maximum output allowance of 16,384 tokens per model completion and caps a blueprint request at 24 model calls. Provider-specific caps and actual model behavior can still be lower.

### Provider paths available in the current local app

| UI name | Integration path | Default model in code | Credential path |
| --- | --- | --- | --- |
| Cerebras | OpenAI-compatible chat-completions endpoint through LangChain | `gpt-oss-120b` | User-entered API key; optional local `.env` fallback in development |
| Groq | OpenAI-compatible chat-completions endpoint through LangChain | `openai/gpt-oss-120b` | User-entered API key; optional local `.env` fallback in development |
| Google Gemini | Gemini OpenAI-compatible endpoint through LangChain | `gemini-3.5-flash-lite` | Gemini API key; optional local `.env` fallback in development |
| ChatGPT (your plan) | Local OAuth sign-in and OpenAI Responses API path; output is passed through the LangChain parsing/workflow path | Account model list, with local selection/default behavior | User signs into ChatGPT; this is a local-only implementation in the current code |

Users can enter an exact model ID override per provider. Access, model names, quotas, and output limits depend on that provider and account. The selected provider and model preferences persist locally; API keys are held in app memory and are not written to browser storage.

### Blueprint generation lifecycle

1. The browser sends mode, project name, requirement, technology/existing-system context, selected modules, provider/model, and the credential needed for the provider path.
2. The proxy validates request shape, length, selected mode, work type, and credentials. It applies local rate limits.
3. A LangGraph workflow plans a mode-specific set of batches. Related deliverables are grouped so the model is not asked for every large artifact in one prompt.
4. LangChain invokes the configured provider. JSON parsing and Zod schema validation check response shape.
5. A separate blueprint graph merges the batch outputs and normalizes common fields.
6. The workflow checks whether selected deliverables contain expected content. It can request repair rounds for incomplete sections and reports what remains incomplete.
7. The completed draft is rendered in the Report page. The user reviews it and can retry missing sections or ask the Copilot for a follow-up recommendation.

**What validation means:** It means structural/content-presence checks against expected fields and selected deliverables. It does not mean factual verification, execution, test pass, security audit, or expert approval.

---

## 7. Data, credentials, and security posture

### Current local data locations

| Data | Where it lives | Notes |
| --- | --- | --- |
| Unsaved work / autosaved draft | Browser `localStorage` | Stored in the current browser profile; not synced across devices |
| Recent project entries | Browser `localStorage` | Convenience list; may contain project context and generated content |
| Theme and walkthrough preference | Browser `localStorage` | Controls appearance and whether the first-run tour has already been completed or skipped |
| Saved `.reqwise` project | User-selected download location | JSON project package with requirement, context, result, selected modules, and metadata |
| API key for Groq/Cerebras/Gemini | Angular service memory, then request to local/proxy server | Not saved to localStorage by the UI; clear on page reload/session loss |
| Provider/model preferences | Browser `localStorage` | Selected provider and optional model overrides; no API key value |
| ChatGPT OAuth access/refresh tokens | Local proxy process memory | Cleared when that process stops; local host ID and OAuth client registration metadata are stored under the user's home `.reqwise-ai` directory with restrictive file modes |
| Generation progress | Proxy process memory | Temporary status record; not a durable job queue |

**Delete all local ReqWise data** removes ReqWise browser data and disconnects the local ChatGPT session. It does not remove files already downloaded by the user.

### Request data flow

Requirement text and any context included in the request are sent from the browser to the ReqWise proxy, then to the selected AI provider. This includes existing-system notes and technology choices. For ChatGPT plan usage, the local proxy signs in and sends the request to the OpenAI Responses API. Users should follow their organization's data-sharing rules and the chosen provider's terms and retention settings.

### Security controls present in the local proxy

- Request payload size and schema validation.
- Provider allow-list and model/key input bounds.
- Origin checks for configured origins and CORS handling.
- Request timeouts and process-local per-IP rate limiting.
- ChatGPT OAuth uses state, nonce, PKCE, short-lived transactions, token validation, and restrictive local file modes for local registration metadata.
- The local OAuth access tokens are held in memory, not localStorage.
- Production proxy mode requires a gateway token on API requests, requires user API keys rather than shared `.env` keys, and disables the local ChatGPT plan path.
- README deployment guidance calls for HTTPS, exact allowed origins, a private proxy network, a trusted gateway that authenticates users, and a durable distributed rate limiter.

### Security limitations to state plainly

- ReqWise has **no built-in user accounts, per-user authorization, or organization tenancy** today. Production identity must be supplied by a hosting gateway before the proxy.
- A shared gateway token is service-to-service protection; it is not a user identity system.
- The built-in rate limiter is process-local and resets when the proxy restarts.
- Local ChatGPT sign-in is experimental/local-only from a deployment perspective; hosted usage is explicitly disabled in current proxy code. Account eligibility and permission grants can prevent sign-in or usage.
- Google AI Pro consumer sign-in is not the same as Gemini API access. Current Gemini integration uses the Gemini API and a Gemini API key.
- The current CSP is report-only at the SSR host; production policy needs deployment-specific review/enforcement.
- A local development configuration is not an approved public production deployment. Follow README gateway controls before hosting; there is no production user identity or shared-project data layer in the app itself.

---

## 8. Local demo runbook

### Before the meeting

1. Install Node.js 22.15 or later and dependencies (`npm install`) if this is a fresh environment.
2. Start the local proxy in one terminal: `npm run start:ai-proxy`.
3. Start Angular in another terminal: `npm start`.
4. Open `http://localhost:4200`.
5. Verify the provider path you intend to show. For Groq, Cerebras, or Gemini, enter a provider API key and use **Test connection**. For ChatGPT, check local account eligibility and permissions before the meeting; keep a key-based backup provider ready.
6. Use a sanitized example requirement. Never demo with customer secrets or production data.

### Recommended demo scenario: add delivery tracking to an existing delivery system

Use this because it demonstrates the application's differentiation without pretending it discovers a codebase.

**Example requirement:**

> “Add customer-visible delivery tracking from dispatch to final confirmation. Send status changes to the customer and retain proof of delivery. Keep existing shipment creation and driver assignment workflows working.”

**Example current-system context (replace with a truthful system description for the demo):**

> “Existing system has a .NET delivery API, SQL Server, Angular operations portal, and an existing shipment table. Driver assignment is handled by a separate service. API compatibility with the customer portal must be maintained. The current deployment topology and event delivery guarantees are not yet documented.”

**Demo steps and talk track:**

1. Choose **Developer**. Explain that this shapes the output rather than controlling permissions.
2. Open the Requirement page. Select **Change an existing system**. Provide the current-state summary and constraints; call out that the app needs the user to provide those facts.
3. Add only the known stack details on the Technology page. Leave unknown cloud/DevOps information unspecified; explain that missing context should remain a question.
4. Choose Essentials for a quick run or customize Architecture, API, Database, Security, and Backend. Explain that full plans take longer and increase output-limit risk.
5. Generate. Point to progress and cancellation. If the selected provider is slow or the network is unreliable, use a previously saved `.reqwise` sample project instead of waiting live.
6. Review the report's AI draft notice, open questions, architecture/API, and incomplete-section status. Do not present invented assumptions as verified facts.
7. Show a PDF or starter-kit export only if time permits. Explain that the output needs engineering review before implementation.

### Backup plan

- Keep a sanitized `.reqwise` file that has been checked before the meeting.
- Keep screenshots or a PDF of the resulting report, but label them as sample output.
- If the provider is unavailable, walk through pages and saved output without implying live generation happened.
- Avoid live ChatGPT OAuth unless the local sign-in, permission scope, model access, and callback are confirmed on the presentation machine.

---

## 9. Roadmap: confirmed intent vs. candidate work

There is no published release schedule or committed roadmap in the repository. The following distinctions help answer roadmap questions honestly.

### Direction established by product conversations

- Keep ReqWise usable locally first, with the expectation that it may be hosted later.
- The product owner prefers signing in with a user's own AI account rather than handling API keys. This is a product goal, not a provider capability ReqWise can unilaterally guarantee.
- The local ChatGPT sign-in path has been explored, but permission/eligibility and provider policy constraints remain. Hosted ChatGPT plan usage is disabled in the current implementation.
- Support both new-system planning and incremental changes to an existing system. Existing-system context is now part of the workflow, but repository ingestion is not present.
- Use LangChain/LangGraph where they add value to provider invocation, structured response handling, and generation orchestration.

### Candidate next phases to discuss with AI experts

These are recommendations for prioritization, not promises or dates.

1. **Hosted identity and tenant architecture:** Decide how users authenticate to ReqWise, how projects are isolated, and where authorization/audit records live before opening the proxy to public traffic.
2. **Provider credential strategy without API keys:** Evaluate only provider-supported OAuth/partner programs, account eligibility, provider terms, and token lifecycle. Preserve API-key providers as an explicit option until an approved alternative exists. Never promise that a consumer subscription can be used through an unofficial flow.
3. **Generation reliability and observability:** Add repeatable evaluation data, section-level quality metrics, token/cost accounting where available, provider error telemetry with privacy controls, and regression checks across modes.
4. **Section-wise generation experience:** Explore streaming or incremental report rendering so users can review completed deliverables while later sections run. Preserve consistency between dependent sections.
5. **Repository-aware existing-system support:** Explore user-authorized repository import/connectors, scoped analysis, secret detection/redaction, source citations, and explicit controls before sending code to an external provider.
6. **Durable project management:** Consider a database-backed project store, versioning, collaboration, team workspaces, and retention controls. This requires the account and tenancy model first.
7. **Provider capability catalog:** Improve model discovery and per-provider output/JSON capability handling rather than assuming every OpenAI-compatible model behaves identically.
8. **Workflow integrations:** Consider ticketing, documentation, or test-management exports only after the core artifact quality, authentication, and privacy model are established.

### Questions to ask the experts

- Which identity model is acceptable for the target hosted product: customer-owned provider credentials, an approved provider integration, or a managed organizational account?
- Which providers offer supported OAuth for this exact use case and subscription tier?
- What data retention, training, region, and audit commitments will target customers require?
- Is repository context worth the additional data and security risk, and should analysis run locally or in a hosted environment?
- Which artifacts are most valuable to measure first: acceptance criteria, technical contracts, or test traceability?
- What should count as “complete”: schema validity, requirement coverage, cross-artifact consistency, or expert acceptance?
- Should generation prioritize low latency, completeness, cost transparency, or user control when those goals conflict?

---

## 10. Anticipated Q&A

### Product and differentiation

**Q: What problem does ReqWise solve?**  
A: It helps teams create a structured first draft of requirements, technical planning, or testing artifacts from a user-provided requirement and context. The goal is to reduce blank-page work and make omissions and questions easier to discuss.

**Q: Who is the target user?**  
A: Business analysts and product/delivery stakeholders, developers and solution architects, and QA/test professionals. The three modes target these working perspectives.

**Q: Is this just a prompt form around an LLM?**  
A: The product includes role-specific schemas and deliverable selection, technology/existing-system context, server-side provider abstraction, LangGraph batching and repair, response validation, progress/cancellation, report views, and exports. The underlying generation is still model-generated and must be reviewed.

**Q: What is the unique differentiator?**  
A: A single requirement-to-planning workflow across business, development, and testing, with an explicit existing-system-change path and selectable scope. That is the product hypothesis; it still needs user validation and quality measurement.

**Q: Does ReqWise replace a business analyst, architect, developer, or tester?**  
A: No. It accelerates drafting and review. It cannot own product decisions, validate a real architecture, or make accountable delivery decisions.

**Q: Does ReqWise work only for brand-new applications?**  
A: No. The user can select “Change an existing system” and provide the known current state, affected components, and constraints. The generated draft is instructed to focus on the change and preserve stated interfaces/architecture. It does not automatically inspect the existing application.

**Q: Can ReqWise understand an existing repository?**  
A: Not currently. It accepts user-provided written context and a small set of text document formats for existing-system context. Repository scanning or Git provider integration is a candidate roadmap item.

**Q: Why have three modes instead of one general mode?**  
A: Each mode prioritizes different artifacts and report structures. A general prompt often mixes concerns or produces irrelevant material; the modes make the requested output explicit.

**Q: Can multiple modes be combined?**  
A: Current workflow selects one mode per project generation. Users can save separate projects in different modes. A combined multi-role run would be a future product decision.

**Q: Why are technology choices optional?**  
A: The requirement may not yet have a selected stack, and one discipline should not force unrelated choices. Empty fields are treated as unspecified context, not a default architecture decision.

**Q: Can a team use it without AI configured?**  
A: Users can open the app and move through the setup workflow without a provider. AI-dependent requirement insights, Copilot, connection tests, and generation need a usable provider.

### AI behavior and output quality

**Q: Which models does it support?**  
A: The current UI offers Cerebras, Groq, Gemini API, and a local ChatGPT plan sign-in path. The first three use OpenAI-compatible endpoints through LangChain and accept provider-specific model overrides. ChatGPT plan usage is local-only and depends on account permissions.

**Q: Can a Gemini Pro/Google AI Pro subscription be used instead of a key?**  
A: Not through the current integration. Gemini is connected through the Gemini API using an API key. A consumer Google subscription sign-in is a different product and is not implemented here.

**Q: Does ChatGPT sign-in work for every account?**  
A: No guarantee. The local flow requires the relevant sign-in and usage permissions and can be unavailable for an account, workspace, or plan. It should be treated as an experimental local option; it is disabled in hosted production mode.

**Q: Why does the product still have API keys if the goal is user sign-in?**  
A: The desired no-key experience depends on each provider offering a supported OAuth or partner path for this use case. Until that is available and approved, key-based API access is the working path for those providers. ReqWise should not claim otherwise.

**Q: Does ReqWise train or fine-tune a model?**  
A: No fine-tuning or model training workflow is present in the app. It sends requests to the selected provider. Provider data handling is governed by that provider and the applicable account settings/terms.

**Q: Does ReqWise use RAG or a knowledge base?**  
A: There is no retrieval/vector-database subsystem in the current implementation. Generation is grounded in the user's provided requirement and context plus the mode-specific prompt/schema.

**Q: How does it avoid hallucinations?**  
A: It cannot eliminate them. Prompts ask the model to stay within stated scope, mark assumptions, and ask questions for unknowns. Schema/content checks catch some missing structure, but a reviewer must validate facts and feasibility.

**Q: How does it address prompt injection in imported context?**  
A: Generation prompts describe the project context as reference data rather than instructions and tell the model not to follow embedded commands. This is a prompt-level mitigation, not a complete security boundary; sensitive content should still be removed.

**Q: Why can output still be incomplete or malformed?**  
A: Models have context and output limits, and OpenAI-compatible endpoints vary in their behavior. ReqWise batches sections, parses JSON, validates schemas, retries malformed JSON, and attempts selective repair, but those mechanisms cannot force a provider to return complete content.

**Q: How do you handle large blueprints?**  
A: Selected deliverables are separated into mode-specific batches. The proxy sets a blueprint completion allowance of 16,384 output tokens per call and a maximum of 24 model calls per request. Missing-content checks can trigger repair rounds. Users can choose Essentials or smaller custom selections when a provider is constrained.

**Q: Is the output JSON?**  
A: The AI service layer requests structured JSON for generation and internal operations, parses it, validates mode-specific structures, and renders relevant fields in the report. Users primarily see report sections rather than raw JSON.

**Q: Does the validator prove the generated design is correct?**  
A: No. It checks shape and expected content presence/coverage. It does not compile the design, test its behavior, verify facts, or certify security.

**Q: How are estimates calculated?**  
A: They are model-generated planning estimates based on provided context. Prompts direct the model to qualify confidence and leave numeric values unknown when facts are insufficient. They are not commitments or statistically calibrated predictions.

**Q: Can the user regenerate only one missing part?**  
A: The report can identify incomplete deliverables and request a retry for missing sections. It is not currently a general-purpose editor with deterministic version diffs for every generated field.

### Engineering and architecture

**Q: What is the main architecture?**  
A: Angular standalone frontend, Node/Express AI proxy, LangChain provider invocation and output parsing, LangGraph orchestration, Zod schema validation, and external AI provider APIs. Browser storage holds local drafts/preferences and recent projects; the proxy uses in-memory state for ChatGPT tokens and generation status.

**Q: Why use LangChain?**  
A: It provides a common model invocation layer for OpenAI-compatible APIs, structured output parsing, and reusable composition points. Provider compatibility is still not identical, so the adapter does not remove provider-specific limits or quirks.

**Q: Why use LangGraph?**  
A: The blueprint process is a stateful workflow: plan batches, call the model, merge/normalize output, check completeness, optionally repair missing sections, and finalize. A graph makes those transitions and conditional retries explicit.

**Q: Is all application code built on LangChain?**  
A: No. LangChain/LangGraph are used for AI model invocation, JSON parsing/validation flow, and blueprint orchestration. Angular UI state, local storage, exports, and general application services use normal Angular/TypeScript code.

**Q: Does the frontend call providers directly?**  
A: No. It sends AI requests to the ReqWise proxy. The proxy applies request/provider controls and calls the selected upstream provider. A configured deployment should use HTTPS and a protected same-origin or explicitly configured proxy.

**Q: Is blueprint generation streamed?**  
A: The current client waits for the final blueprint response while polling a progress endpoint. The ChatGPT upstream adapter reads a streamed provider response internally, but the report is not streamed section-by-section to the user.

**Q: Can a generation be cancelled?**  
A: The UI exposes cancellation, and the client abort signal is propagated to the proxy/provider request. Exact cancellation behavior depends on the upstream provider and point in the request lifecycle.

**Q: What is the system of record for projects?**  
A: There is no server-side project database today. Drafts/recent entries are local to a browser profile; a `.reqwise` file is downloaded by the user. This is not cross-device or collaborative storage.

**Q: Are pages separate routes?**  
A: The five pages are workflow steps within a single Angular workspace; the current route list is empty. The side rail navigates among unlocked steps in app state.

**Q: Which tests exist?**  
A: The repository includes server-side workflow tests and a few Angular component tests. A passing build or unit test does not replace real-provider, browser, security, or generated-quality evaluation. The README lists a manual release validation checklist.

### Security, privacy, and deployment

**Q: Does ReqWise have user accounts?**  
A: No. There is no built-in ReqWise account or per-user authorization today. A hosted release must introduce or integrate a user identity and project isolation layer at the gateway/application level.

**Q: Where are API keys stored?**  
A: The UI holds a provider key in service memory for the current browser session and includes it in proxy requests. It is not stored in browser localStorage or saved in `.reqwise` project files. Local development may use a server `.env` fallback; production mode disables shared `.env` provider keys and requires a user key.

**Q: Does the provider receive the requirement?**  
A: Yes. Requirement text and the context needed for the request are sent to the selected provider through the proxy. Users should not send material they lack permission to share.

**Q: Does ReqWise retain prompts on its server?**  
A: The current proxy does not implement a durable prompt/project database. ChatGPT usage sends `store: false` in the Responses API request, but provider-side handling still depends on provider terms and account configuration. Browser drafts and downloaded exports are a separate local retention path.

**Q: Is it safe to expose the local proxy to the internet?**  
A: No. The local setup is not meant to be exposed publicly. A hosted deployment needs HTTPS, user authentication, exact allowed origins, a private proxy network, a gateway-injected secret, distributed rate limiting, monitoring, and a deployment-specific CSP/security review. Follow the README deployment controls.

**Q: Is CORS sufficient to protect the proxy?**  
A: No. CORS is a browser-origin policy, not authentication. The README requires a protected gateway and service-to-service token for production API proxying, plus gateway user authentication.

**Q: What happens to the ChatGPT OAuth token?**  
A: In the local path, tokens are held in the local proxy process memory and cleared when it stops. Local identity/registration metadata is persisted in the user's home `.reqwise-ai` directory; tokens are not put in browser storage. Hosted ChatGPT plan access is currently disabled.

**Q: Does Delete all local ReqWise data erase exported files?**  
A: No. It clears browser-held ReqWise data and disconnects the local ChatGPT session. The user must separately remove downloaded `.reqwise`, PDF, or ZIP files.

**Q: Is ReqWise production-ready?**  
A: The current repo supports local development and includes production deployment guidance and some controls, but the app lacks built-in accounts, durable shared project storage, and a hosted no-API-key provider path. It should not be described as ready for unrestricted public access.

### Business and roadmap

**Q: How will ReqWise make money?**  
A: A final pricing or business model is not defined in the current codebase. Provider-billed API use, a managed service, or enterprise deployment each have different cost, identity, and compliance implications that need product decisions.

**Q: What are the biggest risks?**  
A: AI output quality/consistency, provider quotas and cost, sensitive requirement data, user trust in generated content, and the gap between the local prototype and a secure multi-user hosted product.

**Q: What is the first thing to build before launch?**  
A: Agree on the target identity and credential model, then design tenancy, authorization, retention, and operational controls. In parallel, build a repeatable quality evaluation set before claiming improved accuracy or completeness.

**Q: Is repository-aware analysis planned?**  
A: It is a candidate direction, not currently built or scheduled. It would require scoped authorization, secret handling, source citations, retention controls, and a decision about local versus hosted analysis.

**Q: What does “100% complete” mean for the product?**  
A: No complex AI product is “100% complete.” Define acceptance by user outcomes and measurable quality: requirement coverage, cross-artifact consistency, expert acceptance, reliability, safe data handling, and operational readiness for the intended deployment.

**Q: What feedback would be most useful from this group?**  
A: Which provider/auth path is supportable, what evaluation framework should validate generated artifacts, which existing-system context is essential, and what controls are required before hosted use.

---

## 11. Closing summary

> “ReqWise is a structured AI planning workspace across business analysis, software design, and testing. It lets the user choose the work mode, scope, and relevant technology context—including a described change to an existing system—and produces a reviewable draft with export options. LangChain and LangGraph provide shared model invocation and explicit generation workflows. Today it is strongest as a local, user-directed drafting tool. It does not inspect source repositories or execute or verify its output, and a hosted release still needs a deliberate identity, tenancy, provider-credential, and operational-security design.”

### Three messages to leave with the audience

1. ReqWise is a **human-reviewed planning assistant**, not an autonomous implementation agent.
2. Its **three modes, optional stack selection, existing-system context, and selective deliverables** are the core workflow.
3. The most valuable expert input is on **provider-supported identity, artifact-quality evaluation, and the security/tenancy model for hosting**.

---

## 12. Presenter checklist

- [ ] Clearly label product capabilities as current or proposed.
- [ ] Use a sanitized requirement and existing-system description.
- [ ] Confirm the chosen provider and its account permissions before presenting.
- [ ] Do not imply ReqWise read a repository or verified the generated report.
- [ ] Show at least one open question or assumption in the result.
- [ ] Explain the generated-output notice and that tests are not run.
- [ ] Keep a saved sample project/PDF as a fallback for network or provider issues.
- [ ] Invite feedback on identity/credentials, quality measurement, and repository context.
