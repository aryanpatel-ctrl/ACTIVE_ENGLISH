export type AiAnnotationType = 'grammar' | 'vocabulary' | 'cohesion' | 'spelling';

export interface AiEvaluationAnnotation {
  type: AiAnnotationType;
  originalText: string;
  suggestion: string;
  explanation: string;
  startChar: number;
  endChar: number;
}

export interface AiEvaluationData {
  id: string;
  status: 'queued' | 'processing' | 'completed' | 'failed';
  taskAchievement: number;
  coherenceCohesion: number;
  lexicalResource: number;
  grammarAccuracy: number;
  overallBand: number;
  generalFeedback: string | null;
  strengths: string[] | null;
  weaknesses: string[] | null;
  annotations: AiEvaluationAnnotation[] | null;
  rewrittenEssay: string | null;
  modelUsed: string;
}
