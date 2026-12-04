import React from 'react';
import {useStaffAction} from './StaffActions';
import './staff-workflow.css';

type Runner=(fn:()=>Promise<void>)=>void;
type Txt=(uz:string,ru:string)=>string;
export type StaffTab='orders'|'create'|'manage';

export function StaffLogin({t,busy,checking,isNative,nativeLink,run,onLogin,bot}:{t:Txt,busy:boolean,checking:boolean,isNative:boolean,nativeLink?:React.ReactNode,run:Runner,onLogin:(user:string,password:string)=>Promise<void>,bot:string}){
 const [user,U]=React.useState(''),[password,P]=React.useState('');
 const {pending,perform}=useStaffAction(run);
 const signingIn=busy||!!pending;
 if(checking)return <section className="staff-welcome staff-workflow" aria-live="polite" aria-busy="true"><h2>{t('Kirish tekshirilmoqda…','Проверяем вход…')}</h2></section>;
 if(isNative)return <>{nativeLink}</>;
 return <section className="staff-welcome staff-workflow" aria-label={t('MAXFUN Business kirish','Вход в MAXFUN Business')}>
  <div className="staff-workflow-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M4 9h16l-1.4 11H5.4L4 9Zm4 0V7a4 4 0 1 1 8 0v2"/></svg></div>
  <small>{t('FAQAT DO‘KON JAMOASI UCHUN','ТОЛЬКО ДЛЯ КОМАНДЫ МАГАЗИНА')}</small>
  <h2>{t('Telegram orqali kiring','Войдите через Telegram')}</h2>
  <p>{t('MAXFUN botida /start bosing va “MAXFUN Business paneli”ni oching. Sizga egasi ruxsat bergan bo‘lsa, login va parol kerak emas.','Нажмите /start в боте MAXFUN и откройте «Панель MAXFUN Business». Если владелец дал вам доступ, логин и пароль не нужны.')}</p>
  {bot&&<a className="staff-primary-link" href={'https://t.me/'+bot} target="_blank" rel="noopener noreferrer">{t('MAXFUN botini ochish','Открыть бот MAXFUN')}</a>}
  <details className="staff-emergency"><summary>{t('Ega uchun zaxira kirish','Резервный вход владельца')}</summary>
   <form onSubmit={e=>{e.preventDefault();if(signingIn)return;const key=password;P('');perform('login',()=>onLogin(user.trim(),key))}}>
    <label>{t('Login','Логин')}<input required disabled={signingIn} autoComplete="username" autoCapitalize="none" spellCheck={false} value={user} onChange={e=>U(e.target.value)}/></label>
    <label>{t('Parol','Пароль')}<input type="password" required disabled={signingIn} autoComplete="current-password" value={password} onChange={e=>P(e.target.value)}/></label>
    <button disabled={signingIn}>{signingIn?t('Kirilmoqda…','Входим…'):t('Kirish','Войти')}</button>
   </form>
  </details>
 </section>;
}

export function StaffTabs({t,tab,update,manage,orders,create,count}:{t:Txt,tab:StaffTab,update:(value:StaffTab)=>void,manage:boolean,orders:boolean,create:boolean,count:number}){
 const tabs:[StaffTab,string,string][]=[];
 if(orders)tabs.push(['orders',t('Buyurtmalar','Заказы'),'M4 6h16M4 12h16M4 18h11']);
 if(create)tabs.push(['create',t('Mahsulot qo‘shish','Добавить товар'),'M12 4v16M4 12h16']);
 if(manage)tabs.push(['manage',t('Boshqaruv','Управление'),'M4 7h16M4 12h16M4 17h16M8 4v6m8-1v6m-8-1v6']);
 return <nav className="staff-tabs staff-workflow" aria-label={t('Ish bo‘limlari','Рабочие разделы')}>
  {tabs.map(([value,title,path])=><button type="button" key={value} aria-current={tab===value?'page':undefined} onClick={()=>update(value)}>
   <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20"><path d={path} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/></svg>
   <span>{title}</span>{value==='orders'&&count>0&&<b className="staff-count">{count}</b>}
  </button>)}
 </nav>;
}
