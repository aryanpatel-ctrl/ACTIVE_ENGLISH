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
  CMS_BLOCK_TYPES,
  countCmsQuestions,
  renumberCmsBlocks,
  cmsBlocksToQuestions,
  defaultCmsBlockConfig,
  normalizeCmsBlock,
} from './cms-blocks';
export type { CmsBlock, CmsBlockType, CmsMappedQuestion, CmsConvertOptions } from './cms-blocks';
export { mapPtpQuestion, mapPtpPaper, dedupePtpQuestions, getAnswerSheetSlots } from './ptp-mapper';
export type { PtpPaper, PtpQuestion, PtpPart, MappedPtpQuestion } from './ptp-mapper';
export { finalizePtpPaper } from './ptp-finalize';
export type { FinalizeIssue, FinalizeResult } from './ptp-finalize';
export {
  CAMBRIDGE_GOLDEN_PAPERS,
  CAMBRIDGE_ALLOWED_PRIMITIVES,
  CAMBRIDGE_ALLOWED_QUESTION_TYPES,
  validateCambridgeFormat,
} from './cambridge-format';
export type { CambridgeLockEntry, CambridgeLockFile } from './cambridge-format';
export { normalizeAnswerText, textsMatch, sameStringSet, idsMatch, expandAcceptedAnswers } from './answer-match';
export { gradeQuestion, marksPossibleForPayload } from './grading';
export type { GradeQuestionResult } from './grading';
export {
  scaleToOutOf40,
  readingBandFromRaw,
  listeningBandFromRaw,
  bandFromSkill,
} from './band-scores';
