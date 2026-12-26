"""Builds dist/note-list-pane-<version>.zip, which Trilium imports as one note.

Usage: python scripts/build.py
Needs Python 3.9 or later and nothing else. The same source always gives the same zip.
"""
import json
import re
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "src" / "note-list-pane.jsx"
DATA_FILE = "Note list pane.jsx"

# name, title of the field, type. These become the fields shown on the note.
SETTINGS = [
    ("paneDateLabel", "Date label", "text"),
    ("paneDateLabelFirst", "Date label wins over a date in the title", "boolean"),
    ("paneUseCreationDate", "Use creation date instead of last change", "boolean"),
    ("paneKeepTitleDates", "Keep dates in titles", "boolean"),
    ("paneMergeMonths", "Merge folders named like 2026-12", "boolean"),
    ("paneTreeCounts", "Show note counts in the tree", "boolean"),
    ("paneRowLeft", "Row detail left (label)", "text"),
    ("paneRowRight", "Row detail right (label)", "text"),
    ("paneRowUnit", "Unit for the right detail (label)", "text"),
    ("paneFormat", "Date and number format (such as de-DE)", "text"),
]


def main():
    code = SOURCE.read_text(encoding="utf-8")
    version = re.match(r"// Note list pane (\d+\.\d+\.\d+)\n", code)
    if not version:
        sys.exit("The first line of the source must be '// Note list pane x.y.z'.")
    version = version.group(1)
    if f"## {version}" not in (ROOT / "CHANGELOG.md").read_text(encoding="utf-8"):
        sys.exit(f"CHANGELOG.md has no '## {version}' section.")
    for name, _, _ in SETTINGS:
        if f'"{name}"' not in code:
            sys.exit(f"The source does not read the setting {name}.")

    labels = [
        ("widget", ""),
        ("iconClass", "bx bx-list-ul"),
        ("label:paneVersion", "single,text"),
        ("paneVersion", version),
    ] + [(f"label:{name}", f"promoted,alias={alias},single,{kind}") for name, alias, kind in SETTINGS]
    note = {
        "isClone": False,
        "noteId": "noteListPane",
        "notePath": ["noteListPane"],
        "title": "Note list pane",
        "notePosition": 10,
        "prefix": None,
        "isExpanded": False,
        "type": "code",
        "mime": "text/jsx",
        "attributes": [
            {"type": "label", "name": name, "value": value, "isInheritable": False, "position": (i + 1) * 10}
            for i, (name, value) in enumerate(labels)
        ],
        "dataFileName": DATA_FILE,
        "attachments": [],
    }
    meta = {"formatVersion": 2, "appVersion": "0.108.1", "files": [note]}

    target = ROOT / "dist" / f"note-list-pane-{version}.zip"
    target.parent.mkdir(exist_ok=True)
    with zipfile.ZipFile(target, "w") as archive:
        for name, text in (("!!!meta.json", json.dumps(meta, indent="\t", ensure_ascii=False)), (DATA_FILE, code)):
            entry = zipfile.ZipInfo(name, date_time=(2020, 1, 1, 0, 0, 0))
            entry.compress_type = zipfile.ZIP_DEFLATED
            entry.external_attr = 0o644 << 16
            archive.writestr(entry, text.encode("utf-8"))
    print(target)


if __name__ == "__main__":
    main()
