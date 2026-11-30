import { Suspense } from "react";
import { redirect } from "next/navigation";
import Link from "@/components/pending-link";
import { Card, Loading, PageTitle } from "@/components/ui";
import { WeekNav } from "@/components/week-nav";
import { canManage, isClergy, requireActive } from "@/lib/auth";
import { loadAdminSubmissions } from "@/lib/admin-submissions";
import { NAV_CATEGORY_LABEL, groupCategory, listGroupsOrdered, type Group } from "@/lib/groups";
import { INCIDENT_STATUS } from "@/lib/incidents";
import { addDays, formatDate, formatWeek, reportWeek, todayKST } from "@/lib/week";
import { StackColumns, TrendLine } from "@/components/trend-charts";
import { StackBar, type Seg } from "@/components/stack-bar";

export default function OverviewPage(props: PageProps<"/overview">) {
  return <Suspense fallback={<Loading />}><Content {...props} /></Suspense>;
}

// 11단계 「한눈에 보기」 1차: 이번 주 보고 상태 · 부서별 보고 현황 · 확인·조치 현황. 새 데이터 없이 지금 읽을 수 있는 것만 그린다.
// 범위는 홈 PC 화면과 같다: 관리 권한이면 전체 파트 현황(본문 없음), 교역자는 열람 가능한 보고와 매주 보고하는 파트.
async function Content({ searchParams }: PageProps<"/overview">) {
  const { supabase, profile } = await requireActive();
  if (!isClergy(profile) && !canManage(profile)) redirect("/");
  const week = reportWeek((await searchParams).week, todayKST());
  const admin = canManage(profile);
  const [groups, adminStatus, weekReports, weekStatus, incidents, marked, recent] = await Promise.all([
    listGroupsOrdered(supabase),
    admin ? loadAdminSubmissions(supabase, week) : Promise.resolve(null),
    admin ? Promise.resolve(null) : supabase.from("reports").select("group_id,status").eq("week", week),
    admin ? Promise.resolve(null) : supabase.from("week_status").select("group_id").eq("week", week).eq("no_meeting", true),
    supabase.from("worship_incidents").select("status").limit(2000),
    supabase.from("reports").select("status:details->>attention_status").neq("status", "draft").contains("details", { needs_attention: true }).limit(2000),
    // 2차: 최근 6주(이번 주 포함) 제출 보고 — 출석 숫자와 진행 결과만
    supabase.from("reports").select("group_id, week, attend_snapshot, enrolled_snapshot, result:details->>result").in("week", Array.from({ length: 6 }, (_, i) => addDays(week, -7 * (5 - i)))).neq("status", "draft").limit(5000),
  ]);
  const reports = adminStatus?.reports ?? ((weekReports?.data ?? []) as { group_id: string; status: string }[]);
  const noMeeting = adminStatus?.no_meeting ?? (weekStatus?.data ?? []).map((s) => s.group_id as string);
  const parts = (adminStatus?.groups ?? groups.filter((g) => g.childCount === 0 && g.is_active && g.schedule === "weekly"))
    .map((g) => ({ ...g, settings: groups.find((x) => x.id === g.id)?.settings ?? {} }));
  const failed = Boolean(weekReports?.error || weekStatus?.error);

  const statusSegs: Seg[] = [
    { key: "draft", label: "작성 중", value: reports.filter((r) => r.status === "draft").length, color: "var(--st-draft-dot)" },
    { key: "wait", label: "확인 대기", value: reports.filter((r) => r.status === "submitted").length, color: "var(--st-wait-dot)" },
    { key: "done", label: "확인 완료", value: reports.filter((r) => r.status === "reviewed").length, color: "var(--st-done-dot)" },
  ];
  const catOf = (p: (typeof parts)[number]) => groupCategory({ type: p.type as Group["type"], settings: p.settings, name: p.name });
  const bars = Object.entries(NAV_CATEGORY_LABEL).map(([k, label]) => {
    const list = parts.filter((g) => catOf(g) === k);
    const done = list.filter((g) => noMeeting.includes(g.id) || reports.some((r) => r.group_id === g.id && r.status !== "draft")).length;
    return { label, done, total: list.length };
  }).filter((b) => b.total);
  const empty = parts.filter((g) => g.type !== "worship" && g.schedule === "weekly" && !noMeeting.includes(g.id) && !reports.some((r) => r.group_id === g.id && r.status !== "draft")).length;
  // 확인·조치: 사역 보고에서 표시한 것 + 팀 이슈(확인·조치 목록 화면과 같은 두 곳)
  const states = [...(incidents.data ?? []).map((i) => String(i.status)), ...(marked.data ?? []).map((r) => String((r as { status: string | null }).status ?? "open"))];
  const issueSegs: Seg[] = [
    { key: "open", label: INCIDENT_STATUS.open, value: states.filter((s) => s === "open").length, color: "var(--danger)" },
    { key: "temporary", label: INCIDENT_STATUS.temporary, value: states.filter((s) => s === "temporary").length, color: "var(--st-draft-dot)" },
    { key: "resolved", label: INCIDENT_STATUS.resolved, value: states.filter((s) => s === "resolved").length, color: "var(--st-done-dot)" },
  ];

  // 2차: 최근 6주. 출석은 회의 자료와 같은 기준(부서마다 그 주 출석이 가장 많은 보고) 합계, 이슈는 주간 요약과 같은 기준(진행 결과 사고·경미한 문제)
  const weeks = Array.from({ length: 6 }, (_, i) => addDays(week, -7 * (5 - i)));
  type Recent = { group_id: string; week: string; attend_snapshot: number | null; enrolled_snapshot: number | null; result: string | null };
  const recentRows = (recent.data ?? []) as Recent[];
  const education = groups.filter((g) => g.type === "education" && g.childCount === 0).map((g) => g.id);
  const attendance = weeks.map((w) => {
    let attend = 0, enrolled = 0, parts = 0;
    for (const gid of education) {
      const best = recentRows.filter((r) => r.week === w && r.group_id === gid && r.attend_snapshot !== null).sort((a, b) => (b.attend_snapshot ?? 0) - (a.attend_snapshot ?? 0))[0];
      if (best) { attend += best.attend_snapshot ?? 0; enrolled += best.enrolled_snapshot ?? 0; parts += 1; }
    }
    return { week: w, attend: parts ? attend : null, enrolled, parts };
  });
  const issues = weeks.map((w) => ({ week: w, incident: recentRows.filter((r) => r.week === w && r.result === "incident").length, minor: recentRows.filter((r) => r.week === w && r.result === "minor").length }));
  const short = (w: string) => formatDate(w).replace(/\(.\)$/, "");

  return (
    <>
      <span className="page-wide" hidden />
      <PageTitle sub={`${formatWeek(week)} · 이미 있는 보고 현황을 그림으로 봅니다. 볼 수 있는 부서의 숫자만 나옵니다.`}>한눈에 보기</PageTitle>
      <WeekNav week={week} href="/overview" />
      {failed ? <p role="alert" className="mb-4 text-danger">현황을 불러오지 못했습니다. 새로고침해 주세요.</p> : null}
      <div className="ov-grid">
        <Card>
          <h2 className="desk-title mb-1">이번 주 보고 상태</h2>
          <p className="mb-4 text-[15px] text-muted">보고 {statusSegs.reduce((n, s) => n + s.value, 0)}건{admin ? "" : " · 작성 중은 내가 볼 수 있는 보고만 셉니다"}</p>
          <StackBar segs={statusSegs} label="이번 주 보고 상태" />
          <p className="mt-3 text-[15px] text-muted">아직 보고가 없는 파트 <b className="text-foreground">{empty}</b>곳 (예배·기술팀 제외)</p>
        </Card>
        <Card>
          <div className="mb-1 flex items-baseline justify-between gap-2">
            <h2 className="desk-title">부서별 보고 현황</h2>
            <Link href={admin ? `/admin/submissions?week=${week}` : `/reports?week=${week}`} className="text-[15px] font-semibold text-accent">{admin ? "전체 제출현황" : "보고 목록"}</Link>
          </div>
          <p className="mb-4 text-[15px] text-muted">제출했거나 「모임 없음」으로 표시한 파트 / 전체 파트</p>
          {bars.length ? <ul className="desk-bars">
            {bars.map((b) => (
              <li key={b.label} title={`${b.label} ${b.done} / ${b.total} (${b.total ? Math.round((b.done / b.total) * 100) : 0}%)`}>
                <span className="desk-bar-label">{b.label}</span>
                <span className="desk-bar" role="img" aria-label={`${b.label} ${b.total}곳 중 ${b.done}곳`}><i style={{ width: `${b.total ? (b.done / b.total) * 100 : 0}%` }} /></span>
                <span className="desk-bar-num">{b.done} / {b.total}</span>
              </li>
            ))}
          </ul> : <p className="text-[15px] text-muted">볼 수 있는 부서가 없습니다.</p>}
        </Card>
        <Card>
          <div className="mb-1 flex items-baseline justify-between gap-2">
            <h2 className="desk-title">확인·조치 현황</h2>
            <Link href="/incidents" className="text-[15px] font-semibold text-accent">확인·조치 목록</Link>
          </div>
          <p className="mb-4 text-[15px] text-muted">사역 보고에서 표시한 것과 팀 이슈를 함께 셉니다(주차와 관계없이 지금 상태).</p>
          {incidents.error || marked.error ? <p role="alert" className="text-danger">확인·조치를 불러오지 못했습니다.</p> : <StackBar segs={issueSegs} label="확인·조치 현황" />}
        </Card>
        <Card>
          <h2 className="desk-title mb-1">교회학교 출석 추이</h2>
          <p className="mb-4 text-[15px] text-muted">최근 6주 · 부서마다 그 주 출석이 가장 많은 모임을 더한 학생 수(회의 자료와 같은 기준)</p>
          {recent.error ? <p role="alert" className="text-danger">출석을 불러오지 못했습니다.</p> : <>
            <TrendLine label="교회학교 출석 추이" unit="명" points={attendance.map((a) => ({ label: short(a.week), value: a.attend, note: a.attend !== null ? `재적 ${a.enrolled}명 · ${a.parts}개 부서` : undefined }))} />
            <details className="mt-3"><summary className="flex min-h-11 cursor-pointer items-center text-[15px] font-semibold text-accent">표로 보기</summary>
              <table className="desk-table"><thead><tr><th>주차</th><th>출석</th><th>재적</th><th>부서 수</th></tr></thead><tbody>{attendance.map((a) => <tr key={a.week}><td>{formatWeek(a.week)}</td><td className="tabular-nums">{a.attend ?? "—"}</td><td className="tabular-nums">{a.attend !== null ? a.enrolled : "—"}</td><td className="tabular-nums">{a.parts}</td></tr>)}</tbody></table>
            </details>
          </>}
        </Card>
        <Card>
          <h2 className="desk-title mb-1">주별 이슈 보고</h2>
          <p className="mb-4 text-[15px] text-muted">최근 6주 · 진행 결과를 「사고」나 「경미한 문제」로 낸 보고 수(주간 요약과 같은 기준)</p>
          {recent.error ? <p role="alert" className="text-danger">보고를 불러오지 못했습니다.</p> : <>
            <StackColumns label="주별 이슈 보고" cols={issues.map((i) => ({ label: short(i.week), parts: [{ key: "incident", value: i.incident }, { key: "minor", value: i.minor }] }))} series={[{ key: "incident", label: "사고", color: "var(--danger)" }, { key: "minor", label: "경미한 문제", color: "var(--st-draft-dot)" }]} />
            <details className="mt-3"><summary className="flex min-h-11 cursor-pointer items-center text-[15px] font-semibold text-accent">표로 보기</summary>
              <table className="desk-table"><thead><tr><th>주차</th><th>사고</th><th>경미한 문제</th></tr></thead><tbody>{issues.map((i) => <tr key={i.week}><td>{formatWeek(i.week)}</td><td className="tabular-nums">{i.incident}</td><td className="tabular-nums">{i.minor}</td></tr>)}</tbody></table>
            </details>
          </>}
        </Card>
      </div>
    </>
  );
}
