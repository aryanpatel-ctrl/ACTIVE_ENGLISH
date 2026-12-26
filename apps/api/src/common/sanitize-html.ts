import DOMPurify from 'isomorphic-dompurify';

/**
 * Cleans CMS rich text (Quill) before it is stored. The web app cleans again when it draws the
 * text; keep this policy the same as apps/web/src/lib/sanitize-html.ts so what is stored is what
 * would be shown. DOMPurify's defaults keep what authors use (inline styles, ql-* classes, images,
 * tables, lists, links) and strip script, iframes, event handlers and javascript: links. On top of
 * that: no forms or buttons (an answer-exfil route inside an exam page) and no base tag.
 */
const CONFIG = {
  ADD_ATTR: ['target'],
  ALLOW_DATA_ATTR: true,
  FORBID_TAGS: ['form', 'button', 'base'],
  FORBID_ATTR: ['formaction', 'action', 'ping'],
};

const UNSAFE_CSS = /javascript:|vbscript:|expression\s*\(/i;

DOMPurify.addHook('afterSanitizeAttributes', (node: Element) => {
  const style = node.getAttribute?.('style');
  if (style && UNSAFE_CSS.test(style)) node.removeAttribute('style');
});

export function sanitizeHtml(html: unknown): string {
  if (html == null) return '';
  const input = String(html);
  if (!input) return '';
  return DOMPurify.sanitize(input, CONFIG);
}

/**
 * Cleans the rich-text parts of authored blocks. Only `templates` (HTML drawn in the exam) is
 * touched: instructions and answers are plain text, and cleaning them would turn "R&D" into
 * "R&amp;D" in a place that does not decode it.
 */
export function sanitizeBlocks(blocks: unknown): unknown[] {
  if (!Array.isArray(blocks)) return [];
  return blocks.map((block) => {
    const b = block as { config?: Record<string, unknown> };
    const templates = b?.config?.templates;
    if (!Array.isArray(templates)) return block;
    return { ...b, config: { ...b.config, templates: templates.map((t) => (typeof t === 'string' ? sanitizeHtml(t) : t)) } };
  });
}
