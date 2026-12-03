import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {randomBytes,randomUUID} from 'node:crypto';
test('S3 private receipt adapter sends signed PUT and GET to a local test endpoint',async t=>{
 const objects=new Map(),requests=[];
 const endpoint=createServer(async(req,res)=>{
 requests.push({authorization:req.headers.authorization,acl:req.headers['x-amz-acl'],method:req.method});
 if(req.method==='PUT'){const parts=[];for await(const chunk of req)parts.push(chunk);objects.set(req.url.split('?')[0],Buffer.concat(parts));res.end()}
 else{const bytes=objects.get(req.url.split('?')[0]);if(!bytes){res.writeHead(404);res.end()}else res.end(bytes)}
 });
 endpoint.listen(0,'127.0.0.1');await once(endpoint,'listening');t.after(()=>endpoint.close());
 Object.assign(process.env,{RECEIPT_ENDPOINT:'http://127.0.0.1:'+endpoint.address().port,RECEIPT_REGION:'us-east-1',RECEIPT_BUCKET:'private-qa',AWS_ACCESS_KEY_ID:randomUUID(),AWS_SECRET_ACCESS_KEY:randomBytes(32).toString('hex')});
 const {saveReceipt,readReceipt}=await import('../receipts.js');
 const id=randomUUID(),bytes=Buffer.from('synthetic adapter fixture');await saveReceipt(id,bytes);
 assert.deepEqual(await readReceipt(id),bytes);
 assert.deepEqual(requests.map(r=>r.method),['PUT','GET']);
 assert.ok(requests.every(r=>r.authorization.startsWith('AWS4-HMAC-SHA256')&&!r.acl));
});
