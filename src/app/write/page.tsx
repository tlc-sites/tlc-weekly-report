import { Suspense } from "react";
import Link from "@/components/pending-link";
import { requireActive, canManage, isSenior } from "@/lib/auth";
import { NAV_CATEGORY_LABEL, groupCategory, listGroupsOrdered, type OrderedGroup } from "@/lib/groups";
import { groupDisplayName, meetingDisplayName } from "@/lib/group-display";
import { reportWeek, formatWeek, formatDate, todayKST } from "@/lib/week";
import { Card, Loading } from "@/components/ui";
import { InfoTip } from "@/components/info-tip";
import { HELP } from "@/lib/help-text";
import { PastWeekNotice, WeekNav } from "@/components/week-nav";
import { StepBand } from "@/components/step-band";
import { NewReportForm } from "../groups/[id]/new-report-form";

export default function WritePage(props: PageProps<"/write">) {
  return <Suspense fallback={<Loading/>}><Content {...props}/></Suspense>;
}

type Draft = { id: string; group_id: string; meeting_date: string; meeting_label: string | null; service: { name: string } | null; meeting: { name: string } | null };

// 보고 쓰기 1/2: 한 화면에서 쓰다 만 보고 → 파트 → 예배·모임을 고르고, 아래 고정 버튼으로 작성 화면(2/2)을 연다.
// 파트를 고르면 ?part= 로 다시 그려 그 파트의 예배·모임 칸을 보여 준다(보고 만들기는 파트 화면과 같은 서버 동작).
async function Content({ searchParams }: PageProps<"/write">) {
  const { supabase, profile } = await requireActive();
  const sp = await searchParams;
  const week = reportWeek(sp.week, todayKST());
  const [groups, {data: memberships}, {data: weekReports}, {data: drafts}, {data: lastMine}] = await Promise.all([
    listGroupsOrdered(supabase),
    supabase.from("memberships").select("group_id").eq("user_id",profile.id),
    supabase.from("reports").select("group_id,status,author_id").eq("week",week),
    supabase.from("reports").select("id,group_id,meeting_date,meeting_label,service:service_types(name),meeting:group_meeting_types(name)").eq("author_id",profile.id).eq("status","draft").order("updated_at",{ascending:false}).limit(6).returns<Draft[]>(),
    supabase.from("reports").select("group_id").eq("author_id",profile.id).order("created_at",{ascending:false}).limit(1).maybeSingle(),
  ]);
  const mine = new Set((memberships ?? []).map(m => m.group_id as string));
  const isMine = (g: { id: string; parent_id: string | null }) => mine.has(g.id) || Boolean(g.parent_id && mine.has(g.parent_id));
  const writable = groups.filter(g => g.childCount===0 && (canManage(profile) || isSenior(profile) || isMine(g)));
  // 관리자는 모든 파트를 쓸 수 있어 목록이 길다. 내 파트를 먼저 보여 주고 나머지는 접어 둔다.
  const own = writable.filter(isMine), others = writable.filter(g => !isMine(g));
  // 고른 파트: 주소의 part → 지난번에 쓴 파트 → 내 첫 파트. 다른 파트만 쓸 수 있으면(관리자) 고를 때까지 비워 둔다.
  const partParam = typeof sp.part === "string" ? sp.part : undefined;
  const chosen = writable.find(g => g.id === partParam) ?? own.find(g => g.id === lastMine?.group_id) ?? own[0];
  const count = (gid: string) => { const rs = (weekReports ?? []).filter(r => r.group_id === gid); return { total: rs.filter(r => r.status !== "draft").length, mineDraft: rs.some(r => r.status === "draft" && r.author_id === profile.id), mineDone: rs.some(r => r.status !== "draft" && r.author_id === profile.id) }; };
  const nameOf = (gid: string) => { const g = groups.find(x => x.id === gid); return g ? groupDisplayName(g.name) : "파트"; };
  const parentOf = (g: OrderedGroup) => { const p = groups.find(x => x.id === g.parent_id); return p ? groupDisplayName(p.name) : ""; };
  const partHref = (gid: string) => `/write?${new URLSearchParams({ week, part: gid })}#meeting`;
  const rows = (list: OrderedGroup[]) => <ul className="write-parts">{list.map(g => { const c = count(g.id); const on = g.id === chosen?.id; return <li key={g.id}>
    <Link href={partHref(g.id)} scroll={false} aria-current={on ? "true" : undefined} className="write-part">
      <span aria-hidden className={`write-radio${on ? " on" : ""}`} />
      <span className="min-w-0"><span className="block font-semibold">{groupDisplayName(g.name)}</span><span className="block text-[15px] text-muted">{[parentOf(g), c.mineDone ? "내 보고 제출함" : c.mineDraft ? "쓰다 만 보고 있음" : "", `이번 주 제출 ${c.total}건`].filter(Boolean).join(" · ")}</span></span>
    </Link></li>; })}</ul>;
  const grouped = (list: OrderedGroup[]) => Object.entries(NAV_CATEGORY_LABEL).map(([key, label]) => { const parts = list.filter(g => groupCategory(g) === key); return parts.length ? <section key={key} className="mb-3"><h3 className="home-sec-title">{label}</h3><Card className="!p-0">{rows(parts)}</Card></section> : null; });
  const ownHasChosen = Boolean(chosen && own.some(g => g.id === chosen.id));

  return <div className="write-page">
    <StepBand backHref={`/?week=${week}`} backLabel="홈" title="보고 쓰기" step={1} stepLabel="파트와 예배 고르기" aside={formatWeek(week)} />
    <WeekNav week={week} href="/write"/>
    {week < reportWeek(undefined, todayKST()) ? <PastWeekNotice week={week} href="/write"/> : null}
    {drafts?.length ? <section className="mb-6">
      <h2 className="home-sec-title">쓰다 만 보고</h2>
      <Card className="!p-0"><ul className="write-parts">{drafts.map(d => <li key={d.id}><Link href={`/reports/${d.id}`} className="write-part justify-between">
        <span className="min-w-0"><span className="block font-semibold">{meetingDisplayName(d.service?.name ?? d.meeting?.name ?? d.meeting_label ?? "보고")} · {nameOf(d.group_id)}</span><span className="block text-[15px] text-muted">{formatDate(d.meeting_date)} · 자동 저장됨</span></span>
        <span className="shrink-0 font-semibold text-accent">이어서 쓰기 ›</span>
      </Link></li>)}</ul></Card>
    </section> : null}
    <InfoTip className="mb-3" title={<h2 className="write-question">어느 파트 보고를 쓰시나요?</h2>} guide={HELP.write.guide}>{HELP.write.body}</InfoTip>
    {own.length ? <Card className="mb-4 !p-0">{rows(own)}</Card> : null}
    {others.length ? (own.length ? <details className="mb-6" open={(chosen && !ownHasChosen) || undefined}><summary className="flex min-h-11 cursor-pointer items-center text-[15px] font-semibold text-muted">다른 파트 보기 ({others.length})</summary><div className="mt-2">{grouped(others)}</div></details> : grouped(others)) : null}
    {!writable.length ? <Card className="mb-4"><p className="text-[15px] text-muted">작성할 수 있는 파트가 없습니다. 담당 배정을 요청해 주세요.</p></Card> : null}
    {chosen ? <section id="meeting" className="mb-4 scroll-mt-24">
      <NewReportForm key={chosen.id} group={chosen} week={week} userId={profile.id} authorName={profile.real_name ?? ""} variant="write" />
    </section> : writable.length ? <p className="mb-4 text-[15px] text-muted">위에서 파트를 고르면 예배·모임을 고를 수 있습니다.</p> : null}
    <Link href={`/reports?week=${week}&author=${profile.id}`} className="inline-flex min-h-11 items-center text-[15px] font-semibold text-accent">내 보고 모두 보기 →</Link>
  </div>;
}
