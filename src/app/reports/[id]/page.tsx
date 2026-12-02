import { ReportStatusBadge } from "@/components/report-status";
import {FailureDialog} from "@/components/form-validation";
import { ReportTeamTags } from "./team-tags";
import Link from "@/components/pending-link";
import {ReportReadStatus} from "@/components/report-read-status";
import {groupDisplayName,meetingDisplayName} from "@/lib/group-display";
import {AutoTranslation} from "@/components/auto-translation";
import {reportSummaryLines} from "@/lib/weekly-summary";
import {SharedWorshipStaff} from "@/components/shared-worship-staff";
import {ReportImages} from "@/components/report-images";
import { AutosaveContext } from "./autosave-context";
import { getReportIdentity } from "@/lib/report-identity";
import { SubmissionReceipt } from "@/components/submission-receipt";
import {TeamSessionForm} from "./team-session-form";
import {attendanceLines,isTeamSession,teamSessionPayload} from "@/lib/team-session";
import { Suspense } from "react";
import { TeamIssues } from "@/components/team-issues";
import type { Incident } from "@/lib/incidents";
import { listGroupsOrdered } from "@/lib/groups";
import { notFound } from "next/navigation";
import { BackLink, Card, ErrorText, inputClass, Loading, PageTitle, pickMessage, smallButtonClass } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { requireActive, isSenior, isClergy } from "@/lib/auth";
import type { Group } from "@/lib/groups";
import {
  CAMPUS_COUNTS,
  CAMPUS_TEXTS,
  campusKeyedRows,
  ISSUE_STATUS_LABEL,
  RESULT_LABEL,
  emptyMessages,
  type CampusPayload,
  type EducationPayload,
  type OtherPayload,
  type ReportStatus,
  type WorshipPayload,
} from "@/lib/report-forms";
import { addDays, formatDate, formatDateTime, weekOf, todayKST } from "@/lib/week";
import { StepBand } from "@/components/step-band";
import { OptionalGroup, OptionalRow } from "@/components/optional-rows";
import { changeMeetingDate, deleteDraft, saveReport } from "./actions";
import { DeleteDraftButton } from "./delete-draft-button";
import { PrivateSharing } from "./sharing";
import { Comments, ReviewActions, ReviewPanel } from "./review";
import { CampusForm } from "./campus-form";
import { BusanHandover } from "./handover-section";
import { EducationForm, type RosterMember } from "./education-form";
import type { Issue, Messages } from "./form-parts";
import { OtherForm, WorshipForm } from "./worship-form";

const MESSAGES: Record<string, string> = {
  "campus-finance":"부산 헌금·경비 항목을 모두 입력해 주세요. 지출하지 않은 항목은 0, 헌금이 없으면 기타에 없음으로 적어 주세요.",
  conflict: "다른 기기에서 보고서가 변경되었습니다. 입력 내용을 별도로 보관한 뒤 보고서를 다시 열어 주세요.",
  "attendance-assignment": "교회학교 출결 보고는 담당 파트 배정 후 제출할 수 있습니다. 작성 내용은 자동저장되어 있습니다.",
  invalid: "입력값이 올바르지 않습니다. 다시 확인해 주세요.",
  missing: "제출에 필요한 항목이 비어 있습니다.",
  consent: "보호자 연락처를 저장하려면 수집 동의를 체크해 주세요.",
  forbidden: "이 보고를 수정할 권한이 없습니다. 이미 확인 처리된 보고일 수 있습니다.",
  save: "저장하지 못했습니다. 잠시 후 다시 시도해 주세요.",
  delete: "작성 중인 내 보고만 삭제할 수 있습니다.",
  comment: "코멘트를 등록하지 못했습니다. 내용을 확인해 주세요.",
  date: "모임 날짜를 바꾸지 못했습니다. 오늘 이후 날짜는 고를 수 없고, 부산 방문 보고는 본문의 출발일을 고쳐 주세요.",
  "date-weekday": "이 예배·모임은 정해진 요일에만 열립니다. 같은 요일의 날짜를 골라 주세요.",
};

type ReportRow = {
  id: string;
  group_id: string;
  author_id: string;
  meeting_date: string;
  service_type_id: string | null;
  meeting_label: string | null;
  status: ReportStatus;
  details: Record<string, unknown>;
  attend_snapshot:number|null;
  enrolled_snapshot:number|null;
  updated_at: string;
  service: { name: string } | null;
  meeting: { name: string } | null;
  author: { real_name: string | null } | null;
  group: (Pick<Group, "id" | "name" | "type" | "settings"> & { parent: { name: string } | null }) | null;
};

export default function ReportPage({ params, searchParams }: PageProps<"/reports/[id]">) {
  return (
    <Suspense fallback={<Loading />}>
      <ReportContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function ReportContent({ params, searchParams }: PageProps<"/reports/[id]">) {
  const { supabase, profile } = await requireActive();
  const [{ id }, { error, saved, existing, edit, reviewed, dated, staff: staffStatus }] = await Promise.all([params, searchParams]);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const { data: report } = await supabase
    .from("reports")
    .select(
      "id, group_id, author_id, meeting_date, service_type_id, meeting_label, status, details, attend_snapshot, enrolled_snapshot, updated_at, service:service_types(name), meeting:group_meeting_types(name), author:profiles!reports_author_id_fkey(real_name), group:groups!reports_group_id_fkey(id, name, type, settings, parent:parent_id(name))",
    )
    .eq("id", id)
    .maybeSingle<ReportRow>();
  if (!report?.group) notFound();
  const group = report.group;
  const serviceName=report.service?.name ?? report.meeting?.name ?? report.meeting_label ?? "예배";
  const isAuthor = report.author_id === profile.id;
  let incidentQuery = supabase.from("worship_incidents").select("*").contains("group_ids",[group.id]).eq("occurred_on",report.meeting_date).order("created_at");
  incidentQuery=report.service_type_id ? incidentQuery.eq("service_id",report.service_type_id) : incidentQuery.is("service_id",null).eq("service_name",serviceName);
  // 보고서 확인 후 독립적인 조회를 한꺼번에 시작한다. 각 조회의 기존 RLS는 그대로 적용된다.
  const [reads, confirmations, incidentResult, allTeamGroups, draftResult,
    canEditRes, canReviewRes, messagesRes, prayerRes, privateRes, teamWriteRes, imageRows] = await Promise.all([
    report.status!=="draft"?supabase.from("senior_report_reads").select("recipient_role,report_version,viewed_at").eq("report_id",id):null,
    report.status!=="draft"?supabase.from("senior_report_confirmations").select("recipient_role,report_version,confirmed_at").eq("report_id",id):null,
    group.type==="worship" ? incidentQuery : null,
    group.type==="worship" ? listGroupsOrdered(supabase) : Promise.resolve([]),
    isAuthor && report.status==="draft" ? supabase.from("report_drafts").select("payload,updated_at").eq("report_id",id).maybeSingle() : null,
    supabase.rpc("can_edit_report", { rid: id }),
    supabase.rpc("can_review_report", { rid: id }),
    // 작성자는 자기 글 전체, 수신자는 자기에게 온 글만 읽는다.
    supabase.from("report_messages").select("recipient, body").eq("report_id", id),
    supabase.from("report_prayers").select("body").eq("report_id", id).maybeSingle(),
    supabase.rpc("can_read_private",{rid:id,kind:"prayer"}),
    supabase.rpc("can_write_group",{gid:group.id}),
    supabase.from("report_images").select("id,path,caption").eq("report_id", id).order("created_at"),
  ]);
  if(reads?.error)throw reads.error;
  if(confirmations?.error)throw confirmations.error;
  if(draftResult?.error)throw draftResult.error;
  const teamGroups=allTeamGroups.filter(g=>g.type==="worship" && g.childCount===0);
  const draftPayload=draftResult?.data?.payload;
  const draftVersion=draftResult?.data?.updated_at??report.updated_at;
  const canEdit = Boolean(canEditRes.data);
  // 사진은 비공개 버킷에 있으므로 1시간짜리 서명 주소로 보여 준다.
  if (imageRows.error) throw imageRows.error;
  const signed = imageRows.data.length ? (await supabase.storage.from("report-images").createSignedUrls(imageRows.data.map((i) => i.path), 3600)).data ?? [] : [];
  const images = imageRows.data.map((i) => ({ id: i.id, caption: i.caption, url: signed.find((s) => s.path === i.path)?.signedUrl ?? null }));
  const canReview = Boolean(canReviewRes.data);
  // 검토자는 기본으로 읽기 화면을 보고, 필요할 때만 수정 화면으로 들어간다
  const editMode = canEdit && (report.status === "draft" || edit === "1" || Boolean(error));
  const messages: Messages = { ...emptyMessages() };
  for (const m of messagesRes.data ?? []) messages[m.recipient as keyof Messages] = m.body;
  const messagesToMe = isAuthor ? [] : (messagesRes.data ?? []);
  const identity = getReportIdentity(report.details, report.author?.real_name);
  const stepMode = editMode && isAuthor;
  const title = meetingDisplayName(report.service?.name ?? report.meeting?.name ?? report.meeting_label ?? "보고");
  const message = pickMessage(MESSAGES, error);
  const d = report.details;
  const str = (key: string) => (typeof d[key] === "string" ? (d[key] as string) : "");
  const requests = Array.isArray(d.requests) ? (d.requests as WorshipPayload["details"]["requests"]) : [];
  const mentions = Array.isArray(d.mentions) ? (d.mentions as unknown[]).filter((v): v is string => typeof v === "string") : [];
  const mentionGroups = (await listGroupsOrdered(supabase)).filter((g) => g.childCount === 0 && g.id !== group.id).map((g) => ({ id: g.id, label: groupDisplayName(g.name) }));
  const notify = d.notify === "clergy" || d.notify === "leadership" ? d.notify : undefined;
  const notify_ministers = Array.isArray(d.notify_ministers) ? (d.notify_ministers as unknown[]).filter((v): v is string => typeof v === "string") : [];
  const allMinisters = ((await supabase.from("profiles").select("id,real_name").eq("status","active").eq("is_minister",true).order("real_name")).data ?? []).map((m) => ({ id: m.id as string, label: m.real_name as string }));
  const ministers = allMinisters.filter((m) => m.id !== profile.id);
  const notifiedMinisterNames = allMinisters.filter((m) => notify_ministers.includes(m.id)).map((m) => m.label);
  const mentionedNames = mentionGroups.filter((g) => mentions.includes(g.id)).map((g) => g.label);

  let body: React.ReactNode = null;

  if(isTeamSession(report.details)) {
    const initial=teamSessionPayload.parse({details:{session_type:report.details.session_type,topic:str("topic"),passage:str("passage"),place:str("place"),content:str("content"),members:Array.isArray(report.details.members)?report.details.members:[]},messages});
    const att=attendanceLines(initial.details.members);
    body=editMode?<TeamSessionForm key={draftVersion} reportId={id} initial={(draftPayload??initial) as typeof initial} action={saveReport} showMessages={isAuthor}/>:initial.details.session_type==="assembly"?<ReadOnly rows={[["모임 주제",initial.details.topic],["진행 장소",initial.details.place],["모임 내용",initial.details.content],["출결",att[0]??"명단 없음"],["결석 사유",initial.details.members.filter(m=>!m.present).map(m=>`${m.name} · ${m.note||"사유 미기재"}`).join("\n")],["출석",initial.details.members.filter(m=>m.present).map(m=>m.name).join(", ")]]}/>:<ReadOnly rows={[["주제",initial.details.topic],["공과·성경 범위",initial.details.passage],["진행 장소",initial.details.place],["진행 내용",initial.details.content],["팀원별 보고",initial.details.members.map(m=>`${m.name} · ${m.present ? "참석":"불참"} · ${m.note} · ${m.follow_up}`).join("\n")]]}/>;
  } else if (group.type === "education") {
    const [{ data: members }, { data: attendance }] = await Promise.all([
      supabase.from("members").select("id, name, kind, class_name, status, photo_data, birth_date").eq("group_id", group.id).neq("status", "inactive").order("class_name").order("name"),
      supabase.from("attendance").select("member_id, present, absence_reason, contacted, guardian_present").eq("report_id", id),
    ]);
    const roster = (members ?? []) as RosterMember[];
    const att = new Map((attendance ?? []).map((a) => [a.member_id as string, a]));
    const initial: EducationPayload = {
      details: { sermon_passage: str("sermon_passage"), preacher: str("preacher"), sermon_summary: str("sermon_summary"), activity: str("activity"), notes: str("notes"), requests, mentions, notify, notify_ministers },
      attendance: roster.map((m) => {
        const a = att.get(m.id);
        return {
          member_id: m.id,
          present: a?.present ?? false,
          absence_reason: a?.absence_reason ?? "",
          contacted: a?.contacted ?? false,
          guardian_present: a?.guardian_present ?? false,
        };
      }),
      newcomers: [],
      prayer: prayerRes.data?.body ?? "",
      messages,
    };
    body = editMode ? (
      <EducationForm
        key={draftVersion}
        action={saveReport}
        reportId={id}
        initial={(draftPayload??initial) as typeof initial}
        roster={roster}
        canEditPrayer={Boolean(privateRes.data)}
        mentionGroups={mentionGroups} ministers={ministers}
        guardianCheck={Boolean(group.settings?.guardian_check)}
        showMessages={isAuthor}
        copyFrom={({ 중등부: "고등부", 고등부: "중등부" } as Record<string, string>)[group.name]}
      />
    ) : (
      <ReadOnly
        rows={[
          ["출석", `${report.attend_snapshot ?? roster.filter((m) => m.kind==="student" && att.get(m.id)?.present).length}명 / ${report.enrolled_snapshot ?? roster.filter(m=>m.kind==="student").length}명`],
          [
            "결석",
            roster
              .filter((m) => att.has(m.id) && !att.get(m.id)!.present)
              .map((m) => `${m.name}${att.get(m.id)!.absence_reason ? ` (${att.get(m.id)!.absence_reason})` : ""}${att.get(m.id)!.contacted ? " · 연락함" : ""}`)
              .join("\n"),
          ],
          ["설교 본문", str("sermon_passage")],
          ["설교자", str("preacher")],
          ["설교 요약", str("sermon_summary")],
          ["공과·활동", str("activity")],
          ["기도제목", prayerRes.data?.body ?? ""],
          ["특이사항", str("notes")],
          ["요청사항", requests.map((r) => `[${r.category}] ${r.content}`).join("\n")],
        ]}
      />
    );
  } else if (group.type === "worship" || group.type === "other") {
    const { data: issueRows } = group.type === "other" ? await supabase
      .from("report_issues")
      .select("category, content, status, action")
      .eq("report_id", id)
      .order("created_at") : {data:[]};
    const issues = (issueRows ?? []).map((i) => ({ ...i, action: i.action ?? "" })) as Issue[];
    if (editMode && group.type === "worship") {
      const result = str("result") as WorshipPayload["details"]["result"];
      body = (
        <WorshipForm
          worshipTeam={group.name==="예배팀"}
          staffReport={group.name==="예배위원"}
          mentionGroups={mentionGroups} ministers={ministers}
          key={draftVersion}
          action={saveReport}
          reportId={id}
          initial={(draftPayload??{ details: { result, notes: str("notes"), requests, sermon_passage:str("sermon_passage"),sermon_content:str("sermon_content"),service_staff:str("service_staff"),worship_leader:str("worship_leader"),rotation:str("rotation"),needs_attention:report.details.needs_attention===true,attention_status:str("attention_status")||"open",mentions,notify,notify_ministers }, issues, messages }) as WorshipPayload}
          showMessages={isAuthor}
        />
      );
    } else if (editMode) {
      const initial: OtherPayload = {
        details: { song_list: str("song_list"), sharing_topic:str("sharing_topic"),sharing_passage:str("sharing_passage"),sharing_place:str("sharing_place"), sermon_passage: str("sermon_passage"), preacher: str("preacher"), content: str("content"), notes: str("notes"), requests, mentions, notify, notify_ministers },
        issues, messages,
      };
      body = <OtherForm mentionGroups={mentionGroups} ministers={ministers} internship={group.settings?.report_category==="internship"} key={draftVersion} action={saveReport} reportId={id} initial={(draftPayload??initial) as typeof initial} showMessages={isAuthor} />;
    } else {
      body = (
        <ReadOnly
          rows={[
            ...(group.type === "other" ? [
              ["예배 송리스트", str("song_list")],
              ["설교본문", str("sermon_passage")],
              ["설교자", str("preacher")],
              ["예배·교육 내용", str("content")],
              ["나눔 주제",str("sharing_topic")],["나눔 범위",str("sharing_passage")],["나눔 장소",str("sharing_place")],
            ] as [string, string][] : [...(report.details.needs_attention===true?[["확인·조치",({open:"확인 필요",temporary:"조치 중",resolved:"해결"} as Record<string,string>)[str("attention_status")]||"확인 필요"]]:[]),["부서 로테이션",str("rotation")],["예배인도자",str("worship_leader")], ["말씀본문",str("sermon_passage")], ["말씀·예배 내용",str("sermon_content")], ["예배위원",str("service_staff")],
            ["진행 결과", RESULT_LABEL[str("result") as keyof typeof RESULT_LABEL] ?? ""]] as [string, string][]),
            ...issues.map(
              (i) => [`이슈 · ${i.category}`, `${i.content}${i.action ? `\n→ ${i.action}` : ""} (${ISSUE_STATUS_LABEL[i.status]})`] as [string, string],
            ),
            ["요청사항", requests.map((r) => `[${r.category}] ${r.content}`).join("\n")],
            [group.type === "worship" ? "사역 보고·다음 주 준비" : "특이사항", str("notes")],
          ]}
        />
      );
    }
  } else if (group.type === "campus") {
    const prev = d as Partial<CampusPayload["details"]>;
    const initial: CampusPayload = {
      details: {
        companion: prev.companion ?? "",
        depart_pangyo: prev.depart_pangyo ?? report.meeting_date,
        depart_busan: prev.depart_busan ?? "",
        offerings: prev.offerings ?? [],
        offerings_other: prev.offerings_other ?? "",
        counts: Object.fromEntries(CAMPUS_COUNTS.map(([k]) => [k, prev.counts?.[k] ?? null])) as CampusPayload["details"]["counts"],
        lodging: prev.lodging ?? "",
        saturday: prev.saturday ?? [],
        saturday_other: prev.saturday_other ?? "",
        report_mode:"legacy",
        sections:prev.sections??{},
        carry:prev.carry??[],
        texts: Object.fromEntries(CAMPUS_TEXTS.map(([k]) => [k, prev.texts?.[k] ?? ""])) as CampusPayload["details"]["texts"],
      },
      messages,
    };
    const dd = initial.details;
    body = editMode ? (
      <CampusForm
        key={draftVersion}
        action={saveReport}
        reportId={id}
        initial={(draftPayload??initial) as typeof initial}
        showMessages={isAuthor}
        authorName={getReportIdentity(report.details,report.author?.real_name).author_name}
      />
    ) : (
      <ReadOnly
        rows={[
          ["동행 스텝", dd.companion],
          ["분당 출발 / 부산 출발", `${dd.depart_pangyo} / ${dd.depart_busan}`],
          ["헌금 챙김", [...dd.offerings, dd.offerings_other].filter(Boolean).join(", ")],
          ["경비", CAMPUS_COUNTS.map(([k, label]) => `${label.replace(" 횟수", "")} ${dd.counts[k] ?? "-"}`).join(", ")],
          ["숙소", dd.lodging],
          ["토요일 예배팀 모임", [...dd.saturday, dd.saturday_other].filter(Boolean).join(", ")],
          ...campusKeyedRows(dd).map(([k, label, value]): [string, string] => [dd.carry?.includes(k as never) ? `${label} · 다음 주에 이어서 챙겨주세요` : label, value]),
        ]}
      />
    );
  }

  return (
    <>
      {/* PC에서는 제목줄을 위에 고정하고 확인·수정 버튼을 오른쪽에 둔다. 휴대폰은 기존 배치 그대로. */}
      {stepMode ? <StepBand backHref={report.status === "draft" ? `/write?week=${weekOf(report.meeting_date)}` : `/reports/${id}`} backLabel={report.status === "draft" ? "보고 쓰기" : "열람 화면"} title={`${groupDisplayName(group.name)} · ${title}`} step={2} stepLabel="내용 쓰고 제출" aside={`전달 ${formatDate(addDays(weekOf(report.meeting_date), 5))} 오후 5시`} action={report.status !== "draft" ? <Link href={`/reports/${id}`} className="step-band-link">열람 화면으로</Link> : isAuthor ? <DeleteDraftButton reportId={id} /> : undefined} /> : <>
      <div className="report-head">
      <div className="report-mobile-only"><BackLink href={`/groups/${report.group_id}?week=${weekOf(report.meeting_date)}`}>{groupDisplayName(group.name)}</BackLink></div>
      <p className="report-crumb"><Link href={`/groups/${report.group_id}?week=${weekOf(report.meeting_date)}`}># {groupDisplayName(group.name)}</Link><span aria-hidden="true"> › </span><span>{title}</span></p>
      <div className="report-head-row">
      <div className="min-w-0 flex-1">
      <PageTitle sub={`${group.parent ? `${groupDisplayName(group.parent.name)} · ` : ""}${groupDisplayName(group.name)} · ${formatDate(report.meeting_date)} · ${getReportIdentity(report.details,report.author?.real_name).author_name}`}>
        <span className="flex items-center gap-2">
          {title}
          <ReportStatusBadge status={report.status} />
        </span>
      </PageTitle>
      </div>
      <div className="report-head-actions">
        {canReview && report.status !== "draft" ? <ReviewActions reportId={id} status={report.status} canEditAsReviewer={canEdit && !isAuthor} editing={editMode && !isAuthor} /> : null}
        {isAuthor&&canEdit&&report.status!=="draft"?<Link href={editMode?`/reports/${id}`:`/reports/${id}?edit=1`} className="inline-flex h-9 items-center justify-center rounded-xl border border-border px-3 text-xs font-semibold text-accent">{editMode?"열람 화면으로":"보고서 수정"}</Link>:null}
        {!editMode && report.status !== "draft" ? <a href="#comments" className="inline-flex h-9 items-center justify-center rounded-xl border border-border px-3 text-xs font-semibold text-muted hover:text-accent">코멘트 ↓</a> : null}
      </div>
      </div>
      </div>
      </>}

      {mentionedNames.length||notify||notifiedMinisterNames.length?<div className="report-chips">{mentionedNames.map(n=><span key={"m"+n} className="report-chip"># {n} 함께 보기</span>)}{notify==="leadership"?<span className="report-chip">알림 · 리더십 전체</span>:notify==="clergy"?<span className="report-chip">알림 · 교역자 전체</span>:null}{notifiedMinisterNames.map(n=><span key={"n"+n} className="report-chip">알림 · {n}</span>)}</div>:null}
      {mentionedNames.length?<p className="report-mobile-only mb-2 text-sm text-accent">함께 보는 부서: {mentionedNames.join(", ")}</p>:null}
      {notify||notifiedMinisterNames.length?<p className="report-mobile-only mb-2 text-sm text-accent">함께 알림: {[notify==="leadership"?"리더십 전체(담임목사님·사모님·교역자)":notify==="clergy"?"교역자 전체":"",...notifiedMinisterNames].filter(Boolean).join(", ")}</p>:null}
      <div className="mb-4 flex flex-col gap-2 empty:hidden">
        {editMode && group.type === "education" && !teamWriteRes.data ? <p className="rounded-xl border border-border bg-surface px-3 py-2 text-sm text-muted">출결 명단은 담당 파트 배정 후 사용할 수 있습니다. 작성한 내용은 자동저장됩니다.</p> : null}
        {saved === "submit" && report.status !== "draft" && canEdit ? <SubmissionReceipt returnTo={`/groups/${group.id}?week=${weekOf(report.meeting_date)}`}/> : null}
        {message ? <><ErrorText>{message}</ErrorText><FailureDialog message={message}/></> : null}
        {existing ? <p className="rounded-lg bg-border/60 px-3 py-2 text-sm">이미 작성 중인 같은 보고가 있어서 이어서 엽니다.</p> : null}
        {saved ? (
          <p className="rounded-lg bg-accent/10 px-3 py-2 text-sm text-accent">
            {saved === "submit" ? "제출했습니다. 확인 처리 전까지는 수정할 수 있습니다." : "임시저장했습니다."}
          </p>
        ) : null}
        {reviewed ? (
          <p className="rounded-lg bg-accent/10 px-3 py-2 text-sm text-accent">
            {reviewed === "true" ? "확인 처리했습니다." : "확인을 취소했습니다. 작성자가 다시 수정할 수 있습니다."}
          </p>
        ) : null}
        {!canEdit && report.status === "reviewed" ? (
          <p className="rounded-lg bg-border/60 px-3 py-2 text-sm text-muted">검토자가 확인한 보고라 수정할 수 없습니다.</p>
        ) : null}
      </div>
      {dated ? <p className="mb-2 rounded-lg bg-accent/10 px-3 py-2 text-sm text-accent">모임 날짜를 {formatDate(report.meeting_date)}로 바꿨습니다.</p> : null}
      {/* 값이 없는 항목은 빼고 한 줄로: 담당 · 최종 수정 이름 · 11/12 오후 12:35 */}
      <p className="mb-3 text-[15px] text-muted">{[identity.duty_part && identity.duty_part !== "파트" ? `담당 ${identity.duty_part}` : "", `최종 수정 ${identity.last_editor_name || identity.author_name} · ${formatDateTime(report.updated_at)}`].filter(Boolean).join(" · ")}</p>
      {/* 열람 현황은 한 줄로. 담임 목사님·사모님은 본문을 읽은 뒤 확인 버튼을 누르도록 본문 아래에 둔다 */}
      {report.status!=="draft" && !isSenior(profile)?<ReportReadStatus key={id+report.updated_at} reportId={id} version={report.updated_at} senior={isSenior(profile)} role={profile.recipient_role} confirmed={(confirmations?.data??[]).map(r=>({role:r.recipient_role,version:r.report_version,viewedAt:r.confirmed_at}))} initial={(reads?.data??[]).map(r=>({role:r.recipient_role,version:r.report_version,viewedAt:r.viewed_at}))}/>:null}
      {report.status!=="draft" && isSenior(profile)?<AutoTranslation kind="report" id={id} source={reportSummaryLines({details:report.details} as Parameters<typeof reportSummaryLines>[0]).join("\n")} senior/>:null}
      {draftResult?.data?<p role="status" className="mb-3 text-sm text-accent">이전에 저장된 작성 내용을 불러왔습니다.</p>:null}
      <AutosaveContext version={draftVersion} enabled={report.status==="draft" && isAuthor}>{body}</AutosaveContext>
      {group.type === "campus" && report.status !== "draft" && !editMode ? <Suspense fallback={null}><BusanHandover reportId={id} details={report.details as Parameters<typeof BusanHandover>[0]["details"]} myId={profile.id} /></Suspense> : null}

      {/* 본문 아래: 받은 글 → 확인 → 수정·사진·공유·날짜 수정 */}
      {messagesToMe.map((m) => (
        <Card key={m.recipient} className="mb-4 border-accent/40">
          <p className="mb-1 text-xs font-medium text-accent">{m.recipient === "pastor" ? "담임 목사님께 드리는 글" : "담임 사모님께 드리는 글"}</p>
          <p className="whitespace-pre-wrap text-sm">{m.body}</p>
        </Card>
      ))}
      {report.status!=="draft" && isSenior(profile)?<ReportReadStatus key={id+report.updated_at} reportId={id} version={report.updated_at} senior={isSenior(profile)} role={profile.recipient_role} confirmed={(confirmations?.data??[]).map(r=>({role:r.recipient_role,version:r.report_version,viewedAt:r.confirmed_at}))} initial={(reads?.data??[]).map(r=>({role:r.recipient_role,version:r.report_version,viewedAt:r.viewed_at}))}/>:null}
      {isSenior(profile)?<Link href="/notices?tab=restricted" className="mb-4 inline-flex min-h-11 items-center justify-center rounded-xl border border-border px-4 text-sm font-semibold text-accent">교역자에게 메시지 보내기 →</Link>:null}
      {canReview && report.status !== "draft" ? (
        <ReviewPanel className="report-mobile-only" reportId={id} status={report.status} canEditAsReviewer={canEdit && !isAuthor} editing={editMode && !isAuthor} />
      ) : null}
      {isAuthor&&canEdit&&report.status!=="draft"?<Link href={editMode?`/reports/${id}`:`/reports/${id}?edit=1`} className="report-mobile-only mb-4 inline-flex min-h-11 items-center justify-center rounded-xl border border-border px-4 text-sm font-semibold text-accent">{editMode?"열람 화면으로 · 코멘트 보기":"보고서 수정"}</Link>:null}
      {group.type === "worship" && !editMode && (incidentResult?.error || incidentResult?.data?.length) ? <TeamIssues canWrite={false} items={(incidentResult?.data ?? []) as Incident[]} groups={teamGroups} error={Boolean(incidentResult?.error)} context={{report_id:id,group_id:group.id,occurred_on:report.meeting_date,service_id:report.service_type_id ?? "",service_name:serviceName}} today={todayKST()}/> : null}
      {/* 보고서 쓰기(내 보고): 사진·예배위원 명단은 「더 적을 것」 줄로 접어 둔다. 예배위원 보고의 담당자 칸은 그대로 펼친다. */}
      {stepMode ? <>
        {group.name === "예배위원" ? <SharedWorshipStaff serviceId={report.service_type_id} date={report.meeting_date} staffReport={group.name==="예배위원"?{reportId:id,editable:isClergy(profile)&&report.meeting_date<=todayKST()}:undefined} status={typeof staffStatus==="string"?staffStatus:undefined}/> : null}
        <OptionalGroup label={null} className="opt-continue">
          <OptionalRow icon="camera" title="사진" count={`${images.length} / 5`} open={images.length > 0}><ReportImages bare reportId={id} images={images} canEdit={canEdit} /></OptionalRow>
          {report.service_type_id && group.name !== "예배위원" ? <OptionalRow icon="users" title="예배위원 명단" sub="안내 · 헌금 · 말씀봉독"><SharedWorshipStaff bare serviceId={report.service_type_id} date={report.meeting_date} /></OptionalRow> : null}
        </OptionalGroup>
      </> : <>
      <SharedWorshipStaff serviceId={report.service_type_id} date={report.meeting_date} staffReport={group.name==="예배위원"?{reportId:id,editable:isClergy(profile)&&report.meeting_date<=todayKST()}:undefined} status={typeof staffStatus==="string"?staffStatus:undefined}/>
      <ReportImages reportId={id} images={images} canEdit={canEdit} />
      </>}
      <PrivateSharing reportId={id}/>
      {report.status !== "draft" && !editMode ? <ReportTeamTags reportId={id} groups={mentionGroups} /> : null}
      {canEdit && !(group.type === "campus" && report.meeting_label === "부산 방문") ? (
        <details className="mb-4 mt-2" open={error === "date" || error === "date-weekday" || undefined}>
          <summary className="flex min-h-11 cursor-pointer items-center font-semibold text-accent">모임 날짜 수정 ({formatDate(report.meeting_date)})</summary>
          <form action={changeMeetingDate} className="mt-2 flex flex-wrap items-end gap-2">
            <input type="hidden" name="reportId" value={id} />
            <label className="flex flex-col gap-1 text-xs text-muted">
              실제 모임 날짜
              <input type="date" name="meetingDate" required max={todayKST()} defaultValue={report.meeting_date} className={inputClass} />
            </label>
            <SubmitButton className={smallButtonClass} pendingText="바꾸는 중…">날짜 바꾸기</SubmitButton>
          </form>
          <p className="mt-1 text-xs text-muted">모임 다음 날 작성해서 날짜가 틀렸을 때 고쳐 주세요. 다른 주로 옮기면 그 주의 보고로 셉니다.</p>
        </details>
      ) : null}

      {!editMode && report.status !== "draft" ? <Comments reportId={id} myId={profile.id} isSenior={isSenior(profile)} canComment={isClergy(profile)} /> : null}

      {isAuthor && report.status === "draft" ? (
        <form id="delete-draft" action={deleteDraft} className="mt-6 flex scroll-mt-24 flex-col items-center gap-2">
          <input type="hidden" name="reportId" value={id} />
          <button type="submit" className={`${smallButtonClass} text-danger`}>
            이 임시저장 보고 삭제
          </button>
          <p className="text-sm text-muted">지우면 되돌릴 수 없습니다. 제출한 보고는 지울 수 없습니다.</p>
        </form>
      ) : null}
    </>
  );
}

function ReadOnly({ rows }: { rows: [string, string][] }) {
  return (
    <Card>
      <dl className="report-readonly flex flex-col gap-3 text-sm">
        {rows
          .filter(([, value]) => value)
          .map(([label, value], i) => (
            <div key={`${label}-${i}`}>
              <dt className="text-xs text-muted">{label}</dt>
              <dd className="whitespace-pre-wrap">{value}</dd>
            </div>
          ))}
      </dl>
    </Card>
  );
}
