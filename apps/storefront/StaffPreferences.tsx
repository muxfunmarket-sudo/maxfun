import {useRef} from 'react';
import {localeNames,translate,type CustomerLocale,type CustomerTheme} from './CustomerUI';

export function StaffPreferences({locale,theme,onLocale,onTheme}:{locale:CustomerLocale;theme:CustomerTheme;onLocale:(v:CustomerLocale)=>void;onTheme:(v:CustomerTheme)=>void}){
 const summary=useRef<HTMLElement>(null);
 const t=(uz:string,ru:string,en:string)=>translate(locale,uz,ru,en);
 return <details className="staff-preferences" onKeyDown={e=>{
  if(e.key==='Escape'&&e.currentTarget.open){
   e.preventDefault();e.currentTarget.open=false;summary.current?.focus();
  }
 }}>
  <summary ref={summary}>{t('Sozlamalar','Настройки','Settings')}</summary>
  <div className="staff-preference-panel">
   <label>{t('Ilova tili','Язык приложения','App language')}
    <select value={locale} onChange={e=>onLocale(e.target.value as CustomerLocale)}>
     {(Object.keys(localeNames) as CustomerLocale[]).map(id=><option key={id} value={id} lang={id}>{localeNames[id]}</option>)}
    </select>
   </label>
   <label>{t('Ko‘rinish','Оформление','Appearance')}
    <select value={theme} onChange={e=>onTheme(e.target.value as CustomerTheme)}>
     <option value="system">{t('Avtomatik','Системная','System')}</option>
     <option value="light">{t('Yorug‘','Светлая','Light')}</option>
     <option value="dark">{t('Qorong‘i','Тёмная','Dark')}</option>
    </select>
   </label>
  </div>
 </details>
}
