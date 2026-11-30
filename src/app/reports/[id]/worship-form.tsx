"use client";

import {ReportAttentionFields} from "@/components/report-attention-fields";
import {MentionPicker} from "@/components/mention-picker";
import { useState } from "react";
import { Field, inputClass } from "@/components/ui";
import { OTHER_ISSUE_CATEGORIES, RESULT_LABEL, type OtherPayload, type WorshipPayload } from "@/lib/report-forms";
import { IssuesEditor, MessagesEditor, ReportForm, RequestsEditor, Section, TextArea } from "./form-parts";
import { OptionalGroup, OptionalRow } from "@/components/optional-rows";
import { LineIcon } from "@/components/line-icons";

type Props<T> = {
  action: (formData: FormData) => Promise<void>;
  reportId: string;
  initial: T;
  showMessages: boolean;
  mentionGroups?: { id: string; label: string }[];
  ministers?: { id: string; label: string }[];
};

const personHint = (category: string) =>
  category === "인력" || category === "인력·관계" ? "특정인을 비난하기보다 상황과 개선 방안 위주로 적어 주세요." : null;

// 예배팀: 진행 결과, 이슈, 요청사항
export function WorshipForm({ action, reportId, initial, showMessages, mentionGroups=[], ministers=[], worshipTeam=false, staffReport=false }: Props<WorshipPayload> & {worshipTeam?:boolean;staffReport?:boolean}) {
  const [p, setP] = useState(initial);
  return (
    <ReportForm action={action} reportId={reportId} type="worship" payload={p}>
      {staffReport?<p className="mb-4 rounded-xl bg-accent/5 p-3 text-sm text-muted">예배위원 보고입니다. 담당자 명단은 위의 ‘예배위원 담당자’에서 따로 저장하고, 여기에는 안내·헌금·봉독 등 예배위원 사역에서 있었던 일과 이슈, 필요한 조치를 적어 주세요.</p>:<p className="mb-4 rounded-xl bg-accent/5 p-3 text-sm text-muted">예배·기술팀 사역 보고입니다. 출결 대신 담당하신 사역, 진행 내용과 필요한 조치를 기록해 주세요. 예배팀 리허설 참석은 별도 메뉴에서 관리합니다.</p>}
      {/* 필수: 진행 결과 → 사역 내용 → 확인·조치 → 요청사항 */}
      <Section title="진행 결과">
        <button type="button" className="quick-normal" onClick={()=>setP({...p,details:{...p.details,result:"normal",notes:p.details.notes||"특이사항 없습니다."}})}><LineIcon name="check" size={20}/>이슈 없음 · 정상 진행으로 쓰기</button>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {Object.entries(RESULT_LABEL).map(([value, label]) => (
            <label
              key={value}
              className={`result-choice flex min-h-12 cursor-pointer items-center justify-center rounded-xl border text-[15px] ${
                p.details.result === value ? "on" : "border-border bg-surface"
              }`}
            >
              <input
                type="radio"
                name="result"
                value={value}
                checked={p.details.result === value}
                onChange={() => setP({ ...p, details: { ...p.details, result: value as WorshipPayload["details"]["result"] } })}
                className="sr-only"
              />
              {label}
            </label>
          ))}
        </div>
        {p.details.result === "other" ? <p className="mt-2 text-sm text-muted">기타를 고르면 아래 ‘사역 내용’에 어떤 일이었는지 적어 주세요. 제출할 때 필요합니다.</p> : null}
      </Section>
      <Section title="사역 보고">
        <TextArea label="사역 내용" value={p.details.notes} placeholder={staffReport?"예: 수요예배도 2층 대예배실처럼 그레이스홀 강단 바닥에 봉독자 위치를 표시해 주시면 좋겠습니다.":"진행한 사역, 있었던 일, 필요한 조치와 다음 주 준비를 한 번에 적어 주세요."} onChange={(notes) => setP({ ...p, details: { ...p.details, notes } })} />
      </Section>
      <div className="mb-5"><ReportAttentionFields needed={p.details.needs_attention===true} status={p.details.attention_status??"open"} onChange={(needed,status)=>setP({...p,details:{...p.details,needs_attention:needed,attention_status:status as "open"|"temporary"|"resolved"}})}/></div>
      <Section title="요청사항">
        <RequestsEditor value={p.details.requests} onChange={(requests) => setP({ ...p, details: { ...p.details, requests } })} />
      </Section>
      {/* 선택: 접어 두고, 이미 적은 것이 있으면 펼쳐 둔다 */}
      <OptionalGroup>
        {staffReport?null:<OptionalRow icon="book" title="말씀" sub="본문 · 예배 내용" open={Boolean(p.details.sermon_passage||p.details.sermon_content)}>
          <p className="text-[15px] text-muted">팀마다 반복 입력하지 않아도 제출할 수 있습니다.</p>
          <Field label="말씀본문 (선택)"><input value={p.details.sermon_passage} onChange={e=>setP({...p,details:{...p.details,sermon_passage:e.target.value}})} maxLength={100} placeholder="예: 요한복음 3:16" className={inputClass}/></Field>
          <TextArea label="말씀·예배 내용 (선택)" value={p.details.sermon_content} onChange={sermon_content=>setP({...p,details:{...p.details,sermon_content}})}/>
          <p className="text-[15px] text-muted">예배위원은 별도 ‘예배위원’ 메뉴에서 관리하며, 아래 예배위원 명단을 확인해 주세요.</p>{p.details.service_staff?<p className="whitespace-pre-wrap text-[15px]">기존 보고의 예배위원: {p.details.service_staff}</p>:null}
        </OptionalRow>}
        {worshipTeam?<OptionalRow icon="mic" title="예배인도자" sub="이 예배의 예배인도자" open={Boolean(p.details.worship_leader)}><Field label="예배인도자 (선택)"><input value={p.details.worship_leader??""} maxLength={100} placeholder="이 예배의 예배인도자 이름" onChange={e=>setP({...p,details:{...p.details,worship_leader:e.target.value}})} className={inputClass}/></Field></OptionalRow>:null}
        {staffReport?null:<OptionalRow icon="repeat" title="해당 부서 로테이션" sub="담당자 · 담당 파트" open={Boolean(p.details.rotation)}><TextArea label="담당자·담당 파트" value={p.details.rotation??""} placeholder="예: 메인 김OO / 모니터 박OO / 다음 주 이OO" onChange={rotation=>setP({...p,details:{...p.details,rotation}})}/></OptionalRow>}
        <OptionalRow icon="bell" title="함께 볼 부서 · 알림" sub="다른 부서 담당 교역자나 교역자에게 알리기" open={Boolean(p.details.mentions?.length||p.details.notify||p.details.notify_ministers?.length)}>
          <MentionPicker groups={mentionGroups} value={p.details.mentions??[]} onChange={mentions=>setP({...p,details:{...p.details,mentions}})} ministers={ministers} notify={p.details.notify} ministerIds={p.details.notify_ministers} onNotify={patch=>setP({...p,details:{...p.details,...patch}})}/>
        </OptionalRow>
        {showMessages ? <MessagesEditor asRow value={p.messages} onChange={(messages) => setP({ ...p, messages })} /> : null}
      </OptionalGroup>
    </ReportForm>
  );
}

// 학교: 출결 없이 예배·교육 내용과 이슈를 보고한다.
export function OtherForm({ action, reportId, initial, showMessages, mentionGroups=[], ministers=[], internship=false }: Props<OtherPayload> & {internship?:boolean}) {
  const [p, setP] = useState(initial);
  return (
    <ReportForm action={action} reportId={reportId} type="other" payload={p}>
      <Section title={internship ? "스데반 인턴십 · 예배 보고":"채플·교육"}>
        <TextArea label="예배 송리스트" value={p.details.song_list}
          placeholder="곡 제목을 순서대로 한 줄에 하나씩 적어 주세요."
          onChange={(song_list) => setP({ ...p, details: { ...p.details, song_list } })} />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="설교본문">
            <input className={inputClass} maxLength={100} value={p.details.sermon_passage}
              placeholder="예: 요한복음 3:16"
              onChange={(e) => setP({ ...p, details: { ...p.details, sermon_passage: e.target.value } })} />
          </Field>
          <Field label="설교자">
            <input className={inputClass} maxLength={100} value={p.details.preacher}
              onChange={(e) => setP({ ...p, details: { ...p.details, preacher: e.target.value } })} />
          </Field>
        </div>
        <TextArea label="예배·교육 내용" value={p.details.content} rows={6}
          placeholder="설교 요약, 교육 내용, 활동과 반응 등을 적어 주세요."
          onChange={(content) => setP({ ...p, details: { ...p.details, content } })} />
      </Section>
      {internship ? <Section title="나눔 보고"><TextArea label="무엇을 나누었나요?" value={p.details.sharing_topic ?? ""} onChange={sharing_topic=>setP({...p,details:{...p.details,sharing_topic}})}/><Field label="나눔·성경 범위"><input value={p.details.sharing_passage ?? ""} onChange={e=>setP({...p,details:{...p.details,sharing_passage:e.target.value}})} maxLength={200} className={inputClass}/></Field><Field label="나눔 장소"><input value={p.details.sharing_place ?? ""} onChange={e=>setP({...p,details:{...p.details,sharing_place:e.target.value}})} maxLength={200} className={inputClass}/></Field></Section>:null}
      <Section title="이슈" hint="예배·교육 중 있었던 일과 필요한 조치를 적어 주세요. 이슈가 없으면 비워 두셔도 됩니다.">
        <IssuesEditor value={p.issues} onChange={(issues) => setP({ ...p, issues })} categories={OTHER_ISSUE_CATEGORIES} hint={personHint} />
      </Section>
      <Section title="요청사항">
        <RequestsEditor value={p.details.requests} onChange={(requests) => setP({ ...p, details: { ...p.details, requests } })} />
      </Section>
      <Section title="특이사항">
        <TextArea value={p.details.notes} onChange={(notes) => setP({ ...p, details: { ...p.details, notes } })} />
        <MentionPicker groups={mentionGroups} value={p.details.mentions??[]} onChange={mentions=>setP({...p,details:{...p.details,mentions}})} ministers={ministers} notify={p.details.notify} ministerIds={p.details.notify_ministers} onNotify={patch=>setP({...p,details:{...p.details,...patch}})}/>
      </Section>
      {showMessages ? <MessagesEditor value={p.messages} onChange={(messages) => setP({ ...p, messages })} /> : null}
    </ReportForm>
  );
}
