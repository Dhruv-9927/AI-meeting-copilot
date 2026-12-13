import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';

// Only invoked from the disposable native PostgreSQL runner.
export async function exercise(pg, url) {
  assert.match(url, /^postgresql:\/\/postgres:[^@]+@127\.0\.0\.1:\d+\/copilot_audit_\d+$/);
  const pool = new pg.Pool({connectionString:url,max:12,statement_timeout:10000});
  const users = Array.from({length:8},()=>randomUUID());
  const seen = new Set(), times = [];
  try {
    await Promise.all(users.map(async user=>{
      await pool.query('insert into auth.users(id) values ($1)',[user]);
      await pool.query(`with m as (insert into meetings(id,user_id,title,status,consent_at)
        select gen_random_uuid(),$1,'Beta concurrency','uploaded',now() from generate_series(1,12)
        returning id) insert into jobs(meeting_id) select id from m`,[user]);
    }));
    const start=performance.now();
    const readers=users.map(async user=>{
      const c=await pool.connect();
      try {
        await c.query('BEGIN');
        await c.query('SET LOCAL ROLE authenticated');
        await c.query("select set_config('request.jwt.claim.sub',$1,true)",[user]);
        for(let i=0;i<20;i++){
          const t=performance.now();
          const rows=(await c.query('select user_id from meetings')).rows;
          times.push(performance.now()-t);
          assert.equal(rows.length,12);
          assert(rows.every(r=>r.user_id===user));
        }
      } finally {await c.query('ROLLBACK');c.release();}
    });
    const workers=Array.from({length:4},async()=>{
      for(;;){
        const job=(await pool.query('select * from claim_job()')).rows[0];
        if(!job)return;
        assert(!seen.has(job.id));seen.add(job.id);
        const segments=JSON.stringify([{text:'Synthetic test',start_ms:0,end_ms:900}]);
        const done=await pool.query('select complete_job_v2($1,$2,$3)',[job.id,job.lease_token,segments]);
        assert.equal(done.rows[0].complete_job_v2,true);
      }
    });
    await Promise.all([...workers,...readers]);
    assert.equal(seen.size,96);
    const extracted = new Set();
    await Promise.all(Array.from({length:4},async()=>{
      for(;;){
        const job=(await pool.query('select * from claim_intelligence()')).rows[0];
        if(!job)return;
        assert(!extracted.has(job.meeting_id));extracted.add(job.meeting_id);
        const done=await pool.query('select complete_intelligence_v2($1,$2,$3,$4)',
          [job.meeting_id,job.lease_token,JSON.stringify({summary:'Test',action_items:[]}), '[]']);
        assert.equal(done.rows[0].complete_intelligence_v2,true);
      }
    }));
    assert.equal(extracted.size,96);
    assert.equal((await pool.query('select count(*)::int as n from meeting_intelligence i join meetings m on m.id=i.meeting_id where m.user_id=any($1::uuid[])',[users])).rows[0].n,96);
    times.sort((a,b)=>a-b);
    console.log('PASS 8 users, 160 reads, 4 workers, 96 jobs, ms',Math.round(performance.now()-start),'read p95 ms',times[151].toFixed(2));
  } finally {await pool.end();}
}
