import {test} from 'node:test';import assert from 'node:assert/strict';import {PGlite} from '@electric-sql/pglite';import {readFileSync,readdirSync} from 'node:fs';import {randomUUID} from 'node:crypto';import {SUPABASE_STUB} from './stub.mjs';import {register} from 'node:module';
register('./tsx-loader.mjs',import.meta.url);
const {campusCarryExcerpts,campusPayload,CAMPUS_CARRY_KEYS}=await import('../src/lib/report-forms.ts');
// 부산 보고 「다음 주에 이어서 챙겨주세요」: 고른 칸의 글 전체가 숙지 목록에 오르고, 글이 바뀌면 예전 줄은 내려간다.
test('부산 보고 칸 단위 이어 챙김',async()=>{
 // 칸 키는 DB busan_section_ok와 같아야 한다
 const mig=readFileSync('supabase/migrations/20261225000000_busan_handover.sql','utf8');
 for(const k of CAMPUS_CARRY_KEYS)assert.ok(mig.includes(`'${k}'`),k);
 const base={sections:{worship:'찬양 인도자 교체 예정',obed_edom:''},texts:{adults:'셀 리더 교체',youth:'',young_adults:'',visitors:'',direction:'성탄 준비',facilities:'',served:'',others:''}};
 const m=campusCarryExcerpts({...base,carry:['worship','adults','obed_edom']});
 assert.deepEqual([...m.keys()],['worship','adults'],'빈 칸은 올리지 않음');
 assert.equal(m.get('worship').label,'예배팀');
 assert.equal(m.get('adults').excerpt,'장년부 관련 소식이나 대화: 셀 리더 교체','화면에 보이는 칸 글 그대로');
 assert.equal(campusCarryExcerpts({...base,texts:{...base.texts,direction:'가'.repeat(5000)},carry:['direction']}).get('direction').excerpt.length,4000);
 assert.equal(campusPayload.shape.details.shape.carry.safeParse(['nope']).success,false,'없는 칸 거부');

 const db=new PGlite();try{
  await db.exec(SUPABASE_STUB);for(const f of readdirSync('supabase/migrations').sort())await db.exec(readFileSync('supabase/migrations/'+f,'utf8'));await db.exec(readFileSync('supabase/seed.sql','utf8'));
  const me=randomUUID();await db.query("insert into auth.users(id,email) values($1,'b@example.com')",[me]);
  await db.query("insert into report.profiles(id,real_name,status,is_minister) values($1,'b','active',true)",[me]);
  const campus=(await db.query("select id from report.groups where name='부산 캠퍼스'")).rows[0].id;
  await db.query("insert into report.memberships(user_id,group_id,role,position) values($1,$2,'reviewer','담당교역자')",[me,campus]);
  const r=(await db.query("insert into report.reports(group_id,author_id,author_name,meeting_date,meeting_label,status,details) values($1,$2,'b',current_date-7,'부산 방문','draft','{}') returning id",[campus,me])).rows[0].id;
  await db.query("alter table report.reports disable trigger user");await db.query("update report.reports set status='submitted',submitted_at=now() where id=$1",[r]);await db.query("alter table report.reports enable trigger user");
  const as=(sql,a=[])=>db.transaction(async tx=>{await tx.exec('set local role authenticated');await tx.query("select set_config('request.jwt.claim.sub',$1,true)",[me]);return tx.query(sql,a);});
  // actions.ts syncCampusCarry와 같은 순서: 바뀐 것은 끄고, 고른 것은 켠다
  const sync=async(before,now)=>{const prev=campusCarryExcerpts(before),next=campusCarryExcerpts(now);
   for(const [k,v] of prev)if(next.get(k)?.excerpt!==v.excerpt)await as('select report.busan_handover_mark($1,$2,$3,$4,false)',[r,k,v.label,v.excerpt]).catch(()=>{});
   for(const [k,v] of next)await as('select report.busan_handover_mark($1,$2,$3,$4,true)',[r,k,v.label,v.excerpt]);};
  const list=async()=>(await as('select section_key,excerpt from report.busan_handover_list(false) order by section_key')).rows;
  const first={...base,carry:['worship','adults']};
  await sync({},first);
  assert.deepEqual(await list(),[{section_key:'adults',excerpt:'장년부 관련 소식이나 대화: 셀 리더 교체'},{section_key:'worship',excerpt:'찬양 인도자 교체 예정'}]);
  await sync(first,first);assert.equal((await list()).length,2,'다시 제출해도 한 번만');
  const edited={...first,sections:{...first.sections,worship:'찬양 인도자 교체 완료'},carry:['worship']};
  await sync(first,edited);
  assert.deepEqual(await list(),[{section_key:'worship',excerpt:'찬양 인도자 교체 완료'}],'글이 바뀌면 새 글로, 체크 푼 칸은 내려감');
 }finally{await db.close();}
});
