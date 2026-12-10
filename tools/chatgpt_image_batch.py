#!/usr/bin/env python3
"""Copy one-column XLSX image prompts to the macOS clipboard one at a time."""
import subprocess
import argparse
import zipfile
import xml.etree.ElementTree as ET
from pathlib import Path

NS = {"m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main", "r": "http://schemas.openxmlformats.org/officeDocument/2006/relationships"}


def read_prompts(filename):
    with zipfile.ZipFile(filename) as book:
        workbook = ET.fromstring(book.read("xl/workbook.xml"))
        sheet = workbook.find("m:sheets/m:sheet", NS)
        rels = ET.fromstring(book.read("xl/_rels/workbook.xml.rels"))
        rel_id = sheet.attrib["{" + NS["r"] + "}id"]
        target = next(rel.attrib["Target"] for rel in rels if rel.attrib["Id"] == rel_id)
        sheet_path = target.lstrip("/") if target.startswith("/") else "xl/" + target
        root = ET.fromstring(book.read(sheet_path))
        prompts = []
        for row in root.findall(".//m:sheetData/m:row", NS):
            cell = row.find("m:c", NS)
            if cell is None:
                continue
            value = cell.find("m:is/m:t", NS)
            if value is None:
                value = cell.find("m:v", NS)
            text = value.text.strip() if value is not None and value.text else ""
            if text and not (len(prompts) == 0 and "prompt" in text.lower()):
                prompts.append(text)
        return prompts


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("workbook", type=Path)
    parser.add_argument("--output", type=Path, default=Path.home() / "Downloads")
    args = parser.parse_args()
    prompts = read_prompts(args.workbook)
    if not prompts:
        raise SystemExit("No prompts found in the first column.")
    args.output.mkdir(parents=True, exist_ok=True)
    print("Keep your regular ChatGPT conversation open. Each prompt will be copied to clipboard.")
    for index, prompt in enumerate(prompts, 1):
        subprocess.run(["pbcopy"], input=prompt.encode("utf-8"), check=True)
        print(f"\nScene {index}/{len(prompts)} copied. Paste it into ChatGPT, wait for the image, then save it as scene_{index}.png in {args.output}.")
        answer = input("Press Enter for the next prompt, or type q to stop: ").strip().lower()
        if answer == "q":
            break
    print(f"Done. Save generated images in {args.output}.")


if __name__ == "__main__":
    main()
