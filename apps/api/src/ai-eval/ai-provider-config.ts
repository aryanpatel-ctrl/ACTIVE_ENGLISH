/**
 * Whether a real AI evaluator is configured, using the same rule as AiEvalService when it picks its
 * provider. Without one the service falls back to a mock that returns a fixed band whatever the
 * student wrote. That is fine while developing; it must never decide a student's mock result.
 */
export function hasRealAiProvider(env: NodeJS.ProcessEnv = process.env): boolean {
  const provider = (env.AI_PROVIDER || 'gemini').toLowerCase();
  if (env.GEMINI_API_KEY) return true;
  if (provider === 'claude' && env.ANTHROPIC_API_KEY) return true;
  return provider === 'openai' && Boolean(env.OPENAI_API_KEY);
}

/** Bands from the mock provider are accepted outside production only. */
export function mockAiBandsAllowed(env: NodeJS.ProcessEnv = process.env): boolean {
  return (env.NODE_ENV ?? 'development') !== 'production';
}
