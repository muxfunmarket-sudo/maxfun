import test from 'node:test';
import assert from 'node:assert/strict';
import {parseCatalog} from '../catalog.js';
const header='sku,name_uz,name_ru,price,stock\n';
test('supports quoted commas, bilingual products and UTF-8 BOM',()=>{
 const [p]=parseCatalog('\uFEFF'+header+'QA,"Non, katta",Хлеб,2500,10');
 assert.equal(p.name_uz,'Non, katta');assert.equal(p.price,2500);
});
test('rejects invalid price, duplicate SKUs and spreadsheet formula cells',()=>{
 for(const line of ['QA,Non,Хлеб,0,10','QA,+1,Хлеб,1,10','QA,A,B,5,0\nQA,A,B,5,0'])assert.throws(()=>parseCatalog(header+line));
});
