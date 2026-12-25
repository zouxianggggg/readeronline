import type { ReplacementRule } from '../types';

export function applyReplacementRules(
  text: string,
  rules: ReplacementRule[],
  bookId: string
): string {
  if (!text || rules.length === 0) return text;
  let result = text;
  for (const rule of rules) {
    if (!rule.enabled || !rule.pattern) continue;
    if (rule.bookId && rule.bookId !== bookId) continue;
    try {
      if (rule.isRegex) {
        const regex = new RegExp(rule.pattern, 'g');
        result = result.replace(regex, rule.replacement);
      } else {
        result = result.split(rule.pattern).join(rule.replacement);
      }
    } catch {
      // Ignore malformed user regex gracefully
    }
  }
  return result;
}
