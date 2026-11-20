-- DB 64: '함께 봐 주세요'(멘션)는 교역자만.
-- 성도(팀원)는 다른 부서 보고(사고 포함)를
-- 멘션으로 알림받거나 열지 않는다.
-- 알림: 그 부서(또는 위 부서)의 교역자
-- (검토자이거나 직책이 교역자·담당교역자).
-- 팀에 공유(team_tags)는 그대로 팀원 전체.

create or replace function
  report.is_mentioned_member(rid uuid)
returns boolean
language sql stable security definer
set search_path = '' as $$
  select (report.is_clergy() and exists(
      select 1 from report.report_mentions m
      where m.report_id = rid
        and report.group_role(m.group_id)
          is not null))
    or exists(
      select 1 from report.report_team_tags t
      where t.report_id = rid
        and report.group_role(t.group_id)
          is not null);
$$;

create or replace function
  report.sync_report_mentions()
returns trigger
language plpgsql security definer
set search_path = '' as $$
declare
  wanted uuid[];
  group_name text;
begin
  if new.status = 'draft' then
    return new;
  end if;
  select coalesce(array_agg(id), '{}')
    into wanted
  from (
    select distinct g.id
    from jsonb_array_elements_text(
      case when jsonb_typeof(
          new.details->'mentions') = 'array'
        then new.details->'mentions'
        else '[]'::jsonb end) x(v)
    join report.groups g
      on g.id::text = x.v and g.is_active
     and g.id <> new.group_id
    where not exists(
      select 1 from report.groups c
      where c.parent_id = g.id
        and c.is_active)
    limit 5) chosen;
  delete from report.report_mentions
  where report_id = new.id
    and not (group_id = any(wanted));
  select name into group_name
  from report.groups where id = new.group_id;
  with recursive added as (
    insert into report.report_mentions(
      report_id, group_id)
    select new.id, unnest(wanted)
    on conflict do nothing
    returning group_id
  ), chain(gid, id, parent_id) as (
    select a.group_id, g.id, g.parent_id
    from added a
    join report.groups g on g.id = a.group_id
    union
    select c.gid, g.id, g.parent_id
    from chain c
    join report.groups g on g.id = c.parent_id
  )
  insert into report.inbox_notifications(
    user_id, title, body, url,
    report_id, report_event_key)
  select distinct on (m.user_id) m.user_id,
    '다른 부서에서 함께 봐 달라고 요청했습니다',
    coalesce(group_name, '다른 부서')
      || ' · ' || new.meeting_date::text
      || ' · ' || coalesce(new.meeting_label,
        '예배·모임')
      || ' · ' || coalesce(new.author_name,
        '작성자') || ' 작성',
    '/reports/' || new.id, new.id,
    new.id::text || ':mention:'
      || m.user_id::text
  from chain c
  join report.memberships m
    on m.group_id = c.id
  join report.profiles p
    on p.id = m.user_id
   and p.status = 'active' and p.is_minister
  where m.user_id <> new.author_id
    and (m.role = 'reviewer'
      or m.position in ('교역자', '담당교역자'))
  on conflict(report_event_key)
    where report_event_key is not null
  do nothing;
  return new;
end $$;
revoke all on function
  report.sync_report_mentions()
  from public, anon, authenticated;
