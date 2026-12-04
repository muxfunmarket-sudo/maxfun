export const noticeMaxAttempts=5;

export function classifyTelegramDelivery(error,attempts){
 const code=Number(error?.response?.error_code);
 // Telegram explicitly rejected this message before delivery. A timeout/network failure may
 // instead mean Telegram accepted it and we lost the response; never resend that attempt.
 if(code===429&&attempts<noticeMaxAttempts){
  const delay=Number(error.response.parameters?.retry_after);
  return {state:'pending',delay:Number.isFinite(delay)?Math.min(3600,Math.max(1,Math.ceil(delay))):30};
 }
 return {state:'failed',delay:0};
}

export function sendPrivateTelegramNotice(telegram,to,text,buttons){
 const extra={protect_content:true,...(buttons?{reply_markup:{inline_keyboard:buttons}}:{})};
 if(typeof telegram.callApi==='function'){
  return telegram.callApi('sendMessage',{chat_id:String(to),text,...extra},{signal:AbortSignal.timeout(12000)});
 }
 return telegram.sendMessage(String(to),text,extra);
}

export function startOrderNotificationWorker(sweep,event,{poll=12_000}={}){
 let stopped=false,work;
 function wake(){
  if(stopped||work)return;
  work=Promise.resolve().then(async()=>{
   for(let i=0;i<5&&!stopped;i++)if(!await sweep())break;
  }).catch(()=>console.warn(JSON.stringify({event}))).finally(()=>{work=null;});
 }
 const timer=setInterval(wake,poll);timer.unref();wake();
 return {wake,async stop(){stopped=true;clearInterval(timer);await work;}};
}
