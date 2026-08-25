#!/usr/bin/env python3
"""
Convert engnovate Cambridge Academic Reading HTML (+ JS answer keys)
into our PTP-compatible JSON so the same mapper/primitives can render them.

Usage:
  python3 scripts/engnovate_to_ptp.py
"""

from __future__ import annotations

import json
import re
from pathlib import Path

from bs4 import BeautifulSoup, NavigableString, Tag

ROOT = Path(__file__).resolve().parents[1]
OUT_DIR = ROOT / "content" / "reading"

# (id, title, html_path, js_path)
PAPERS = [
    (
        "cam-c21-t1",
        "Cambridge IELTS 21 Academic Reading Test 1",
        ROOT / "reference/engnovate/html/cambridge-ielts-21-academic-reading-test-1.html",
        ROOT / "ielts21/single_ielts_reading_test1.js",
    ),
    (
        "cam-c20-t1",
        "Cambridge IELTS 20 Academic Reading Test 1",
        ROOT / "reference/engnovate/html/cambridge-ielts-20-academic-reading-test-1.html",
        ROOT / "ielts20/single_ielts_reading_test1.js",
    ),
    (
        "cam-c20-t2",
        "Cambridge IELTS 20 Academic Reading Test 2",
        ROOT / "reference/engnovate/html/cambridge-ielts-20-academic-reading-test-2.html",
        ROOT / "ielts20/single_ielts_reading_test2.js",
    ),
    (
        "cam-c20-t3",
        "Cambridge IELTS 20 Academic Reading Test 3",
        ROOT / "reference/engnovate/html/cambridge-ielts-20-academic-reading-test-3.html",
        ROOT / "ielts20/single_ielts_reading_test3.js",
    ),
    (
        "cam-c20-t4",
        "Cambridge IELTS 20 Academic Reading Test 4",
        ROOT / "reference/engnovate/html/cambridge-ielts-20-academic-reading-test-4.html",
        ROOT / "ielts20/single_ielts_reading_test4.js",
    ),
]


def clean(text: str) -> str:
    return re.sub(r"\s+", " ", (text or "").replace("\xa0", " ")).strip()


def part_for(n: int) -> int:
    if n <= 13:
        return 1
    if n <= 26:
        return 2
    return 3


def parse_answers(js_path: Path) -> dict[int, list[str]]:
    """Extract localAnswers[n].correct (+ correct_alt) from engnovate JS."""
    text = js_path.read_text(encoding="utf-8", errors="ignore")
    m = re.search(r"const\s+localAnswers\s*=\s*\{", text)
    if not m:
        raise ValueError(f"No localAnswers in {js_path}")
    start = m.end() - 1
    # brace match
    depth = 0
    end = None
    for i, ch in enumerate(text[start:], start):
        if ch == "{":
            depth += 1
        elif ch == "}":
            depth -= 1
            if depth == 0:
                end = i + 1
                break
    if end is None:
        raise ValueError(f"Unclosed localAnswers in {js_path}")
    blob = text[start:end]

    out: dict[int, list[str]] = {}
    for qm in re.finditer(
        r"(\d+)\s*:\s*\{([^{}]*(?:\{[^{}]*\}[^{}]*)*)\}",
        blob,
        re.S,
    ):
        num = int(qm.group(1))
        body = qm.group(2)
        correct = re.search(r"correct:\s*'((?:\\'|[^'])*)'", body)
        if not correct:
            correct = re.search(r'correct:\s*"((?:\\"|[^"])*)"', body)
        if not correct:
            continue
        accepted = [correct.group(1).encode().decode("unicode_escape")]
        alt = re.search(r"correct_alt:\s*'((?:\\'|[^'])*)'", body)
        if not alt:
            alt = re.search(r'correct_alt:\s*"((?:\\"|[^"])*)"', body)
        if alt:
            accepted.append(alt.group(1).encode().decode("unicode_escape"))
        out[num] = accepted
    if len(out) < 30:
        raise ValueError(f"Only {len(out)} answers in {js_path}")
    return out


def html_to_md_passage(transcript: Tag) -> tuple[str, str]:
    sub = transcript.select_one(".ielts-reading-passage-subhead")
    title = clean(sub.get_text(" ", strip=True)) if sub else "Passage"
    chunks: list[str] = []
    if title:
        chunks.append(f"## **{title}**\n")

    for el in transcript.children:
        if not isinstance(el, Tag):
            continue
        if el.name == "p":
            cls = el.get("class") or []
            if "ielts-reading-passage-subhead" in cls:
                continue
            text = clean(el.get_text(" ", strip=True))
            if not text:
                continue
            if "spend about 20 minutes" in text.lower():
                continue
            # Preserve leading bold letter labels (A / B / …)
            chunks.append(text + "\n")
        elif el.name in {"h1", "h2", "h3", "h4"}:
            chunks.append(clean(el.get_text(" ", strip=True)) + "\n")
        elif el.name in {"ul", "ol"}:
            for li in el.find_all("li", recursive=False):
                chunks.append(f"- {clean(li.get_text(' ', strip=True))}\n")

    body = "\n".join(c.rstrip() for c in chunks if c.strip())
    return title, body.strip() + "\n"


def replace_blank_spans(node: Tag) -> str:
    """Serialize node text, replacing question blanks with (N)."""
    parts: list[str] = []

    def walk(n: Tag | NavigableString, is_root: bool = False):
        if isinstance(n, NavigableString):
            parts.append(str(n))
            return
        if not isinstance(n, Tag):
            return
        cls = n.get("class") or []
        # Replace drop-zones / nested blank wrappers — never the root item itself.
        if not is_root and (
            "options-drop-zone" in cls
            or "heading-drop-zone" in cls
            or "ielts-reading-question-item" in cls
        ):
            num_el = n.select_one(".ielts-reading-question-number")
            if not num_el:
                num_el = n.find("strong")
            num = clean(num_el.get_text()) if num_el else "?"
            parts.append(f" ({num}) ")
            return
        if n.name == "br":
            parts.append("\n")
            return
        if n.name == "strong" and "ielts-reading-question-number" in cls:
            return
        if n.name == "input":
            return
        for child in n.children:
            walk(child, False)

    walk(node, True)
    text = "".join(parts)
    text = re.sub(r"[ \t]+", " ", text)
    text = re.sub(r" *\n *", "\n", text)
    return text.strip()


def notes_lines_from_wrapper(wrap: Tag) -> tuple[str | None, list[str], str]:
    """Return (title, notes_lines, instruction)."""
    instruction_parts: list[str] = []
    title = None
    lines: list[str] = []

    for child in wrap.children:
        if not isinstance(child, Tag):
            continue
        if child.name == "p":
            # skip if only blank
            if child.select_one(".ielts-reading-question-item, input"):
                lines.append(replace_blank_spans(child))
                continue
            text = clean(child.get_text(" ", strip=True))
            if not text:
                continue
            low = text.lower()
            if low.startswith("complete the") or low.startswith("choose ") or low.startswith("write "):
                instruction_parts.append(text)
            elif child.find("strong") and len(text) < 120 and not title:
                # first short strong paragraph often title
                title = text
                lines.append(f"**{text}**")
            elif child.find("strong") and len(text) < 80:
                lines.append(f"**{text}**")
            else:
                lines.append(replace_blank_spans(child) if child.select(".ielts-reading-question-item") else text)
        elif child.name == "ul":
            for li in child.find_all("li", recursive=False):
                lines.append("• " + replace_blank_spans(li))
        elif child.name == "ol":
            for li in child.find_all("li", recursive=False):
                lines.append(replace_blank_spans(li))
        elif child.name == "table":
            # flatten table cells as lines with blanks
            for tr in child.find_all("tr"):
                cells = [replace_blank_spans(td) for td in tr.find_all(["td", "th"])]
                lines.append(" | ".join(c for c in cells if c))

    instruction = " ".join(instruction_parts) if instruction_parts else "Complete the notes below."
    # title: first ** line without blanks
    if not title:
        for line in lines:
            if line.startswith("**") and "(" not in line:
                title = line.strip("* ").strip()
                break
    return title, lines, instruction


def extract_group_range(heading: str) -> tuple[int, int] | None:
    m = re.search(r"Questions?\s+(\d+)\s*[-–—]\s*(\d+)", heading, re.I)
    if m:
        return int(m.group(1)), int(m.group(2))
    m = re.search(r"Questions?\s+(\d+)\b", heading, re.I)
    if m:
        n = int(m.group(1))
        return n, n
    return None


def detect_instruction_type(instruction: str) -> str:
    low = instruction.lower()
    if "yes" in low and "not given" in low and "true" not in low:
        return "yes_no_not_given"
    if "true" in low and "not given" in low:
        return "true_false_not_given"
    if "list of headings" in low or "correct heading" in low:
        return "list_of_headings"
    if "which section contains" in low or "which paragraph contains" in low:
        return "matching_information"
    if "complete the notes" in low:
        return "note_completion"
    if "complete the summary" in low and "list of words" in low:
        return "summary_list"
    if "complete the summary" in low:
        return "summary_typed"
    if "complete the table" in low:
        return "table_completion"
    if "flow-chart" in low or "flowchart" in low:
        return "flowchart"
    if "complete the sentences" in low:
        return "sentence_completion"
    if "choose the correct letter" in low:
        return "multiple_choice"
    if "diagram" in low or "label the" in low:
        return "diagram"
    return "unknown"


def parse_radio_items(questions_div: Tag, instruction: str, group_heading: str, answers: dict) -> list[dict]:
    qtype = detect_instruction_type(instruction)
    if qtype not in {"true_false_not_given", "yes_no_not_given", "multiple_choice"}:
        qtype = "multiple_choice"

    out = []
    for item in questions_div.select(":scope > .ielts-reading-question-item"):
        num_els = item.select(".ielts-reading-question-number")
        if not num_els:
            continue
        nums = [int(clean(n.get_text())) for n in num_els]
        # statement
        span = item.find("span")
        statement = clean(span.get_text(" ", strip=True)) if span else ""
        for n in nums:
            statement = re.sub(rf"^{n}\s*", "", statement).strip()
            statement = re.sub(rf"\b{n}\b", "", statement).strip()
        statement = clean(statement)

        options = []
        inputs = item.select(".ielts-reading-option input")
        is_multi = any(i.get("type") == "checkbox" for i in inputs) or any(
            i.get("data-limit") for i in inputs
        )
        for opt in item.select(".ielts-reading-option"):
            letter_el = opt.select_one(".ielts-reading-option-letter")
            letter = clean(letter_el.get_text()) if letter_el else ""
            inp = opt.find("input")
            value = (inp.get("value") if inp else None) or letter
            spans = [s for s in opt.find_all("span") if "option-letter" not in " ".join(s.get("class") or [])]
            label_text = clean(spans[-1].get_text()) if spans else clean(value)
            options.append({"code": letter or value, "label": label_text or value})

        values = {o["code"].upper() for o in options} | {o["label"].upper() for o in options}
        if {"TRUE", "FALSE", "NOT GIVEN"} <= values or ({"TRUE", "FALSE"} <= values and "NOT GIVEN" in values):
            qtype = "true_false_not_given"
        elif {"YES", "NO", "NOT GIVEN"} <= values:
            qtype = "yes_no_not_given"
        elif is_multi:
            qtype = "multiple_choice"

        for num in nums:
            qd: dict = {
                "statement": statement,
                "title": statement,
                "group_heading": group_heading,
            }
            if qtype == "multiple_choice" or is_multi:
                qd["options"] = options
                qtype_use = "multiple_choice"
            else:
                qtype_use = qtype
            out.append(
                {
                    "number": num,
                    "part": part_for(num),
                    "instruction": instruction,
                    "question_type_code": qtype_use,
                    "question_data": qd,
                    "accepted": answers.get(num, ["?"]),
                }
            )
    return out


def parse_drop_zone_items(
    questions_div: Tag,
    content: Tag | None,
    instruction: str,
    group_heading: str,
    answers: dict,
) -> list[dict]:
    """Sentence endings / matching from list using drop zones."""
    bank = []
    # Bank: dnd panel after content/questions, or lettered paragraphs in content
    search_root = questions_div.parent if questions_div.parent else questions_div
    for panel in search_root.select(".dnd-panel, .options-dnd-panel"):
        for card in panel.select(".dnd-card"):
            val = card.get("data-value") or ""
            letter_el = card.select_one(".dnd-label")
            text_el = card.select_one(".dnd-text")
            letter = clean(letter_el.get_text()).rstrip(".") if letter_el else val
            label = clean(text_el.get_text()) if text_el else ""
            bank.append({"code": letter or val, "label": label or letter or val})
        if bank:
            break
    if not bank and content:
        # A-G list in content paragraphs
        for p in content.find_all(["p", "li"]):
            t = clean(p.get_text(" ", strip=True))
            m = re.match(r"^([A-G])[.\s]+(.+)$", t)
            if m:
                bank.append({"code": m.group(1), "label": m.group(2)})

    out = []
    for item in questions_div.select(".ielts-reading-question-item"):
        num_el = item.select_one(".ielts-reading-question-number")
        if not num_el:
            continue
        if not item.select_one(".options-drop-zone, .heading-drop-zone"):
            continue
        num = int(clean(num_el.get_text()))
        stem = replace_blank_spans(item)
        stem = re.sub(r"^•\s*", "", stem)
        out.append(
            {
                "number": num,
                "part": part_for(num),
                "instruction": instruction,
                "question_type_code": "multiple_choice",
                "question_data": {
                    "blank_label": str(num),
                    "prefix": stem,
                    "statement": stem,
                    "group_heading": group_heading,
                    "options": bank,
                    "notes_lines": [stem]
                    + [f"{o['code']} {o['label']}" for o in bank],
                },
                "accepted": answers.get(num, ["?"]),
            }
        )
    return out


def parse_list_of_headings(
    questions_div: Tag,
    content: Tag | None,
    instruction: str,
    group_heading: str,
    answers: dict,
    rng: tuple[int, int] | None,
) -> list[dict]:
    bank = []
    for panel in questions_div.select(".dnd-panel, .heading-dnd-panel"):
        for card in panel.select(".dnd-card"):
            val = card.get("data-value") or ""
            letter_el = card.select_one(".dnd-label")
            text_el = card.select_one(".dnd-text")
            letter = clean(letter_el.get_text()).rstrip(".") if letter_el else val
            label = clean(text_el.get_text()) if text_el else ""
            bank.append({"code": letter or val, "label": label or letter or val})
    if not bank and content:
        # roman headings in instruction block: i. text ii. text
        blob = content.get_text(" ", strip=True)
        for m in re.finditer(
            r"\b((?:x|ix|viii|vii|vi|v|iv|iii|ii|i)|[A-L])\.\s+([^.][^.]*?)(?=\s+(?:(?:x|ix|viii|vii|vi|v|iv|iii|ii|i)|[A-L])\.|$)",
            blob,
            re.I,
        ):
            bank.append({"code": m.group(1), "label": clean(m.group(2))})

    # Items: prefer drop zones; else synthesize Section A.. for range
    items = []
    for item in questions_div.select(".ielts-reading-question-item"):
        num_el = item.select_one(".ielts-reading-question-number")
        if not num_el:
            continue
        num = int(clean(num_el.get_text()))
        label = clean(re.sub(rf"^{num}\s*", "", item.get_text(" ", strip=True)))
        label = re.sub(r"Drop answer here", "", label, flags=re.I).strip() or f"Section {chr(64 + (num - (rng[0] if rng else num) + 1))}"
        items.append((num, label))

    if not items and rng:
        start, end = rng
        for i, num in enumerate(range(start, end + 1)):
            items.append((num, f"Section {chr(ord('A') + i)}"))

    out = []
    for num, label in items:
        out.append(
            {
                "number": num,
                "part": part_for(num),
                "instruction": instruction,
                "question_type_code": "list_of_headings",
                "question_data": {
                    "statement": label,
                    "title": label,
                    "group_heading": group_heading,
                    "options": bank,
                },
                "accepted": answers.get(num, ["?"]),
            }
        )
    return out


def parse_matching_table(questions_div: Tag, instruction: str, group_heading: str, answers: dict) -> list[dict]:
    table = questions_div.select_one("table.ielts-reading-matching-table")
    if not table:
        return []
    headers = [clean(th.get_text()) for th in table.select("thead th")]
    headers = [h for h in headers if h]
    out = []
    for tr in table.select("tbody tr"):
        num_el = tr.select_one(".ielts-reading-question-number")
        if not num_el:
            continue
        num = int(clean(num_el.get_text()))
        label_cell = tr.select_one(".ielts-reading-matching-question-cell")
        label = clean(label_cell.get_text(" ", strip=True)) if label_cell else ""
        label = re.sub(rf"^{num}\s*", "", label).strip()
        options = [{"code": h, "label": h} for h in headers]
        out.append(
            {
                "number": num,
                "part": part_for(num),
                "instruction": instruction,
                "question_type_code": "matching_information"
                if "section contains" in instruction.lower() or "paragraph contains" in instruction.lower()
                else "matching_table",
                "question_data": {
                    "statement": label,
                    "title": label,
                    "group_heading": group_heading,
                    "options": options,
                },
                "accepted": answers.get(num, ["?"]),
            }
        )
    return out


def parse_text_blanks_from_wrapper(
    wrap: Tag,
    instruction: str,
    group_heading: str,
    answers: dict,
    qtype_code: str,
) -> list[dict]:
    title, lines, instr = notes_lines_from_wrapper(wrap)
    if instr and instr != "Complete the notes below.":
        instruction = instr if not instruction else instruction
    # Find blank numbers in lines
    nums = []
    for line in lines:
        for m in re.finditer(r"\((\d+)\)", line):
            nums.append(int(m.group(1)))
    nums = sorted(set(nums))
    out = []
    for num in nums:
        out.append(
            {
                "number": num,
                "part": part_for(num),
                "instruction": instruction,
                "question_type_code": qtype_code,
                "question_data": {
                    "blank_label": str(num),
                    "notes_title": title,
                    "notes_lines": lines,
                    "group_heading": group_heading,
                    "prefix": next((ln for ln in lines if f"({num})" in ln), f"({num})"),
                },
                "accepted": answers.get(num, ["?"]),
            }
        )
    return out


def parse_summary_list(
    content: Tag,
    questions_div: Tag,
    instruction: str,
    group_heading: str,
    answers: dict,
) -> list[dict]:
    wrap = content.select_one(".ielts-reading-section-content-wrapper") or content
    title, lines, _ = notes_lines_from_wrapper(wrap) if wrap.name else (None, [], "")
    # If wrap parsing failed, build from questions_div text with drop zones
    if not lines:
        # summary text may live in content paragraphs with drop zones
        lines = []
        for p in content.find_all("p"):
            if p.select_one(".options-drop-zone, .ielts-reading-question-item"):
                lines.append(replace_blank_spans(p))
            else:
                t = clean(p.get_text(" ", strip=True))
                if t and not t.lower().startswith(("complete the", "choose ", "write ")):
                    if p.find("strong") and len(t) < 100 and not title:
                        title = t
                    lines.append(t if not p.find("strong") else f"**{t}**")

    # Bank from dnd panel (search nearby)
    bank = []
    panel = content.find_next("div", class_=re.compile(r"dnd-panel"))
    # stay before next h2
    if panel:
        for card in panel.select(".dnd-card"):
            val = card.get("data-value") or ""
            label_el = card.select_one(".dnd-text")
            letter_el = card.select_one(".dnd-label")
            letter = clean(letter_el.get_text()).rstrip(".") if letter_el else val
            label = clean(label_el.get_text()) if label_el else ""
            bank.append({"code": letter or val, "label": label or letter or val})

    # Also parse bank lines packed in notes
    nums = sorted({int(m.group(1)) for ln in lines for m in re.finditer(r"\((\d+)\)", ln)})
    out = []
    for num in nums:
        qd = {
            "blank_label": str(num),
            "notes_title": title,
            "notes_lines": lines
            + ([f"{o['code']} {o['label']}" for o in bank] if bank else []),
            "group_heading": group_heading,
            "options": bank,
            "prefix": next((ln for ln in lines if f"({num})" in ln), f"({num})"),
        }
        out.append(
            {
                "number": num,
                "part": part_for(num),
                "instruction": instruction,
                "question_type_code": "multiple_choice",
                "question_data": qd,
                "accepted": answers.get(num, ["?"]),
            }
        )
    return out


def parse_sentence_items(questions_div: Tag, instruction: str, group_heading: str, answers: dict) -> list[dict]:
    out = []
    # Prefer list items with blanks
    items = questions_div.select("li") or questions_div.select(".ielts-reading-question-item")
    seen = set()
    for item in items:
        num_el = item.select_one(".ielts-reading-question-number")
        if not num_el:
            continue
        num = int(clean(num_el.get_text()))
        if num in seen:
            continue
        seen.add(num)
        stem = replace_blank_spans(item)
        stem = re.sub(rf"\({num}\)", "………", stem)
        out.append(
            {
                "number": num,
                "part": part_for(num),
                "instruction": instruction,
                "question_type_code": "sentence_completion",
                "question_data": {
                    "blank_label": str(num),
                    "prefix": stem,
                    "statement": stem,
                    "group_heading": group_heading,
                },
                "accepted": answers.get(num, ["?"]),
            }
        )
    return out


def convert_paper(paper_id: str, title: str, html_path: Path, js_path: Path) -> dict:
    html = html_path.read_text(encoding="utf-8", errors="ignore")
    soup = BeautifulSoup(html, "html.parser")
    answers = parse_answers(js_path)

    parts = []
    for tr in soup.select(".ielts-reading-transcript"):
        part_n = int(tr.get("data-part-number") or len(parts) + 1)
        ptitle, passage = html_to_md_passage(tr)
        parts.append({"part": part_n, "title": ptitle, "passage_md": passage})
    parts.sort(key=lambda p: p["part"])

    questions: list[dict] = []
    h2s = soup.select("h2.ielts-reading-question-section-heading")
    for h2 in h2s:
        heading = clean(re.sub(r"Practice this section only.*", "", h2.get_text(" ", strip=True), flags=re.I))
        rng = extract_group_range(heading)
        content = None
        qdiv = None
        for sib in h2.next_siblings:
            if isinstance(sib, Tag) and sib.name == "h2" and "ielts-reading-question-section-heading" in (sib.get("class") or []):
                break
            if not isinstance(sib, Tag):
                continue
            cls = sib.get("class") or []
            if "ielts-reading-question-section-content" in cls:
                content = sib
            if "ielts-reading-questions" in cls:
                qdiv = sib

        instruction = ""
        if content:
            instr_bits = []
            for p in content.find_all("p"):
                if p.select_one(".ielts-reading-question-item, input, .options-drop-zone"):
                    continue
                t = clean(p.get_text(" ", strip=True))
                if not t:
                    continue
                low = t.lower()
                # Title / DnD chrome must not pollute IELTS instructions.
                if low.startswith("drag and drop"):
                    continue
                if p.find("strong") and len(t) < 100 and not low.startswith(
                    ("complete", "choose", "write", "do the", "reading passage", "look at", "match", "which")
                ):
                    continue
                instr_bits.append(t)
            instruction = " ".join(instr_bits)

        kind = detect_instruction_type(instruction)

        # Notes / summary typed / table / flowchart inside wrapper
        wrap = None
        if content:
            wrap = content.select_one(".ielts-reading-section-content-wrapper")

        group_qs: list[dict] = []

        if wrap and (
            kind in {"note_completion", "summary_typed", "table_completion", "flowchart", "sentence_completion"}
            or (wrap.select_one("input[type=text]") and not wrap.select_one(".options-drop-zone"))
        ):
            code = {
                "note_completion": "sentence_completion",
                "summary_typed": "sentence_completion",
                "table_completion": "table_completion",
                "flowchart": "sentence_completion",
                "sentence_completion": "sentence_completion",
            }.get(kind, "sentence_completion")
            group_qs = parse_text_blanks_from_wrapper(wrap, instruction, heading, answers, code)
            if kind == "table_completion" or wrap.select_one("table"):
                table = wrap.select_one("table")
                if table and group_qs:
                    headers = [clean(th.get_text()) for th in table.select("tr:first-child th, thead th")]
                    rows = []
                    body_rows = table.select("tbody tr") or table.select("tr")[1:]
                    for tr in body_rows:
                        rows.append([replace_blank_spans(td) for td in tr.find_all(["td", "th"])])
                    for q in group_qs:
                        q["question_type_code"] = "table_completion"
                        q["question_data"]["table"] = {"headers": headers, "rows": rows}
                        q["question_data"]["notes_lines"] = [
                            f"## {group_qs[0]['question_data'].get('notes_title') or ''}"
                        ]

        elif kind == "list_of_headings" or (
            qdiv and qdiv.select_one(".heading-dnd-panel, .heading-drop-zone")
        ):
            group_qs = parse_list_of_headings(qdiv or content, content, instruction, heading, answers, rng)

        elif kind == "summary_list" or (
            content and content.select_one(".options-drop-zone") and "list of" in instruction.lower()
        ):
            group_qs = parse_summary_list(content, qdiv or content, instruction, heading, answers)

        elif qdiv and qdiv.select_one("table.ielts-reading-matching-table"):
            group_qs = parse_matching_table(qdiv, instruction, heading, answers)

        elif qdiv and qdiv.select_one(".options-drop-zone"):
            group_qs = parse_drop_zone_items(qdiv, content, instruction, heading, answers)

        elif qdiv and qdiv.select_one(".ielts-reading-option"):
            group_qs = parse_radio_items(qdiv, instruction, heading, answers)

        elif qdiv and (qdiv.select_one("input[type=text]") or qdiv.select_one("li .ielts-reading-question-item")):
            group_qs = parse_sentence_items(qdiv, instruction, heading, answers)

        elif wrap and wrap.select_one(".options-drop-zone"):
            group_qs = parse_summary_list(content or wrap, qdiv or wrap, instruction, heading, answers)

        elif content and content.select_one(".options-drop-zone"):
            group_qs = parse_summary_list(content, qdiv or content, instruction, heading, answers)

        else:
            if content and content.select_one("input[type=text]"):
                w = content.select_one(".ielts-reading-section-content-wrapper") or content
                group_qs = parse_text_blanks_from_wrapper(
                    w, instruction, heading, answers, "sentence_completion"
                )

        questions.extend(group_qs)

    # Deduplicate by number (keep richest)
    by_num: dict[int, dict] = {}
    for q in questions:
        n = q["number"]
        prev = by_num.get(n)
        if not prev or len(json.dumps(q)) > len(json.dumps(prev)):
            by_num[n] = q

    # Fill missing numbers from answers with stub if needed
    missing = [n for n in range(1, 41) if n not in by_num]
    if missing:
        print(f"  ! {paper_id}: missing questions {missing}")

    final_qs = [by_num[n] for n in sorted(by_num)]
    types = sorted({q["question_type_code"] for q in final_qs})

    return {
        "schema_version": 1,
        "id": f"{paper_id}-reading",
        "title": title,
        "module": "reading",
        "duration_minutes": 60,
        "render_mode": "archive",
        "metadata": {
            "source": "engnovate_cambridge",
            "types_label": ", ".join(types),
            "sort_order": 2000 + (1 if "c21" in paper_id else 100) + int(paper_id[-1]),
        },
        "parts": parts,
        "questions": final_qs,
    }


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    for paper_id, title, html_path, js_path in PAPERS:
        if not html_path.exists():
            print(f"SKIP {paper_id}: missing {html_path}")
            continue
        if not js_path.exists():
            print(f"SKIP {paper_id}: missing {js_path}")
            continue
        print(f"Converting {paper_id}…")
        paper = convert_paper(paper_id, title, html_path, js_path)
        # Source-level strict checks before write
        nums = {q["number"] for q in paper["questions"]}
        missing = [n for n in range(1, 41) if n not in nums]
        if missing:
            raise SystemExit(f"FATAL {paper_id}: missing questions {missing}")
        bad_ans = [q["number"] for q in paper["questions"] if not q.get("accepted") or q["accepted"] == ["?"]]
        if bad_ans:
            raise SystemExit(f"FATAL {paper_id}: missing answers for {bad_ans}")
        for part in paper["parts"]:
            if len(part.get("passage_md") or "") < 200:
                raise SystemExit(f"FATAL {paper_id}: passage {part['part']} too short")
        out = OUT_DIR / f"{paper_id}.json"
        out.write_text(json.dumps(paper, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        print(
            f"  → {out.name}: {len(paper['questions'])} questions, "
            f"{len(paper['parts'])} passages"
        )


if __name__ == "__main__":
    main()
