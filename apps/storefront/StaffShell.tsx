import React from 'react';

type Runner=(fn:()=>Promise<void>)=>void;
type Txt=(uz:string,ru:string)=>string;
export type StaffTab='orders'|'create'|'manage';

export function StaffLogin({t,busy,checking,isNative,nativeLink,run,onLogin,bot}:{t:Txt,busy:boolean,checking:boolean,isNative:boolean,nativeLink?:React.ReactNode,run:Runner,onLogin:(user:string,password:string)=>Promise<void>,bot:string}){
 const [user,U]=React.useState(''),[password,P]=React.useState('');
 if(checking)return <section className="staff-welcome" aria-live="polite"><h2>{t('Kirish tekshirilmoqda…','Проверяем вход…')}</h2></section>;
 if(isNative)return <>{nativeLink}</>;
 return <section className="staff-welcome">
  <small>{t('FAQAT DO‘KON JAMOASI UCHUN','ТОЛЬКО ДЛЯ КОМАНДЫ МАГАЗИНА')}</small>
  <h2>{t('Telegram orqali kiring','Войдите через Telegram')}</h2>
  <p>{t('MAXFUN botida /start bosing va “MAXFUN Business paneli”ni oching. Sizga egasi ruxsat bergan bo‘lsa, login va parol kerak emas.','Нажмите /start в боте MAXFUN и откройте «Панель MAXFUN Business». Если владелец дал вам доступ, логин и пароль не нужны.')}</p>
  {bot&&<a className="staff-primary-link" href={'https://t.me/'+bot} target="_blank" rel="noopener noreferrer">{t('MAXFUN botini ochish','Открыть бот MAXFUN')}</a>}
  <details className="staff-emergency"><summary>{t('Ega uchun zaxira kirish','Резервный вход владельца')}</summary>
   <form onSubmit={e=>{e.preventDefault();const key=password;P('');run(()=>onLogin(user,key))}}>
    <label>{t('Login','Логин')}<input required autoComplete="username" value={user} onChange={e=>U(e.target.value)}/></label>
    <label>{t('Parol','Пароль')}<input type="password" required autoComplete="current-password" value={password} onChange={e=>P(e.target.value)}/></label>
    <button disabled={busy}>{t('Kirish','Войти')}</button>
   </form>
  </details>
 </section>;
}

export function StaffTabs({t,tab,update,manage,orders,create,count}:{t:Txt,tab:StaffTab,update:(value:StaffTab)=>void,manage:boolean,orders:boolean,create:boolean,count:number}){
 const tabs:[StaffTab,string,string][]=[];
 if(orders)tabs.push(['orders',t('Buyurtmalar','Заказы'),'M4 6h16M4 12h16M4 18h11']);
 if(create)tabs.push(['create',t('Mahsulot qo‘shish','Добавить товар'),'M12 4v16M4 12h16']);
 if(manage)tabs.push(['manage',t('Boshqaruv','Управление'),'M4 7h16M4 12h16M4 17h16M8 4v6m8-1v6m-8-1v6']);
 return <nav className="staff-tabs" aria-label={t('Ish bo‘limlari','Рабочие разделы')}>
  {tabs.map(([value,title,path])=><button key={value} aria-current={tab===value?'page':undefined} onClick={()=>update(value)}>
   <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20"><path d={path} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/></svg>
   <span>{title}</span>{value==='orders'&&count>0&&<b className="staff-count">{count}</b>}
  </button>)}
 </nav>;
}
