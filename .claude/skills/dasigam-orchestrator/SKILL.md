---
name: dasigam-orchestrator
description: "다시감(재방문 기반 2030 맛집 공유 서비스) 하네스 오케스트레이터. 원본 PITL 기획서의 QA FAIL을 보정해 PRD v2·와이어프레임 v2를 만들고 재감사를 통과시킨 뒤, 기술 설계 → Next.js MVP 모듈별 구현·QA → 최종 검증까지 에이전트 팀을 조율한다. '다시감 만들어줘', '하네스 실행', '기획 보정부터 개발까지', 'PRD v2 만들고 재감사', 'MVP 개발 시작', '다음 단계 진행' 같은 요청에 사용한다. 후속 요청인 '다시 실행', '재감사만 다시', 'PRD만 수정', '와이어프레임만 다시', '설계 변경', 'M3 모듈만 다시', '최종 검증만 다시', '이전 결과를 바탕으로 보완', '결과 개선'에도 반드시 사용한다. 다시감과 무관한 일반 웹 개발이나 단순 질문에는 쓰지 않는다."
---

# 다시감 오케스트레이터

## 실행 모드: 혼합

| 단계 | 실행 모드 | 선택 이유 |
|---|---|---|
| 0단계 기존 작업 확인 | 메인 직접 | 어디서부터 이어갈지 정한다 |
| 1단계 기획 보정 | 지속형 에이전트 협업 | 작성자와 감사자가 맥락을 유지하며 수정·재감사를 반복해야 한다 |
| ⏸ 사용자 확인 | 메인 직접 | 개발 범위를 확정하는 결정은 사용자의 몫이다 |
| 2단계 기술 설계 | 서브에이전트 위임(1회) | 입력이 확정됐고 결과 문서만 받으면 된다 |
| 3단계 모듈 구현 | 지속형 에이전트 협업 | QA와 개발자가 수정 요청을 직접 주고받으며 모듈을 이어서 만든다 |
| 4단계 최종 검증 | 워크플로 조율 | 연결 지점 목록이 미리 정해지고, 발견 항목마다 반증 검증을 해야 한다 |
| 5단계 보고 | 메인 직접 | |

이 스킬을 사용자가 불러오면 4단계의 `Workflow` 사용에 동의한 것으로 본다. 기본 규모는 에이전트 9명 이하다. 사용자가 "철저히", "전수"를 요청했을 때만 늘린다.

모든 에이전트는 공통 기준서 `dasigam-product-principles`를 따른다. 메인 에이전트(리더)도 판단이 필요할 때마다 이 기준서를 기준으로 삼는다.

## 에이전트 구성

| 이름(name) | `subagent_type` | 모델 | 단계 | 스킬 | 주 산출물 |
|---|---|---|---|---|---|
| planner | product-planner | opus | 1 | prd-writing | `_workspace/01_product-planner_prd_v{N}.md` |
| designer | ux-designer | sonnet | 1 | wireframe-v2 | `_workspace/01_ux-designer_wireframes_v{N}.md` |
| auditor | spec-auditor | opus | 1, 4 | spec-traceability-audit | `_workspace/01_spec-auditor_audit_r{N}.md` |
| (이름 없음) | architect | opus | 2 | nextjs-mvp-build | `docs/design/*.md` |
| backend | backend-dev | opus | 3 | nextjs-mvp-build | `web/` |
| frontend | frontend-dev | opus | 3 | nextjs-mvp-build | `web/` |
| qa | qa-inspector | opus | 3, 4 | integration-qa | `_workspace/03_qa-inspector_M{n}.md` |

## 데이터 전달

| 경계 | 방법 | 경로 |
|---|---|---|
| 원본 → 1단계 | 파일 | `docs/source/PITL_기획서_v1.md` |
| 1단계 내부 | 파일 + SendMessage(경로 알림) + 공유 작업 목록 | `_workspace/01_*` |
| 1단계 → 2단계 | 동결한 확정본 파일 | `docs/planning/PRD_v{N}.md`, `docs/planning/wireframes_v{N}.md`, `_workspace/freeze_01.sha` |
| 2단계 → 3단계 | 파일 + 반환 메시지(모듈 목록) | `docs/design/tech_design.md`, `docs/design/api_contract.md`, `_workspace/02_architect_summary.md` |
| 3단계 내부 | 코드 + 완료 메모 + SendMessage + 공유 작업 목록 | `web/`, `_workspace/03_*` |
| 3단계 → 4단계 | 동결 해시 + 워크플로 `args` | `_workspace/freeze_03.sha`, `_workspace/04_boundaries.json` |
| 4단계 → 5단계 | 구조화 반환값 | `_workspace/04_workflow_round{N}.json` |

진행 상태는 `_workspace/state.json`에 기록한다: `{ "phase": "1|gate|2|3|4|5", "prd_version": N, "wf_version": N, "audit_round": N, "modules": {"M0": "done", ...}, "verify_round": N, "workflow_run_id": "..." }`.

## 작업 절차

### 0단계: 기존 작업 확인

1. `_workspace/state.json`과 `_workspace/`를 확인한다.
   - 없으면 → 처음부터 1단계를 실행한다.
   - 있고 일부만 다시 하라는 요청이면 → 아래 「부분 재실행」 표에 따라 해당 단계나 에이전트만 실행한다.
   - 있고 새 원본 기획서를 받았으면 → `_workspace/`를 `_workspace_{YYYYMMDD-HHMM}/`로 옮기고 새 원본을 `docs/source/`에 둔 뒤 처음부터 실행한다.
   - 있고 "계속", "다음 단계"라는 요청이면 → `state.json`의 phase부터 이어서 실행한다.
2. 4단계를 다시 할 때 `workflow_run_id`가 있고 코드가 바뀌지 않았다면 `resumeFromRunId`로 재개할 수 있다. 코드가 바뀌었다면 재개하지 말고 `round`를 올려 새로 실행한다(캐시된 옛 판정을 쓰지 않기 위해서다).

**부분 재실행**

| 요청 | 실행 |
|---|---|
| PRD만 수정 | planner 실행 → auditor 재감사(1단계 3~5) |
| 와이어프레임만 수정 | designer 실행 → auditor 재감사 |
| 재감사만 | auditor 실행 |
| 설계 변경 | architect 재호출(변경 이력 남김) → 영향받는 모듈만 3단계 재실행 |
| 특정 모듈(M{n})만 | backend/frontend/qa로 해당 모듈만 3단계 실행 |
| 최종 검증만 | 4단계 |

확정본(`docs/planning/`)을 바꾸는 부분 재실행이면 사용자 확인 게이트를 다시 거친다.

### 1단계: 기획 보정

**실행 모드: 지속형 에이전트 협업**

1. **준비**: `_workspace/`를 만들고 `state.json`을 `{"phase":"1"}`로 쓴다. 원본이 `docs/source/PITL_기획서_v1.md`에 있는지 확인한다.
2. **에이전트 실행**: 한 메시지에서 세 명을 병렬로 실행한다.
   - `Agent(name: "planner", subagent_type: "product-planner", prompt: "PRD v2를 prd-writing 스킬대로 작성하라. 입력: docs/source/PITL_기획서_v1.md, 기준 REQ: .claude/skills/dasigam-product-principles/references/req-baseline.md. 출력: _workspace/01_product-planner_prd_v2.md. 끝나면 designer와 리더에게 경로를 알려라.")`
   - `Agent(name: "designer", subagent_type: "ux-designer", prompt: "와이어프레임 v2를 wireframe-v2 스킬대로 작성하라. planner의 PRD v2 경로를 받기 전에는 화면 목록과 공통 요소 뼈대만 준비하라. 출력: _workspace/01_ux-designer_wireframes_v2.md. 끝나면 auditor와 리더에게 알려라.")`
   - `Agent(name: "auditor", subagent_type: "spec-auditor", prompt: "기획 보정 감사자다. 지금은 쓸 수 있는 도구 목록만 리더에게 보고하고 대기하라. PRD와 와이어프레임이 모두 준비됐다는 알림을 받으면 r1 감사를 시작하라.")`
3. **작업 등록**: TaskCreate로 의존 관계를 건다. T1 PRD v2(planner) → T2 와이어프레임 v2(designer, T1 의존) → T3 감사 r1(auditor, T1·T2 의존).
   - 각 에이전트의 첫 보고에서 도구 목록을 확인한다. TaskUpdate 등이 빠진 에이전트가 있으면 리더가 대신 상태를 갱신한다.
4. **감사·수정 반복** (최대 3회차, r1~r3)
   - 두 문서가 모두 완료되면 `SendMessage({to: "auditor"}, "PRD v{N}, WF v{N} 준비됨. r{K} 감사하라.")`.
   - PASS → 5로 간다.
   - FAIL → auditor가 planner·designer에게 수정 요청을 직접 보낸다. 리더는 보고서의 수정 요청을 확인하고, PRD 수정이 와이어프레임에 영향을 주면 designer에게 PRD 개정판을 기다리라고 알린다. 개정판이 모두 나오면 다음 회차 감사를 요청한다.
   - r3도 FAIL이면 더 돌리지 않는다. 남은 Critical·Major 목록과 회차별 변화를 정리해 사용자에게 보고하고 "남은 항목을 결정해 주면 반영 / 이 상태로 진행 / 중단" 중 하나를 고르게 한다. 같은 지적이 반복되는 것은 대개 정본 자체의 공백이라 사용자 결정이 필요하기 때문이다.
5. **동결**:
   - planner·designer·auditor에게 "1단계 산출물을 동결한다. 이후 수정은 새 버전 파일로 쓰고 리더에게 알려라"를 보낸다.
   - 최신 버전을 `docs/planning/PRD_v{N}.md`, `docs/planning/wireframes_v{N}.md`, 최종 감사 보고서를 `docs/planning/audit_v{N}.md`로 복사한다.
   - `shasum docs/planning/*.md > _workspace/freeze_01.sha`. `state.json`의 phase를 `"gate"`로 바꾼다.

### ⏸ 사용자 확인 게이트

PRD v{N}의 Must REQ 목록, 화면 목록, 감사 Exit Criteria 결과, `[결정 필요]` 항목을 요약해 보여주고 AskUserQuestion으로 "이대로 개발 진행 / 수정할 부분 있음"을 묻는다. 수정 요청이 오면 1단계 부분 재실행으로 돌아간다. 승인되면 phase를 `"2"`로 바꾼다.

### 2단계: 기술 설계

**실행 모드: 서브에이전트 위임** (이름 없이 1회 호출, 결과를 기다린다)

- `Agent(subagent_type: "architect", run_in_background: false, prompt: "docs/planning/PRD_v{N}.md와 wireframes_v{N}.md를 근거로 nextjs-mvp-build 스킬 3절의 설계 문서를 작성하라. 출력: docs/design/tech_design.md, docs/design/api_contract.md, _workspace/02_architect_summary.md(모듈 목록 표 포함). 반환: 모듈 목록, [결정 필요] 항목, req_trace 결과 요약.")`
- 반환 후 리더가 `req_trace.py --prd docs/planning/PRD_v{N}.md --targets docs/design`을 직접 실행해 Must REQ 누락이 없는지 확인한다. 누락이 있으면 architect를 한 번 더 호출한다.
- `[결정 필요]` 중 구현을 막는 항목(예: 인증 방식, 영수증 처리 범위)이 있으면 사용자에게 묻는다. 막지 않는 항목은 기본값으로 진행하고 보고서에 적는다.
- phase를 `"3"`으로, `modules`를 모듈 목록으로 초기화한다.

### 3단계: 모듈 구현

**실행 모드: 지속형 에이전트 협업**

1. **에이전트 실행**: 한 메시지에서 병렬 실행한다.
   - `Agent(name: "backend", subagent_type: "backend-dev", prompt: "설계: docs/design/. 리더의 모듈 배정을 기다려라. 먼저 쓸 수 있는 도구 목록을 보고하라.")`
   - `Agent(name: "frontend", subagent_type: "frontend-dev", prompt: 같은 형식)`
   - `Agent(name: "qa", subagent_type: "qa-inspector", prompt: "모듈 완료 알림을 받을 때마다 integration-qa 모듈 QA를 실행하라. 먼저 도구 목록을 보고하라.")`
2. **작업 등록**: `_workspace/02_architect_summary.md`의 모듈마다 TaskCreate로 `M{n}-BE`(backend), `M{n}-FE`(frontend), `M{n}-QA`(qa, BE·FE 의존)를 만든다. 모듈 사이 의존은 설계 문서를 따른다. M0(기반)은 backend가 프로젝트를 만들고, frontend는 M0-BE 완료 후 시작한다.
3. **진행**:
   - 모듈 배정은 SendMessage로 한다: "M{n} 시작. 포함 REQ: ..., 완료 조건: ..., 완료 메모: _workspace/03_{name}_M{n}.md".
   - 개발자가 M{n}을 끝내면 qa가 바로 검사한다. 그동안 개발자는 다음 모듈을 시작할 수 있다. 단, qa의 수정 요청이 오면 새 모듈보다 먼저 처리한다.
   - qa가 "통과"를 보고하면 `state.json`의 해당 모듈을 `"done"`으로 바꾼다.
   - 같은 모듈의 수정→재검사가 3회를 넘으면 qa가 리더에게 넘긴다. 리더는 원인을 보고 계약 변경(architect 재호출)이 필요한지, 사용자 결정이 필요한지 판단한다.
   - 계약 변경 요청이 오면 리더가 architect를 다시 호출해 `api_contract.md`를 고치고 backend·frontend·qa 모두에게 알린다.
4. **마지막 모듈 후**: qa에게 integration-qa 3절 핵심 흐름 스모크를 지시한다(`_workspace/04_qa-inspector_final.md`).
5. **동결**: backend·frontend에 "3단계 코드를 동결한다. 4단계 지시 전에는 수정하지 마라"를 보낸다. `find web/src web/prisma -type f | sort | xargs shasum > _workspace/freeze_03.sha`. phase를 `"4"`로 바꾼다.

### 4단계: 최종 검증

**실행 모드: 워크플로 조율**

1. `cd web && python3 ../.claude/skills/integration-qa/scripts/extract_boundaries.py . --groups 4 > ../_workspace/04_boundaries.json`
2. `references/final-verify-workflow.md`의 스크립트를 `Workflow`의 `script`로 넘긴다. `args`: `{ round, groups, prd, contract, ts }`. 받은 `runId`를 `state.json`에 적는다. 완료 알림 전에는 결과를 단정하지 않는다.
3. 결과를 `_workspace/04_workflow_round{N}.json`에 저장한다.
4. `confirmed`가 0건이고 `implAudit.verdict`가 PASS면 5단계로 간다.
5. 아니면 확정 항목을 owner별로 backend·frontend에 SendMessage로 보낸다(에이전트가 종료됐으면 같은 유형을 새 이름 `backend2` 등으로 실행하고 보고서 경로를 넘긴다). 수정 후 `shasum -c _workspace/freeze_03.sha`로 바뀐 파일을 확인하고, 해시를 새로 기록한 뒤 `round`를 올려 다시 실행한다. 최대 2회차까지 하고, 그래도 남으면 남은 항목을 보고서에 적는다.
6. `uncertain` 항목은 통과로 세지 않는다. 리더가 해당 파일을 직접 열어 확인하거나 다음 회차에 다시 검증한다.

### 5단계: 보고

1. `_workspace/05_final_report.md`를 쓴다: 확정 문서 경로, 구현된 REQ 표(implAudit), 남은 이슈, 수행하지 못한 검증(예: UI 스모크 미수행), 결정 기록, 실행 방법(`cd web && npm install && npx prisma db push && npm run seed && npm run dev`).
2. 사용자에게 요약을 보고한다. `_workspace/`는 지우지 않는다.
3. phase를 `"5"`로 바꾼다. 팀을 해체하는 절차는 없다. 남은 에이전트는 필요하면 TaskStop으로 중지한다.

## 오류 처리

| 상황 | 대응 |
|---|---|
| 지속형 에이전트가 응답하지 않음 | SendMessage로 상태를 확인하고 다시 지시한다. 그래도 실패하면 같은 `subagent_type`을 새 이름(`planner2` 등)으로 실행하고 최신 산출물 경로와 감사·QA 보고서 경로를 넘긴다 |
| 사용량 한도 소진·인증 만료·권한 거부 | 다시 시도하지 않는다. 부분 산출물을 직접 열어 어디까지 진행됐는지 확인하고 `_workspace/blocked.md`에 기록한 뒤 사용자에게 알린다(한도면 풀리는 시각 포함). 에이전트의 판단을 리더가 추측해 채우지 않는다 |
| 감사 r3까지 FAIL | 1단계 4의 사용자 결정 절차 |
| 문서 간 충돌 | 지우지 않고 출처와 함께 나란히 적고 `[결정 필요]`로 올린다 |
| 계약 불일치가 반복됨 | 개발자끼리 우회하지 않게 하고 architect를 재호출해 계약을 고친다 |
| 워크플로 `agent()` 실패(null) | 스크립트가 `missingGroups`로 알린다. 실패한 묶음만 다음 회차에 다시 넣는다 |
| 워크플로 결과가 비어 있음 | 성공으로 보지 않는다. transcript의 `journal.jsonl`에서 실제 반환값을 확인한다 |
| `npm install`·빌드 환경 실패 | 오류 원문을 사용자에게 보여주고 환경 문제(Node 버전 등)인지 확인한다. 코드 문제와 섞어 판단하지 않는다 |
| 동결 해시 불일치 | 무엇이 바뀌었는지 확인하고, 바뀌기 전 내용을 읽은 단계를 다시 실행할지 정한다 |
| 에이전트 절반 이상 실패 | 사용자에게 알리고 계속할지 묻는다 |

## 테스트 시나리오

### 정상 흐름
1. 사용자: "다시감 하네스 실행해줘". `_workspace/`가 없으므로 1단계부터 시작한다.
2. planner가 PRD v2를, designer가 WF v2를 쓴다. auditor r1이 FAIL(예: KPI 이벤트 2개 누락)을 내면 각자 v3를 쓰고, r2에서 PASS가 나온다.
3. 동결 후 게이트에서 사용자가 승인한다. architect가 M0~M6 모듈 목록을 낸다.
4. 3단계에서 모듈마다 BE·FE → QA를 거치고, M3에서 응답 필드명 불일치를 qa가 잡아 frontend가 수정한다. 스모크가 통과한다.
5. 4단계 워크플로 1회차에서 확정 1건을 backend가 고치고, 2회차는 확정 0건에 implAudit PASS다.
6. 예상 결과: `docs/planning/PRD_v3.md`, `docs/design/*.md`, 동작하는 `web/`, `_workspace/05_final_report.md`.

### 오류 흐름
1. 1단계 r3까지 FAIL이고, 남은 Critical은 "영수증 인증 방식 미정" 1건이다.
2. 리더가 더 반복하지 않고 사용자에게 선택지를 묻는다. 사용자가 "MVP는 사진 첨부만, OCR은 Phase 2"로 정한다.
3. 리더가 결정을 planner에게 전달해 PRD v4를 만들고 auditor r4로 확인한다(사용자 결정에 따른 추가 회차). PASS가 나오면 게이트로 간다.
4. 보고서와 `CLAUDE.md` 변경 이력에는 사용자 결정 사항을 남긴다.

### 오류 흐름 2
1. 3단계 도중 backend가 사용량 한도로 멈춘다.
2. 리더는 다시 시도하지 않는다. `web/`과 `_workspace/03_backend-dev_M*.md`를 열어 완료된 모듈을 확인하고 `_workspace/blocked.md`에 남긴 뒤, 한도가 풀리는 시각과 함께 보고한다.
3. 한도가 풀린 뒤 "계속"을 받으면 0단계가 `state.json`을 읽고 멈춘 모듈부터 `backend2`로 재개한다.
