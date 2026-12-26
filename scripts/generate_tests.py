"""
ImtihonPro — Cloud Auto-Test Generator (GitHub Actions + Free Gemini API)
Generates fresh validated questions with Uzbek explanations for all 9 subjects
and appends them cleanly to data/tests.json.
Zero heavy libraries — uses only `requests`.
"""
import json
import os
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

import requests

GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "").strip()
GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-2.0-flash")
QUESTIONS_PER_SUBJECT = int(os.getenv("QUESTIONS_PER_SUBJECT", "2"))

SUBJECTS = {
    "matematika": "Matematika",
    "ona_tili": "Ona tili",
    "ingliz_tili": "Ingliz tili",
    "informatika": "Informatika",
    "biologiya": "Biologiya",
    "tarix": "Tarix",
    "geografiya": "Geografiya",
    "kimyo": "Kimyo",
    "fizika": "Fizika",
}

TESTS_PATH = Path(__file__).resolve().parent.parent / "data" / "tests.json"


def call_gemini(subject_label: str, count: int) -> list:
    url = (
        f"https://generativelanguage.googleapis.com/v1beta/models/"
        f"{GEMINI_MODEL}:generateContent?key={GEMINI_API_KEY}"
    )
    prompt = (
        f"Generate {count} accurate multiple-choice quiz questions in Uzbek (Latin script) "
        f"for Uzbekistan school students (grades 5-11) on the subject '{subject_label}'. "
        f"For English ('Ingliz tili'), write the question/options in English and the explanation in Uzbek. "
        f"Return STRICT JSON array only (no markdown fences). Each item must have:\n"
        f'- "grade": array of integers (subset of 5..11)\n'
        f'- "difficulty": "easy" | "medium" | "hard"\n'
        f'- "question": string\n'
        f'- "options": array of exactly 4 strings\n'
        f'- "answer": integer (0, 1, 2, or 3)\n'
        f'- "explanation": clear Uzbek explanation string'
    )
    resp = requests.post(
        url,
        json={"contents": [{"parts": [{"text": prompt}]}]},
        timeout=45,
    )
    resp.raise_for_status()
    text = resp.json()["candidates"][0]["content"]["parts"][0]["text"].strip()
    if text.startswith("```"):
        text = text.strip("`").lstrip("json").strip()
    items = json.loads(text)
    if not isinstance(items, list):
        return []
    return items


def validate(item: dict) -> bool:
    return (
        isinstance(item, dict)
        and isinstance(item.get("question"), str)
        and len(item["question"]) > 10
        and isinstance(item.get("options"), list)
        and len(item["options"]) == 4
        and isinstance(item.get("answer"), int)
        and 0 <= item["answer"] <= 3
        and isinstance(item.get("explanation"), str)
        and len(item["explanation"]) > 5
    )


def main() -> int:
    if not GEMINI_API_KEY:
        print("GEMINI_API_KEY not set — skipping generation.")
        return 0

    data = json.loads(TESTS_PATH.read_text(encoding="utf-8"))
    subjects_map = data.setdefault("subjects", {})
    added_total = 0

    for sid, label in SUBJECTS.items():
        existing = subjects_map.setdefault(sid, [])
        seen = {q["question"].strip().lower() for q in existing}
        try:
            generated = call_gemini(label, QUESTIONS_PER_SUBJECT)
            for idx, q in enumerate(generated):
                if not validate(q):
                    continue
                norm = q["question"].strip().lower()
                if norm in seen:
                    continue
                seen.add(norm)
                existing.append({
                    "id": f"{sid[:3]}-ai-{int(time.time())}-{idx}",
                    "grade": q.get("grade") or [8, 9, 10, 11],
                    "difficulty": q.get("difficulty") if q.get("difficulty") in ("easy", "medium", "hard") else "medium",
                    "question": q["question"].strip(),
                    "options": [str(o).strip() for o in q["options"]],
                    "answer": q["answer"],
                    "explanation": q["explanation"].strip(),
                })
                added_total += 1
            print(f"[OK] {label}: total={len(existing)}")
            time.sleep(1.5)
        except Exception as exc:
            print(f"[WARN] {label}: {exc}", file=sys.stderr)

    if added_total > 0:
        data["updatedAt"] = datetime.now(timezone.utc).isoformat()
        TESTS_PATH.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
        print(f"Added {added_total} new validated questions.")
    else:
        print("No new questions added.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
