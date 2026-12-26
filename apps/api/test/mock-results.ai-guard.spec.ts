import { describe, expect, it } from 'vitest';
import { hasRealAiProvider, mockAiBandsAllowed } from '../src/ai-eval/ai-provider-config';

/**
 * Without an AI key the evaluator falls back to a mock that returns a fixed band whatever the
 * student wrote. It may be used while developing, but never to decide a real mock result.
 */
describe('AI provider configuration', () => {
  it('knows whether a real provider is set, by the rule the evaluator uses', () => {
    expect(hasRealAiProvider({})).toBe(false);
    expect(hasRealAiProvider({ GEMINI_API_KEY: 'k' })).toBe(true);
    expect(hasRealAiProvider({ AI_PROVIDER: 'openai', OPENAI_API_KEY: 'k' })).toBe(true);
    expect(hasRealAiProvider({ OPENAI_API_KEY: 'k' })).toBe(false); // gemini is the default provider
    expect(hasRealAiProvider({ AI_PROVIDER: 'mock', GEMINI_API_KEY: '' })).toBe(false);
  });

  it('allows mock bands outside production only', () => {
    expect(mockAiBandsAllowed({ NODE_ENV: 'production' })).toBe(false);
    expect(mockAiBandsAllowed({ NODE_ENV: 'development' })).toBe(true);
    expect(mockAiBandsAllowed({})).toBe(true);
  });
});
