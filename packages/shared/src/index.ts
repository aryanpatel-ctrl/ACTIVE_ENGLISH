export { UserRole, USER_ROLES, isUserRole, portalPathForRole } from './roles';
export type {
  AuthUser,
  LoginRequest,
  AuthTokens,
  LoginResponse,
  ApiErrorBody,
} from './auth';
export {
  QuestionPrimitive,
  QUESTION_PRIMITIVES,
  IELTS_TYPE_TO_PRIMITIVE,
} from './question-primitives';
export type { OfficialIeltsQuestionType } from './question-primitives';
export {
  questionPayloadSchema,
  studentAnswerSchema,
  parseQuestionPayload,
  safeParseQuestionPayload,
} from './question-payload';
export type { QuestionPayload, StudentAnswer } from './question-payload';
export {
  countCmsQuestions,
  renumberCmsBlocks,
  renumberCmsBlocksWithPassage,
  cmsBlocksToQuestions,
  cmsBlocksEnvelopeSchema,
  defaultCmsBlockConfig,
  fixBlankSpacing,
  stripLeadingQuestionNumbers,
  scrubCmsBlocksForStudent,
  findMissingAnswerKeys,
  findOverfullMultiSelect,
  findUnmatchedAnswerKeys,
} from './cms-blocks';
export type { CmsBlock, CmsBlockType, CmsMappedQuestion } from './cms-blocks';
export { getAnswerSheetSlots } from './ptp-mapper';
export { normalizeAnswerText, textsMatch, sameStringSet, idsMatch, expandAcceptedAnswers } from './answer-match';
export { gradeQuestion, marksPossibleForPayload } from './grading';
export type { GradeQuestionResult } from './grading';
export {
  scaleToOutOf40,
  readingBandFromRaw,
  listeningBandFromRaw,
  bandFromSkill,
  averageIeltsBands,
  roundIeltsBand,
  writingBandFromTasks,
} from './band-scores';
export type {
  AiAnnotationType,
  AiEvaluationAnnotation,
  AiEvaluationData,
} from './ai-eval';

