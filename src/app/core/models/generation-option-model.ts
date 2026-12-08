export interface GenerationOptionModel {

  id:
    | 'analysis'
    | 'summary'
    | 'risk'
    | 'stakeholders'
    | 'cost'
    | 'sprint'
    | 'architecture'
    | 'api'
    | 'database'
    | 'security'
    | 'frontend'
    | 'backend'
    | 'sql'
    | 'examples'
    // Tester Mode
    | 'testCases'
    | 'negative'
    | 'boundary'
    | 'apiTesting'
    | 'performance'
    | 'testData'
    | 'regression'
    | 'uat'
    | 'defects';

  title: string;

  icon: string;

  selected: boolean;

}
