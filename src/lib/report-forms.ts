import { z } from "zod";
import { GUARDIAN_RELATIONS } from "./members";

// 보고 양식 정의. 브라우저(입력 화면)와 서버(저장 검증)가 함께 쓴다.

export const REPORT_STATUS_LABEL = { draft: "작성 중", submitted: "확인 대기", reviewed: "확인 완료" } as const;
export type ReportStatus = keyof typeof REPORT_STATUS_LABEL;

export const REQUEST_CATEGORIES = ["시설", "물품", "예산", "기타"] as const;
export const WORSHIP_ISSUE_CATEGORIES = ["장비", "인력", "진행·큐시트", "소통", "기타"] as const;
export const OTHER_ISSUE_CATEGORIES = ["장소·시설", "인력·관계", "진행", "안전", "기타"] as const;
export const ISSUE_STATUS_LABEL = { open: "미해결", temporary: "임시 조치", resolved: "해결" } as const;
export const RESULT_LABEL = { normal: "정상", minor: "경미한 문제", incident: "사고", other: "기타" } as const;

// 부산 캠퍼스 보고: 기존 구글 폼 항목 그대로
export const CAMPUS_SECTIONS = [["worship","예배팀"],["adults","장년부"],["young_adults","청년부"],["school","교회학교"],["obed_edom","오벧에돔"],["newcomers","새가족 현황"],["welcome","웰컴팀"],["training","새가족 교육"]] as const;
export const CAMPUS_OFFERINGS = ["금요", "주일 1부", "주일 2부", "라이프라인", "헌금함"] as const;
export const CAMPUS_SATURDAY = ["바리타", "곡 연습", "기도회", "안 함"] as const;
export const CAMPUS_LODGING_NONE = "지출 안 함 (김미정 성도님 집에 묵음)";
export const CAMPUS_COUNTS = [
  ["train", "기차 이용 횟수"],
  ["bus", "고속버스 이용 횟수"],
  ["taxi", "택시 이용 횟수"],
  ["parking", "주차 이용 횟수"],
  ["meals", "식비 지출 횟수"],
] as const;
export const CAMPUS_TEXTS = [
  ["youth", "중고등부 소식", "학생, 교사, 장소, 일정 등 이슈를 적어주세요"],
  ["young_adults", "청년부 모임과 성도 소식, 대화", "청년부 관련 특이사항 적어주세요"],
  ["adults", "장년부 관련 소식이나 대화", "장년부 관련 특이사항 적어주세요. 성도 개인/가정/셀 등"],
  ["visitors", "새가족 관련 보고", "새가족 관련 특이사항 적어주세요"],
  ["direction", "교회 전체적인 사역 중점 사항 및 방향", "이번주 다녀오면서 전체적으로 케어했던 방향이나 중점 사안을 적어주세요"],
  ["facilities", "시설 관련 사항", "보수/폐기/구매/관리/이관 등이 필요한 부분 적어주세요"],
  ["served", "성도님들의 섬김 받은 사항", "차량 이동/픽업 등이나 식사 섬김 등 있었을 때 적어주세요"],
  ["others", "그 외 특기 사항", "그 외 특기할 만한 사항 있으면 적어주세요. 특별행사라던지, 개인면담, 세부적 사안 등"],
] as const;

// 기존 사역 소식의 저장 키를 보존하면서 부서별 입력·열람에 함께 배치한다.
export const CAMPUS_TEXT_SECTION = { youth:"school", young_adults:"young_adults", adults:"adults", visitors:"newcomers", direction:null, facilities:null, served:null, others:null } as const;
type CampusTextDetails = {sections?:Record<string,string>;texts?:Partial<Record<keyof typeof CAMPUS_TEXT_SECTION,string>>};
export function campusSectionRows(details: CampusTextDetails): [string,string][] {
  return campusKeyedRows(details).map(([,label,value])=>[label,value]);
}
// 숙지 표시는 줄 단위로 붙인다(빈 줄은 뺀다)
// '다음 교역자 숙지' 칸 키(DB busan_section_ok와 같은 목록). 작성자가 칸마다 「다음 주에 이어서 챙겨주세요」를 고른다.
export const CAMPUS_CARRY_KEYS = ["direction","worship","adults","young_adults","school","obed_edom","newcomers","welcome","training","facilities","served","others"] as const;
// 고른 칸의 글 전체를 숙지 목록 한 줄로 올린다(DB 길이 제한 4000자).
export function campusCarryExcerpts(details: CampusTextDetails & { carry?: readonly string[] }): Map<string,{label:string;excerpt:string}> {
  const picked = new Set(details.carry ?? []);
  return new Map(campusKeyedRows(details).filter(([key,,text])=>picked.has(key) && text.trim()).map(([key,label,text])=>[key,{label,excerpt:text.trim().slice(0,4000)}]));
}
export function handoverLines(text: string): string[] {
  return text.split("\n").map((l)=>l.trim()).filter(Boolean);
}
// [칸 키, 이름, 내용]. 칸 키는 '다음 교역자 숙지' 표시(DB busan_section_ok)와 같다.
export function campusKeyedRows(details: CampusTextDetails): [string,string,string][] {
  const sections: [string,string,string][] = CAMPUS_SECTIONS.map(([key,label])=>[key,label,[details.sections?.[key]??"",...CAMPUS_TEXTS.filter(([name])=>CAMPUS_TEXT_SECTION[name]===key).map(([name,title])=>details.texts?.[name]?.trim()?title+": "+details.texts[name]:"")].filter(Boolean).join("\n\n")]);
  return [["direction","교회 전체적인 사역 중점 사항 및 방향",details.texts?.direction??""],...sections,...CAMPUS_TEXTS.filter(([key])=>["facilities","served","others"].includes(key)).map(([key,label]):[string,string,string]=>[key,label,details.texts?.[key]??""])];
}

const text = (max: number) => z.string().trim().max(max);
// 함께 봐 달라고 알릴 다른 부서 (DB 트리거가 제출 시 다시 검증한다)
const mentions = z.array(z.uuid()).max(5).optional();
// 교역자 전체 또는 리더십 전체(담임목사님·사모님·교역자)에 알린다 (DB 트리거가 제출 시 보낸다)
const notify = z.enum(["clergy", "leadership"]).optional();
// 알림을 받을 교역자를 직접 고른다 (DB 트리거가 활성 교역자인지 다시 확인한다)
const notify_ministers = z.array(z.uuid()).max(50).optional();
// 여러 줄로 쓰는 본문 칸은 글자수 제한을 두지 않는다(한 줄 칸만 길이를 제한한다)
const longText = z.string().trim();

const requestSchema = z.object({ category: z.enum(REQUEST_CATEGORIES), content: longText.min(1) });
const messagesSchema = z.object({ pastor: longText, pastor_wife: longText });

const issueSchema = z.object({
  category: text(30).min(1),
  content: longText.min(1),
  status: z.enum(["open", "temporary", "resolved"]),
  action: longText,
});

export const educationPayload = z.object({
  details: z.object({
    sermon_passage: text(100),
    preacher: text(100),
    // 이전 보고에는 없던 칸이라 비어 있어도 읽을 수 있게 한다.
    sermon_summary: longText.default(""),
    mentions,
    notify,
    notify_ministers,
    activity: longText,
    notes: longText,
    requests: z.array(requestSchema).max(20),
  }),
  attendance: z
    .array(
      z.object({
        member_id: z.uuid(),
        present: z.boolean(),
        absence_reason: text(100),
        contacted: z.boolean(),
        guardian_present: z.boolean(),
      }),
    )
    .max(300),
  newcomers: z
    .array(
      z
        .object({
          name: text(30).min(1),
          grade: text(20),
          guardian_name: text(30),
          guardian_relation: z.union([z.enum(GUARDIAN_RELATIONS), z.literal("")]),
          guardian_contact: z.string().trim().max(20).regex(/^[0-9+\-\s()]*$/),
          consent: z.boolean(),
        })
        .refine((n) => !n.guardian_contact || n.consent, { message: "consent" }),
    )
    .max(30),
  prayer: longText,
  messages: messagesSchema,
});

export const worshipPayload = z.object({
  details: z.object({
    sermon_passage: text(100).default(""),
    sermon_content: longText.default(""),
    service_staff: longText.default(""),
    worship_leader: text(100).optional(),
    rotation: longText.optional(),
    needs_attention: z.boolean().optional(),
    attention_status: z.enum(["open","temporary","resolved"]).optional(),
    mentions,
    notify,
    notify_ministers,
    result: z.union([z.enum(["normal", "minor", "incident", "other"]), z.literal("")]),
    notes: longText,
    requests: z.array(requestSchema).max(20),
  }),
  issues: z.array(issueSchema).max(30),
  messages: messagesSchema,
});

export const otherPayload = z.object({
  details: z.object({
    // 이전에 작성한 기타 모임 보고도 그대로 열고 저장할 수 있도록 기본값을 둔다.
    song_list: longText.default(""),
    sharing_topic:longText.optional(),sharing_passage:text(200).optional(),sharing_place:text(200).optional(),
    sermon_passage: text(100).default(""),
    preacher: text(100).default(""),
    content: longText.default(""),
    mentions,
    notify,
    notify_ministers,
    notes: longText,
    requests: z.array(requestSchema).max(20),
  }),
  issues: z.array(issueSchema).max(30),
  messages: messagesSchema,
});

const countSchema = z.union([z.number().int().min(0).max(99), z.null()]);

export const campusPayload = z.object({
  details: z.object({
    report_mode:z.enum(["legacy","sections"]).optional(),
    carry:z.array(z.enum(CAMPUS_CARRY_KEYS)).max(CAMPUS_CARRY_KEYS.length).optional(),
    sections:z.record(z.string().max(40),longText).optional(),
    companion: text(50),
    depart_pangyo: z.union([z.iso.date(), z.literal("")]),
    depart_busan: z.union([z.iso.date(), z.literal("")]),
    offerings: z.array(z.enum(CAMPUS_OFFERINGS)).max(CAMPUS_OFFERINGS.length),
    offerings_other: text(100),
    counts: z.object(Object.fromEntries(CAMPUS_COUNTS.map(([key]) => [key, countSchema])) as Record<
      (typeof CAMPUS_COUNTS)[number][0],
      typeof countSchema
    >),
    lodging: text(200),
    saturday: z.array(z.enum(CAMPUS_SATURDAY)).max(CAMPUS_SATURDAY.length),
    saturday_other: text(100),
    texts: z.object(Object.fromEntries(CAMPUS_TEXTS.map(([key]) => [key, longText])) as Record<
      (typeof CAMPUS_TEXTS)[number][0],
      typeof longText
    >),
  }),
  messages: messagesSchema,
});

export type EducationPayload = z.infer<typeof educationPayload>;
export type WorshipPayload = z.infer<typeof worshipPayload>;
export type OtherPayload = z.infer<typeof otherPayload>;
export type CampusPayload = z.infer<typeof campusPayload>;

// 「이상 없이 마쳤습니다」 한 번에 제출: 예배·기술팀 보고를 진행 결과 '정상'과 기본 문구로 채운다.
export const QUICK_NORMAL_NOTE = "특이사항 없습니다.";
export function quickNormalWorshipPayload(): WorshipPayload {
  return worshipPayload.parse({ details: { result: "normal", notes: QUICK_NORMAL_NOTE, requests: [] }, issues: [], messages: emptyMessages() });
}

// 제출할 때만 확인하는 필수 항목 (임시저장은 비어 있어도 된다). 빠진 항목 이름을 돌려준다.
export function missingOnSubmit(type: string, payload: unknown): string[] {
  const session=(payload as {details?:Record<string,unknown>})?.details;
  if(session?.session_type==="assembly") return !session.content ? ["모임 내용"]:[];
  if(session?.session_type==="meeting" || session?.session_type==="curriculum") return [...(!session.topic ? ["모임 주제"]:[]),...(!session.content ? ["진행 내용"]:[])];
  if (type === "worship") {
    const p = payload as WorshipPayload;
    // 기타는 어떤 일이었는지 사역 내용에 적어야 제출할 수 있다.
    return [...(p.details.result?[]:["진행 결과"]),...((p.details.needs_attention||p.details.result==="other")&&!p.details.notes?.trim()?["사역 내용"]:[])];
  }
  if (type === "campus") {
    const d = (payload as CampusPayload).details;

    const missing: string[] = [];
    if (!d.companion) missing.push("동행 스탭 이름");
    if (!d.depart_pangyo) missing.push("분당 출발 날짜");
    if (!d.depart_busan) missing.push("부산 출발 날짜");
    if (!d.offerings?.length && !d.offerings_other) missing.push("헌금 챙김");
    for (const [key, label] of CAMPUS_COUNTS) if (d.counts?.[key] == null) missing.push(label);
    if (!d.lodging) missing.push("숙소 지출 여부");
    if (!d.saturday?.length && !d.saturday_other) missing.push("토요일 예배팀 모임");
    for (const [key, label] of CAMPUS_TEXTS) if (!d.texts?.[key]?.trim()) missing.push(label);
    return missing;
  }
  return [];
}

export function emptyMessages() {
  return { pastor: "", pastor_wife: "" };
}
