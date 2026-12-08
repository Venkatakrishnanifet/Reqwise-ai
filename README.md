# ReqWise

ReqWise is a standalone Angular workspace for generating business, developer, and QA planning drafts with a provider chosen by the user. It supports new-system planning and changes to existing systems. It does not create ReqWise user accounts. Provider API keys are held in browser memory for the current session and sent to the configured AI proxy for each request; they are not persisted to browser storage. ChatGPT can instead be connected through local OAuth sign-in.

## Local development

Use Node.js 22.15 or newer. Install dependencies with `npm install`, then run the proxy and Angular app in separate terminals:

```bash
npm run start:ai-proxy
npm start
```

The Angular development server proxies `/api/**` to `http://127.0.0.1:3000` using `proxy.conf.json`. The proxy accepts requests from `http://localhost:4200` by default. The proxy starts Node with `--use-system-ca` so HTTPS requests trust certificates in the operating system store while retaining normal certificate validation. Groq, Cerebras, and Google Gemini use API keys entered in the ReqWise UI or optional server-side keys from a local `.env` file. An optional model ID override is stored separately for each provider; blank uses the ReqWise default.

For ChatGPT, choose **ChatGPT (your plan)** and select **Continue with ChatGPT**. ReqWise opens the OpenAI sign-in page and returns to the local app after authorization. Eligible accounts can then use their ChatGPT plan for generation. The local AI proxy must stay running. OAuth tokens stay in proxy process memory and are cleared when it stops; ReqWise persists only a local host identifier and OAuth client registration metadata in the user's home directory under `.reqwise-ai`.

## Deployment configuration

The built app sends AI requests to `/api/chat` by default, including full blueprint-generation workflows. Route that same-origin path to the AI proxy over HTTPS. To use a separate HTTPS proxy URL, set `window.REQWISE_API_URL` in `public/runtime-config.js` before the Angular bundle loads. The value is public configuration; never put provider secrets in that file.

In production, set `AI_PROXY_ALLOWED_ORIGINS` to the exact browser origins that may use the proxy and set `AI_PROXY_GATEWAY_TOKEN` to a randomly generated secret of at least 32 characters. The proxy rejects every `/api/*` request without the matching `X-ReqWise-Gateway-Token` header. Configure the reverse gateway to inject this secret on upstream requests, keep the proxy on a private network, and never put the token in browser code or `runtime-config.js`. The gateway must separately authenticate users (for example with the organization’s SSO); the shared gateway token is service-to-service protection, not per-user identity or authorization. The proxy handles CORS preflight only for the configured browser origins and rejects production requests without an allowed `Origin`; CORS itself is not authentication. ReqWise has no user accounts. In production, the proxy requires each request to include the user's provider API key; shared `.env` provider keys are disabled, and ChatGPT plan sign-in/usage is disabled. A hosted commercial release needs an eligible OpenAI partner integration or another supported user-controlled runtime.

The proxy binds to `127.0.0.1` locally and `0.0.0.0` in production by default; set `AI_PROXY_HOST` to override the bind address. Set `AI_PROXY_TRUST_PROXY_HOPS` only to the exact number of trusted reverse-proxy hops in front of ReqWise; leaving it at `0` ignores forwarded IP headers. Set `NG_ALLOWED_HOSTS` on the SSR host to a comma-separated list of exact public hostnames (without schemes or ports); startup rejects an empty list or wildcard to protect SSR from host-header/SSRF abuse. Configure a durable distributed rate limiter at the gateway; the built-in limiter is process-local and resets on restart. The Angular SSR host sets standard security headers and a default Content Security Policy in report-only mode. Review browser reports and enforce a deployment-specific CSP at the authenticated gateway after confirming Angular SSR and any configured provider proxy origins. This release is not ready for unrestricted public access without those gateway controls.

The proxy supports a local OpenAI-compatible model runtime, local ChatGPT plan sign-in, Groq, Cerebras, and Google Gemini. It validates request shape and size, applies a process-local per-IP request limit to AI generation, and times out slow upstream requests. The in-memory rate limit resets on restart and is not a substitute for a distributed limiter or user authentication. Do not expose the proxy publicly until it is behind suitable network controls and abuse protection. Google AI Pro subscription quota cannot be used by ReqWise through a consumer Google sign-in; the Google provider here is the Gemini API and uses a Gemini API key.

### Use a local model without an API key

New installations default to **Local model (no API key)**. Install and start an OpenAI-compatible local model runtime (the default endpoint is `http://127.0.0.1:11434/v1`), then select the exact model name available in that runtime under **Settings → AI provider → Model ID** and choose **Test local connection**. Alternatively, set `LOCAL_AI_BASE_URL` and `LOCAL_AI_MODEL` in the proxy environment and restart `npm run start:ai-proxy`; Settings can then leave Model ID blank. No provider API key is needed. With ReqWise, its proxy, and the model runtime all on the same machine, prompts are sent to that local runtime rather than an external AI provider. Model quality, generation speed, context length, and hardware needs depend on the model and your computer. Existing provider selections saved in browser storage are preserved; select Local model in Settings to switch.

For the production Compose stack, configure `LOCAL_AI_BASE_URL` to an endpoint reachable from inside the proxy container and `LOCAL_AI_MODEL` to an installed model name. The default Compose address targets a model runtime on the Docker host; that runtime must accept connections from Docker. Keep its port private and firewall-restricted. A remote or hosted local-model endpoint may incur costs and has its own data-handling policy.

## Production containers

The container setup runs the Angular SSR web app and the AI proxy as separate Node services. Nginx is the only service published to the host; it terminates HTTPS, requires an authenticated session through an external `oauth2-proxy`-compatible OIDC service, routes `/api/**` to the AI proxy, and injects the service-to-service gateway token. The web and AI proxy containers have no published host ports.

Before starting the stack:

1. Configure DNS and TLS certificates for the public ReqWise hostname. Set `REQWISE_TLS_CERT_FILE` and `REQWISE_TLS_KEY_FILE` to their absolute host paths.
2. Configure an `oauth2-proxy`-compatible service for your organization's OIDC identity provider. Its container must be reachable as `oauth2-proxy:4180` (or set `REQWISE_AUTH_UPSTREAM`) and provide the `/oauth2/auth`, `/oauth2/sign_in`, and `/oauth2/` routes. Join it to the Docker network named by `REQWISE_AUTH_NETWORK`.
3. Create that shared network, copy the environment template, and replace all example values. Keep the resulting env file outside source control:

```powershell
docker network create reqwise-auth
Copy-Item deploy/production.env.example deploy/production.env
node --input-type=module -e "import { randomBytes } from 'node:crypto'; console.log(randomBytes(32).toString('hex'))"
```

Put the generated random value into `AI_PROXY_GATEWAY_TOKEN`, set the actual hostname/origin and certificate paths, and connect the OIDC auth service to the same `reqwise-auth` Docker network with the alias `oauth2-proxy`. Then start the stack:

```bash
docker compose --env-file deploy/production.env -f compose.production.yaml config --quiet
docker compose --env-file deploy/production.env -f compose.production.yaml up --build -d
```

The gateway redirects HTTP to HTTPS and routes browser requests to the authenticated web app. API requests pass through the same authentication check; the gateway then adds `X-ReqWise-Gateway-Token` before forwarding them to the proxy. The token is not sent to browser code. The proxy validates `NG_ALLOWED_HOSTS`, the exact browser origin, and the injected token. The gateway's Nginx rate limit is per container; configure a durable distributed rate limit/WAF at the hosting edge before scaling or opening the service broadly.

The external identity service is a deployment dependency, not a ReqWise account system. ReqWise does not yet attach projects to an authenticated user or provide organization-level project authorization. The local ChatGPT sign-in path is disabled in production. A configured local model runtime can avoid API keys; hosted API providers still require the user's provider API key, and hosting these containers does not provide a provider-account login experience.

`.dockerignore` excludes local `.env` files, logs, dependencies, and build outputs from both image build contexts. Do not add credentials to Docker build arguments or image labels. Rebuild images after dependency/security updates and use your deployment platform's secret manager for production secrets.

## Project files and privacy

Saved `.reqwise` files contain project requirements, generated results, mode, and technology context. Recent project entries are stored locally in browser storage for convenience. Existing-system descriptions can be imported from Markdown, text, JSON, or YAML files, then reviewed before generation. Imported and entered project context is sent to the selected AI provider; remove credentials, personal data, and material you are not authorized to share. Treat exported files and browser profiles as sensitive project data. API keys are not included in saved project files.

Use **Settings → Privacy and local data → Delete all local ReqWise data** to remove ReqWise browser storage and disconnect the local ChatGPT session. This does not delete downloaded `.reqwise`, PDF, or starter-kit files.

## Output and execution boundaries

ReqWise generates planning drafts. It does not inspect a repository, execute generated code or SQL, run test cases, verify cloud configuration, publish work items, or prove security/compliance. Provider response limits and model behavior can still leave requested content incomplete; ReqWise retries and validates selected sections, but cannot guarantee model quality. Review generated requirements, assumptions, contracts, migration steps, and test plans with the responsible team before implementation.

## Build and tests

```bash
npm run build
npm test
```

`npm run test:server` runs the provider-independent LangGraph workflow checks. Before a release, also validate in a real browser: first-run without a provider, provider setup and failed connection, each of the three modes, cancel during an active generation, partial-output retry, refresh and draft recovery, local-data deletion, project import/export, PDF and starter-kit downloads, keyboard navigation, and narrow/mobile layouts. No browser automation runtime is currently installed in this repository.
