#!/usr/bin/env python3
"""다시감 web/ 연결 지점 추출기 (Next.js App Router).

API 라우트(생산자)와 그것을 호출하는 코드(소비자), 페이지 경로와 링크(href/router.push)를 뽑아
QA가 "양쪽을 함께 읽을" 목록을 만든다. 최종 검증 워크플로의 args.boundaries로도 쓴다.

사용법:
    python3 extract_boundaries.py <web 디렉터리> [--json] [--groups N]

    --groups N : 연결 지점을 최대 N개 묶음으로 나눈 "groups" 필드를 JSON에 추가한다(--json 자동 적용).

검출 항목:
- endpoints: API 경로, 메서드, 파일, 호출하는 파일 목록
- orphan_endpoints: 호출하는 곳이 없는 API (쓰이지 않거나 훅이 빠짐)
- unknown_calls: 존재하지 않는 API를 호출하는 코드
- broken_links: 존재하지 않는 페이지로 가는 href / router.push
종료 코드: unknown_calls 또는 broken_links가 있으면 1.
"""
import json
import os
import re
import sys

SKIP_DIRS = {"node_modules", ".next", ".git", "dist", "build", "coverage"}
CODE_EXT = (".ts", ".tsx", ".js", ".jsx")
METHOD_RX = re.compile(r"export\s+(?:async\s+)?(?:function|const)\s+(GET|POST|PUT|PATCH|DELETE)\b")
CALL_RX = re.compile(r"""(?:fetch|api|request|get|post|put|patch|del)\w*\(\s*[`'"](/api/[^`'"?#\s]*)""")
LINK_RX = re.compile(r"""(?:href\s*=\s*\{?\s*|router\.(?:push|replace)\(\s*|redirect\(\s*)[`'"](/[^`'"?#\s]*)""")


def walk(root):
    for r, dirs, files in os.walk(root):
        dirs[:] = [d for d in dirs if d not in SKIP_DIRS]
        for f in files:
            if f.endswith(CODE_EXT):
                yield os.path.join(r, f)


def seg_norm(seg):
    if seg.startswith("[") and seg.endswith("]"):
        return ":p"
    if "${" in seg:
        return ":p"
    return seg


def route_from_file(app_dir, path, leaf):
    rel = os.path.relpath(os.path.dirname(path), app_dir)
    parts = [] if rel == "." else rel.split(os.sep)
    parts = [p for p in parts if not (p.startswith("(") and p.endswith(")")) and not p.startswith("@")]
    return "/" + "/".join(parts)


def norm(url):
    url = url.rstrip("/") or "/"
    return "/" + "/".join(seg_norm(s) for s in url.strip("/").split("/")) if url != "/" else "/"


def main(argv):
    as_json = "--json" in argv
    args = [a for a in argv if a != "--json"]
    n_groups = 0
    if "--groups" in args:
        i = args.index("--groups")
        n_groups = int(args[i + 1])
        del args[i:i + 2]
        as_json = True
    if not args:
        print(__doc__)
        return 2
    web = args[0]
    app_dir = None
    for cand in (os.path.join(web, "src", "app"), os.path.join(web, "app")):
        if os.path.isdir(cand):
            app_dir = cand
            break
    if not app_dir:
        print(f"app 디렉터리를 찾지 못했습니다: {web}/src/app 또는 {web}/app")
        return 2

    endpoints, pages = {}, set()
    for f in walk(app_dir):
        name = os.path.basename(f)
        if name.startswith("route."):
            route = route_from_file(app_dir, f, name)
            src = open(f, encoding="utf-8").read()
            endpoints[norm(route)] = {"path": route, "methods": sorted(set(METHOD_RX.findall(src))),
                                      "file": f, "consumers": []}
        elif name.startswith("page."):
            pages.add(norm(route_from_file(app_dir, f, name)))

    unknown, broken = [], []
    for f in walk(web):
        if os.path.basename(f).startswith("route."):
            continue
        src = open(f, encoding="utf-8").read()
        for call in CALL_RX.findall(src):
            key = norm(call)
            if key in endpoints:
                endpoints[key]["consumers"].append(f)
            else:
                unknown.append({"call": call, "file": f})
        for link in LINK_RX.findall(src):
            if link.startswith("/api/"):
                continue
            if norm(link) not in pages:
                broken.append({"href": link, "file": f})

    eps = sorted(endpoints.values(), key=lambda e: e["path"])
    for e in eps:
        e["consumers"] = sorted(set(e["consumers"]))
    orphans = [e["path"] for e in eps if not e["consumers"]]
    result = {"endpoints": eps, "pages": sorted(pages), "orphan_endpoints": orphans,
              "unknown_calls": unknown, "broken_links": broken,
              "boundaries": [{"api": f"{','.join(e['methods'])} {e['path']} ({e['file']})",
                              "consumer": ", ".join(e["consumers"]) or "(없음)"} for e in eps]}
    if n_groups > 0:
        # 최종 검증 워크플로용: 연결 지점을 최대 n개 묶음으로 나눈다(경로 순서 유지, 같은 상위 경로끼리 모임)
        bs = result["boundaries"]
        size = max(1, -(-len(bs) // n_groups))
        result["groups"] = [bs[i:i + size] for i in range(0, len(bs), size)]
    if as_json:
        print(json.dumps(result, ensure_ascii=False, indent=2))
    else:
        print(f"API {len(eps)}개, 페이지 {len(pages)}개")
        for e in eps:
            print(f"- {','.join(e['methods']) or '?'} {e['path']}  ← {len(e['consumers'])}곳에서 호출")
        if orphans:
            print("\n호출하는 곳이 없는 API:", ", ".join(orphans))
        if unknown:
            print("\n존재하지 않는 API 호출:")
            for u in unknown:
                print(f"- {u['call']}  ({u['file']})")
        if broken:
            print("\n존재하지 않는 페이지 링크:")
            for b in broken:
                print(f"- {b['href']}  ({b['file']})")
    return 1 if (unknown or broken) else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
