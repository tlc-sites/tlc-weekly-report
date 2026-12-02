"use client";

import { useEffect, useEffectEvent, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { Card, buttonClass, inputClass, secondaryButtonClass, selectClass, smallButtonClass, textareaClass } from "@/components/ui";
import { ISSUE_STATUS_LABEL, REQUEST_CATEGORIES, missingOnSubmit } from "@/lib/report-forms";

import {FieldErrors,FieldHighlight,FailureDialog} from "@/components/form-validation";
import {useAutosaveContext} from "./autosave-context";
import {autosaveReport} from "./autosave-actions";
import {InfoTip} from "@/components/info-tip";
import {HELP} from "@/lib/help-text";
import {OptionalGroup,OptionalRow} from "@/components/optional-rows";

export type Messages = { pastor: string; pastor_wife: string };
export type Request = { category: (typeof REQUEST_CATEGORIES)[number]; content: string };
export type Issue = { category: string; content: string; status: keyof typeof ISSUE_STATUS_LABEL; action: string };

export function Section({ title, hint, info, aside, children }: { title: string; hint?: string; info?: { body: ReactNode; guide?: string }; aside?: ReactNode; children: ReactNode }) {
  const h2 = <h2 className="mb-1 text-sm font-semibold">{title}</h2>;
  const heading = aside ? <div className="flex flex-wrap items-center justify-between gap-x-3">{h2}{aside}</div> : h2;
  return (
    <FieldHighlight label={title}><section className="mb-5">
      {info ? <InfoTip title={heading} guide={info.guide}>{info.body}</InfoTip> : heading}
      {hint ? <p className="mb-2 text-xs text-muted">{hint}</p> : null}
      <Card className="flex flex-col gap-3">{children}</Card>
    </section></FieldHighlight>
  );
}

export function TextArea({
  label,
  value,
  onChange,
  placeholder,
  rows = 3,
  required = false,
}: {
  label?: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  rows?: number;
  required?: boolean;
}) {
  return (
    <FieldHighlight label={label??""}><label className="flex flex-col gap-1.5">
      {label ? (
        <span className="text-sm font-medium">
          {label}
          {required ? <span className="text-danger"> *</span> : null}
        </span>
      ) : null}
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        rows={rows}
        placeholder={placeholder}
        className={textareaClass}
      />
    </label></FieldHighlight>
  );
}

// 보고 폼: 상태를 JSON으로 담아 서버 액션에 보낸다. 제출일 때만 필수 항목을 먼저 확인한다.
export function ReportForm({
  action,
  reportId,
  type,
  payload,
  extraCheck,
  children,
}: {
  action: (formData: FormData) => Promise<void>;
  reportId: string;
  type: string;
  payload: unknown;
  extraCheck?: () => string | null;
  children: ReactNode;
}) {
  const [error, setError] = useState<string | null>(null);
  const [issues,setIssues]=useState<string[]>([]);
  const [errorKey,setErrorKey]=useState(0);
  const showError=(message:string)=>{setError(message);setErrorKey(key=>key+1);};

  // 내 작성 중 보고는 입력을 멈추고 1.2초 뒤(또는 화면을 벗어날 때) 자동으로 저장한다. 버전은 다른 기기에서 바뀐 내용을 덮어쓰지 않도록 확인하는 데 쓴다.
  const sync=useAutosaveContext();
  const serialized=JSON.stringify(payload);
  const formRef=useRef<HTMLFormElement>(null);
  const [version,setVersion]=useState(sync.version);
  const [savedPayload,setSavedPayload]=useState(serialized);
  const [saving,setSaving]=useState(false);
  const [failed,setFailed]=useState<string|null>(null);
  const [conflict,setConflict]=useState(false);
  const [savedTime,setSavedTime]=useState("");
  const [queued,setQueued]=useState<string|null>(null);
  const [manual,setManual]=useState(false);
  const pending=sync.enabled&&!manual&&!saving&&!conflict&&failed!==serialized&&savedPayload!==serialized;
  const autosave=useEffectEvent(async()=>{
    setSaving(true);
    try{const result=await autosaveReport(reportId,version,JSON.parse(serialized));
      if(result.ok){setVersion(result.version);setSavedPayload(serialized);setFailed(null);setSavedTime(new Date().toLocaleTimeString("ko-KR",{hour:"numeric",minute:"2-digit"}));}
      else{setFailed(serialized);if(result.reason==="conflict")setConflict(true);}
    }catch{setFailed(serialized);}finally{setSaving(false);}
  });
  useEffect(()=>{
    if(!pending)return;
    const timer=setTimeout(()=>void autosave(),1200);
    // 휴대폰에서 앱을 내리거나 다른 화면으로 갈 때는 기다리지 않고 바로 저장한다
    const hide=()=>{if(document.visibilityState==="hidden"){clearTimeout(timer);void autosave();}};
    document.addEventListener("visibilitychange",hide);
    return ()=>{clearTimeout(timer);document.removeEventListener("visibilitychange",hide);};
  },[pending,serialized]);
  // 자동저장 중에 제출을 누르면 저장이 끝난 뒤 이어서 제출한다
  useEffect(()=>{if(!queued||saving)return;const timer=setTimeout(()=>{const intent=queued;setQueued(null);const button=formRef.current?.querySelector<HTMLButtonElement>('button[value="'+intent+'"]');if(button)formRef.current?.requestSubmit(button);},0);return()=>clearTimeout(timer);},[queued,saving]);
  useEffect(()=>{const guard=(event:BeforeUnloadEvent)=>{if(sync.enabled&&serialized!==savedPayload&&!manual){event.preventDefault();}};window.addEventListener("beforeunload",guard);return()=>window.removeEventListener("beforeunload",guard);},[serialized,savedPayload,sync.enabled,manual]);

  async function submitAction(formData:FormData){
    try{await action(formData);}catch(cause){
      const digest=typeof cause==="object"&&cause!==null&&"digest" in cause?String(cause.digest):"";
      if(digest.startsWith("NEXT_REDIRECT"))throw cause;
      showError("서버와 연결하지 못했거나 저장 중 오류가 발생했습니다. 입력 내용은 현재 화면에 남아 있습니다. 인터넷 연결을 확인하고 다시 제출해 주세요.");
    }finally{setManual(false);}
  }
  function onSubmit(event: FormEvent<HTMLFormElement>) {
    const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    const extra = extraCheck?.();
    if (extra) {
      event.preventDefault();
      showError(extra);
      return;
    }
    if (submitter?.value === "submit") {
      const missing = missingOnSubmit(type, payload);
      if (missing.length) {
        event.preventDefault();
        setIssues(missing);
        showError(`제출하려면 다음 항목을 채워 주세요:\n${missing.join("\n")}`);
        return;
      }
    }
    if(conflict){event.preventDefault();showError("다른 기기에서 보고서가 변경되었거나 제출되었습니다. 지금 쓴 내용을 메모장 등에 복사해 두고 보고서를 다시 열어 주세요.");return;}
    if(saving){event.preventDefault();setQueued(submitter?.value??"submit");return;}
    setManual(true);
    setError(null);
  }

  return (
    <FieldErrors value={issues.filter(issue=>missingOnSubmit(type,payload).includes(issue))}><form ref={formRef} action={submitAction} onSubmit={onSubmit} noValidate>
      <input type="hidden" name="reportId" value={reportId} />
      <input type="hidden" name="draftVersion" value={sync.enabled?version:""} />
      <input type="hidden" name="payload" value={JSON.stringify(payload)} />
      {children}
      {error ? (
        <p role="alert" className="mb-3 rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger">
          {error}
        </p>
      ) : null}
      {error?<FailureDialog key={errorKey} message={error}/>:null}
      <SubmitBar showDraft={!sync.enabled} status={<InfoTip className="report-save-info" guide={HELP.save.guide} title={<>
      {sync.enabled?<p role="status" aria-live="polite" className={`report-save-status ${conflict||failed===serialized?"text-danger":"text-muted"}`}>{conflict?"다른 기기에서 보고서가 변경되었거나 제출되었습니다. 지금 쓴 내용을 메모장 등에 복사해 두고 보고서를 다시 열어 주세요.":saving?"저장 중…":failed===serialized?"저장하지 못했습니다. 쓴 내용은 화면에 그대로 있습니다. 인터넷 연결을 확인해 주세요.":savedPayload!==serialized?"쓰는 중…":savedTime?"자동 저장됨 · "+savedTime:"쓰는 내용은 자동으로 저장됩니다."}{failed===serialized&&!conflict?<button type="button" onClick={()=>setFailed(null)} className="ml-2 inline-flex min-h-11 items-center font-semibold text-accent underline">다시 저장</button>:null}</p>:null}
      {!sync.enabled?<p className="report-save-status text-muted">고친 내용은 「임시저장」이나 「제출하기」를 눌러야 저장됩니다.</p>:null}
      {queued?<p role="status" className="report-save-status text-accent">저장을 마치고 바로 제출합니다.</p>:null}
      </>}>{HELP.save.body}</InfoTip>} />
    </form></FieldErrors>
  );
}

// 내 작성 중 보고는 자동저장되므로 「제출」만 둔다. 제출한 보고를 고치거나 다른 사람 보고를 고칠 때는 자동저장이 없어 「임시저장」을 그대로 둔다.
// 화면 맨 아래에 고정(하단 탭 바로 위). 자동저장 상태를 버튼 위 한 줄로 보인다.
function SubmitBar({ showDraft, status }: { showDraft: boolean; status?: ReactNode }) {
  const { pending } = useFormStatus();
  return (
    <div className="report-submit-bar">
      {status}
      <div className="report-submit-buttons">
      {showDraft ? <button type="submit" name="intent" value="draft" disabled={pending} className={`${secondaryButtonClass} flex-1`}>
        임시저장
      </button> : null}
      <button type="submit" name="intent" value="submit" disabled={pending} className={`${buttonClass} flex-1`}>
        {pending ? "저장 중…" : "제출하기"}
      </button>
      </div>
    </div>
  );
}

export function RequestsEditor({ value, onChange }: { value: Request[]; onChange: (v: Request[]) => void }) {
  const update = (i: number, patch: Partial<Request>) => onChange(value.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  return (
    <>
      {value.map((r, i) => (
        <div key={i} className="flex gap-2">
          <select
            value={r.category}
            onChange={(e) => update(i, { category: e.target.value as Request["category"] })}
            className={`${selectClass} w-24! shrink-0`}
          >
            {REQUEST_CATEGORIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          <input
            value={r.content}
            onChange={(e) => update(i, { content: e.target.value })}
            placeholder="요청 내용"
            className={inputClass}
          />
          <button type="button" onClick={() => onChange(value.filter((_, j) => j !== i))} className={`${smallButtonClass} h-11`}>
            삭제
          </button>
        </div>
      ))}
      <button
        type="button"
        onClick={() => onChange([...value, { category: "시설", content: "" }])}
        className={`${smallButtonClass} self-start`}
      >
        + 요청사항 추가
      </button>
    </>
  );
}

export function IssuesEditor({
  value,
  onChange,
  categories,
  hint,
}: {
  value: Issue[];
  onChange: (v: Issue[]) => void;
  categories: readonly string[];
  hint?: (category: string) => string | null;
}) {
  const update = (i: number, patch: Partial<Issue>) => onChange(value.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  return (
    <>
      {value.map((issue, i) => (
        <div key={i} className="flex flex-col gap-2 rounded-lg border border-border p-3">
          <div className="flex gap-2">
            <select value={issue.category} onChange={(e) => update(i, { category: e.target.value })} className={selectClass}>
              {categories.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
            <select
              value={issue.status}
              onChange={(e) => update(i, { status: e.target.value as Issue["status"] })}
              className={selectClass}
            >
              {Object.entries(ISSUE_STATUS_LABEL).map(([v, label]) => (
                <option key={v} value={v}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          {hint?.(issue.category) ? <p className="text-xs text-muted">{hint(issue.category)}</p> : null}
          <TextArea value={issue.content} onChange={(v) => update(i, { content: v })} placeholder="무슨 일이 있었는지" rows={2} />
          <TextArea value={issue.action} onChange={(v) => update(i, { action: v })} placeholder="조치·개선 방안 (선택)" rows={2} />
          <button
            type="button"
            onClick={() => onChange(value.filter((_, j) => j !== i))}
            className={`${smallButtonClass} self-end`}
          >
            이슈 삭제
          </button>
        </div>
      ))}
      <button
        type="button"
        onClick={() => onChange([...value, { category: categories[0], content: "", status: "open", action: "" }])}
        className={`${smallButtonClass} self-start`}
      >
        + 이슈 추가
      </button>
    </>
  );
}

// 담임 목사님·사모님께 드리는 글(선택): 「더 적을 것」의 접힌 줄로 둔다. asRow면 다른 선택 항목과 같은 묶음 안에 줄만 넣는다.
export function MessagesEditor({ value, onChange, asRow = false }: { value: Messages; onChange: (v: Messages) => void; asRow?: boolean }) {
  const row = (
    <OptionalRow icon="lock" title="목사님·사모님께 드리는 글" sub="작성자와 두 분, 담당 교역자만 봅니다" open={Boolean(value.pastor.trim() || value.pastor_wife.trim())}>
      <InfoTip title={<span className="text-[15px] text-muted">두 분이 다른 교역자에게 추가로 보여 주실 수 있습니다.</span>} guide={HELP.privateNote.guide}>{HELP.privateNote.body}</InfoTip>
      <TextArea
        label="담임 목사님께"
        value={value.pastor}
        onChange={(v) => onChange({ ...value, pastor: v })}
        placeholder="담임 목사님께 직접 전하고 싶은 내용"
      />
      <TextArea
        label="담임 사모님께"
        value={value.pastor_wife}
        onChange={(v) => onChange({ ...value, pastor_wife: v })}
        placeholder="담임 사모님께 직접 전하고 싶은 내용"
      />
    </OptionalRow>
  );
  return asRow ? row : <OptionalGroup>{row}</OptionalGroup>;
}
