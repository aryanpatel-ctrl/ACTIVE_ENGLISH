import DOMPurify from 'isomorphic-dompurify';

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
const CONFIG = {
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

DOMPurify.addHook('afterSanitizeAttributes', (node) => {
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
 * @param {unknown} html
 * @returns {string} safe HTML, or '' when there is nothing to render
 */
export function sanitizeHtml(html) {
  if (html == null) return '';
  const input = String(html);
  if (!input) return '';
  return DOMPurify.sanitize(input, CONFIG);
}

export default sanitizeHtml;
