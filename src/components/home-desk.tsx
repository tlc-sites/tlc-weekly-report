import Link from "@/components/pending-link";
import { Card, buttonClass, smallButtonClass } from "@/components/ui";
import { LineIcon } from "@/components/line-icons";
import { NAV_CATEGORY_LABEL, groupCategory, type Group } from "@/lib/groups";
import { groupDisplayName, meetingDisplayName } from "@/lib/group-display";
import { createClient } from "@/lib/supabase/server";
import { formatDate } from "@/lib/week";

type DeskReport = { id: string; group_id: string; author_name: string; status: string; meeting_date?: string; meeting_label?: string | null; submitted_at?: string | null; service?: { name: string } | null; meeting?: { name: string } | null; can_open?: boolean };
type DeskPart = { id: string; name: string; type: string; schedule: string; settings?: Group["settings"] };

// 교역자·관리자 홈의 PC 화면(왼쪽 메뉴가 있을 때만 보인다): 숫자 4칸, 확인을 기다리는 보고 표, 부서별 제출 막대.
// 숫자와 대상은 휴대폰 홈의 확인 요약 카드와 같다(관리 권한이면 전체 파트, 아니면 열람 가능한 보고와 내 파트).
export async function HomeDesk({ week, reports, parts, noMeeting, deadlineText, listHref, admin, openIncidents, sundayNotice, canWriteNotice }: {
  week: string; reports: DeskReport[]; parts: DeskPart[]; noMeeting: string[]; deadlineText: string;
  listHref: (status: string) => string; admin: boolean; openIncidents: number; sundayNotice: boolean; canWriteNotice: boolean;
}) {
  const supabase = await createClient();
  const waitingAll = reports.filter((r) => r.status === "submitted");
  // 관리자 현황에는 본문 표시(확인·조치)가 없으므로, 내가 열람할 수 있는 보고에서만 따로 읽는다
  const ids = waitingAll.map((r) => r.id).slice(0, 200);
  const { data: extra } = ids.length
    ? await supabase.from("reports").select("id, submitted_at, meeting_date, meeting_label, attention:details->needs_attention, service:service_types(name), meeting:group_meeting_types(name)").in("id", ids)
    : { data: [] };
  const more = new Map((extra ?? []).map((r) => [r.id as string, r as unknown as { submitted_at: string | null; meeting_date: string; meeting_label: string | null; attention: unknown; service: { name: string } | null; meeting: { name: string } | null }]));
  const waiting = waitingAll
    .map((r) => ({ ...r, ...(more.get(r.id) ?? {}), attention: more.get(r.id)?.attention === true, open: r.can_open ?? more.has(r.id) }))
    .sort((a, b) => String(a.submitted_at ?? "").localeCompare(String(b.submitted_at ?? "")));
  const drafting = reports.filter((r) => r.status === "draft").length;
  const reviewed = reports.filter((r) => r.status === "reviewed").length;
  const attentionCount = waiting.filter((r) => r.attention).length;
  const partName = new Map(parts.map((p) => [p.id, groupDisplayName(p.name)]));
  const catOf = (p: DeskPart) => groupCategory({ type: p.type as Group["type"], settings: p.settings ?? {}, name: p.name });
  // 아직 보고가 없는 파트: 휴대폰 요약과 같은 기준(예배·기술팀과 비정기 파트는 세지 않음)
  const empty = parts.filter((g) => g.type !== "worship" && g.schedule === "weekly" && !noMeeting.includes(g.id) && !reports.some((r) => r.group_id === g.id && r.status !== "draft"));
  const emptyByCat = Object.entries(NAV_CATEGORY_LABEL).map(([k, label]) => [label, empty.filter((g) => catOf(g) === k).length] as const).filter(([, n]) => n);
  // 부서별 제출: 분류마다 제출(또는 모임 없음)한 파트 수 / 전체 파트 수
  const bars = Object.entries(NAV_CATEGORY_LABEL).map(([k, label]) => {
    const list = parts.filter((g) => catOf(g) === k);
    const done = list.filter((g) => noMeeting.includes(g.id) || reports.some((r) => r.group_id === g.id && r.status !== "draft")).length;
    return { label, done, total: list.length };
  }).filter((b) => b.total);
  const time = (iso?: string | null) => {
    if (!iso) return "—";
    const d = new Date(iso);
    const md = d.toLocaleDateString("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric" }).replace(/\.\s*/g, "/").replace(/\/$/, "");
    return `${md} ${d.toLocaleTimeString("ko-KR", { timeZone: "Asia/Seoul", hour: "numeric", minute: "2-digit" })}`;
  };

  return (
    <div className="home-desk">
      <div className="desk-stats">
        <Link href={listHref("submitted")} className="desk-stat"><span className="desk-stat-label">확인을 기다리는 보고</span><b className="desk-stat-num is-accent">{waiting.length}</b><span className="desk-stat-sub">{attentionCount ? `확인·조치 필요 ${attentionCount}건` : " "}</span></Link>
        <Link href={listHref("draft")} className="desk-stat"><span className="desk-stat-label">작성 중</span><b className="desk-stat-num">{drafting}</b><span className="desk-stat-sub">전달 {deadlineText}</span></Link>
        <Link href={listHref("reviewed")} className="desk-stat"><span className="desk-stat-label">확인 완료</span><b className="desk-stat-num">{reviewed}</b><span className="desk-stat-sub">이번 주</span></Link>
        <Link href={admin ? `/admin/submissions?week=${week}&status=todo` : "#my-parts"} className="desk-stat"><span className="desk-stat-label">아직 보고가 없는 파트</span><b className="desk-stat-num">{empty.length}</b><span className="desk-stat-sub">{emptyByCat.map(([l, n]) => `${l} ${n}`).join(" · ") || " "}</span></Link>
      </div>
      <div className="desk-cols">
        <Card className="desk-wait !p-0">
          <div className="desk-wait-head">
            <h2 className="desk-title">확인을 기다리는 보고 <span>{waiting.length}</span></h2>
            {waiting.length ? <Link href={listHref("submitted")} className={`${buttonClass} !min-h-11`}>차례로 확인하기</Link> : null}
          </div>
          {waiting.length ? (
            <table className="desk-table">
              <thead><tr><th>파트</th><th>쓴 분</th><th>예배·모임</th><th>제출</th><th>표시</th><th><span className="sr-only">열기</span></th></tr></thead>
              <tbody>
                {waiting.slice(0, 8).map((r) => (
                  <tr key={r.id}>
                    <td className="font-semibold">{partName.get(r.group_id) ?? "파트"}</td>
                    <td>{r.author_name}</td>
                    <td>{meetingDisplayName(r.service?.name ?? r.meeting?.name ?? r.meeting_label ?? "모임")}{r.meeting_date ? ` · ${formatDate(r.meeting_date)}` : ""}</td>
                    <td className="tabular-nums">{time(r.submitted_at)}</td>
                    <td>{r.attention ? <span className="desk-flag">조치 필요</span> : <span className="text-muted">—</span>}</td>
                    <td className="text-right">{r.open ? <Link href={`/reports/${r.id}`} className={smallButtonClass}>열기</Link> : <span className="text-[15px] text-muted">열람 권한 없음</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : <p className="px-6 pb-6 text-[15px] text-muted">확인을 기다리는 보고가 없습니다.</p>}
          {waiting.length > 8 ? <Link href={listHref("submitted")} className="desk-more">{waiting.length - 8}건 더 보기 ›</Link> : null}
        </Card>
        <div className="desk-side">
          <Card className="mb-4">
            <div className="mb-3 flex items-baseline justify-between gap-2">
              <h2 className="desk-title">부서별 제출</h2>
              <Link href={admin ? `/admin/submissions?week=${week}` : `/reports?week=${week}`} className="text-[15px] font-semibold text-accent">{admin ? "전체 제출현황" : "보고 목록"}</Link>
            </div>
            <ul className="desk-bars">
              {bars.map((b) => (
                <li key={b.label}>
                  <span className="desk-bar-label">{b.label}</span>
                  <span className="desk-bar" aria-hidden><i style={{ width: `${b.total ? (b.done / b.total) * 100 : 0}%` }} /></span>
                  <span className="desk-bar-num">{b.done} / {b.total}</span>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-[15px] text-muted">제출했거나 「모임 없음」으로 표시한 파트 수입니다.</p>
          </Card>
          <Card className="!p-0">
            <ul className="desk-links">
              <li><Link href={`/incidents?week=${week}`}><LineIcon name="note" /><span className="flex-1">확인·조치 목록</span><span className="text-muted">{openIncidents ? `처리 중 ${openIncidents}건` : "없음"}</span><LineIcon name="chevron" size={18} /></Link></li>
              <li><Link href={sundayNotice || !canWriteNotice ? "/notices" : "/sunday-notice"}><LineIcon name="bell" /><span className="flex-1">이번 주 공지</span><span className="text-muted">{sundayNotice ? "있음" : canWriteNotice ? <>없음 · <b className="text-accent">쓰기</b></> : "없음"}</span><LineIcon name="chevron" size={18} /></Link></li>
            </ul>
          </Card>
        </div>
      </div>
    </div>
  );
}
