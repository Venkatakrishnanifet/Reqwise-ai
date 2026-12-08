export interface BlueprintModel {
  architecture?: string;
  businessAnalysis?: string;
  acceptanceCriteria?: Array<{ id: string; criterion: string; source?: string }>;
  stakeholders?: Array<{ name: string; role: string; responsibility: string }>;
  riskAssessment?: Array<{ risk: string; impact: string; mitigation: string }>;
  costTimeline?: {
    estimatedWeeks: number | null;
    teamSize: number | null;
    complexity: string;
    confidence?: string;
    estimateBasis?: string;
    phaseBreakdown?: Array<{ phase: string; weeks?: number | null; activities?: string[]; assumptions?: string[] }>;
    assumptions?: string[];
  };
  securityRecommendations?: Array<{ control: string; riskAddressed: string; implementation: string; priority: string }>;
  apiEndpoints: ApiEndpoint[];
  databaseTables: DatabaseTable[];
  sprintTasks: SprintTask[];
}

export interface ApiEndpoint {
  method: string;
  endpoint: string;
  purpose: string;
  request?: unknown;
  response?: unknown;
  statusCodes?: number[];
}

export interface DatabaseTable {
  name: string;
  purpose: string;
  fields?: Array<{ name: string; type: string; key?: string; nullable?: boolean; notes?: string }>;
  relationships?: Array<{ to: string; type: string; onDelete?: string }>;
}

export interface SprintTask {
  sprint?: string;
  title: string;
  description?: string;
  hours: number;
  dependencies?: string[];
  acceptanceCriteria?: string[];
}
