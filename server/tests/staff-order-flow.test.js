import test from 'node:test';
import assert from 'node:assert/strict';
import {nextStaffAction} from '../../apps/storefront/staff-order-flow.mjs';

test('staff card exposes one atomic action per actionable order state',()=>{
 assert.equal(nextStaffAction({status:'new',address_hidden:true}),'accepted');
 assert.equal(nextStaffAction({status:'accepted',address_hidden:false}),'ready');
 assert.equal(nextStaffAction({status:'ready',address_hidden:false}),'collected');
 assert.equal(nextStaffAction({status:'ready',address_hidden:false,delivery:{status:'requested'}}),null);
 assert.equal(nextStaffAction({status:'collected'}),null);
 assert.equal(nextStaffAction({status:'cancelled'}),null);
});

test('another claimant, payment and replacement checks prevent an unsafe main action',()=>{
 assert.equal(nextStaffAction({status:'new',address_hidden:true,claimed_name:'Synthetic staff'}),null);
 assert.equal(nextStaffAction({status:'accepted',payment_status:'awaiting_receipt'}),null);
 assert.equal(nextStaffAction({status:'accepted',payment_status:'verified'}),'ready');
 assert.equal(nextStaffAction({status:'new',address_hidden:true,payment_status:'awaiting_stock'}),'claim');
 assert.equal(nextStaffAction({status:'accepted',address_hidden:true,payment_status:'verified'}),'claim');
 assert.equal(nextStaffAction({status:'accepted',proposal:{status:'pending'}}),null);
});
