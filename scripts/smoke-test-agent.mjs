const BASE_URL = (process.env.REQWISE_BASE_URL || 'http://127.0.0.1:3000').replace(/\/+$/, '');
const DEMO_PROJECT = 'ReqWise Smoke Demo';
const DEMO_SLUG = 'reqwise-smoke-demo';

async function request(path, options = {}) {
  const res = await fetch(`${BASE_URL}${path}`, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options
  });
  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    json = { raw: text };
  }
  if (!res.ok) {
    throw new Error(`${options.method || 'GET'} ${path} failed (${res.status}): ${json.error || text}`);
  }
  return json;
}

async function main() {
  console.log(`\n[1/5] Checking agent status at ${BASE_URL}...`);
  const status = await request('/api/agent/status');
  console.log(`  OK: model=${status.model}, runtime=${status.runtime}, ready=${status.ready}`);
  if (!status.ready) throw new Error('Agent reports ready=false. Check .env REQWISE_LLM_API_KEY and REQWISE_LLM_MODEL.');

  console.log('\n[2/5] Running Clarification Gate (/api/agent/clarify)...');
  const clarify = await request('/api/agent/clarify', {
    method: 'POST',
    body: JSON.stringify({
      mode: 'developer',
      projectName: DEMO_PROJECT,
      requirement: 'Users submit leave requests with date ranges and reason; managers approve or reject them with audit logs.',
      context: { workType: 'new', frontend: 'Angular', backend: 'Node.js', database: 'PostgreSQL' },
      inspectRepo: false
    })
  });
  console.log(`  OK: ${clarify.questions?.length ?? 0} questions returned.`);

  const lockedAnswers = (clarify.questions || []).slice(0, 3).map(q => ({
    id: q.id,
    question: q.question,
    answer: q.recommendedDefault || q.options?.[0] || 'Standard team policy'
  }));

  console.log('\n[3/5] Previewing Workspace Artifacts (/api/agent/artifacts/preview)...');
  const sampleBlueprint = {
    projectName: DEMO_PROJECT,
    summary: 'Employee leave submission and manager approval workflow with audit trail.',
    blueprint: {
      acceptanceCriteria: [
        { id: 'AC-01', criterion: 'Employee submits a leave request with valid startDate <= endDate.', source: 'Requirement' },
        { id: 'AC-02', criterion: 'Manager approves or rejects a pending request and records an audit entry.', source: 'Requirement' }
      ],
      apiEndpoints: [
        {
          method: 'POST',
          endpoint: '/api/leave-requests',
          purpose: 'Create a leave request',
          authentication: 'Bearer JWT',
          requestBody: { startDate: '2026-12-15', endDate: '2026-12-16', reason: 'Personal' },
          responseBody: { id: 'lr_01', status: 'pending' },
          statusCodes: ['201', '400', '401']
        }
      ],
      sprintTasks: [
        {
          sprint: 'Sprint 1',
          title: 'Implement leave request submission endpoint',
          description: 'Validate date range and persist leave request.',
          hours: 4,
          acceptanceCriteria: ['AC-01']
        }
      ]
    }
  };

  const preview = await request('/api/agent/artifacts/preview', {
    method: 'POST',
    body: JSON.stringify({
      projectName: DEMO_PROJECT,
      requirement: 'Employee leave request & manager approval.',
      blueprint: sampleBlueprint,
      context: { workType: 'new', frontend: 'Angular', backend: 'Node.js', database: 'PostgreSQL', clarifications: lockedAnswers }
    })
  });
  console.log(`  OK: ${preview.files.length} files prepared (${preview.files.map(f => f.path).join(', ')})`);

  console.log('\n[4/5] Writing spec files to workspace (/api/agent/artifacts/apply)...');
  const subset = preview.files
    .filter(f => f.path.startsWith(`specs/${DEMO_SLUG}/`))
    .map(f => ({ path: f.path, content: f.content }));
  const applied = await request('/api/agent/artifacts/apply', {
    method: 'POST',
    body: JSON.stringify({ files: subset })
  });
  console.log(`  OK: ${applied.written.length} written, ${applied.skipped.length} unchanged.`);

  console.log('\n[5/5] Verifying Implementation & Drift Check (/api/agent/verify)...');
  const verified = await request('/api/agent/verify', {
    method: 'POST',
    body: JSON.stringify({
      projectName: DEMO_PROJECT,
      slug: DEMO_SLUG,
      acceptanceCriteria: sampleBlueprint.blueprint.acceptanceCriteria,
      includeGitDiff: true,
      runTypecheck: false,
      runTests: false,
      inspectRepo: true
    })
  });
  console.log(`  OK: overallStatus=${verified.overallStatus}, criteria evaluated=${verified.criteria?.length ?? 0}`);
  for (const c of verified.criteria || []) {
    console.log(`    - ${c.id}: ${c.status}`);
  }

  console.log('\nALL 5 END-TO-END CHECKS PASSED.');
  console.log(`(Cleanup: delete specs/${DEMO_SLUG}/ when finished testing.)\n`);
}

main().catch(err => {
  console.error('\nSMOKE TEST FAILED:', err.message);
  process.exit(1);
});