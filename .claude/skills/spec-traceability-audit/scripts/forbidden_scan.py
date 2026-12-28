#!/usr/bin/env python3
"""다시감 금지 요소 스캐너.

1-Pager 가지치기(§6)와 QA 감사에서 제거하기로 한 요소가 문서나 코드에 남았는지 찾는다.

사용법:
    python3 forbidden_scan.py <파일 또는 디렉터리> [...] [--json]

허용 규칙(오탐 방지):
- Markdown: 제목에 Won't / 금지 / 가지치기 / 제거 / 감사 대응 / 변경 이력 / Gap / 폐기 가 들어간 절 안의 줄은 건너뛴다.
  (금지 요소를 "넣지 않는다"고 설명하는 문장은 정상이다.)
- 어떤 파일이든 줄 끝에 `forbidden-ok` 표시가 있으면 건너뛴다. 이유를 함께 적는다.
  예) // forbidden-ok: 외부 API 응답 필드명이라 바꿀 수 없음

종료 코드: 위반 0건이면 0, 있으면 1.
"""
import json
import os
import re
import sys

RULES = [
    # (id, 정규식, 설명, 대체 표현)
    ("F-STAR", r"[★☆]|별점|평점|\bratings?\b|\bstars?\b|starRating|star_rating", "별점·점수", "N회 방문 · 최근 MM.DD"),
    ("F-LIKE", r"♡|♥|좋아요\s*수|\blike_?count\b|\blikesCount\b|\blikes\b", "좋아요 수", "친구 재방문 횟수"),
    ("F-FOLLOWER", r"팔로워\s*수|follower_?count|followersCount", "팔로워 수 공개", "맞팔 친구(숫자 비공개)"),
    ("F-RANK", r"랭킹|\branking\b|인기\s*(큐레이션|맛집|순)|활동\s*통계|leaderboard", "랭킹·인기·활동 통계", "친구 재방문 순 정렬"),
    ("F-AI", r"AI\s*(맞춤\s*)?추천|자동\s*추천|\bai_?recommend|recommendation_?engine", "AI·자동 추천", "친구가 N회 다시 감 / 근처 장소 자동 입력"),
    ("F-NAME", r"맛집로그|2030대_사용자가_자신이_", "잘못된 서비스명", "다시감"),
    ("F-TCR", r"Task\s*Completion\s*Rate|task_completion", "근거 없는 KPI", "KPI 6종(K-01~K-06)"),
    ("F-CTA", r"맛집\s*공유하기", "공유 중심 CTA", "📷 다녀왔어요"),
    ("F-DUP", r"새로\s*작성|중복\s*(등록\s*)?차단|duplicate_?block", "중복 방문 차단", "재방문 카운트 +1"),
    ("F-CSV", r"CSV\s*내보내기|export_?csv|\.csv\b", "CSV 내보내기", "웹 공유 링크"),
    ("F-SUBST", r"지금\s*영업|이\s*지역\s*재검색|반경\s*\d+\s*m", "대체재 영역 필터", "지역 칩 + 외부 지도 딥링크"),
    ("F-TRACK", r"이동\s*경로\s*저장|location_?history|background_?location|watchPosition", "상시 위치 추적", "체크인 순간 1회 위치"),
]

ALLOW_HEADING = re.compile(r"won'?t|금지|가지치기|제거|감사\s*대응|변경\s*이력|gap|폐기", re.I)
TEXT_EXT = {".md", ".mdx", ".txt", ".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".json",
            ".prisma", ".sql", ".css", ".html", ".yml", ".yaml"}
SKIP_DIRS = {"node_modules", ".next", ".git", "dist", "build", "coverage", "_workspace_archive"}
SKIP_FILES = {"package-lock.json", "pnpm-lock.yaml", "yarn.lock"}

COMPILED = [(rid, re.compile(rx, re.I), desc, alt) for rid, rx, desc, alt in RULES]


def iter_files(paths):
    for p in paths:
        if os.path.isfile(p):
            yield p
        elif os.path.isdir(p):
            for root, dirs, files in os.walk(p):
                dirs[:] = [d for d in dirs if d not in SKIP_DIRS]
                for f in files:
                    if f in SKIP_FILES:
                        continue
                    if os.path.splitext(f)[1].lower() in TEXT_EXT:
                        yield os.path.join(root, f)


def scan_file(path):
    hits = []
    is_md = path.lower().endswith((".md", ".mdx"))
    allowed_level = None  # 허용 절이 시작된 제목 레벨
    in_code_fence = False
    try:
        with open(path, encoding="utf-8") as fh:
            lines = fh.readlines()
    except (UnicodeDecodeError, OSError):
        return hits
    for no, line in enumerate(lines, 1):
        if is_md:
            if line.lstrip().startswith("```"):
                in_code_fence = not in_code_fence
            m = None if in_code_fence else re.match(r"^(#{1,6})\s+(.*)", line)
            if m:
                level = len(m.group(1))
                if allowed_level is not None and level <= allowed_level:
                    allowed_level = None
                if allowed_level is None and ALLOW_HEADING.search(m.group(2)):
                    allowed_level = level
                continue
            if allowed_level is not None:
                continue
        if "forbidden-ok" in line:
            continue
        for rid, rx, desc, alt in COMPILED:
            mm = rx.search(line)
            if mm:
                hits.append({"file": path, "line": no, "rule": rid, "match": mm.group(0),
                             "desc": desc, "replace_with": alt, "text": line.strip()[:160]})
    return hits


def main(argv):
    as_json = "--json" in argv
    paths = [a for a in argv if a != "--json"]
    if not paths:
        print(__doc__)
        return 2
    all_hits = []
    n_files = 0
    for f in iter_files(paths):
        n_files += 1
        all_hits.extend(scan_file(f))
    if as_json:
        print(json.dumps({"files_scanned": n_files, "violations": len(all_hits), "hits": all_hits},
                         ensure_ascii=False, indent=2))
    else:
        print(f"검사 파일 {n_files}개, 위반 {len(all_hits)}건")
        for h in all_hits:
            print(f"- [{h['rule']}] {h['file']}:{h['line']}  '{h['match']}' ({h['desc']} → {h['replace_with']})")
            print(f"    {h['text']}")
    return 1 if all_hits else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
