export interface AiEvaluationAnnotation {
  type: 'grammar' | 'vocabulary' | 'cohesion' | 'spelling';
  originalText: string;
  suggestion: string;
  explanation: string;
  startChar: number;
  endChar: number;
}

export interface AiEvaluationInput {
  taskType: 'task1' | 'task2';
  promptText: string;
  chartImageUrl?: string | null;
  essayText: string;
  wordCount: number;
}

export interface AiEvaluationOutput {
  taskAchievement: number;
  coherenceCohesion: number;
  lexicalResource: number;
  grammarAccuracy: number;
  overallBand: number;
  generalFeedback: string;
  strengths: string[];
  weaknesses: string[];
  annotations: AiEvaluationAnnotation[];
  rewrittenEssay: string;
}

export interface IAiProvider {
  /** Stored on each evaluation so results are attributed to the right engine. */
  readonly providerName: 'gemini' | 'openai' | 'claude' | 'mock';
  evaluateEssay(input: AiEvaluationInput): Promise<{
    output: AiEvaluationOutput;
    tokensUsed: number;
    modelUsed: string;
  }>;
}
