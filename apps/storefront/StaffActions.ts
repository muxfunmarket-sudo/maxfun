import {useRef,useState} from 'react';

type Runner=(fn:()=>Promise<void>)=>void;

// page-wide feedback comes from run(); prevent two taps on the same workflow
// even before React has rendered the disabled state.
export function useStaffAction(run:Runner){
 const active=useRef(false);
 const [pending,setPending]=useState('');
 function perform(action:string,work:()=>Promise<void>){
  if(active.current)return;
  active.current=true;
  setPending(action);
  try{
   run(async()=>{
    try{await work()}finally{active.current=false;setPending('')}
   });
  }catch(error){
   active.current=false;setPending('');throw error;
  }
 }
 return {pending,perform};
}

export function useRetryKey(){
 const current=useRef<{payload:string;key:string}|undefined>(undefined);
 function key(action:string,data:object){
  const payload=JSON.stringify([action,data]);
  if(current.current?.payload!==payload)current.current={payload,key:crypto.randomUUID()};
  return current.current.key;
 }
 return {key,complete:()=>{current.current=undefined}};
}
