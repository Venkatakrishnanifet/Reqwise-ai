export interface ProjectContextModel {

  workType: 'new' | 'existing';
  existingSystemOverview: string;
  existingComponents: string;
  changeConstraints: string;

  language: string;

  // Developer
  /** Optional independently selected stack areas. Empty technology fields mean unspecified. */
  frontend: string;
  backend: string;
  database: string;
  cloud: string;
  authentication: string;
  architecture: string[];

  // Tester
  testingType: string;
  automationFramework: string;
  apiTestingTool: string;
  performanceTool: string;
  reportingTool: string;

}
