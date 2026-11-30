-- DB 65: 교역자 로테이션 앱(HB) 연동 창구.
-- 표를 직접 열지 않고 함수로만 준다.
-- 부산 보고: 부산 캠퍼스 담당 교역자만,
--   제출·확인 완료만, 드리는 글·이메일 없음.
-- '다음 교역자 숙지': 보고 칸의 줄(문단) 단위.

-- 부산 캠퍼스 담당 교역자인가
create or replace function
  report.is_campus_clergy()
returns boolean
language sql stable security definer
set search_path = '' as $$
  select exists(
    select 1
    from report.profiles p
    join report.memberships m
      on m.user_id = p.id
    join report.groups g
      on g.id = m.group_id
     and g.type = 'campus' and g.is_active
    where p.id = auth.uid()
      and p.status = 'active'
      and p.is_minister
      and (m.role = 'reviewer'
        or m.position in ('교역자', '담당교역자')));
$$;

-- 숙지 표시할 수 있는 칸 (보고 양식의 키)
create or replace function
  report.busan_section_ok(k text)
returns boolean
language sql immutable
set search_path = '' as $$
  select k = any(array['direction', 'worship',
    'adults', 'young_adults', 'school',
    'obed_edom', 'newcomers', 'welcome',
    'training', 'facilities', 'served',
    'others']);
$$;

create table report.busan_handover_items (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null
    references report.reports (id)
    on delete cascade,
  section_key text not null
    check (report.busan_section_ok(section_key)),
  section_label text not null
    check (char_length(section_label)
      between 1 and 100),
  excerpt text not null
    check (char_length(btrim(excerpt))
      between 1 and 4000),
  checked_by uuid not null
    references report.profiles (id),
  checked_at timestamptz not null
    default now(),
  done_by uuid references report.profiles (id),
  done_at timestamptz,
  check ((done_by is null) = (done_at is null))
);
create unique index busan_handover_unique
  on report.busan_handover_items (
    report_id, section_key, md5(excerpt));
create index busan_handover_open
  on report.busan_handover_items (checked_at)
  where done_at is null;

alter table report.busan_handover_items
  enable row level security;
revoke all on report.busan_handover_items
  from public, anon, authenticated;
grant select on report.busan_handover_items
  to authenticated;
create policy busan_handover_read
  on report.busan_handover_items
  for select to authenticated
  using (report.is_campus_clergy());

-- 숙지 표시 켜기/끄기. 끄기는 표시한 사람만.
create or replace function
  report.busan_handover_mark(
    p_report uuid, p_section text,
    p_label text, p_excerpt text, p_on boolean)
returns uuid
language plpgsql security definer
set search_path = '' as $$
declare
  item uuid;
  body text := btrim(coalesce(p_excerpt, ''));
begin
  if not report.is_campus_clergy() then
    raise exception 'forbidden';
  end if;
  if not exists(
    select 1 from report.reports r
    join report.groups g on g.id = r.group_id
    where r.id = p_report
      and g.type = 'campus'
      and r.status in ('submitted', 'reviewed'))
  then
    raise exception 'not found';
  end if;
  if p_on then
    insert into report.busan_handover_items(
      report_id, section_key, section_label,
      excerpt, checked_by)
    values (p_report, p_section,
      btrim(p_label), body, auth.uid())
    on conflict (report_id, section_key,
      md5(excerpt)) do nothing
    returning id into item;
    if item is null then
      select id into item
      from report.busan_handover_items
      where report_id = p_report
        and section_key = p_section
        and md5(excerpt) = md5(body);
    end if;
    return item;
  end if;
  delete from report.busan_handover_items
  where report_id = p_report
    and section_key = p_section
    and md5(excerpt) = md5(body)
    and checked_by = auth.uid()
  returning id into item;
  if item is null then
    raise exception 'forbidden';
  end if;
  return item;
end $$;

-- '이어받았음' 표시/취소 (부산 담당 교역자 누구나)
create or replace function
  report.busan_handover_set_done(
    p_item uuid, p_done boolean)
returns void
language plpgsql security definer
set search_path = '' as $$
begin
  if not report.is_campus_clergy() then
    raise exception 'forbidden';
  end if;
  update report.busan_handover_items
  set done_by = case when p_done
        then auth.uid() end,
      done_at = case when p_done
        then now() end
  where id = p_item;
  if not found then
    raise exception 'not found';
  end if;
end $$;

-- 숙지 목록 (p_open_only: 이어받기 전 것만)
create or replace function
  report.busan_handover_list(
    p_open_only boolean default true)
returns table (
  id uuid, report_id uuid, week date,
  meeting_date date, report_author text,
  section_key text, section_label text,
  excerpt text, checked_by uuid,
  checked_by_name text,
  checked_at timestamptz, done_by uuid,
  done_by_name text, done_at timestamptz,
  report_updated_at timestamptz)
language plpgsql stable security definer
set search_path = '' as $$
begin
  if not report.is_campus_clergy() then
    raise exception 'forbidden';
  end if;
  return query
  select h.id, h.report_id, r.week,
    r.meeting_date, r.author_name,
    h.section_key, h.section_label,
    h.excerpt, h.checked_by, c.real_name,
    h.checked_at, h.done_by, d.real_name,
    h.done_at, r.updated_at
  from report.busan_handover_items h
  join report.reports r on r.id = h.report_id
  join report.profiles c on c.id = h.checked_by
  left join report.profiles d
    on d.id = h.done_by
  where not p_open_only or h.done_at is null
  order by r.meeting_date desc, h.checked_at;
end $$;

-- 부산 보고 (제출·확인 완료만). 기간은 주차 기준.
-- details는 양식 칸만 골라 준다(내부 표시 제외).
create or replace function
  report.busan_reports(
    p_since date default null,
    p_until date default null)
returns table (
  id uuid, week date, meeting_date date,
  author_id uuid, author_name text,
  status text, submitted_at timestamptz,
  reviewed_at timestamptz,
  updated_at timestamptz, details jsonb,
  comments jsonb)
language plpgsql stable security definer
set search_path = '' as $$
begin
  if not report.is_campus_clergy() then
    raise exception 'forbidden';
  end if;
  return query
  select r.id, r.week, r.meeting_date,
    r.author_id, r.author_name,
    r.status::text, r.submitted_at,
    r.reviewed_at, r.updated_at,
    (select coalesce(
        jsonb_object_agg(e.key, e.value), '{}')
     from jsonb_each(r.details) e
     where e.key = any(array['report_mode',
       'sections', 'texts', 'companion',
       'depart_pangyo', 'depart_busan',
       'offerings', 'offerings_other',
       'counts', 'lodging', 'saturday',
       'saturday_other'])),
    (select coalesce(jsonb_agg(jsonb_build_object(
        'id', c.id,
        'author_name', cp.real_name,
        'body', c.body,
        'created_at', c.created_at,
        'replies', (
          select coalesce(jsonb_agg(
            jsonb_build_object(
              'author_name', rp.real_name,
              'body', x.body,
              'created_at', x.created_at)
            order by x.created_at), '[]')
          from report.report_comment_replies x
          join report.profiles rp
            on rp.id = x.author_id
          where x.comment_id = c.id))
        order by c.created_at), '[]')
     from report.report_comments c
     join report.profiles cp
       on cp.id = c.author_id
     where c.report_id = r.id)
  from report.reports r
  join report.groups g on g.id = r.group_id
  where g.type = 'campus'
    and r.status in ('submitted', 'reviewed')
    and (p_since is null or r.week >= p_since)
    and (p_until is null or r.week <= p_until)
  order by r.meeting_date desc;
end $$;

-- 교역자 명단 (이메일 없음). 담당 부서는
-- 검토자이거나 교역자 직책인 부서만.
create or replace function
  report.minister_roster()
returns table (
  id uuid, real_name text, status text,
  departments jsonb)
language plpgsql stable security definer
set search_path = '' as $$
begin
  if not report.is_campus_clergy() then
    raise exception 'forbidden';
  end if;
  return query
  select p.id, p.real_name, p.status::text,
    (select coalesce(jsonb_agg(
        jsonb_build_object(
          'group_id', g.id, 'name', g.name,
          'type', g.type::text,
          'position', m.position)
        order by g.name), '[]')
     from report.memberships m
     join report.groups g
       on g.id = m.group_id and g.is_active
     where m.user_id = p.id
       and (m.role = 'reviewer'
         or m.position in ('교역자',
           '담당교역자')))
  from report.profiles p
  where p.is_minister
    and p.status in ('active', 'disabled')
  order by p.real_name;
end $$;

-- '사역 한눈에': 주차별 부서 제출 상태(개수만).
-- 본문·코멘트는 주지 않는다.
create or replace function
  report.weekly_submission_status(p_week date)
returns table (
  group_id uuid, group_name text,
  parent_name text, group_type text,
  submitted int, reviewed int, drafts int,
  no_meeting boolean)
language plpgsql stable security definer
set search_path = '' as $$
begin
  if not report.is_campus_clergy() then
    raise exception 'forbidden';
  end if;
  return query
  select g.id, g.name, pg.name, g.type::text,
    count(r.id) filter (
      where r.status = 'submitted')::int,
    count(r.id) filter (
      where r.status = 'reviewed')::int,
    count(r.id) filter (
      where r.status = 'draft')::int,
    coalesce(ws.no_meeting, false)
  from report.groups g
  left join report.groups pg
    on pg.id = g.parent_id
  left join report.reports r
    on r.group_id = g.id and r.week = p_week
  left join report.week_status ws
    on ws.group_id = g.id and ws.week = p_week
  where g.is_active
    and g.schedule = 'weekly'
    and not exists(
      select 1 from report.groups c
      where c.parent_id = g.id and c.is_active)
  group by g.id, g.name, pg.name, g.type,
    ws.no_meeting
  order by pg.name nulls first, g.name;
end $$;

revoke all on function
  report.is_campus_clergy(),
  report.busan_handover_mark(
    uuid, text, text, text, boolean),
  report.busan_handover_set_done(uuid, boolean),
  report.busan_handover_list(boolean),
  report.busan_reports(date, date),
  report.minister_roster(),
  report.weekly_submission_status(date)
  from public, anon;
grant execute on function
  report.is_campus_clergy(),
  report.busan_handover_mark(
    uuid, text, text, text, boolean),
  report.busan_handover_set_done(uuid, boolean),
  report.busan_handover_list(boolean),
  report.busan_reports(date, date),
  report.minister_roster(),
  report.weekly_submission_status(date)
  to authenticated;
notify pgrst, 'reload schema';
