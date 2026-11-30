# 교역자 로테이션 앱 연동 창구 (DB 65)

HB 목사님의 교역자 로테이션 앱(sweeter.my)이 교회 보고서에서 읽어 가는 창구입니다.
표를 직접 열지 않고 아래 함수로만 드립니다. 모두 **로그인한 부산 캠퍼스 담당 교역자**만 부를 수 있고,
그 밖의 사람은 `forbidden` 오류를 받습니다.

- 부산 캠퍼스 담당 교역자 = 부산 캠퍼스 그룹에 검토자(reviewer)이거나 직책이 교역자·담당교역자로 등록된 활동 중인 교역자. 2026-11-30 운영 기준 8명(이흥배 목사님 포함).
- 부르는 법(supabase-js): `supabase.schema("report").rpc("함수 이름", { 인자 })`
- 로그인: 교회 보고서와 같은 이메일 코드 로그인. 로테이션 앱 주소를 로그인 허용 주소에 넣는 일은 셀 케어 개발자와 함께 정해야 합니다(같은 Supabase 프로젝트).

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

칸 키: `direction`(교회 전체 사역 방향), `worship`(예배), `adults`(장년부), `young_adults`(청년부), `school`(교회학교), `obed_edom`(오벧에돔), `newcomers`(새가족 현황), `welcome`(웰컴팀), `training`(새가족 교육), `facilities`(시설), `served`(섬김 받은 사항), `others`(그 외).

## 2. `busan_handover_list(p_open_only boolean default true)` — 다음 교역자 숙지

부산 보고의 줄마다 교역자가 「다음 교역자 숙지」로 표시한 것입니다. 표시는 교회 보고서 화면(부산 보고 열람)에서 합니다.
`p_open_only`가 참이면 아직 이어받지 않은 것만 줍니다.

| 칸 | 뜻 |
|---|---|
| `id` | 표시 고유 id |
| `report_id`, `week`, `meeting_date`, `report_author` | 어느 보고 |
| `section_key`, `section_label` | 어느 칸 |
| `excerpt` | 표시한 줄의 내용 |
| `checked_by`, `checked_by_name`, `checked_at` | 표시한 사람·때 |
| `done_by`, `done_by_name`, `done_at` | 이어받은 사람·때(아직이면 비어 있음) |
| `report_updated_at` | 그 보고의 마지막 수정 시각 |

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

## 아직 정하지 않은 것

- 로테이션 앱 로그인 허용 주소(셀 케어 개발자와 함께)
- 부산 보고 사본을 로테이션 앱(Firebase)에 둘지와 보관 기간(담임 목사님 확인)
- 「가능한 날 입력해 주세요」 알림은 교회 보고서 앱이 보내기로 했고, 보낼 날짜·문구가 정해지면 만듭니다
