export function nextStaffAction(order) {
 if(!['new','accepted','ready'].includes(order.status))return null;
 // The server claim is still authoritative. An unclaimed cash order's "accept" takes it atomically.
 if(order.address_hidden&&order.claimed_name)return null;
 if(order.address_hidden&&(order.status!=='new'||order.payment_status))return 'claim';
 if(order.proposal?.status==='pending'||(order.payment_status&&order.payment_status!=='verified'))return null;
 if(order.status==='new')return 'accepted';
 if(order.status==='accepted')return 'ready';
 return order.delivery?null:'collected';
}

