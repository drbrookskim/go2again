#!/usr/bin/env python3
"""다시감 REQ·KPI 추적 검사기.

PRD에서 REQ-ID·MoSCoW·인수 기준 개수·이벤트 이름을 뽑고, 대상(와이어프레임 문서나 코드 디렉터리)에
각 REQ-ID와 이벤트가 등장하는지 대조한다. 의미가 맞는지는 판단하지 않는다. 그건 감사자의 몫이다.
이 스크립트는 "빠진 고리"를 기계적으로 찾아 감사자가 판단에 집중하게 한다.

사용법:
    python3 req_trace.py --prd <PRD.md> --targets <파일|디렉터리> [...] [--json]

PRD에서 인식하는 형식(prd-writing 스킬 기준):
- REQ 제목:   ### REQ-02 제목 (Must)        ← 괄호 안 Must/Should/Could/Won't
- 인수 기준:  AC-1, AC-2 ... 로 시작하는 줄(목록 기호 허용)
- 이벤트:     「이벤트 사전」 절의 표 첫 열에 있는 `snake_case` 이름

코드에서 REQ 연결은 주석이나 테스트 이름에 REQ-ID를 적는 규칙으로 표시한다(예: // REQ-04).

종료 코드: Must REQ 중 대상에 한 번도 등장하지 않는 것이 있거나,
           인수 기준 2개 미만인 Must/Should REQ가 있으면 1. 아니면 0.
"""
import json
import os
import re
import sys

REQ_HEAD = re.compile(r"^#{2,5}\s*\[?(REQ-\d{2,3})\]?\s*(.*)$")
MOSCOW = re.compile(r"\b(Must|Should|Could|Won'?t)\b", re.I)
AC_LINE = re.compile(r"^\s*[-*]?\s*\**AC-\d+")
EVENT_SECTION = re.compile(r"^#{2,5}.*이벤트\s*사전")
EVENT_CELL = re.compile(r"^\|\s*`?([a-z][a-z0-9_]+)`?\s*\|")
TEXT_EXT = {".md", ".ts", ".tsx", ".js", ".jsx", ".mjs", ".prisma", ".sql", ".json"}
SKIP_DIRS = {"node_modules", ".next", ".git", "dist", "build", "coverage"}


def parse_prd(path):
    reqs, events = {}, []
    cur, in_events = None, False
    with open(path, encoding="utf-8") as fh:
        for line in fh:
            m = REQ_HEAD.match(line)
            if m:
                rid, rest = m.group(1), m.group(2)
                mo = MOSCOW.search(rest)
                cur = rid
                reqs.setdefault(rid, {"title": rest.strip(), "moscow": (mo.group(1).capitalize() if mo else "?"), "ac": 0})
                in_events = False
                continue
            if re.match(r"^#{1,5}\s", line):
                in_events = bool(EVENT_SECTION.match(line))
                if not REQ_HEAD.match(line) and line.startswith("## "):
                    cur = None
            if cur and AC_LINE.match(line):
                reqs[cur]["ac"] += 1
            if in_events:
                em = EVENT_CELL.match(line)
                if em and em.group(1) not in ("이벤트명",) and not set(em.group(1)) <= set("-"):
                    events.append(em.group(1))
    return reqs, sorted(set(events))


def iter_files(paths):
    for p in paths:
        if os.path.isfile(p):
            yield p
        elif os.path.isdir(p):
            for root, dirs, files in os.walk(p):
                dirs[:] = [d for d in dirs if d not in SKIP_DIRS]
                for f in files:
                    if os.path.splitext(f)[1].lower() in TEXT_EXT:
                        yield os.path.join(root, f)


def main(argv):
    as_json = "--json" in argv
    args = [a for a in argv if a != "--json"]
    if "--prd" not in args or "--targets" not in args:
        print(__doc__)
        return 2
    prd = args[args.index("--prd") + 1]
    targets = args[args.index("--targets") + 1:]
    targets = [t for t in targets if not t.startswith("--")]
    reqs, events = parse_prd(prd)

    req_hits = {r: [] for r in reqs}
    ev_hits = {e: [] for e in events}
    prd_abs = os.path.abspath(prd)
    for f in iter_files(targets):
        if os.path.abspath(f) == prd_abs:
            continue
        try:
            text = open(f, encoding="utf-8").read()
        except (UnicodeDecodeError, OSError):
            continue
        for r in reqs:
            if re.search(rf"\b{re.escape(r)}\b", text):
                req_hits[r].append(f)
        for e in events:
            if re.search(rf"\b{re.escape(e)}\b", text):
                ev_hits[e].append(f)

    problems = []
    rows = []
    for r, info in sorted(reqs.items()):
        covered = bool(req_hits[r])
        ac_ok = info["ac"] >= 2 or info["moscow"] not in ("Must", "Should")
        if info["moscow"] == "Must" and not covered:
            problems.append(f"{r}(Must)이 대상에 없음")
        if not ac_ok:
            problems.append(f"{r}({info['moscow']}) 인수 기준 {info['ac']}개(<2)")
        rows.append({"req": r, "moscow": info["moscow"], "ac": info["ac"], "covered": covered,
                     "files": sorted(set(req_hits[r]))[:5]})
    ev_rows = [{"event": e, "covered": bool(ev_hits[e]), "files": sorted(set(ev_hits[e]))[:5]} for e in events]

    must = [x for x in rows if x["moscow"] == "Must"]
    summary = {
        "prd": prd,
        "req_total": len(rows),
        "must_total": len(must),
        "must_covered": sum(1 for x in must if x["covered"]),
        "events_total": len(ev_rows),
        "events_covered": sum(1 for x in ev_rows if x["covered"]),
        "problems": problems,
    }
    if as_json:
        print(json.dumps({"summary": summary, "reqs": rows, "events": ev_rows}, ensure_ascii=False, indent=2))
    else:
        print(f"PRD: {prd}")
        print(f"REQ {summary['req_total']}개 / Must {summary['must_total']}개 중 대상에 등장 {summary['must_covered']}개")
        print(f"이벤트 {summary['events_total']}개 중 대상에 등장 {summary['events_covered']}개\n")
        print("| REQ | MoSCoW | AC 수 | 대상 등장 | 파일(최대 5) |")
        print("|---|---|---|---|---|")
        for x in rows:
            print(f"| {x['req']} | {x['moscow']} | {x['ac']} | {'✅' if x['covered'] else '❌'} | {', '.join(x['files'])} |")
        if ev_rows:
            print("\n| 이벤트 | 대상 등장 | 파일(최대 5) |")
            print("|---|---|---|")
            for x in ev_rows:
                print(f"| {x['event']} | {'✅' if x['covered'] else '❌'} | {', '.join(x['files'])} |")
        if problems:
            print("\n문제:")
            for p in problems:
                print(f"- {p}")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
