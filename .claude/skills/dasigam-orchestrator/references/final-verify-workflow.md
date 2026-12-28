# 4단계 최종 검증 워크플로 스크립트

오케스트레이터 4단계에서 `Workflow` 도구의 `script`에 아래 코드를 그대로 넣고 `args`만 바꿔 실행한다.

## args 만들기 (메인 에이전트가 실행 직전에)

```bash
cd web && python3 ../.claude/skills/integration-qa/scripts/extract_boundaries.py . --groups 4 > ../_workspace/04_boundaries.json
```

```json
{
  "round": 1,
  "groups": "<04_boundaries.json의 groups 배열>",
  "prd": "docs/planning/PRD_v{N}.md",
  "contract": "docs/design/api_contract.md",
  "ts": "2026-11-22T15-00"
}
```

- `round`는 수정 후 다시 검증할 때마다 1씩 올린다. 프롬프트에 round가 들어가므로 바뀐 코드를 캐시된 옛 결과로 판정하는 일을 막는다.
- 기본 묶음 수는 4다(에이전트 최대 9명: 검사 4 + 반증 4 + 명세 감사 1). 사용자가 "철저히", "전수"를 요청하면 `--groups`를 연결 지점 수만큼 늘린다.

## 스크립트

```javascript
export const meta = {
  name: 'dasigam-final-verify',
  description: '다시감 web/의 연결 지점 묶음별 통합 검사와 반증 검증, PRD 대비 구현 감사를 함께 실행한다',
  phases: [
    { title: '연결 검사', detail: '연결 지점 묶음마다 생산자·소비자 코드를 함께 읽어 계약 불일치를 찾는다' },
    { title: '반증 검증', detail: '발견 항목이 실제 실행 오류나 명세 위반인지 반대 관점에서 판정한다' },
    { title: '명세 감사', detail: 'PRD Must REQ와 이벤트가 코드에 구현됐는지 감사한다' },
  ],
}

const FINDINGS = { type: 'object', required: ['findings'], properties: {
  findings: { type: 'array', items: { type: 'object',
    required: ['title', 'file', 'evidence', 'severity', 'owner'], properties: {
      title: { type: 'string' },
      file: { type: 'string', description: '파일:행' },
      evidence: { type: 'string', description: '생산자 쪽과 소비자 쪽 코드 인용 또는 재현 결과' },
      severity: { type: 'string', enum: ['Blocker', 'Major', 'Minor'] },
      owner: { type: 'string', enum: ['backend', 'frontend', 'both'] },
      fix: { type: 'string' } } } } } }

const VERDICTS = { type: 'object', required: ['verdicts'], properties: {
  verdicts: { type: 'array', items: { type: 'object',
    required: ['index', 'status', 'reason'], properties: {
      index: { type: 'integer' },
      status: { type: 'string', enum: ['confirmed', 'refuted', 'uncertain'] },
      reason: { type: 'string' } } } } } }

const IMPL_AUDIT = { type: 'object', required: ['verdict', 'reqs', 'events', 'forbidden'], properties: {
  verdict: { type: 'string', enum: ['PASS', 'FAIL'] },
  reqs: { type: 'array', items: { type: 'object', required: ['req', 'status', 'evidence'], properties: {
    req: { type: 'string' }, status: { type: 'string', enum: ['implemented', 'partial', 'missing'] },
    evidence: { type: 'string' } } } },
  events: { type: 'array', items: { type: 'object', required: ['event', 'implemented'], properties: {
    event: { type: 'string' }, implemented: { type: 'boolean' }, where: { type: 'string' } } } },
  forbidden: { type: 'integer', description: 'forbidden_scan.py 위반 건수' },
  notes: { type: 'string' } } }

const groups = (args.groups ?? []).filter(g => Array.isArray(g) && g.length)
const round = args.round ?? 1
if (!groups.length) return { error: '연결 지점 묶음(args.groups)이 비어 있습니다. extract_boundaries.py 출력을 확인하세요.' }

const [checked, implAudit] = await parallel([
  () => pipeline(
    groups,
    (g, _item, i) => agent(
      `[최종 검증 ${round}회차 · 묶음 ${i + 1}/${groups.length}] integration-qa 스킬 2절의 연결 지점 대조를 아래 연결 지점에 대해 수행하라. ` +
      `각 API의 route 파일과 소비자 파일을 모두 열어 응답 구조·필드명·공용 타입·상태 분기·계측 이벤트를 대조하라. ` +
      `계약 문서: ${args.contract}. 코드를 고치지 말고 발견 항목만 반환하라. 문제가 없으면 빈 배열을 반환하라.\n` +
      JSON.stringify(g, null, 2),
      { agentType: 'qa-inspector', label: `검사:${i + 1}`, phase: '연결 검사', schema: FINDINGS }),
    (r, _item, i) => {   // pipeline 단계 인자: (이전 결과, 원래 항목, 인덱스)
      const fs = r?.findings ?? []
      if (!fs.length) return { group: i, findings: [] }
      return agent(
        `[반증 검증 ${round}회차] 다음 발견 항목들이 실제로 실행 오류, 데이터 손상, 또는 다시감 제품 원칙 위반을 일으키는지 ` +
        `해당 파일을 직접 열어 반대 관점에서 판정하라. 근거가 충분하면 confirmed, 코드상 문제가 아니면 refuted, 판단이 어려우면 uncertain. ` +
        `index는 아래 배열의 0부터 시작하는 순번이다.\n` + JSON.stringify(fs, null, 2),
        { label: `반증:${i + 1}`, phase: '반증 검증', schema: VERDICTS, effort: 'high' })
        .then(v => ({ group: i, findings: fs.map((f, k) => ({ ...f, verdict: (v?.verdicts ?? []).find(x => x.index === k) ?? null })) }))
    }),
  () => agent(
    `[구현 감사 ${round}회차] spec-traceability-audit 스킬의 구현 감사 모드로 ${args.prd} 대비 web/ 구현을 감사하라. ` +
    `req_trace.py와 forbidden_scan.py를 실행하고, Must REQ마다 인수 기준 충족 여부를 코드·테스트 근거로 판정하라. 문서를 고치지 마라.`,
    { agentType: 'spec-auditor', label: '명세 감사', phase: '명세 감사', schema: IMPL_AUDIT }),
])

const groupResults = (checked ?? []).filter(Boolean)
const missingGroups = groups.length - groupResults.length
if (missingGroups) log(`연결 검사 묶음 ${groups.length}개 중 ${missingGroups}개가 결과 없이 실패했습니다.`)
const all = groupResults.flatMap(g => g.findings ?? [])
const confirmed = all.filter(f => f.verdict?.status === 'confirmed')
const uncertain = all.filter(f => f.verdict?.status === 'uncertain' || !f.verdict)
log(`발견 ${all.length}건 중 확정 ${confirmed.length}건, 판단 보류 ${uncertain.length}건입니다.`)
if (!implAudit) log('명세 감사 에이전트가 결과를 반환하지 못했습니다.')

return {
  round,
  confirmed,
  uncertain,
  refutedCount: all.filter(f => f.verdict?.status === 'refuted').length,
  missingGroups,
  implAudit: implAudit ?? null,
}
```

## 결과 처리

- `confirmed`: 담당자(owner)별로 묶어 수정 지시한다.
- `uncertain`: 메인 에이전트가 직접 해당 파일을 열어 확인하거나, 다음 회차에 다시 검증한다. 통과로 세지 않는다.
- `implAudit.verdict === 'FAIL'`: missing/partial REQ를 수정 지시에 포함한다.
- 원문 반환값은 `_workspace/04_workflow_round{N}.json`에 저장한다.
