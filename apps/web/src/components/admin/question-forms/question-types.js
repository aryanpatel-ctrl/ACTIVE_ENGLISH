import { AlignLeft, CheckCircle2, CheckSquare, FileQuestion, LayoutGrid, ListFilter, Table as TableIcon } from 'lucide-react';

/**
 * The block types an author can add to a passage or a listening part (docs/IMPROVEMENT_PLAN.md 6.1).
 * One list; only the label and the one-line description are worded for the skill.
 */
const BLOCK_TYPES = [
  {
    type: 'TrueFalseNotGiven',
    icon: CheckCircle2,
    reading: { label: 'True / False / Not Given', desc: 'Factual statement verification based strictly on passage text' },
    listening: { label: 'True / False / Not Given', desc: 'Audio statement verification based on speaker dialogue' },
  },
  {
    type: 'YesNoNotGiven',
    icon: CheckCircle2,
    reading: { label: 'Yes / No / Not Given', desc: 'Author opinion and claim identification' },
    listening: { label: 'Yes / No / Not Given', desc: 'Identify claims and opinions of the speakers' },
  },
  {
    type: 'MultipleChoice',
    icon: FileQuestion,
    reading: { label: 'Multiple Choice (Single)', desc: 'Select 1 correct option from A, B, C, or D' },
    listening: { label: 'Multiple Choice (Single)', desc: 'Select 1 correct option from A, B, C, or D' },
  },
  {
    type: 'CheckboxMultipleChoice',
    icon: CheckSquare,
    reading: { label: 'Checkbox Multiple Choice', desc: 'Select TWO or THREE correct letters (e.g. Choose TWO from A–E)' },
    listening: { label: 'Checkbox Multiple Choice', desc: 'Select TWO or THREE correct letters (e.g. Choose TWO from A–E)' },
  },
  {
    type: 'MatchingTable',
    icon: LayoutGrid,
    reading: { label: 'Matching Features / People', desc: 'Match statements to people, theories, or paragraph letters' },
    listening: { label: 'Matching Features / Locations', desc: 'Match statements to locations, speakers, or facilities' },
  },
  {
    type: 'HeadingsList',
    icon: ListFilter,
    reading: { label: 'Matching Headings', desc: 'Match Roman numeral headings (i–x) to paragraphs' },
    listening: { label: 'Matching Headings / Topics', desc: 'Match topic headings to conversation sections' },
  },
  {
    type: 'TableCompletion',
    icon: TableIcon,
    reading: { label: 'Table Completion', desc: 'Structured spreadsheet table with embedded {{q1}} blanks' },
    listening: { label: 'Table Completion', desc: 'Structured audio table notes with embedded {{q1}} blanks' },
  },
  {
    type: 'FillInTheBlanks',
    icon: AlignLeft,
    reading: { label: 'Fill In The Blanks (Notes)', desc: 'Text or note completion using {{q1}}, {{q2}} placeholder blanks' },
    listening: { label: 'Fill In The Blanks (Form / Notes)', desc: 'Form completion or lecture notes with {{q1}}, {{q2}} blanks' },
  },
  {
    type: 'DragAndDropSummary',
    icon: LayoutGrid,
    reading: { label: 'Drag & Drop Summary', desc: 'Summary completion from a word bank of lettered tokens' },
    listening: { label: 'Drag & Drop Summary', desc: 'Summary completion from a word bank of lettered options' },
  },
];

/** `skill` is 'reading' or 'listening'. */
export function questionTypesFor(skill) {
  return BLOCK_TYPES.map((entry) => ({ type: entry.type, icon: entry.icon, ...entry[skill] }));
}
