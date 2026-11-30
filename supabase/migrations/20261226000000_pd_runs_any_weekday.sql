-- DB 66: PD 회차 날짜를 주일만 받던 제약을 푼다.
-- 수요·금요 예배 PD 체크리스트는 그 예배 날짜로
-- 저장한다(11-24 '날짜를 예배 요일대로', 앱만 바꿈).
-- 그런데 report.pd_runs.run_date에 주일만 받는
-- 제약(DB 처음 만들 때)이 남아 있어 수·금 날짜는
-- 저장이 막힌다. 제약만 지운다(데이터는 그대로).
alter table report.pd_runs
 drop constraint if exists pd_runs_run_date_check;
