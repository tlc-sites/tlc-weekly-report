// 「한눈에 보기」 2차: 최근 6주 추이. 글자는 HTML로 그려 휴대폰에서도 크기가 그대로이고, 선만 SVG로 늘려 그린다.
// 점·막대마다 마우스를 올리면 값이 나오고(title), 아래 「표로 보기」에 같은 숫자를 표로 둔다.

export type TrendPoint = { label: string; value: number | null; note?: string };

// 수준의 변화(출석 인원) → 선. 값이 없는 주는 선을 끊는다. 마지막 값은 바로 옆에 숫자로 적는다.
export function TrendLine({ points, unit, label }: { points: TrendPoint[]; unit: string; label: string }) {
  const values = points.map((p) => p.value).filter((v): v is number => v !== null);
  const max = Math.max(1, ...values) * 1.15;
  const x = (i: number) => (points.length > 1 ? (i / (points.length - 1)) * 100 : 50);
  const y = (v: number) => 100 - (v / max) * 100;
  // 끊긴 구간마다 따로 그린다
  const runs: [number, number][][] = [];
  points.forEach((p, i) => {
    if (p.value === null) { runs.push([]); return; }
    if (!runs.length) runs.push([]);
    runs[runs.length - 1].push([x(i), y(p.value)]);
  });
  const lastIdx = points.map((p) => p.value).lastIndexOf(values[values.length - 1] ?? -1);
  return (
    <figure className="tr-figure">
      <div className="tr-plot" role="img" aria-label={`${label}: ${points.map((p) => `${p.label} ${p.value ?? "기록 없음"}${p.value !== null ? unit : ""}`).join(", ")}`}>
        <span className="tr-grid" style={{ top: `${y(max / 1.15 / 2)}%` }} aria-hidden />
        <svg className="tr-svg" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
          {runs.filter((r) => r.length > 1).map((r, i) => <polyline key={i} points={r.map(([a, b]) => `${a},${b}`).join(" ")} fill="none" stroke="var(--accent)" strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />)}
        </svg>
        {points.map((p, i) => p.value === null ? null : (
          <span key={i} className="tr-dot" style={{ left: `${x(i)}%`, top: `${y(p.value)}%` }} title={`${p.label} · ${p.value}${unit}${p.note ? ` · ${p.note}` : ""}`}>
            {i === lastIdx ? <span className="tr-dot-label">{p.value}{unit}</span> : null}
          </span>
        ))}
      </div>
      <div className="tr-axis-line" aria-hidden>{points.map((p, i) => <span key={i} style={{ left: `${x(i)}%` }}>{p.label}</span>)}</div>
    </figure>
  );
}

export type StackCol = { label: string; parts: { key: string; value: number }[] };

// 주별 건수(개수) → 막대. 종류를 쌓고(칸 사이 2px 틈), 막대 위에 합계를 적는다.
export function StackColumns({ cols, series, label }: { cols: StackCol[]; series: { key: string; label: string; color: string }[]; label: string }) {
  const max = Math.max(1, ...cols.map((c) => c.parts.reduce((n, p) => n + p.value, 0)));
  return (
    <figure className="tr-figure">
      <div className="tr-cols" role="img" aria-label={`${label}: ${cols.map((c) => `${c.label} ${c.parts.reduce((n, p) => n + p.value, 0)}건`).join(", ")}`} style={{ gridTemplateColumns: `repeat(${cols.length}, minmax(0, 1fr))` }}>
        {cols.map((c) => {
          const total = c.parts.reduce((n, p) => n + p.value, 0);
          return (
            <div key={c.label} className="tr-col" title={`${c.label} · ${series.map((s) => `${s.label} ${c.parts.find((p) => p.key === s.key)?.value ?? 0}`).join(" · ")}`}>
              <span className="tr-col-total">{total}</span>
              <div className="tr-col-bar" style={{ height: `${(total / max) * 100}%` }}>
                {series.map((s) => { const v = c.parts.find((p) => p.key === s.key)?.value ?? 0; return v ? <span key={s.key} style={{ flexGrow: v, background: s.color }} /> : null; })}
              </div>
            </div>
          );
        })}
      </div>
      <div className="tr-axis" style={{ gridTemplateColumns: `repeat(${cols.length}, minmax(0, 1fr))` }} aria-hidden>{cols.map((c) => <span key={c.label}>{c.label}</span>)}</div>
      <ul className="ov-legend">{series.map((s) => <li key={s.key}><span className="ov-swatch" style={{ background: s.color }} aria-hidden />{s.label}</li>)}</ul>
    </figure>
  );
}
