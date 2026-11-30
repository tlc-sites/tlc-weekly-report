import {groupDisplayName} from "@/lib/group-display";
import {meetingDisplayName} from "@/lib/group-display";
import { Suspense } from "react";
import Link from "@/components/pending-link";
import { requireAdmin } from "@/lib/auth";
import { loadAdminSubmissions } from "@/lib/admin-submissions";
import { addDays, formatWeek, reportWeek, todayKST } from "@/lib/week";
import { BackLink, Card, Loading, PageTitle, smallButtonClass } from "@/components/ui";
import { ReportStatusBadge } from "@/components/report-status";
import { AdminNav } from "@/components/admin-nav";
import { NAV_CATEGORY_LABEL, groupCategory, listGroupsOrdered } from "@/lib/groups";
import {HELP} from "@/lib/help-text";

export default function Page(props: PageProps<"/admin/submissions">) {
  return <Suspense fallback={<Loading/>}><Content {...props}/></Suspense>;
}

async function Content({ searchParams }: PageProps<"/admin/submissions">) {
  const { supabase } = await requireAdmin();
  const params = await searchParams;
  const week = reportWeek(params.week, todayKST());
  const status = ["draft","submitted","reviewed","sent","todo"].includes(String(params.status)) ? String(params.status) : "all";
  const [data, ordered] = await Promise.all([loadAdminSubmissions(supabase, week), listGroupsOrdered(supabase)]);
  const group = typeof params.group === "string" && data.groups.some(g => g.id === params.group) ? params.group : "";
  const names = new Map(data.groups.map(g => [g.id, groupDisplayName(g.name)]));
  const rows = status === "todo" ? [] : data.reports.filter(r => (!group || r.group_id === group) && (status === "all" || (status === "sent" ? r.status !== "draft" : r.status === status)));
  // 파트마다 이번 주 상태 하나: 확인 대기 → 확인 완료 → 작성 중 → 모임 없음 → 작성 전
  const parts = data.groups.map(g => {
    const mine = data.reports.filter(r => r.group_id === g.id);
    const sent = mine.filter(r => r.status !== "draft").length, drafts = mine.length - sent;
    const state = mine.some(r => r.status === "submitted") ? "submitted" : mine.some(r => r.status === "reviewed") ? "reviewed" : drafts ? "draft" : data.no_meeting.includes(g.id) ? "none" : "todo";
    const g2 = ordered.find(x => x.id === g.id);
    return { g, sent, drafts, state, cat: g2 ? groupCategory(g2) : "" };
  });
  const chips = [["all","전체",parts.length],["submitted","확인 대기",parts.filter(p=>p.state==="submitted").length],["draft","작성 중",parts.filter(p=>p.state==="draft").length],["reviewed","확인 완료",parts.filter(p=>p.state==="reviewed").length],["todo","작성 전",parts.filter(p=>p.state==="todo").length]] as const;
  const shown = parts.filter(p => status === "all" || status === "sent" ? true : p.state === status);
  const STATE = { submitted: ["st-wait","확인 대기"], reviewed: ["st-done","확인 완료"], draft: ["st-draft","작성 중"], none: ["st-todo","모임 없음"], todo: ["st-todo","작성 전"] } as const;
  const href = (value: string) => `/admin/submissions?${new URLSearchParams({week:value,status,group})}`;
  return <>
    <BackLink href={`/?week=${week}`}>홈</BackLink>
    <span className="page-wide" hidden /><PageTitle info={HELP.submissions} sub={formatWeek(week)}>전체 제출현황</PageTitle>
    <AdminNav current="/admin/submissions"/>
    {data.setup_expires_at ? <Card className="mb-4"><p className="text-sm">셋업용 일반 내용 열람 중 · {new Date(data.setup_expires_at).toLocaleString("ko-KR",{timeZone:"Asia/Seoul"})} 자동 종료</p><p className="mt-1 text-xs text-muted">읽기만 가능하며 기도제목·비공개 글·보호자 연락처는 포함하지 않습니다.</p></Card> : null}
    <nav className="mb-4 flex flex-wrap gap-2" aria-label="현황 주차 이동"><Link className={smallButtonClass} href={href(addDays(week,-7))}>← 지난 주</Link>{week < reportWeek(undefined,todayKST()) ? <><Link className={smallButtonClass} href={href(addDays(week,7))}>다음 주 →</Link><Link className={smallButtonClass} href={href(reportWeek(undefined,todayKST()))}>이번 주</Link></> : null}</nav>
    <nav aria-label="상태로 고르기" className="sub-chips">{chips.map(([v,label,n]) => <Link key={v} href={`/admin/submissions?${new URLSearchParams({week,status:v})}`} aria-current={status===v || (v==="all" && status==="sent") ? "true" : undefined} className="sub-chip">{label} {n}</Link>)}</nav>
    <Card className="mb-4 !p-0">
      <div className="sub-table" role="table" aria-label="파트별 이번 주 제출현황">
        <div className="sub-row sub-head" role="row"><span role="columnheader">부서</span><span role="columnheader">파트</span><span role="columnheader">이번 주</span><span role="columnheader">제출</span><span role="columnheader">작성 중</span><span role="columnheader"><span className="sr-only">보고 보기</span></span></div>
        {shown.map((p, i) => <div key={p.g.id} role="row" className={`sub-row${group === p.g.id ? " is-on" : ""}`}>
          <span role="cell" className="sub-cat">{i === 0 || shown[i-1].cat !== p.cat ? NAV_CATEGORY_LABEL[p.cat as keyof typeof NAV_CATEGORY_LABEL] ?? "" : ""}</span>
          <span role="cell" className="font-semibold">{groupDisplayName(p.g.name)}</span>
          <span role="cell"><span className={`st ${STATE[p.state as keyof typeof STATE][0]}`}>{STATE[p.state as keyof typeof STATE][1]}</span></span>
          <span role="cell" className="tabular-nums"><span className="sub-mlabel">제출 </span>{p.sent || "—"}</span>
          <span role="cell" className="tabular-nums"><span className="sub-mlabel">작성 중 </span>{p.drafts || "—"}</span>
          <span role="cell" className="sub-action"><Link href={`/admin/submissions?${new URLSearchParams({week,status:status==="todo"?"all":status,group:p.g.id})}#reports`} className={smallButtonClass}>보고 보기</Link></span>
        </div>)}
        {!shown.length ? <p className="p-6 text-[15px] text-muted">이 상태의 파트가 없습니다.</p> : null}
      </div>
      <p className="sub-note">예배·기술팀은 보고가 없어도 미제출로 세지 않습니다. 관리자에게는 파트·작성자·상태만 보이고, 본문은 열람 권한이 있을 때만 열립니다.</p>
    </Card>
    {status !== "todo" ? <Card><div id="reports" className="mb-2 flex flex-wrap items-baseline justify-between gap-2 scroll-mt-24"><p className="text-sm text-muted">{group ? `${names.get(group)} · ` : ""}보고 {rows.length}건</p>{group ? <Link href={`/admin/submissions?${new URLSearchParams({week,status})}`} className="text-[15px] font-semibold text-accent">전체 파트 보고로</Link> : null}</div><ul className="divide-y divide-border">{rows.map(r => {
      const body = <><div className="flex flex-wrap items-center justify-between gap-2"><p className="font-semibold">{names.get(r.group_id) ?? "이전 파트"} · {r.author_name}</p><ReportStatusBadge status={r.status}/></div><p className="mt-1 text-sm text-muted">{r.meeting_date} · {meetingDisplayName(r.service?.name ?? r.meeting?.name ?? r.meeting_label ?? "모임")}</p>{r.submitted_at ? <p className="mt-1 text-xs text-muted">제출 {new Date(r.submitted_at).toLocaleString("ko-KR",{timeZone:"Asia/Seoul"})}</p> : null}<p className="mt-1 text-xs text-muted">{r.can_open ? "보고 내용 열기 →" : "현황만 조회 가능"}</p></>;
      return <li key={r.id}>{r.can_open ? <Link href={`/reports/${r.id}`} className="block py-4">{body}</Link> : <div className="py-4">{body}</div>}</li>;
    })}</ul>{!rows.length ? <p>조건에 맞는 보고가 없습니다.</p> : null}</Card> : null}
  </>;
}
