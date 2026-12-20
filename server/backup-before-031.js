// Keep a single private, same-volume data copy when upgrading the 030 pilot.
// The pre-031 migrations in Git provide the original schema, constraints and indexes.
const quote=name=>'"'+name.replaceAll('"','""')+'"';
const schema='maxfun_before_031';
const tablesSql=`SELECT tablename FROM pg_catalog.pg_tables
 WHERE schemaname='public' ORDER BY tablename`;

export async function backupBefore031(db){
 const tables=await db.transaction(async tx=>{
  await tx.query('SELECT pg_advisory_xact_lock(610042)');
  await tx.query('SET LOCAL search_path=pg_catalog');
  await tx.query('SET LOCAL row_security=off');
  if(!(await tx.query("SELECT to_regclass('public.migrations') AS m")).rows[0].m)return;
  const {rows}=await tx.query('SELECT id FROM public.migrations');
  if(!rows.some(r=>r.id==='030_text_only_delivery_pickup.sql')||
      rows.some(r=>r.id==='031_delivery_accuracy.sql'))return;
  const names=(await tx.query(tablesSql)).rows.map(r=>r.tablename);
  if(!['migrations','products','orders','payments'].every(n=>names.includes(n)))
   throw Error('Unexpected pre-031 schema');
  if((await tx.query('SELECT to_regnamespace($1) AS s',[schema])).rows[0].s)return names;
  // The pilot has a 500 MB volume. Limit the extra heap and WAL used by this copy.
  if((await tx.query('SELECT pg_database_size(current_database()) > 64*1024*1024 AS large')).rows[0].large)
   throw Error('Check database headroom before taking the pilot snapshot');
  await tx.query("SET LOCAL lock_timeout='4s'");
  await tx.query('LOCK TABLE '+names.map(n=>'public.'+quote(n)).join(',')+' IN SHARE MODE');
  await tx.query('CREATE SCHEMA '+schema);
  await tx.query('REVOKE ALL ON SCHEMA '+schema+' FROM PUBLIC');
  await tx.query(`CREATE TABLE ${schema}._manifest(
    source_table text PRIMARY KEY, row_count bigint NOT NULL, captured_at timestamptz NOT NULL)`);
  await tx.query(`CREATE TABLE ${schema}._sequences AS SELECT * FROM pg_catalog.pg_sequences
    WHERE schemaname='public'`);
  const captured=(await tx.query('SELECT clock_timestamp() AS ts')).rows[0].ts;
  for(const name of names){
   const source='public.'+quote(name), copy=schema+'.'+quote(name);
   await tx.query(`CREATE TABLE ${copy} AS TABLE ${source}`);
   // Same cardinality and no missing row (including duplicates) implies equality.
   const [match]=(await tx.query(`SELECT count(*)::text AS n,
    count(*)=(SELECT count(*) FROM ${copy}) AND
    NOT EXISTS (TABLE ${source} EXCEPT ALL TABLE ${copy}) AS ok FROM ${source}`)).rows;
   if(!match.ok)throw Error('Pre-031 copy verification failed');
   await tx.query(`INSERT INTO ${schema}._manifest VALUES ($1,$2,$3)`,[name,match.n,captured]);
  }
  await tx.query('REVOKE ALL ON ALL TABLES IN SCHEMA '+schema+' FROM PUBLIC');
  return names;
 });
 if(!tables)return;
 // This read happens after COMMIT and before any migration. Never overwrite on retry.
 const saved=(await db.query(`SELECT source_table,row_count::text AS n,captured_at
   FROM ${schema}._manifest ORDER BY source_table`)).rows;
 if(saved.length!==tables.length)throw Error('Incomplete pre-031 manifest');
 for(const name of tables){
  const meta=saved.find(r=>r.source_table===name);
  if(!meta||meta.n!==(await db.query('SELECT count(*)::text AS n FROM '+schema+'.'+quote(name))).rows[0].n)
   throw Error('Incomplete pre-031 data copy');
 }
 return {event:'pilot_backup_verified',tables:tables.length,captured_at:saved[0].captured_at};
}
