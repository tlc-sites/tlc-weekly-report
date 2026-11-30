import {test} from 'node:test';import assert from 'node:assert/strict';import {PGlite} from '@electric-sql/pglite';import {readFileSync,readdirSync} from 'node:fs';import {randomUUID} from 'node:crypto';import {SUPABASE_STUB} from './stub.mjs';
// DB 65: 로테이션 앱 창구. 부산 캠퍼스 담당 교역자만, 제출된 부산 보고만, 드리는 글·내부 표시는 빼고 준다.
test('부산 보고 창구와 다음 교역자 숙지: 부산 담당 교역자만, 제출된 부산 보고만',async()=>{const db=new PGlite();try{
 await db.exec(SUPABASE_STUB);for(const f of readdirSync('supabase/migrations').sort())await db.exec(readFileSync('supabase/migrations/'+f,'utf8'));await db.exec(readFileSync('supabase/seed.sql','utf8'));
 const ids={};for(const n of ['busan','busan2','other','lay','admin'])ids[n]=randomUUID();
 for(const [n,id] of Object.entries(ids)){await db.query('insert into auth.users(id,email) values($1,$2)',[id,n+'@example.com']);await db.query("insert into report.profiles(id,real_name,status,is_minister,is_admin) values($1,$2,'active',$3,$4)",[id,n,['busan','busan2','other'].includes(n),n==='admin']);}
 const gid=async n=>(await db.query('select id from report.groups where name=$1',[n])).rows[0].id;
 const [campus,sound]=[await gid('부산 캠퍼스'),await gid('음향팀')];
 await db.query("insert into report.memberships(user_id,group_id,role,position) values($1,$2,'reviewer','담당교역자'),($3,$2,'reviewer','담당교역자'),($4,$5,'reviewer','담당교역자'),($6,$2,'writer',null)",[ids.busan,campus,ids.busan2,ids.other,sound,ids.lay]);
 const as=(n,sql,args=[])=>db.transaction(async tx=>{await tx.exec('set local role authenticated');await tx.query("select set_config('request.jwt.claim.sub',$1,true)",[ids[n]]);return tx.query(sql,args);});
 const mk=async(status)=>{const r=(await db.query("insert into report.reports(group_id,author_id,author_name,meeting_date,meeting_label,status,details) values($1,$2,'busan',current_date - 7,'부산 방문',$3,$4) returning id",[campus,ids.busan,status,JSON.stringify({companion:'동행',texts:{adults:'첫 줄\n둘째 줄'},sections:{adults:'장년부'},_report_meta:{author_name:'busan'},notify:'clergy'})])).rows[0].id;return r;};
 // 부산 재정 필수 검사 트리거를 피하려고 draft로 만든 뒤 상태만 바꾼다
 const sub=await mk('draft'),draft=await mk('draft');
 await db.query("alter table report.reports disable trigger user");await db.query("update report.reports set status='submitted',submitted_at=now() where id=$1",[sub]);await db.query("alter table report.reports enable trigger user");
 await db.query("insert into report.report_comments(report_id,author_id,body) values($1,$2,'수고하셨습니다')",[sub,ids.busan2]);
 const rows=(await as('busan','select * from report.busan_reports()')).rows;
 assert.deepEqual(rows.map(r=>r.id),[sub],'제출된 것만');
 assert.equal(rows[0].details.companion,'동행');
 assert.equal(rows[0].details._report_meta,undefined,'내부 표시 제외');
 assert.equal(rows[0].details.notify,undefined,'알림 설정 제외');
 assert.equal(rows[0].comments[0].body,'수고하셨습니다');
 assert.equal(rows[0].comments[0].author_name,'busan2');
 assert.equal((await as('busan',"select count(*)::int n from report.busan_reports('2999-01-01')")).rows[0].n,0,'기간');
 for(const n of ['other','lay','admin'])await assert.rejects(as(n,'select * from report.busan_reports()'),/forbidden/,n+'는 부산 창구 없음');
 await assert.rejects(db.transaction(async tx=>{await tx.exec('set local role anon');return tx.query('select * from report.busan_reports()');}),/permission denied/,'로그인 안 한 사람');
 // 숙지 표시
 await assert.rejects(as('busan',"select report.busan_handover_mark($1,'adults','장년부','첫 줄',true)",[draft]),/not found/,'작성 중 보고에는 없음');
 await assert.rejects(as('busan',"select report.busan_handover_mark($1,'nope','x','첫 줄',true)",[sub]),/check/,'없는 칸');
 await assert.rejects(as('other',"select report.busan_handover_mark($1,'adults','장년부','첫 줄',true)",[sub]),/forbidden/,'다른 부서 교역자');
 const a=(await as('busan',"select report.busan_handover_mark($1,'adults','장년부','첫 줄',true) id",[sub])).rows[0].id;
 const again=(await as('busan',"select report.busan_handover_mark($1,'adults','장년부',' 첫 줄 ',true) id",[sub])).rows[0].id;
 assert.equal(again,a,'같은 줄은 한 번만');
 await as('busan2',"select report.busan_handover_mark($1,'direction','방향','둘째',true)",[sub]);
 assert.equal((await as('busan2','select count(*)::int n from report.busan_handover_list()')).rows[0].n,2);
 for(const n of ['other','lay','admin']){await assert.rejects(as(n,'select * from report.busan_handover_list()'),/forbidden/);assert.equal((await as(n,'select count(*)::int n from report.busan_handover_items')).rows[0].n,0,n+' 표 직접 읽기 없음');}
 await assert.rejects(as('busan',"insert into report.busan_handover_items(report_id,section_key,section_label,excerpt,checked_by) values($1,'adults','x','y',$2)",[sub,ids.busan]),/permission denied/,'표에 직접 쓰기 없음');
 // 끄기는 표시한 사람만
 await assert.rejects(as('busan2',"select report.busan_handover_mark($1,'adults','장년부','첫 줄',false)",[sub]),/forbidden/);
 // 이어받았음
 await as('busan2','select report.busan_handover_set_done($1,true)',[a]);
 const open=(await as('busan','select * from report.busan_handover_list()')).rows;
 assert.deepEqual(open.map(r=>r.section_key),['direction'],'이어받은 것은 내려감');
 const all=(await as('busan','select * from report.busan_handover_list(false)')).rows.find(r=>r.id===a);
 assert.equal(all.done_by_name,'busan2');assert.equal(all.checked_by_name,'busan');
 await as('busan2','select report.busan_handover_set_done($1,false)',[a]);
 assert.equal((await as('busan','select count(*)::int n from report.busan_handover_list()')).rows[0].n,2,'이어받기 취소');
 await as('busan',"select report.busan_handover_mark($1,'adults','장년부','첫 줄',false)",[sub]);
 assert.equal((await as('busan','select count(*)::int n from report.busan_handover_list(false)')).rows[0].n,1,'표시 끄기');
 // 명단·사역 한눈에
 const roster=(await as('busan','select * from report.minister_roster()')).rows;
 assert.deepEqual(roster.map(r=>r.real_name).sort(),['busan','busan2','other']);
 assert.equal(roster.find(r=>r.real_name==='other').departments[0].name,'음향팀');
 assert.ok(!('email' in roster[0]));
 const week=(await db.query('select week::text w from report.reports where id=$1',[sub])).rows[0].w;
 const st=(await as('busan','select * from report.weekly_submission_status($1)',[week])).rows;
 assert.ok(st.length>3);assert.ok(st.every(r=>!('details' in r)));
 await assert.rejects(as('lay','select * from report.weekly_submission_status($1)',[week]),/forbidden/);
 await assert.rejects(as('other','select * from report.minister_roster()'),/forbidden/);
}finally{await db.close();}});
