import { ApiEndpoint } from './blueprint.model';

export interface ApiExampleModel {
  endpoint: string;
  description?: string;
  request?: unknown;
  response?: unknown;
}

export interface DeveloperDeliverablesModel {
  frontendStructure?: string;
  backendStructure?: string;
  databaseScript?: string;
  apiDesign: ApiEndpoint[];
  apiExamples: ApiExampleModel[];
}
