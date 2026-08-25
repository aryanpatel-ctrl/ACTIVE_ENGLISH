#!/usr/bin/env python3
"""Generate two original IELTS-style Listening papers (40 Q, 4 parts).

These match the *question-type mix* of Cambridge Academic Listening Tests 3 and 4
(form/notes, choose TWO, MCQ, matching from a box, lecture notes) with original
question scenarios. Audio is copied from user-provided Cambridge IELTS 21 MP3s.
"""

from __future__ import annotations

import json
import shutil
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT_DIR = ROOT / "content" / "listening"
AUDIO_DIR = ROOT / "apps" / "web" / "public" / "audio" / "listening"
SOURCE_AUDIO_DIR = ROOT / "audio"

# demo-l-001 follows Test 4 structure; demo-l-002 follows Test 3 structure.
AUDIO_SOURCES = {
    "demo-l-001": [
        "cambridge-ielts-21-academic-listening-test-4-1.mp3",
        "cambridge-ielts-21-academic-listening-test-4-2.mp3",
        "cambridge-ielts-21-academic-listening-test-4-3.mp3",
        "cambridge-ielts-21-academic-listening-test-4-4.mp3",
    ],
    "demo-l-002": [
        "cambridge-ielts-21-academic-listening-test-3-1.mp3",
        "cambridge-ielts-21-academic-listening-test-3-2.mp3",
        "cambridge-ielts-21-academic-listening-test-3-3.mp3",
        "cambridge-ielts-21-academic-listening-test-3-4.mp3",
    ],
}


def probe_duration_seconds(path: Path) -> int:
    try:
        out = subprocess.check_output(
            [
                "ffprobe",
                "-v",
                "error",
                "-show_entries",
                "format=duration",
                "-of",
                "default=noprint_wrappers=1:nokey=1",
                str(path),
            ],
            text=True,
        ).strip()
        return max(1, int(round(float(out))))
    except (OSError, subprocess.CalledProcessError, ValueError):
        return 0


def sync_part_audio(paper_id: str, part: dict) -> None:
    src_name = AUDIO_SOURCES[paper_id][part["part"] - 1]
    src = SOURCE_AUDIO_DIR / src_name
    dest = AUDIO_DIR / f"{paper_id}-p{part['part']}.mp3"
    if not src.is_file():
        raise FileNotFoundError(f"Missing audio source: {src}")
    AUDIO_DIR.mkdir(parents=True, exist_ok=True)
    shutil.copy2(src, dest)
    part["audio_url"] = f"/audio/listening/{dest.name}"
    part["duration_seconds"] = probe_duration_seconds(dest)


def q(
    number: int,
    part: int,
    *,
    instruction: str,
    code: str,
    accepted: list[str],
    statement: str | None = None,
    group: str,
    options: list[dict] | None = None,
    notes_title: str | None = None,
    notes_lines: list[str] | None = None,
    prefix: str | None = None,
) -> dict:
    data: dict = {
        "group_heading": group,
        "title": statement or f"Question {number}",
        "statement": statement or f"Question {number}",
        "blank_label": str(number),
    }
    if options:
        data["options"] = options
    if notes_title:
        data["notes_title"] = notes_title
    if notes_lines:
        data["notes_lines"] = notes_lines
    if prefix:
        data["prefix"] = prefix
    return {
        "number": number,
        "part": part,
        "instruction": instruction,
        "question_type_code": code,
        "question_data": data,
        "accepted": accepted,
    }


def letters(codes: list[str], labels: dict[str, str] | None = None) -> list[dict]:
    out = []
    for code in codes:
        label = (labels or {}).get(code, code)
        out.append({"code": code, "label": label})
    return out


def paper_one() -> dict:
    """Type mix of Academic Listening Test 4: notes, TWO x2, matching 6, MCQ x3, matching 7, notes 10."""
    notes1_instr = (
        "Complete the form below. Write ONE WORD ONLY for each answer."
    )
    notes1_title = "Riverside Library — visitor survey"
    notes1_lines = [
        "Visitor survey",
        "Name: Jordan (1)",
        "How they arrived today: by (2)",
        "Main reason for visit: collect a reserved (3)",
        "Also planning to: join a (4) club",
        "Item to collect after repair: a (5)",
        "Preferred weekday to visit: (6)",
        "Likes the staff (service is excellent)",
        "Too many shops selling (7)",
        "Would like more places to buy (8)",
        "Favourite feature of the new building: the (9)",
        "Thinks the new (10) is unnecessary",
    ]
    answers1 = [
        "Ellis",
        "bicycle",
        "novel",
        "chess",
        "laptop",
        "Tuesday",
        "coffee",
        "maps",
        "garden",
        "cinema",
    ]

    qs = []
    for i, ans in enumerate(answers1, start=1):
        qs.append(
            q(
                i,
                1,
                instruction=notes1_instr,
                code="sentence_completion",
                accepted=[ans],
                statement=f"Blank {i}",
                group="Questions 1-10",
                notes_title=notes1_title,
                notes_lines=notes1_lines,
            )
        )

    two_a = (
        "Choose TWO letters, A-E.\n"
        "In which TWO areas did Maya promote her studio last year?"
    )
    opts_a = {
        "A": "the Skills Hub",
        "B": "the Maker Zone",
        "C": "the Quiet Lounge",
        "D": "the Welcome Desk",
        "E": "the Mentoring Wall",
    }
    for n, acc in ((11, "C"), (12, "E")):
        qs.append(
            q(
                n,
                2,
                instruction=two_a,
                code="multiple_choice",
                accepted=[acc],
                statement=two_a.split("\n", 1)[-1],
                group="Questions 11-12",
                options=letters(list("ABCDE"), opts_a),
            )
        )

    two_b = (
        "Choose TWO letters, A-E.\n"
        "Which TWO facts are given about exhibitor discounts?"
    )
    opts_b = {
        "A": "They are available to every staff member.",
        "B": "They cover food and clothing.",
        "C": "A minimum spend of £400 is required.",
        "D": "Family members may also use them.",
        "E": "The percentage saved never changes.",
    }
    for n, acc in ((13, "A"), (14, "B")):
        qs.append(
            q(
                n,
                2,
                instruction=two_b,
                code="multiple_choice",
                accepted=[acc],
                statement=two_b.split("\n", 1)[-1],
                group="Questions 13-14",
                options=letters(list("ABCDE"), opts_b),
            )
        )

    match_speakers = (
        "Which topic will each speaker focus on?\n"
        "Choose SIX answers from the box and write the correct letter, A-G. "
        "NB You may use any letter more than once. "
        "A. Helping people find work "
        "B. Personal obstacles outside work "
        "C. Rapid unexpected growth "
        "D. Working across several countries "
        "E. Recovering from a cash shortage "
        "F. Changing a company as markets shift "
        "G. Giving profits to community projects"
    )
    speakers = [
        (15, "Priya Shah", "C"),
        (16, "Owen Blake", "G"),
        (17, "Lina Ortega", "D"),
        (18, "Marcus Reed", "A"),
        (19, "Hannah Cole", "F"),
        (20, "Ibrahim Ndiaye", "B"),
    ]
    box_ag = letters(list("ABCDEFG"))
    for n, name, acc in speakers:
        qs.append(
            q(
                n,
                2,
                instruction=match_speakers,
                code="matching_table",
                accepted=[acc],
                statement=name,
                group="Questions 15-20",
                options=box_ag,
            )
        )

    mcqs = [
        (
            21,
            "What are both students worried about in their presentation?",
            "finding enough real examples",
            {
                "A": "finishing before the deadline",
                "B": "finding enough real examples",
                "C": "inventing completely new designs",
            },
            "B",
        ),
        (
            22,
            "They decide to focus the assignment on housing for",
            "mixed-age households",
            {
                "A": "people living alone",
                "B": "older residents only",
                "C": "mixed-age households",
            },
            "C",
        ),
        (
            23,
            "They agree urban housing demand should mainly be met by",
            "building upwards in apartment blocks",
            {
                "A": "converting empty shops",
                "B": "building upwards in apartment blocks",
                "C": "shrinking individual rooms",
            },
            "B",
        ),
    ]
    for n, stem, _t, labels, acc in mcqs:
        instr = f"Choose the correct letter, A, B or C.\n{stem}"
        qs.append(
            q(
                n,
                3,
                instruction=instr,
                code="multiple_choice",
                accepted=[acc],
                statement=stem,
                group=f"Questions 21-23",
                options=letters(list("ABC"), labels),
            )
        )

    match_dev = (
        "What opinion is given about each development?\n"
        "Choose SEVEN answers from the box and write the correct letter, A-I. "
        "A. This might create needless worry. "
        "B. City residents would benefit most. "
        "C. Young people would find this hard. "
        "D. This would be better for the environment. "
        "E. This could spark new ideas. "
        "F. This might cause neighbourhood tension. "
        "G. Retired neighbours could work on this together. "
        "H. Some people would gain while others would struggle. "
        "I. This would work for current and new household members."
    )
    developments = [
        (24, "rooftop gardens", "B"),
        (25, "shared work rooms", "E"),
        (26, "moveable walls", "I"),
        (27, "health-tracking bathroom mirrors", "A"),
        (28, "bike stores with chargers", "D"),
        (29, "keeping cars at the edge of the site", "H"),
        (30, "shared vegetable beds", "G"),
    ]
    for n, label, acc in developments:
        qs.append(
            q(
                n,
                3,
                instruction=match_dev,
                code="matching_table",
                accepted=[acc],
                statement=label,
                group="Questions 24-30",
                options=letters(list("ABCDEFGHI")),
            )
        )

    notes4_instr = (
        "Complete the notes below. Write ONE WORD ONLY for each answer."
    )
    notes4_lines = [
        "Music after surgery — lecture notes",
        "Patients may dislike changes to their daily (31)",
        "Pain is still mainly treated with (32)",
        "A review looked at nearly 100 (33)",
        "Music chosen by patients usually had a (34) quality",
        "Sound was often delivered through music (35)",
        "Listeners reported little or no (36)",
        "Records showed they needed less (37)",
        "Benefits were strongest when patients were (38)",
        "Researchers think music works as a (39)",
        "A later study will test the best (40)",
    ]
    answers4 = [
        "routine",
        "medicine",
        "trials",
        "calming",
        "pillows",
        "anxiety",
        "medication",
        "awake",
        "distraction",
        "volume",
    ]
    for i, ans in enumerate(answers4, start=31):
        qs.append(
            q(
                i,
                4,
                instruction=notes4_instr,
                code="sentence_completion",
                accepted=[ans],
                statement=f"Blank {i}",
                group="Questions 31-40",
                notes_title="Music after surgery",
                notes_lines=notes4_lines,
            )
        )

    return {
        "schema_version": 1,
        "id": "demo-l-001",
        "title": "IELTS Listening Practice Test 1",
        "module": "listening",
        "duration_minutes": 30,
        "metadata": {
            "source": "original-demo",
            "type_mix": "cambridge-academic-listening-test-4-structure",
            "note": "Original scenarios. Audio: Cambridge IELTS 21 Academic Listening Test 4 (user-provided).",
        },
        "parts": [
            {
                "part": 1,
                "title": "Library visitor survey",
                "audio_url": "/audio/listening/demo-l-001-p1.wav",
                "duration_seconds": 12,
                "transcript_md": (
                    "STAFF: Thanks for stopping. Name?\n"
                    "JORDAN: Jordan Ellis.\n"
                    "STAFF: How did you get here today?\n"
                    "JORDAN: On my bicycle — the bus was late.\n"
                    "STAFF: Purpose of the visit?\n"
                    "JORDAN: Collecting a reserved novel, then I might join the chess club. "
                    "I also need to pick up my laptop after repair.\n"
                    "STAFF: Best day to come?\n"
                    "JORDAN: Tuesday, when it's quieter.\n"
                    "STAFF: Anything you dislike in town?\n"
                    "JORDAN: Too many coffee shops. I'd like a shop that sells maps. "
                    "The new garden is my favourite part of the building, but the cinema feels unnecessary."
                ),
            },
            {
                "part": 2,
                "title": "Studio exhibition briefing",
                "audio_url": "/audio/listening/demo-l-001-p2.wav",
                "duration_seconds": 12,
                "transcript_md": (
                    "Last year Maya used the Quiet Lounge and the Mentoring Wall. "
                    "Exhibitor discounts apply to every staff member and can be used for food and clothing. "
                    "Priya will talk about rapid growth. Owen about giving profits to community projects. "
                    "Lina about working across countries. Marcus about helping people find work. "
                    "Hannah about changing a company as markets shift. Ibrahim about personal obstacles."
                ),
            },
            {
                "part": 3,
                "title": "Housing seminar discussion",
                "audio_url": "/audio/listening/demo-l-001-p3.wav",
                "duration_seconds": 12,
                "transcript_md": (
                    "Both students worry about finding enough real examples. "
                    "They choose mixed-age households and agree the city should build apartment blocks upwards. "
                    "Rooftop gardens help city residents most. Shared work rooms spark ideas. "
                    "Moveable walls suit current and new household members. Health mirrors might create worry. "
                    "Bike stores are better for the environment. Keeping cars at the edge helps some but not others. "
                    "Shared vegetable beds let retired neighbours work together."
                ),
            },
            {
                "part": 4,
                "title": "Lecture: music after surgery",
                "audio_url": "/audio/listening/demo-l-001-p4.wav",
                "duration_seconds": 12,
                "transcript_md": (
                    "Patients dislike changes to their daily routine. Pain is treated mainly with medicine. "
                    "A review of nearly 100 trials found calming music, often through music pillows. "
                    "Listeners had little anxiety and needed less medication, especially when awake. "
                    "Researchers think music works as a distraction. Next they will test volume."
                ),
            },
        ],
        "questions": qs,
    }


def paper_two() -> dict:
    """Type mix of Academic Listening Test 3: notes, TWO/MCQ/matching, TWO/matching, lecture notes."""
    notes1_instr = (
        "Complete the notes below. Write ONE WORD AND/OR A NUMBER for each answer."
    )
    notes1_lines = [
        "Weekend island ferry",
        "Company name: (1) Ferries",
        "Summer departures: once every (2)",
        "Price for four people plus car: just under £ (3)",
        "If cancelled a month ahead: receive a (4)",
        "Book a cabin with a (5)",
        "Bring snacks and (6) for children",
        "Dogs need a (7) in the kennel",
        "Morning wildlife: look for (8)",
        "If early: visit (9) Castle",
        "Nearby meal: an (10) restaurant is recommended",
    ]
    answers1 = [
        "Northern",
        "evening",
        "250",
        "voucher",
        "window",
        "books",
        "blanket",
        "dolphins",
        "Drum",
        "Italian",
    ]
    qs = []
    for i, ans in enumerate(answers1, start=1):
        qs.append(
            q(
                i,
                1,
                instruction=notes1_instr,
                code="sentence_completion",
                accepted=[ans],
                statement=f"Blank {i}",
                group="Questions 1-10",
                notes_title="Weekend island ferry",
                notes_lines=notes1_lines,
            )
        )

    pop = (
        "Choose TWO letters, A-E.\n"
        "Which TWO reasons are given for the popularity of market kitchens?"
    )
    pop_opts = {
        "A": "low prices",
        "B": "local ingredients only",
        "C": "food cooked in front of customers",
        "D": "long opening hours",
        "E": "dishes you cannot get elsewhere",
    }
    for n, acc in ((11, "C"), (12, "E")):
        qs.append(
            q(
                n,
                2,
                instruction=pop,
                code="multiple_choice",
                accepted=[acc],
                statement=pop.split("\n", 1)[-1],
                group="Questions 11-12",
                options=letters(list("ABCDE"), pop_opts),
            )
        )

    places = (
        "Choose TWO letters, A-E.\n"
        "Which TWO places are recommended for a new stall?"
    )
    place_opts = {
        "A": "music festivals",
        "B": "food markets",
        "C": "weddings",
        "D": "office canteens",
        "E": "local parks",
    }
    for n, acc in ((13, "B"), (14, "E")):
        qs.append(
            q(
                n,
                2,
                instruction=places,
                code="multiple_choice",
                accepted=[acc],
                statement=places.split("\n", 1)[-1],
                group="Questions 13-14",
                options=letters(list("ABCDE"), place_opts),
            )
        )

    eq = [
        (
            15,
            "What does the speaker say about equipment?",
            {
                "A": "Buy the most expensive kit first.",
                "B": "Second-hand equipment is a sensible start.",
                "C": "Renting is cheaper in the long run.",
            },
            "B",
        ),
        (
            16,
            "What advice is given about the food itself?",
            {
                "A": "List every ingredient on a board.",
                "B": "The recipe must be completely unique.",
                "C": "How the food is served matters a lot.",
            },
            "C",
        ),
    ]
    for n, stem, labels, acc in eq:
        qs.append(
            q(
                n,
                2,
                instruction=f"Choose the correct letter, A, B or C.\n{stem}",
                code="multiple_choice",
                accepted=[acc],
                statement=stem,
                group="Questions 15-16",
                options=letters(list("ABC"), labels),
            )
        )

    problems = (
        "What problem did each kitchen face?\n"
        "Choose FOUR answers from the box and write the correct letter, A-F. "
        "A. Key ingredients cost too much. "
        "B. Orders took too long to prepare. "
        "C. They had no budget for adverts. "
        "D. A selling permit was hard to get. "
        "E. Another stall sold similar food nearby. "
        "F. The owners worked extremely long hours."
    )
    kitchens = [
        (17, "Cedar Bowl", "F"),
        (18, "Harbour Grill", "A"),
        (19, "Leaf & Grain", "B"),
        (20, "Salt Cart", "D"),
    ]
    for n, name, acc in kitchens:
        qs.append(
            q(
                n,
                2,
                instruction=problems,
                code="matching_table",
                accepted=[acc],
                statement=name,
                group="Questions 17-20",
                options=letters(list("ABCDEF")),
            )
        )

    terms = (
        "Choose TWO letters, A-E.\n"
        "Which TWO points do the students make about the labels 'ethical' and 'durable'?"
    )
    terms_opts = {
        "A": "The definitions change every year.",
        "B": "People treat the two words as the same.",
        "C": "'Green' is a clearer term.",
        "D": "Companies use the words vaguely.",
        "E": "The words should be banned from tags.",
    }
    for n, acc in ((21, "B"), (22, "D")):
        qs.append(
            q(
                n,
                3,
                instruction=terms,
                code="multiple_choice",
                accepted=[acc],
                statement=terms.split("\n", 1)[-1],
                group="Questions 21-22",
                options=letters(list("ABCDE"), terms_opts),
            )
        )

    wool = (
        "Choose TWO letters, A-E.\n"
        "Which TWO claims about wool do the speakers doubt?"
    )
    wool_opts = {
        "A": "Animals are always treated well.",
        "B": "Wool can be recycled easily.",
        "C": "Wool products last a long time.",
        "D": "Very few chemicals are used.",
        "E": "Sheep farms harm land less than cattle farms.",
    }
    for n, acc in ((23, "D"), (24, "E")):
        qs.append(
            q(
                n,
                3,
                instruction=wool,
                code="multiple_choice",
                accepted=[acc],
                statement=wool.split("\n", 1)[-1],
                group="Questions 23-24",
                options=letters(list("ABCDE"), wool_opts),
            )
        )

    fabrics = (
        "What comment is made about each fabric?\n"
        "Choose SIX answers from the box and write the correct letter, A-H. "
        "A. Manufacturing uses less fuel. "
        "B. It is the least sustainable option discussed. "
        "C. Production is expensive. "
        "D. It also protects the wearer. "
        "E. It wears out quickly. "
        "F. It is sustainable only if processed carefully. "
        "G. Chemicals in production can be reused. "
        "H. The source itself is fully renewable."
    )
    fabric_items = [
        (25, "Forest fibre", "G"),
        (26, "Cotton leftover silk", "B"),
        (27, "Grass cloth", "F"),
        (28, "Low-impact viscose", "A"),
        (29, "Bark leather", "H"),
        (30, "Field fibre", "D"),
    ]
    for n, name, acc in fabric_items:
        qs.append(
            q(
                n,
                3,
                instruction=fabrics,
                code="matching_table",
                accepted=[acc],
                statement=name,
                group="Questions 25-30",
                options=letters(list("ABCDEFGH")),
            )
        )

    notes4_instr = (
        "Complete the notes below. Write ONE WORD ONLY for each answer."
    )
    notes4_lines = [
        "Unwanted species — lecture notes",
        "A new (31) can harm animals that have never met it",
        "Fast breeding can threaten a whole (32)",
        "Seeds may travel on clothes after a (33)",
        "Some animals are moved as (34)",
        "Toads were released to protect (35) farms",
        "Dense plants block (36) from smaller flowers",
        "Grey squirrels spread a (37) that kills red squirrels",
        "Scientists first study the (38) of a new species",
        "A national (39) helps agencies share records",
        "The public should (40) sightings, not destroy them",
    ]
    answers4 = [
        "disease",
        "ecosystem",
        "holiday",
        "pets",
        "sugar",
        "light",
        "virus",
        "behaviour",
        "database",
        "photograph",
    ]
    for i, ans in enumerate(answers4, start=31):
        qs.append(
            q(
                i,
                4,
                instruction=notes4_instr,
                code="sentence_completion",
                accepted=[ans],
                statement=f"Blank {i}",
                group="Questions 31-40",
                notes_title="Unwanted species",
                notes_lines=notes4_lines,
            )
        )

    return {
        "schema_version": 1,
        "id": "demo-l-002",
        "title": "IELTS Listening Practice Test 2",
        "module": "listening",
        "duration_minutes": 30,
        "metadata": {
            "source": "original-demo",
            "type_mix": "cambridge-academic-listening-test-3-structure",
            "note": "Original scenarios. Audio: Cambridge IELTS 21 Academic Listening Test 3 (user-provided).",
        },
        "parts": [
            {
                "part": 1,
                "title": "Island ferry advice",
                "audio_url": "/audio/listening/demo-l-002-p1.wav",
                "duration_seconds": 12,
                "transcript_md": (
                    "The company is Northern Ferries. In summer a ferry leaves every evening. "
                    "Four people plus a car cost a little under £250. Cancel a month ahead for a voucher. "
                    "Book a cabin with a window. Bring books for children and a blanket for the dog kennel. "
                    "Watch for dolphins in the morning. If you arrive early, visit Drum Castle. "
                    "There is a good Italian restaurant in the next village."
                ),
            },
            {
                "part": 2,
                "title": "Market kitchen talk",
                "audio_url": "/audio/listening/demo-l-002-p2.wav",
                "duration_seconds": 12,
                "transcript_md": (
                    "People like food cooked in front of them and dishes they cannot get elsewhere. "
                    "Start at food markets and local parks. Buy second-hand equipment. "
                    "How the food is served matters. Cedar Bowl's owners worked extremely long hours. "
                    "Harbour Grill's ingredients cost too much. Leaf & Grain's orders took too long. "
                    "Salt Cart could not get a selling permit."
                ),
            },
            {
                "part": 3,
                "title": "Fabric research meeting",
                "audio_url": "/audio/listening/demo-l-002-p3.wav",
                "duration_seconds": 12,
                "transcript_md": (
                    "People treat ethical and durable as the same word, and companies are vague. "
                    "The students doubt that wool uses few chemicals and that sheep farms harm land less than cattle. "
                    "Forest fibre reuses chemicals. Cotton leftover silk is the least sustainable. "
                    "Grass cloth is sustainable only if processed carefully. Low-impact viscose uses less fuel. "
                    "Bark leather comes from a fully renewable source. Field fibre also protects the wearer."
                ),
            },
            {
                "part": 4,
                "title": "Lecture: unwanted species",
                "audio_url": "/audio/listening/demo-l-002-p4.wav",
                "duration_seconds": 12,
                "transcript_md": (
                    "A new disease can harm native animals. Fast breeding threatens an ecosystem. "
                    "Seeds travel on clothes after a holiday. Some animals are moved as pets. "
                    "Toads were released to protect sugar farms. Dense plants block light. "
                    "Grey squirrels spread a virus. Study behaviour first, keep a national database, "
                    "and ask the public to photograph sightings."
                ),
            },
        ],
        "questions": qs,
    }


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    papers = [paper_one(), paper_two()]
    for paper in papers:
        for part in paper["parts"]:
            sync_part_audio(paper["id"], part)
        path = OUT_DIR / f"{paper['id']}.json"
        path.write_text(json.dumps(paper, indent=2) + "\n", encoding="utf-8")
        print(f"wrote {path} ({len(paper['questions'])} questions)")
        for part in paper["parts"]:
            print(f"  audio {part['audio_url']} ({part['duration_seconds']}s)")


if __name__ == "__main__":
    main()
