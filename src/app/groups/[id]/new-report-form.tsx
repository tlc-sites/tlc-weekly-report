import { CampusDepartureField } from "@/components/campus-departure-field";
import { SubmitButton } from "@/components/submit-button";
import { Field, inputClass } from "@/components/ui";
import { groupDisplayName, meetingDisplayName } from "@/lib/group-display";
import type { Group } from "@/lib/groups";
import { serviceOccursOn } from "@/lib/service-schedule";
import { createClient } from "@/lib/supabase/server";
import { SESSION_LABEL, sessionKinds } from "@/lib/team-session";
import { dateInWeek, reportDateMax, todayKST } from "@/lib/week";
import { createReport } from "./actions";
import { NewReportFields } from "./new-report-fields";
import { ReportKindFields } from "./report-kind-fields";
import { WriteSubmitBar } from "./write-submit-bar";

// 새 보고 만들기 양식. 파트 화면(card)과 보고 쓰기 화면(write)이 함께 쓴다. 보내는 값과 서버 동작은 같다.
// write: 아래 고정 버튼에 「파트 · 예배 보고 쓰기」를 보이고, 「이상 없이 마쳤습니다」는 그 위 흰 버튼으로 둔다.
export async function NewReportForm({ group, week, userId, authorName, pick, variant }: { group: Pick<Group, "id" | "name" | "type">; week: string; userId: string; authorName: string; pick?: string; variant: "card" | "write" }) {
  const supabase = await createClient();
  const today = todayKST();
  const maxDate = reportDateMax(week, today);
  const id = group.id;
  const [services, meetingTypes, myMembership, lastMine] = await Promise.all([
    supabase
      .from("group_service_types")
      .select("service:service_types(id, name, weekday, month_week, sort_order, is_active)")
      .eq("group_id", id)
      .then((r) =>
        (r.data ?? [])
          .map((x) => x.service as unknown as { id: string; name: string; weekday: number | null; month_week: number | null; sort_order: number; is_active: boolean })
          .filter((s) => s && s.is_active)
          .sort((a, b) => a.sort_order - b.sort_order),
      ),
    supabase.from("group_meeting_types").select("id, name, weekday").eq("group_id", id).eq("is_active", true).order("sort_order").then((r) => r.data ?? []),
    supabase.from("memberships").select("position").eq("user_id", userId).eq("group_id", id).maybeSingle(),
    // 지난번 내 보고(이 파트): 보고 종류와 예배·모임을 기본으로 골라 두는 데만 쓴다
    supabase.from("reports").select("session_type:details->>session_type, service_type_id, group_meeting_type_id").eq("group_id", id).eq("author_id", userId).order("created_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  // 선택한 주차 안에서 예배 요일을 자동 지정한다.
  const defaultDate = (weekday: number | null) => (weekday === null ? maxDate : dateInWeek(week, weekday));
  const last = lastMine.data;
  const lastKind = typeof last?.session_type === "string" ? (last.session_type as keyof typeof SESSION_LABEL) : undefined;
  const lastMeeting = last?.service_type_id ? `service:${last.service_type_id}` : last?.group_meeting_type_id ? `meeting:${last.group_meeting_type_id}` : undefined;
  const duty = myMembership.data?.position ?? "";
  const options = [
    ...services.filter((s) => serviceOccursOn(defaultDate(s.weekday), s)).filter((s) => defaultDate(s.weekday) <= today).map((s) => ({ value: `service:${s.id}`, label: s.name, date: defaultDate(s.weekday), fixedDate: s.weekday !== null })),
    ...meetingTypes.filter((m) => defaultDate(m.weekday) <= today).map((m) => ({ value: `meeting:${m.id}`, label: meetingDisplayName(m.name), date: defaultDate(m.weekday), fixedDate: m.weekday !== null })),
  ];
  const write = variant === "write";
  const startText = group.type === "education" ? "출결 체크 시작" : "작성 시작";

  return (
    <form action={createReport} className={`flex flex-col gap-4 ${write ? "write-form" : ""}`}>
      <input type="hidden" name="groupId" value={id} />
      <input type="hidden" name="reportWeek" value={week} />
      <ReportKindFields minDate={week} maxDate={maxDate} kinds={sessionKinds(group.type)} initialKind={pick ? "standard" : lastKind}>
        {group.type === "campus" ? (
          <>
            <input type="hidden" name="meeting" value="campus" />
            <CampusDepartureField defaultDate={maxDate} />
          </>
        ) : (
          <NewReportFields key={week} options={options} fallbackDate={defaultDate(null)} maxDate={maxDate} minDate={week} initial={pick ?? lastMeeting} quick={group.type === "worship"} />
        )}
      </ReportKindFields>
      {/* 작성자·담당은 로그인 정보와 파트 직책으로 채워 두고, 필요할 때만 펼쳐 고친다(접혀 있어도 함께 저장된다) */}
      <details className="rounded-xl border border-border bg-surface px-3 py-2" open={!authorName || undefined}>
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2">
          <span className="min-w-0">작성자 <b>{authorName || "이름 없음"}</b>{duty ? <> · {duty}</> : null}</span>
          <span className="shrink-0 font-semibold text-accent">바꾸기</span>
        </summary>
        <div className="grid grid-cols-1 gap-3 pb-2 pt-1 sm:grid-cols-2">
          <Field label="작성자 이름 (필수)"><input name="authorName" required maxLength={100} defaultValue={authorName} className={inputClass} /></Field>
          <Field label="담당 직책·파트"><input name="dutyPart" maxLength={100} defaultValue={duty} placeholder="예: 오퍼레이터 · 방송 음향" className={inputClass} /></Field>
        </div>
      </details>
      {write ? (
        <WriteSubmitBar partName={groupDisplayName(group.name)} fallback={startText} />
      ) : (
        <SubmitButton pendingText="작성 화면 여는 중…">{startText}</SubmitButton>
      )}
      <p className="text-[15px] text-muted">같은 예배에도 담당자마다 따로 보고를 쓸 수 있습니다.</p>
    </form>
  );
}
