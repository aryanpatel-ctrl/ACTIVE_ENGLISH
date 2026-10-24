import { passageToHtml } from './shell-helpers';

/**
 * The passage HTML of one part, with the matching-headings drop zones spliced in. It is a pure
 * function of the part, and the exam screen re-renders every second and on every audio tick, so the
 * result is computed once per set of parts (see `passageHtmlByPart`).
 */
export function buildPassageHtml(part) {
  // One renderer for every passage. This used to splice its own
  // paragraphs inline, which flattened single newlines and so
  // could never render the data tables some passages carry.
  const source =
    part.section.cmsPassage?.htmlContent ||
    part.section.cms_passage?.html_content ||
    part.section.cms_html_content ||
    part.section.passageText ||
    part.section.passageHtml ||
    '';
  let html = passageToHtml(source);
  // Matching-headings turns {{qN}} in the passage into drop
  // zones. Only the reading shell ever had this; it was lost
  // when this component was based on the listening copy.
  const headingsQuestion = part.questions?.find(q => q.question.questionType === 'matching_headings')?.question;
  if (headingsQuestion && html) {
    const groupId = `cms-${(headingsQuestion.payload.blanks || []).map((b) => b.id).join('-') || 'summary'}`;

    // If passage HTML does not have placeholders yet, inject them above paragraphs
    if (!/\{\{q?\d+\}\}/i.test(html) && Array.isArray(headingsQuestion.payload.blanks) && headingsQuestion.payload.blanks.length > 0) {
      const hb = part.section.cmsPassage?.blocks?.find?.((b) => b.type === 'HeadingsList');
      const paras = hb?.config?.paragraphs;
      if (Array.isArray(paras) && paras.length > 0) {
        for (const p of paras) {
          const letter = String(p.label || '').replace(/Paragraph\s*/i, '').trim();
          if (!letter || letter.length > 2) continue;
          const qId = `q${p.number}`;
          const regexes = [
            new RegExp(`(<p>|\\n|<p><strong>|^)(${letter})([\\.:\\s<])`, 'i'),
            new RegExp(`(<p>|\\n|^)Paragraph\\s+(${letter})([\\.:\\s])`, 'i'),
            new RegExp(`(<p>|\\n|^)(${letter})\\s{2,}`, 'i'),
          ];
          for (const reg of regexes) {
            if (reg.test(html)) {
              html = html.replace(reg, (_m, prefix, ltr, suffix) => {
                return `<p>{{${qId}}}</p><p><strong>${ltr}</strong>${suffix}`;
              });
              break;
            }
          }
        }
      } else {
        headingsQuestion.payload.blanks.forEach((blank, idx) => {
          const letter = String.fromCharCode(65 + idx);
          const qId = `q${blank.id}`;
          const reg = new RegExp(`(<p>|\\n|<p><strong>|^)(${letter})([\\.:\\s<])`, 'i');
          if (reg.test(html)) {
            html = html.replace(reg, (_m, prefix, ltr, suffix) => {
              return `<p>{{${qId}}}</p><p><strong>${ltr}</strong>${suffix}`;
            });
          }
        });
      }
    }

    let blankIndex = 0;
    html = html.replace(/\{\{([^}]+)\}\}/g, () => {
      const blank = headingsQuestion.payload.blanks?.[blankIndex++];
      if (!blank) return '____';
      const displayNum = blank.id;
      const qId = blank.id;

      const escapeHtml = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      const escapeAttr = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

      return `
        <span class="ielts-reading-question-item headings-drop-zone-wrapper" style="display:block; margin-bottom: 0px; margin-top: 16px; width: 100%;">
          <span class="options-drop-zone dnd-zone" data-dnd-group="${escapeAttr(groupId)}" style="width: 100%; display: flex; margin: 0; padding: 8px; box-sizing: border-box;">
            <strong id="ielts-reading-question-number-${escapeAttr(displayNum)}" class="ielts-reading-question-number">${escapeHtml(displayNum)}</strong>
            <span class="dnd-drop-placeholder" style="flex: 1;">Drop heading here</span>
            <span class="dnd-drop-value" style="display: none; flex: 1;"></span>
            <input type="hidden" name="ielts_reading_answer_${escapeAttr(qId)}" id="ielts_reading_answer_${escapeAttr(groupId)}_${escapeAttr(qId)}" value="" />
          </span>
        </span>
      `;
    });

    // If the headings drop zone is wrapped in a paragraph by Quill, strip the bottom margin
    // so that it sits flush with the actual paragraph text beneath it.
    html = html.replace(
      /<p>\s*(<span class="ielts-reading-question-item headings-drop-zone-wrapper"[\s\S]*?<\/span>)\s*<\/p>/gi,
      '<p style="margin-bottom: 0px;">$1</p>'
    );
  }
  return html;
}
