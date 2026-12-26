import type {
  AiEvaluationAnnotation,
  AiEvaluationOutput,
} from './interfaces/ai-provider.interface';

const ANNOTATION_TYPES: ReadonlySet<string> = new Set([
  'grammar',
  'vocabulary',
  'cohesion',
  'spelling',
]);

const MAX_LIST_ITEMS = 20;
const MAX_ANNOTATIONS = 100;
const MAX_SHORT_TEXT = 1_000;
const MAX_LONG_TEXT = 20_000;

/** A model reply that cannot be trusted enough to store as an evaluation. */
export class InvalidAiOutputError extends Error {
  constructor(message: string) {
    super(`AI evaluation output rejected: ${message}`);
    this.name = 'InvalidAiOutputError';
  }
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

/** 0-9 in half-band steps; models often answer 6.25 or "7". */
function toBand(value: unknown, field: string): number {
  const n = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  if (typeof n !== 'number' || !Number.isFinite(n)) {
    throw new InvalidAiOutputError(`${field} is not a number`);
  }
  return Math.round(Math.min(9, Math.max(0, n)) * 2) / 2;
}

function toText(value: unknown, max: number): string {
  return typeof value === 'string' ? value.slice(0, max) : '';
}

function toStringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((v): v is string => typeof v === 'string' && v.trim() !== '')
    .slice(0, MAX_LIST_ITEMS)
    .map((v) => v.slice(0, MAX_SHORT_TEXT));
}

function toAnnotations(value: unknown, essayLength: number): AiEvaluationAnnotation[] {
  if (!Array.isArray(value)) return [];
  const out: AiEvaluationAnnotation[] = [];
  for (const raw of value) {
    const a = asRecord(raw);
    const type = a.type;
    const start = Number(a.startChar);
    const end = Number(a.endChar);
    // Drop an annotation we cannot place on the essay rather than fail the
    // whole evaluation over it.
    if (typeof type !== 'string' || !ANNOTATION_TYPES.has(type)) continue;
    if (!Number.isInteger(start) || !Number.isInteger(end)) continue;
    if (start < 0 || end <= start || end > essayLength) continue;
    out.push({
      type: type as AiEvaluationAnnotation['type'],
      originalText: toText(a.originalText, MAX_SHORT_TEXT),
      suggestion: toText(a.suggestion, MAX_SHORT_TEXT),
      explanation: toText(a.explanation, MAX_SHORT_TEXT),
      startChar: start,
      endChar: end,
    });
    if (out.length >= MAX_ANNOTATIONS) break;
  }
  return out;
}

/**
 * Turn whatever a model returned into a safe AiEvaluationOutput, or throw
 * InvalidAiOutputError. The four criterion bands are required; everything else
 * is optional and defaults to empty. Bands are clamped to 0-9 and rounded to
 * half bands, so an out-of-range or fractional reply can never be stored as an
 * official-looking band.
 */
export function parseAiEvaluationOutput(
  raw: unknown,
  essayLength: number,
): AiEvaluationOutput {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new InvalidAiOutputError('reply is not a JSON object');
  }
  const o = raw as Record<string, unknown>;

  const taskAchievement = toBand(o.taskAchievement, 'taskAchievement');
  const coherenceCohesion = toBand(o.coherenceCohesion, 'coherenceCohesion');
  const lexicalResource = toBand(o.lexicalResource, 'lexicalResource');
  const grammarAccuracy = toBand(o.grammarAccuracy, 'grammarAccuracy');

  // The overall band is the mean of the four criteria; use that when the model
  // leaves it out.
  const overallBand =
    o.overallBand == null
      ? Math.round(
          ((taskAchievement + coherenceCohesion + lexicalResource + grammarAccuracy) / 4) * 2,
        ) / 2
      : toBand(o.overallBand, 'overallBand');

  return {
    taskAchievement,
    coherenceCohesion,
    lexicalResource,
    grammarAccuracy,
    overallBand,
    generalFeedback: toText(o.generalFeedback, MAX_LONG_TEXT),
    strengths: toStringList(o.strengths),
    weaknesses: toStringList(o.weaknesses),
    annotations: toAnnotations(o.annotations, essayLength),
    rewrittenEssay: toText(o.rewrittenEssay, MAX_LONG_TEXT),
  };
}
