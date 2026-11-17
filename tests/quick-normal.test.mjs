import {test} from 'node:test';
import assert from 'node:assert/strict';
import {register} from 'node:module';
import {PGlite} from '@electric-sql/pglite';
import {readFileSync,readdirSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {SUPABASE_STUB} from './stub.mjs';
register('./tsx-loader.mjs',import.meta.url);
const {quickNormalWorshipPayload,missingOnSubmit,QUICK_NORMAL_NOTE}=await import('../src/lib/report-forms.ts');
const {reportTier}=await import('../src/lib/senior-priority.ts');

test('이상 없음 한 번에 제출: 빠진 항목 없이 정상·기본 문구, 주간 요약에서는 이상 없음',()=>{
 const p=quickNormalWorshipPayload();
 assert.deepEqual(missingOnSubmit('worship',p),[]);
 assert.equal(p.details.result,'normal');assert.equal(p.details.notes,QUICK_NORMAL_NOTE);
 assert.equal(reportTier({id:'a',details:p.details},false),'clear');
});

test('이상 없음 한 번에 제출: 방금 만든 내 작성 중 보고를 그 버전으로 바로 제출',async()=>{const db=new PGlite();try{
 await db.exec(SUPABASE_STUB);for(const f of readdirSync('supabase/migrations').sort())await db.exec(readFileSync('supabase/migrations/'+f,'utf8'));await db.exec(readFileSync('supabase/seed.sql','utf8'));
 const writer=randomUUID();await db.query('insert into auth.users(id,email) values($1,$2)',[writer,'w@example.com']);await db.query("insert into report.profiles(id,real_name,status) values($1,'작성자','active')",[writer]);
 const g=(await db.query("select id from report.groups where name='조명팀'")).rows[0].id;
 await db.query("insert into report.memberships(user_id,group_id,role,position) values($1,$2,'writer','오퍼레이터')",[writer,g]);
 const as=(sql,args=[])=>db.transaction(async tx=>{await tx.exec('set local role authenticated');await tx.query("select set_config('request.jwt.claim.sub',$1,true)",[writer]);return tx.query(sql,args);});
 const r=(await as("insert into report.reports(group_id,author_id,author_name,meeting_date,meeting_label) values($1,$2,'작성자',current_date,'수요예배') returning id,updated_at",[g,writer])).rows[0];
 await as("select report.save_report_from_draft($1,$2::jsonb,'submitted',$3)",[r.id,JSON.stringify(quickNormalWorshipPayload()),r.updated_at]);
 const saved=(await as('select status,details from report.reports where id=$1',[r.id])).rows[0];
 assert.equal(saved.status,'submitted');assert.equal(saved.details.result,'normal');assert.equal(saved.details.notes,QUICK_NORMAL_NOTE);
}finally{await db.close();}});
