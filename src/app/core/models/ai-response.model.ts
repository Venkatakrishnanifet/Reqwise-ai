import { BlueprintModel } from './blueprint.model';
import { DeveloperDeliverablesModel } from './developer-deliverables.model';

export interface TesterDeliverablesModel {
  functionalTests: Array<{ id?: string; title: string; requirementRef?: string; priority?: string; preconditions?: string[]; testData?: unknown; steps?: string[]; expected?: string }>;
  negativeTests: Array<{ id?: string; title: string; requirementRef?: string; priority?: string; preconditions?: string[]; input?: string; steps?: string[]; expected?: string }>;
  boundaryTests: Array<{ id?: string; title: string; requirementRef?: string; priority?: string; preconditions?: string[]; boundary?: string; input?: string; steps?: string[]; expected?: string }>;
  apiTests: Array<{ id?: string; title?: string; requirementRef?: string; priority?: string; endpoint: string; method?: string; scenario?: string; preconditions?: string[]; headers?: unknown; request?: unknown; steps?: string[]; expectedStatus?: number; expected?: string }>;
  performanceTests: Array<{ id?: string; title: string; scenario?: string; workload?: string; measurements?: string[]; acceptanceCriteria?: string[] }>;
  testData: Array<{ name?: string; purpose?: string; records?: Array<{ field: string; value: string }> }>;
  regressionChecklist: Array<{ area?: string; requirementRef?: string; check?: string; procedure?: string[]; expected?: string; priority?: string }>;
  uatScenarios: Array<{ id?: string; scenario: string; actor?: string; preconditions?: string[]; steps?: string[]; expected?: string }>;
  defectTemplate: { title?: string; severity?: string; environment?: string; reproducibility?: string; steps?: string; expected?: string; actual?: string; evidence?: string };
}

export interface AiResponseModel {
  projectName: string;
  summary: string;
  improvedRequirement: string;
  openQuestions: string[];
  blueprint: BlueprintModel;
  developerDeliverables: DeveloperDeliverablesModel;
  testerDeliverables: TesterDeliverablesModel;
  incompleteSections?: string[];
  generationWarnings?: string[];
}
