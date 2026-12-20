export type StepAction='accepted'|'ready'|'collected'|'claim'|'cancelled';
export type QueueOrder={
 status:string;
 payment_status?:string|null;
 address_hidden?:boolean;
 claimed_name?:string|null;
 delivery?:{status:string}|null;
 proposal?:{status:string}|null;
};

export declare function nextStaffAction(order:QueueOrder):StepAction|null;
