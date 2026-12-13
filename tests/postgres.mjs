// Optional real PostgreSQL test runner. Never accepts hosted connection credentials.
import assert from 'node:assert/strict';
import {resolve,join,sep} from 'node:path';
import {mkdir} from 'node:fs/promises';
import {randomBytes} from 'node:crypto';
const {default:EmbeddedPostgres}=await import(process.env.EMBEDDED_PG_MODULE || 'embedded-postgres');
const {default:pg}=await import(process.env.PG_MODULE || 'pg');
const root=resolve('test-results');
await mkdir(root,{recursive:true});
const databaseDir=join(root,'postgres-'+Date.now());
assert.ok(databaseDir.startsWith(root+sep));
const port=Number(process.env.LOCAL_PG_TEST_PORT || 55439);
const password=randomBytes(24).toString('hex');
const cluster=new EmbeddedPostgres({databaseDir,user:'postgres',password,port,persistent:true,
  postgresFlags:['-h','127.0.0.1'],onLog:()=>{},onError:()=>{}});
const name='copilot_audit_'+Date.now();
let first,second;
try {
  await cluster.initialise();await cluster.start();await cluster.createDatabase(name);
  process.env.LOCAL_PG_TEST_URL=`postgresql://postgres:${password}@127.0.0.1:${port}/${name}`;
  await import('./database.mjs');
  first=new pg.Client({connectionString:process.env.LOCAL_PG_TEST_URL});
  second=new pg.Client({connectionString:process.env.LOCAL_PG_TEST_URL});
  await Promise.all([first.connect(),second.connect()]);
  await Promise.all([first.query("SET statement_timeout='5s'"),second.query("SET statement_timeout='5s'")]);
  const user='11111111-1111-4111-8111-111111111111';
  const mid='66666666-6666-4666-8666-666666666666';
  await first.query("INSERT INTO meetings(id,user_id,title,status,consent_at) VALUES($1,$2,'Concurrency fixture','uploaded',now())",[mid,user]);
  await first.query('INSERT INTO jobs(meeting_id) VALUES($1)',[mid]);
  await first.query('BEGIN');
  const claimed=(await first.query('SELECT * FROM claim_job()')).rows[0];
  assert.equal((await second.query('SELECT * FROM claim_job()')).rows.length,0);
  console.log('PASS separate PostgreSQL workers skip a locked claim');
  await first.query('ROLLBACK'); // Simulated crash during claim transaction.
  const recovered=(await second.query('SELECT * FROM claim_job()')).rows[0];
  assert.ok(recovered && recovered.attempts===1);
  console.log('PASS rolled-back/crashed claimant leaves work claimable');
  await second.query("UPDATE jobs SET lease_expires_at=now()-interval '1 second' WHERE id=$1",[recovered.id]);
  const reclaimed=(await first.query('SELECT * FROM claim_job()')).rows[0];
  assert.notEqual(reclaimed.lease_token,recovered.lease_token);
  const late=(await second.query('SELECT complete_job_v2($1,$2,$3)',[recovered.id,recovered.lease_token,JSON.stringify([{text:'Late',start_ms:0,end_ms:1}])])).rows[0];
  assert.equal(late.complete_job_v2,false);
  console.log('PASS separate expired worker cannot publish after reclaim');
  const path=user+'/'+mid+'/recording.webm';
  await first.query("UPDATE meetings SET status='recording',audio_path=$2 WHERE id=$1",[mid,path]);
  await first.query('BEGIN');
  await first.query("SELECT set_config('request.jwt.claim.sub',$1,true)",[user]);
  await first.query('SET LOCAL ROLE authenticated');
  assert.equal((await first.query('SELECT private.can_upload_recording($1)',[path])).rows[0].can_upload_recording,true);
  let finished=false;
  const deletion=second.query('SELECT begin_meeting_delete($1,$2)',[mid,user]).then(r=>{finished=true;return r;});
  await new Promise(r=>setTimeout(r,150));assert.equal(finished,false);
  await first.query('COMMIT');
  assert.equal((await deletion).rows[0].begin_meeting_delete,true);
  await first.query("SELECT set_config('request.jwt.claim.sub',$1,false)",[user]);
  assert.equal((await first.query('SELECT private.can_upload_recording($1)',[path])).rows[0].can_upload_recording,false);
  console.log('PASS deletion waits for upload policy lock and rejects subsequent upload');
  await first.query('DELETE FROM live_sessions WHERE user_id=$1',[user]);
  await first.query('UPDATE live_usage SET seconds=0 WHERE user_id=$1',[user]);
  const sessions=await Promise.all([first.query('SELECT * FROM reserve_live_session($1,1,100,60)',[user]),second.query('SELECT * FROM reserve_live_session($1,1,100,60)',[user])]);
  assert.equal(sessions.flatMap(r=>r.rows).length,1);
  console.log('PASS concurrent live admissions enforce shared user limit');
  const cleanupClaims=await Promise.all([first.query('SELECT * FROM claim_recording_deletion($1,$2)',[mid,user]),second.query('SELECT * FROM claim_recording_deletion($1,$2)',[mid,user])]);
  assert.equal(cleanupClaims.flatMap(r=>r.rows).length,1);
  const cleanup=cleanupClaims.flatMap(r=>r.rows)[0];
  const done=await Promise.all([first.query('SELECT finish_recording_deletion($1,$2,$3)',[mid,user,cleanup.lease_token]),second.query('SELECT finish_recording_deletion($1,$2,$3)',[mid,user,cleanup.lease_token])]);
  assert.ok(done.every(r=>r.rows[0].finish_recording_deletion));
  console.log('PASS separate cleanup workers lease once and complete duplicate cleanup safely');
  console.log('6 real multi-connection PostgreSQL concurrency checks passed');
  if(process.argv.includes('--load')) {
    const {exercise}=await import('./beta-load.mjs');
    await exercise(pg,process.env.LOCAL_PG_TEST_URL);
  }
} finally {
  await Promise.allSettled([first?.end(),second?.end()]);
  await cluster.stop();
  delete process.env.LOCAL_PG_TEST_URL;
}
