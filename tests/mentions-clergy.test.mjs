import {test} from 'node:test';import assert from 'node:assert/strict';import {PGlite} from '@electric-sql/pglite';import {readFileSync,readdirSync} from 'node:fs';import {randomUUID} from 'node:crypto';import {SUPABASE_STUB} from './stub.mjs';
// DB 64: 교역자가 없는 부서(PD 등)를 멘션하면 위 부서(예배/기술팀)의 교역자가 받는다. 팀원(성도)은 받지 않는다.
test('부서 멘션: 교역자 없는 부서는 위 부서 교역자에게, 성도 팀원에게는 가지 않음',async()=>{const db=new PGlite();try{
 await db.exec(SUPABASE_STUB);for(const f of readdirSync('supabase/migrations').sort())await db.exec(readFileSync('supabase/migrations/'+f,'utf8'));await db.exec(readFileSync('supabase/seed.sql','utf8'));
 const ids={};for(const n of ['writer','pd','top','lay'])ids[n]=randomUUID();
 for(const [n,id] of Object.entries(ids)){await db.query('insert into auth.users(id,email) values($1,$2)',[id,n+'@example.com']);await db.query("insert into report.profiles(id,real_name,status,is_minister) values($1,$2,'active',$3)",[id,n,n==='top']);}
 const gid=async n=>(await db.query('select id from report.groups where name=$1',[n])).rows[0].id;
 const [sound,pd,parent]=[await gid('음향팀'),await gid('PD'),await gid('예배/기술팀')];
 await db.query("insert into report.memberships(user_id,group_id,role,position) values($1,$2,'writer','오퍼레이터'),($3,$4,'writer','PD'),($5,$6,'reviewer','담당교역자'),($7,$6,'writer',null)",[ids.writer,sound,ids.pd,pd,ids.top,parent,ids.lay]);
 const as=(n,sql,args=[])=>db.transaction(async tx=>{await tx.exec('set local role authenticated');await tx.query("select set_config('request.jwt.claim.sub',$1,true)",[ids[n]]);return tx.query(sql,args);});
 const r=(await as('writer',"insert into report.reports(group_id,author_id,author_name,meeting_date,meeting_label) values($1,$2,'w',current_date,'수요예배') returning id",[sound,ids.writer])).rows[0].id;
 await as('writer',"select report.save_report($1,$2::jsonb,'submitted')",[r,JSON.stringify({details:{result:'incident',notes:'방송 사고',requests:[],mentions:[pd]}})]);
 const got=async n=>(await db.query("select count(*)::int n from report.inbox_notifications where user_id=$1 and report_event_key like '%:mention:%'",[ids[n]])).rows[0].n;
 assert.equal(await got('top'),1,'위 부서 교역자');
 assert.equal(await got('pd'),0,'멘션된 부서 성도');
 assert.equal(await got('lay'),0,'위 부서 성도');
 assert.equal((await as('pd','select count(*)::int n from report.reports where id=$1',[r])).rows[0].n,0,'성도는 열람도 없음');
}finally{await db.close();}});
