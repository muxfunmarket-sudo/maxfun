import fs from 'node:fs/promises';
import pg from 'pg';
import {backupBefore031} from './backup-before-031.js';

export async function openDatabase() {
  let db;
  if (process.env.DATABASE_URL) {
    const pool = new pg.Pool({
      connectionString:process.env.DATABASE_URL,
      max:10,
      idleTimeoutMillis:30_000,
      connectionTimeoutMillis:5_000,
      statement_timeout:30_000,
    });
    // pg removes an errored idle client. A listener keeps that event from crashing
    // the process, without printing connection details or query parameters.
    pool.on('error',()=>console.error(JSON.stringify({event:'pg_pool_idle_error'})));
    db = {query:pool.query.bind(pool), close:()=>pool.end(), async transaction(work) {
      const client=await pool.connect();
      let broken;
      try { await client.query('BEGIN'); const result=await work(client); await client.query('COMMIT'); return result; }
      catch(error){
        try { await client.query('ROLLBACK'); } catch(rollbackError) { broken=rollbackError; }
        throw error;
      } finally {client.release(broken);}
    }};
  } else {
    if (process.env.NODE_ENV==='production') throw Error('DATABASE_URL required');
    await fs.mkdir('.runtime',{recursive:true});
    const {PGlite}=await import('@electric-sql/pglite');
    db=new PGlite(process.env.MAXFUN_TEST_DB || '.runtime/postgres');
  }
  try {
    if(process.env.DATABASE_URL && process.env.NODE_ENV==='production'){
      const backup=await backupBefore031(db);
      if(backup)console.log(JSON.stringify(backup));
    }
    await db.transaction(async tx=>{
      await tx.query('SELECT pg_advisory_xact_lock(610042)');
      await tx.query('CREATE TABLE IF NOT EXISTS migrations (id text PRIMARY KEY)');
      const folder=new URL('../database/migrations/',import.meta.url);
      for(const file of (await fs.readdir(folder)).sort()){
        if((await tx.query('SELECT id FROM migrations WHERE id=$1',[file])).rows.length) continue;
        const source=await fs.readFile(new URL(file,folder),'utf8');
        // Keep dollar-quoted PostgreSQL functions and their internal semicolons intact.
        if(typeof tx.exec==='function')await tx.exec(source);
        else await tx.query(source);
        await tx.query('INSERT INTO migrations VALUES ($1)',[file]);
      }
    });
  } catch(error) {
    try { await db.close(); } catch {}
    throw error;
  }
  return db;
}
