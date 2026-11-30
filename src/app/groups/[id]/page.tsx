import { ReportStatusBadge } from "@/components/report-status";
import { BusanHandoverList } from "./busan-handover-list";
import {CampusDepartureField} from "@/components/campus-departure-field";
import {groupDisplayName,meetingDisplayName} from "@/lib/group-display";
import { getReportIdentity } from "@/lib/report-identity";
import { ReportKindFields } from "./report-kind-fields";
import { SESSION_LABEL, sessionKinds } from "@/lib/team-session";
import { NoMeeting } from "./no-meeting";
import { SubmitButton } from "@/components/submit-button";
import { serviceOccursOn } from "@/lib/service-schedule";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import Link from "@/components/pending-link";
import {
  BackLink,
  Card,
  ErrorText,
  Field,
  Loading,
  PageTitle,
  inputClass,
  listRowClass,
  pickMessage,
  smallButtonClass,
} from "@/components/ui";
import { getGroupAccess } from "@/lib/access";
import { requireActive } from "@/lib/auth";
import { listGroupsOrdered } from "@/lib/groups";
import type { ReportStatus } from "@/lib/report-forms";
import { addDays, dateInWeek, formatDate, formatWeek, reportWeek, reportDateMax, latestWeekday, todayKST } from "@/lib/week";
import { PastWeekNotice } from "@/components/week-nav";
import { createReport } from "./actions";
import { NewReportFields } from "./new-report-fields";

const MESSAGES: Record<string, string> = {
  invalid: "입력값이 올바르지 않습니다.",
  label: "행사 이름을 입력해 주세요.",
  save: "저장하지 못했습니다. 권한이 있는지 확인하고 다시 시도해 주세요.",
};

type ReportRow = {
  id: string;
  details: Record<string,unknown>;
  meeting_date: string;
  meeting_label: string | null;
  status: ReportStatus;
  submitted_at: string | null;
  author: { real_name: string | null } | null;
  service: { name: string } | null;
  meeting: { name: string } | null;
};

export default function GroupPage({ params, searchParams }: PageProps<"/groups/[id]">) {
  return (
    <Suspense fallback={<Loading />}>
      <GroupContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function GroupContent({ params, searchParams }: PageProps<"/groups/[id]">) {
  const { supabase, profile } = await requireActive();
  const [{ id }, { week: weekParam, error, tab, pick: pickParam, date: dateParam }] = await Promise.all([params, searchParams]);
  const { group, canWrite, canCreateReport, isLeaf } = await getGroupAccess(supabase, id);
  const today = todayKST();
  const week = reportWeek(weekParam, today);
  const maxDate=reportDateMax(week,today);

  // 상위 그룹이면 하위 그룹 목록만 보여 준다
  if (!isLeaf) {
    const children = (await listGroupsOrdered(supabase)).filter((g) => g.parent_id === id);
    return (
      <>
        <BackLink href="/">홈</BackLink><div className="mb-3 flex flex-wrap gap-3 text-sm text-accent"><Link href={`/groups/${id}/team`}>팀 구성 명단</Link><Link href={`/groups/${id}/schedule`}>모임 시간 설정</Link></div>
        <PageTitle>{groupDisplayName(group.name)}</PageTitle>
      {group.settings?.report_category==="internship" && group.parent_id ? <Link href={`/groups/${id}/attendance`} className="mb-4 inline-flex min-h-11 items-center justify-center rounded-xl border border-accent/40 bg-surface px-4 py-3 font-semibold text-accent">참여자 명단·출결 관리</Link>:null}
        <Card>
          <ul className="flex flex-col divide-y divide-border">
            {children.map((g) => (
              <li key={g.id}>
                <Link href={`/groups/${g.id}?week=${week}`} className="flex justify-between py-3">
                  {groupDisplayName(g.name)}
                  <span className="text-muted">›</span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      </>
    );
  }

  // 모임 알림에서 왔을 때(pick·date): 그 예배·날짜에 내가 쓰던 보고가 있으면 바로 연다
  const pick = typeof pickParam === "string" && /^(service|meeting):[0-9a-f-]{36}$/.test(pickParam) ? pickParam : undefined;
  const pickDate = typeof dateParam === "string" && /^\d{4}-\d{2}-\d{2}$/.test(dateParam) ? dateParam : undefined;
  if (pick && pickDate && canCreateReport) {
    const [kind, pickId] = pick.split(":");
    const { data: mine } = await supabase.from("reports").select("id").eq("group_id", id).eq("author_id", profile.id).eq("status", "draft").eq("meeting_date", pickDate).eq(kind === "service" ? "service_type_id" : "group_meeting_type_id", pickId).order("updated_at", { ascending: false }).limit(1).maybeSingle();
    if (mine) redirect(`/reports/${mine.id}`);
  }

  const [reportsRes, weekStatus, services, meetingTypes, myMembership, lastMine] = await Promise.all([
    supabase
      .from("reports")
      .select(
        "id, details, meeting_date, meeting_label, status, submitted_at, author:profiles!reports_author_id_fkey(real_name), service:service_types(name), meeting:group_meeting_types(name)",
      )
      .eq("group_id", id)
      .eq("week", week)
      .order("meeting_date")
      .returns<ReportRow[]>(),
    supabase.from("week_status").select("no_meeting, reason").eq("group_id", id).eq("week", week).maybeSingle(),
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
    supabase
      .from("group_meeting_types")
      .select("id, name, weekday")
      .eq("group_id", id)
      .eq("is_active", true)
      .order("sort_order")
      .then((r) => r.data ?? []),
    supabase.from("memberships").select("position").eq("user_id",profile.id).eq("group_id",id).maybeSingle(),
    // 지난번 내 보고(이 파트): 보고 종류와 예배·모임을 기본으로 골라 두는 데만 쓴다
    supabase.from("reports").select("session_type:details->>session_type, service_type_id, group_meeting_type_id").eq("group_id", id).eq("author_id", profile.id).order("created_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  if (reportsRes.error) throw reportsRes.error;
  const reports = reportsRes.data ?? [];
  const noMeeting = weekStatus.data?.no_meeting ?? false;
  const message = pickMessage(MESSAGES, error);
  const isCurrentWeek = week === latestWeekday(today, 0);

  // 선택한 주차 안에서 예배 요일을 자동 지정한다.
  const defaultDate = (weekday: number | null) =>
    weekday === null ? maxDate : dateInWeek(week, weekday);
  const last = lastMine.data;
  const lastKind = typeof last?.session_type === "string" ? (last.session_type as keyof typeof SESSION_LABEL) : undefined;
  const lastMeeting = last?.service_type_id ? `service:${last.service_type_id}` : last?.group_meeting_type_id ? `meeting:${last.group_meeting_type_id}` : undefined;
  const view = tab === "team" ? "team" : "week";
  const tabHref = (t: string) => `/groups/${id}?${new URLSearchParams({ week, ...(t === "team" ? { tab: "team" } : {}) })}`;
  const authorName = profile.real_name ?? "";
  const duty = myMembership.data?.position ?? "";
  const options = [
    ...services.filter(s => serviceOccursOn(defaultDate(s.weekday), s)).filter(s => defaultDate(s.weekday) <= today).map((s) => ({ value: `service:${s.id}`, label: s.name, date: defaultDate(s.weekday), fixedDate: s.weekday !== null })),
    ...meetingTypes.filter(m => defaultDate(m.weekday) <= today).map((m) => ({ value: `meeting:${m.id}`, label: meetingDisplayName(m.name), date: defaultDate(m.weekday), fixedDate: m.weekday !== null })),
  ];

  return (
    <>
      <BackLink href={`/?week=${week}`}>홈</BackLink>
      <PageTitle sub="일요일~토요일 주간 보고 · 금요일 오후 5시 전달">{groupDisplayName(group.name)}</PageTitle>
      {message ? (
        <div className="mb-4">
          <ErrorText>{message}</ErrorText>
        </div>
      ) : null}

      <nav aria-label="주차 이동" className="mb-4 flex items-center justify-between gap-2">
        <Link href={`/groups/${id}?week=${addDays(week, -7)}${view === "team" ? "&tab=team" : ""}`} className={smallButtonClass}>← 지난주</Link>
        <span className="text-center font-semibold">{formatWeek(week)}</span>
        {isCurrentWeek ? <span className="w-[5.5rem]" aria-hidden /> : <Link href={`/groups/${id}?week=${addDays(week, 7)}${view === "team" ? "&tab=team" : ""}`} className={smallButtonClass}>다음 주 →</Link>}
      </nav>
      {!isCurrentWeek ? <PastWeekNotice week={week} href={`/groups/${id}`}/> : null}
      {group.type === "campus" ? <Suspense fallback={null}><BusanHandoverList /></Suspense> : null}

      {canCreateReport ? (
        <>
          <h2 id="new-report" className="mb-2 scroll-mt-24 text-xl font-semibold">{group.type === "education" ? "출결 관리 · 새 보고 쓰기" : "새 보고 쓰기"}</h2>
          <Card className="mb-6 border-accent/40">
            <form action={createReport} className="flex flex-col gap-4">
              <input type="hidden" name="groupId" value={id} />
              <input type="hidden" name="reportWeek" value={week} />
              <ReportKindFields minDate={week} maxDate={maxDate} kinds={sessionKinds(group.type)} initialKind={pick ? "standard" : lastKind}>
              {group.type === "campus" ? (
                <>
                  <input type="hidden" name="meeting" value="campus" />
                  <CampusDepartureField defaultDate={maxDate}/>
                </>
              ) : (
                <NewReportFields key={week} options={options} fallbackDate={defaultDate(null)} maxDate={maxDate} minDate={week} initial={pick ?? lastMeeting} quick={group.type === "worship"} />
              )}
              </ReportKindFields>
              {/* 작성자·담당은 로그인 정보와 파트 직책으로 채워 두고, 필요할 때만 펼쳐 고친다(접혀 있어도 함께 저장된다) */}
              <details className="rounded-xl border border-border px-3 py-2" open={!authorName || undefined}>
                <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2">
                  <span className="min-w-0">작성자 <b>{authorName || "이름 없음"}</b>{duty ? <> · {duty}</> : null}</span>
                  <span className="shrink-0 font-semibold text-accent">바꾸기</span>
                </summary>
                <div className="grid grid-cols-1 gap-3 pb-2 pt-1 sm:grid-cols-2">
                  <Field label="작성자 이름 (필수)"><input name="authorName" required maxLength={100} defaultValue={authorName} className={inputClass}/></Field>
                  <Field label="담당 직책·파트"><input name="dutyPart" maxLength={100} defaultValue={duty} placeholder="예: 오퍼레이터 · 방송 음향" className={inputClass}/></Field>
                </div>
              </details>
              <SubmitButton pendingText="작성 화면 여는 중…">{group.type === "education" ? "출결 체크 시작" : "작성 시작"}</SubmitButton>
              <p className="text-[15px] text-muted">같은 예배에도 담당자마다 따로 보고를 쓸 수 있습니다.</p>
            </form>
          </Card>
        </>
      ) : null}

      <nav aria-label="파트 화면 보기" className="mb-4 grid grid-cols-2 gap-1 rounded-2xl border border-border bg-surface p-1">
        {[["week", isCurrentWeek ? "이번 주 보고" : "이 주 보고"], ["team", "팀 관리"]].map(([t, label]) => (
          <Link key={t} href={tabHref(t)} aria-current={view === t ? "page" : undefined} className={`flex min-h-11 items-center justify-center rounded-xl font-semibold ${view === t ? "bg-accent text-accent-foreground" : "text-muted"}`}>{label}</Link>
        ))}
      </nav>

      {view === "week" ? (
        <>
          <Card className="mb-4">
            <h2 className="mb-2 font-semibold">{isCurrentWeek ? "이번 주" : "이 주"} 보고 {reports.length}건</h2>
            {reports.length ? (
              <ul className="flex flex-col divide-y divide-border">
                {reports.map((r) => (
                  <li key={r.id}>
                    <Link href={`/reports/${r.id}`} className="flex min-h-14 items-center justify-between gap-2 py-3">
                      <span className="min-w-0">
                        <span className="block font-medium">{meetingDisplayName(r.service?.name ?? r.meeting?.name ?? r.meeting_label ?? "보고")}</span>
                        <span className="text-[15px] text-muted">
                          {formatDate(r.meeting_date)} · {getReportIdentity(r.details,r.author?.real_name).author_name}{getReportIdentity(r.details).duty_part ? ` · ${getReportIdentity(r.details).duty_part}` : ""}
                        </span>
                      </span>
                      <ReportStatusBadge status={r.status} />
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-muted">{noMeeting ? `${isCurrentWeek ? "이번 주" : "이 주"}는 모임 없음으로 표시되어 있습니다.` : "아직 보고가 없습니다."}</p>
            )}
          </Card>
          {canCreateReport && canWrite ? <div id="no-meeting" className="scroll-mt-24"><NoMeeting key={week + String(noMeeting)} groupId={id} week={week} noMeeting={noMeeting} reason={weekStatus.data?.reason ?? null} /></div> : null}
        </>
      ) : (
        <Card className="mb-4">
          <ul className="flex flex-col divide-y divide-border">
            {[
              [`/groups/${id}/team`, "팀 구성 명단", "팀원 이름과 역할"],
              [`/groups/${id}/schedule`, "모임 시간 설정", "모임 요일·시간"],
              ...(group.type === "worship" ? [[`/groups/${id}/rehearsals`, "팀원·리허설 참석 관리", ""]] : []),
              ...(group.type === "education" || group.type === "worship" ? [[`/groups/${id}/members`, group.type === "worship" ? "팀원 명단" : "출결·명단", ""]] : []),
              ["/notices", "공지·소통", ""],
            ].map(([href, label, hint]) => (
              <li key={href}><Link href={href} className={listRowClass}><span><span className="block">{label}</span>{hint ? <span className="text-[15px] text-muted">{hint}</span> : null}</span><span aria-hidden className="text-accent">›</span></Link></li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}
