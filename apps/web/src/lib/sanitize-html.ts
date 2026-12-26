import DOMPurify from 'isomorphic-dompurify';
import type { Config } from 'dompurify';

// CMS rich text (Quill) is authored by admin/faculty and rendered into the exam
// shell with dangerouslySetInnerHTML. Without sanitising, any authoring account
// could store markup that runs in a student's session — and because the CSRF
// cookie is deliberately readable by JS (double-submit), that is enough to act
// as the victim.
//
// DOMPurify's defaults already keep everything authors actually use — inline
// styles, ql-* classes, images, tables, lists, headings, links — and strip the
// usual surface (script/iframe/object/embed, on* handlers, javascript: hrefs).
// We stay on those defaults rather than hand-rolling an allowlist that would
// quietly drop formatting existing papers rely on, and close the two gaps the
// defaults leave open for this particular page.
const CONFIG: Config = {
  ADD_ATTR: ['target'],
  ALLOW_DATA_ATTR: true,
  // A passage never needs a form, and inside an exam page one pointing at an
  // attacker's host is an answer-exfil route. The drag-drop markup uses a bare
  // <input type="hidden"> with no wrapping <form>, so this costs us nothing.
  FORBID_TAGS: ['form', 'button', 'base'],
  FORBID_ATTR: ['formaction', 'action', 'ping'],
};

// DOMPurify keeps the style attribute as-is. Legacy CSS script vectors are not
// exploitable in current browsers, but they have no business in a passage —
// drop the attribute only when it carries one, so ordinary styling survives.
const UNSAFE_CSS = /javascript:|vbscript:|expression\s*\(/i;

DOMPurify.addHook('afterSanitizeAttributes', (node: Element) => {
  const style = node.getAttribute?.('style');
  if (style && UNSAFE_CSS.test(style)) {
    node.removeAttribute('style');
  }
});

/**
 * Sanitise CMS-authored HTML before it is injected into the DOM.
 * Always sanitise the authored *content*, never app-generated structure
 * (drop zones, hidden inputs) — that markup is built from escaped values
 * already and the exam JS binds to it.
 *
 */
// The exam re-renders on every keystroke and the same passage text comes through here each time.
// Cleaning is pure, so a given text is cleaned once and remembered (oldest forgotten past the cap).
const MEMO_MAX = 500;
const memo = new Map<string, string>();

export function sanitizeHtml(html: unknown): string {
  if (html == null) return '';
  const input = String(html);
  if (!input) return '';
  const hit = memo.get(input);
  if (hit !== undefined) return hit;
  const clean = DOMPurify.sanitize(input, CONFIG);
  if (memo.size >= MEMO_MAX) memo.delete(memo.keys().next().value as string);
  memo.set(input, clean);
  return clean;
}

export default sanitizeHtml;
