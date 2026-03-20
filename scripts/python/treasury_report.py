import csv
import sys
from collections import defaultdict
from pathlib import Path


def money(value: float) -> str:
    return f"PHP {value:,.2f}"


def main() -> int:
    if len(sys.argv) < 2:
        print("Usage: python scripts/python/treasury_report.py <treasury-report.csv>")
        return 1

    csv_path = Path(sys.argv[1])
    if not csv_path.exists():
        print(f"CSV file not found: {csv_path}")
        return 1

    totals_by_section = defaultdict(float)
    totals_by_status = defaultdict(int)
    totals_by_category = defaultdict(float)

    with csv_path.open("r", encoding="utf-8-sig", newline="") as handle:
      reader = csv.DictReader(handle)
      for row in reader:
        section = (row.get("Section") or "unknown").strip().lower()
        status = (row.get("Status") or "unknown").strip().lower()
        category = (row.get("Category") or "General").strip()
        try:
          amount = float(row.get("Amount") or 0)
        except ValueError:
          amount = 0.0

        totals_by_section[section] += amount
        totals_by_status[status] += 1
        totals_by_category[category] += amount

    print("Treasury CSV Summary")
    print("====================")
    print("By section:")
    for section, total in sorted(totals_by_section.items()):
        print(f"- {section}: {money(total)}")

    print("\nBy status:")
    for status, count in sorted(totals_by_status.items()):
        print(f"- {status}: {count}")

    print("\nTop categories:")
    for category, total in sorted(totals_by_category.items(), key=lambda item: item[1], reverse=True)[:5]:
        print(f"- {category}: {money(total)}")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
