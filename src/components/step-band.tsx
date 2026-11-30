import type { ReactNode } from "react";
import Link from "@/components/pending-link";

// 보고 쓰기 두 단계(고르기 → 쓰기) 위쪽 버건디 띠. 휴대폰에서만 띠로 보이고 PC·인쇄에서는 평소 제목줄.
export function StepBand({ backHref, backLabel, title, step, stepLabel, aside, action }: { backHref: string; backLabel: string; title: ReactNode; step: 1 | 2; stepLabel: string; aside?: ReactNode; action?: ReactNode }) {
  return (
    <header className="step-band">
      <div className="step-band-row">
        <Link href={backHref} className="step-band-back">
          <svg aria-hidden viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M19 12H5M11 18l-6-6 6-6" /></svg>
          <span className="step-band-back-text">{backLabel}</span>
        </Link>
        <h1 className="step-band-title">{title}</h1>
        <div className="step-band-action">{action}</div>
      </div>
      <div className="step-band-meta">
        <span>{step} / 2 · {stepLabel}</span>
        {aside ? <span className="step-band-aside">{aside}</span> : null}
      </div>
      <div className="step-band-bar" aria-hidden><span className="on" /><span className={step === 2 ? "on" : ""} /></div>
    </header>
  );
}
