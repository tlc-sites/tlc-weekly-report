# 교역자 로테이션 앱 연동 창구 (DB 65)

HB 목사님의 교역자 로테이션 앱(sweeter.my)이 교회 보고서에서 읽어 가는 창구입니다.
표를 직접 열지 않고 아래 함수로만 드립니다. 모두 **로그인한 부산 캠퍼스 담당 교역자**만 부를 수 있고,
그 밖의 사람은 `forbidden` 오류를 받습니다.

- 부산 캠퍼스 담당 교역자 = 부산 캠퍼스 그룹에 검토자(reviewer)이거나 직책이 교역자·담당교역자로 등록된 활동 중인 교역자. 2026-11-30 운영 기준 8명(이흥배 목사님 포함).
- 부르는 법(supabase-js): `supabase.schema("report").rpc("함수 이름", { 인자 })`
- 로그인: 교회 보고서와 같은 이메일 6자리 코드 로그인(`verifyOtp`). 코드 방식이라 로그인 허용 주소(Redirect URLs)는 넣지 않습니다(2026-12-02 확인).

## 1. `busan_reports(p_since date, p_until date)` — 부산 보고

제출·확인 완료된 부산 보고만 줍니다. 작성 중은 주지 않습니다. 두 인자는 주차(그 주 일요일) 기준이고 빼면 전체입니다.
가장 오래된 보고는 2026-10-17입니다(그전 구글 폼 자료는 앱에 없습니다).

| 칸 | 뜻 |
|---|---|
| `id` | 보고 고유 id |
| `week` | 주차(그 주 일요일) |
| `meeting_date` | 보고 날짜 |
| `author_id`, `author_name` | 제출한 교역자 |
| `status` | `submitted`(제출) / `reviewed`(확인 완료) |
| `submitted_at`, `reviewed_at` | 제출·확인 시각 |
| `updated_at` | 마지막 수정 시각. 제출 뒤 고쳐지면 바뀝니다 |
| `details` | 보고 내용(아래) |
| `comments` | 코멘트 `[{id, author_name, body, created_at, replies:[{author_name, body, created_at}]}]` |

`details`에 담기는 것: `companion`(동행 스텝), `depart_pangyo`·`depart_busan`(출발 날짜), `offerings`·`offerings_other`(헌금), `counts`(교통·식비 횟수), `lodging`(숙소), `saturday`·`saturday_other`(토요일 모임), `sections`(부서별 내용), `texts`(사역 소식), `report_mode`.
담임 목사님·사모님께 드리는 글, 이메일, 알림 설정 같은 내부 표시는 들어 있지 않습니다.

### 화면 칸과 저장 키

보고 쓰기 화면의 칸마다 글이 어느 키로 오는지입니다. `report_mode`는 지금 늘 `legacy`이니 값과 관계없이 `texts`와 `sections`를 모두 읽어 주세요.

| 화면 칸(카드) | 화면의 글 제목 | 저장 키 | 숙지 칸(`section_key`) |
|---|---|---|---|
| (맨 위) | 교회 전체적인 사역 중점 사항 및 방향 | `texts.direction` | `direction` |
| 예배팀 | 예배팀 소식 | `sections.worship` | `worship` |
| 장년부 | 장년부 관련 소식이나 대화 | `texts.adults` | `adults` |
| 청년부 | 청년부 모임과 성도 소식, 대화 | `texts.young_adults` | `young_adults` |
| 교회학교 | 영 · 유아 · 유치 · 초등소식 | `sections.school` | `school` |
| 교회학교 | 중고등부 소식 | `texts.youth` | `school` |
| 오벧에돔 | 진행 내용 | `sections.obed_edom` | `obed_edom` |
| 새가족 현황 | 새가족 관련 보고 | `texts.visitors` | `newcomers` |
| 웰컴팀 | 방문자 관련 보고 | `sections.welcome` | `welcome` |
| 새가족 교육 | 진행 내용 | `sections.training` | `training` |
| (아래) | 시설 관련 사항 | `texts.facilities` | `facilities` |
| (아래) | 성도님들의 섬김 받은 사항 | `texts.served` | `served` |
| (아래) | 그 외 특기 사항 | `texts.others` | `others` |

예전 보고에는 `sections.adults`·`sections.young_adults`·`sections.newcomers`가 있을 수 있습니다(같은 숙지 칸으로 갑니다).

## 2. `busan_handover_list(p_open_only boolean default true)` — 다음 교역자 숙지

부산 보고의 줄마다 교역자가 「다음 교역자 숙지」로 표시한 것입니다. 표시는 교회 보고서 화면(부산 보고 열람)에서 합니다.
`p_open_only`가 참이면 아직 이어받지 않은 것만 줍니다.

| 칸 | 뜻 |
|---|---|
| `id` | 표시 고유 id |
| `report_id`, `week`, `meeting_date`, `report_author` | 어느 보고 |
| `section_key`, `section_label` | 어느 칸 |
| `excerpt` | 표시한 내용(아래) |
| `checked_by`, `checked_by_name`, `checked_at` | 표시한 사람·때 |
| `done_by`, `done_by_name`, `done_at` | 이어받은 사람·때(아직이면 비어 있음) |
| `report_updated_at` | 그 보고의 마지막 수정 시각 |

`excerpt`는 두 가지입니다.
- 열람 화면에서 줄마다 표시한 것: 그 한 줄.
- 작성자가 쓸 때 칸 오른쪽 「다음 주에 이어서 챙겨주세요」를 고른 것(2026-12-02부터): 그 칸 글 전체(여러 줄, 최대 4000자). 제출 뒤 글이 바뀌면 예전 항목은 지워지고 새 글로 다시 올라옵니다.

칸 글은 `sections` 글이 먼저, 그다음 `texts` 글이 빈 줄 하나를 사이에 두고 붙습니다. `texts` 글 앞에는 `제목: `이 붙으므로, 소제목은 **그 texts 글의 첫 줄 맨 앞**에만 나옵니다. 접두어는 정확히 아래 글자(콜론 뒤 띄어쓰기 한 칸)입니다.

| 숙지 칸 | 접두어 |
|---|---|
| `adults` | `장년부 관련 소식이나 대화: ` |
| `young_adults` | `청년부 모임과 성도 소식, 대화: ` |
| `school` | `중고등부 소식: ` |
| `newcomers` | `새가족 관련 보고: ` |

나머지 칸(`direction`, `worship`, `obed_edom`, `welcome`, `training`, `facilities`, `served`, `others`)에는 접두어가 없습니다.

쓰기 함수(로테이션 앱에서 「이어받았음」을 누를 때):
- `busan_handover_set_done(p_item uuid, p_done boolean)` — 이어받았음 표시/취소
- `busan_handover_mark(p_report, p_section, p_label, p_excerpt, p_on)` — 숙지 표시 켜기/끄기(끄기는 표시한 본인만). 보통은 교회 보고서 화면에서 합니다.

## 3. `minister_roster()` — 교역자 명단

| 칸 | 뜻 |
|---|---|
| `id` | 고유 id(로그인 id와 같음) |
| `real_name` | 이름 |
| `status` | `active`(활동 중) / `disabled`(쉬는 중·사용 중지) |
| `departments` | 담당 부서 `[{group_id, name, type, position}]`(검토자이거나 교역자 직책인 부서만) |

이메일은 드리지 않습니다.

## 4. `weekly_submission_status(p_week date)` — 사역 한눈에

그 주(일요일 날짜) 매주 보고하는 부서별 제출 상태 개수입니다. 본문과 코멘트는 없습니다.
칸: `group_id`, `group_name`, `parent_name`, `group_type`, `submitted`, `reviewed`, `drafts`(작성 중 개수), `no_meeting`(모임 없음 표시).

## 시험 자료

`docs/busan-rotation-sample.json`: 함수가 돌려주는 모양 그대로, 지어낸 이름과 가짜 id로 만든 자료입니다.

## 정한 것 · 아직 정하지 않은 것

- 로그인 허용 주소: 넣지 않음(코드 방식).
- 「가능한 날 입력해 주세요」 알림: 로테이션 앱이 안 적은 분께만 보냄(2026-12-02 HB 목사님). 교회 보고서 앱은 만들지 않음.
- 부산 보고 사본(로테이션 앱 Firebase): HB 목사님 제안 — 부산 담당 8분만 보안 규칙으로, 12주 보관 후 자동 삭제, `updated_at`으로 따라 고치고 원본 삭제·요청 시 삭제. 담임 목사님 확인 전.
