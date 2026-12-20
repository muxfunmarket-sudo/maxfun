import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import test from 'node:test';
import pg from 'pg';
import {openDatabase} from '../db.js';

test('an idle PostgreSQL pool failure is handled and logged without connection details', async t=>{
 assert.ok(!process.env.DATABASE_URL,'Use a synthetic database');
 let pool;
 class FakePool extends EventEmitter {
  constructor(options){super();pool=this;this.options=options}
  query(){return {rows:[]}}
  async connect(){return {query:this.query,release(){}}}
  async end(){}
 }
 const originalPool=pg.Pool;
 pg.Pool=FakePool;
 const log=t.mock.method(console,'error',()=>{});
 process.env.DATABASE_URL='postgresql://fixture@127.0.0.1:1/unused';
 try {
  const db=await openDatabase();
  t.after(()=>db.close());
  assert.doesNotThrow(()=>pool.emit('error',Object.assign(Error('private driver error details'),{code:'08006'})));
  assert.equal(log.mock.callCount(),1);
  assert.deepEqual(JSON.parse(log.mock.calls[0].arguments[0]),{event:'pg_pool_idle_error'});
  for(const option of ['max','idleTimeoutMillis','connectionTimeoutMillis','statement_timeout']){
   assert.ok(pool.options[option]>0,option+' is not bounded');
  }
 } finally {pg.Pool=originalPool;delete process.env.DATABASE_URL}
});
