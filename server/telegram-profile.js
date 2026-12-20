const unsafeNameChars=/[\u0000-\u001F\u007F-\u009F\u200E\u200F\u202A-\u202E\u2066-\u2069]/gu;
const validId=id=>Number.isSafeInteger(id)&&id>0;
function cleanName(value){
 if(typeof value!=='string')return null;
 const cleaned=Array.from(value.normalize('NFC').replace(unsafeNameChars,'').replace(/\s+/gu,' ').trim()).slice(0,128).join('').trim();
 return cleaned||null;
}
export function telegramDisplayName(row){
 return [row?.telegram_first_name,row?.telegram_last_name].filter(Boolean).join(' ')||null;
}

// Only call from verified Mini App init data or Telegram Bot API's authenticated sender.
export async function saveTelegramCustomer(db,user){
 if(!validId(user?.id))return null;
 const id=String(user.id),first=cleanName(user.first_name),last=cleanName(user.last_name);
 if(first){
  await db.query(`INSERT INTO telegram_customers(id,telegram_first_name,telegram_last_name) VALUES ($1,$2,$3)
   ON CONFLICT(id) DO UPDATE SET telegram_first_name=EXCLUDED.telegram_first_name,telegram_last_name=EXCLUDED.telegram_last_name
   WHERE (telegram_customers.telegram_first_name,telegram_customers.telegram_last_name)
   IS DISTINCT FROM (EXCLUDED.telegram_first_name,EXCLUDED.telegram_last_name)`,[id,first,last]);
 }else{
  // Legacy or incomplete Telegram payloads must not clear stored identity.
  await db.query('INSERT INTO telegram_customers(id) VALUES ($1) ON CONFLICT DO NOTHING',[id]);
 }
 return id;
}
export async function getTelegramCustomerProfile(db,id){
 if(id==null)return null;
 return (await db.query('SELECT phone,telegram_first_name,telegram_last_name FROM telegram_customers WHERE id=$1',[id])).rows[0]??null;
}
