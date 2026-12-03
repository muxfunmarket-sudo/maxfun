import {openDatabase} from '../server/db.js';
if(process.env.NODE_ENV==='production'||process.env.DATABASE_URL||!process.env.MAXFUN_TEST_DB?.startsWith('.runtime/qa-'))throw Error('Select a local .runtime/qa- database');
const db=await openDatabase();
await db.query("INSERT INTO products VALUES ('11111111-1111-4111-8111-111111111111','QA-BREAD','Sinov non','Тестовый хлеб',2500,10) ON CONFLICT DO NOTHING");
await db.close();
