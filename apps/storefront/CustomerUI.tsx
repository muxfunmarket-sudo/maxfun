import type {ReactNode} from 'react';
import {tap} from './native';
import {ShopShortcut} from './ShopShortcut';
import {DockGlyph,MarketCategoryIcon} from './MarketIcons';

export type CustomerScreen='shop'|'cart'|'history'|'profile';
export type CustomerLocale='uz'|'ru'|'en';
export type CustomerTheme='system'|'light'|'dark';
export const translate=(locale:CustomerLocale,uz:string,ru:string,en:string)=>locale==='ru'?ru:locale==='en'?en:uz;
export const localeNames={uz:'O‘zbekcha',ru:'Русский',en:'English'} as const;
export const readLocale=():CustomerLocale=>localStorage.lang==='ru'?'ru':localStorage.lang==='en'?'en':'uz';
export const readTheme=():CustomerTheme=>localStorage.maxfunTheme==='light'?'light':localStorage.maxfunTheme==='dark'?'dark':'system';
export const shopCategories=[
 ['drinks','Suvlar','Напитки','Drinks'],['dairy','Sut mahsulotlari','Молочные продукты','Dairy'],
 ['bakery','Non va pishiriqlar','Хлеб и выпечка','Bakery'],['meat','Go‘sht va kolbasa','Мясо и колбасы','Meat & deli'],
 ['oils','Yog‘lar','Масла','Oils'],['pantry','Yorma va makaron','Крупы и макароны','Grains & pasta'],
 ['chocolate','Shokolad','Шоколад','Chocolate'],['snacks','Yengil gazaklar','Снеки','Snacks'],
 ['tea','Choy va qahva','Чай и кофе','Tea & coffee'],['fresh','Meva va sabzavot','Овощи и фрукты','Fruit & veg'],
 ['household','Uy-ro‘zg‘or','Для дома','Household'],['other','Boshqa','Другое','Other'],
] as const;
type IconName=CustomerScreen|'search'|'close'|'back'|'next'|'check'|'globe'|'plus'|'taxi'|'cash'|'card'|'pin';
const paths:Record<IconName,ReactNode>={
 taxi:<><path d="m5 10 2-5h10l2 5M4 19v-2m16 2v-2M5 10h14a2 2 0 0 1 2 2v4a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-4a2 2 0 0 1 2-2Z"/><path d="M7 13h1m8 0h1"/></>,
 cash:<><rect x="2.5" y="5.5" width="19" height="13" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 12h.5m11 0h.5"/></>,
 card:<><rect x="2.5" y="5" width="19" height="14" rx="2.5"/><path d="M3 10h18M7 15h4"/></>,
 pin:<><path d="M19 10c0 5-7 10-7 10s-7-5-7-10a7 7 0 1 1 14 0Z"/><circle cx="12" cy="10" r="2"/></>,
 profile:<><circle cx="12" cy="8" r="3.1"/><path d="M5.2 20v-1.1a4.9 4.9 0 0 1 4.9-4.9h3.8a4.9 4.9 0 0 1 4.9 4.9V20"/></>,
 shop:<><path d="m3 10 9-7 9 7v10H3V10Z"/><path d="M9 20v-6h6v6"/></>,
 cart:<><path d="M2 4h3l2.6 11.5a1 1 0 0 0 1 .8H18a1 1 0 0 0 1-.8L21 7H6"/><circle cx="9" cy="20" r="1"/><circle cx="18" cy="20" r="1"/></>,
 history:<><path d="M6 3h12a1 1 0 0 1 1 1v17l-3-2-4 2-4-2-3 2V4a1 1 0 0 1 1-1Z"/><path d="M9 8h6m-6 4h6"/></>,
 search:<><circle cx="10.5" cy="10.5" r="5.5"/><path d="m15 15 4.5 4.5"/></>,
 close:<path d="m7 7 10 10M17 7 7 17"/>,
 back:<path d="m14 6-6 6 6 6"/>,next:<path d="m10 6 6 6-6 6"/>,check:<path d="m5 12 4 4L19 6"/>,
 plus:<path d="M12 5v14M5 12h14"/>,
 globe:<><circle cx="12" cy="12" r="8"/><ellipse cx="12" cy="12" rx="3.5" ry="8"/><path d="M4 12h16"/></>,
};
export function ShopIcon({name}:{name:IconName}){
 return <svg className="mf-icon" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}
export function CustomerNav({locale,screen,count,select}:{locale:CustomerLocale;screen:CustomerScreen;count:number;select:(v:CustomerScreen)=>void}){
 const t=(uz:string,ru:string,en:string)=>translate(locale,uz,ru,en);
 const labels={shop:t('Bosh sahifa','Главная','Home'),cart:t('Savat','Корзина','Cart'),history:t('Buyurtmalarim','Мои заказы','My orders'),profile:t('Profil','Профиль','Profile')};
 return <nav className="customer-nav mf-dock" aria-label={t('Asosiy bo‘limlar','Основные разделы','Main navigation')}>
  {(Object.keys(labels) as CustomerScreen[]).map(id=><button type="button" key={id} data-tab={id} aria-label={labels[id]+(id==='cart'?' · '+count:'')} aria-current={id===screen?'page':undefined} onClick={()=>{tap();select(id)}}>
   <span className="mf-dock-icon"><DockGlyph screen={id}/>{id==='cart'&&count>0&&<span className="mf-cart-count" key={count} aria-hidden="true">{count>99?'99+':count}</span>}</span>
   <span className="mf-dock-label">{labels[id]}</span>
  </button>)}
 </nav>;
}
export function MarketCategories({locale,selected,select}:{locale:CustomerLocale;selected:string;select:(category:string)=>void}){
 const t=(uz:string,ru:string,en:string)=>translate(locale,uz,ru,en);
 const options=[['','Barchasi','Все','All'] as const,...shopCategories];
 return <div className="catalog-categories mf-categories mf-market-categories" aria-label={t('Mahsulot toifalari','Категории товаров','Product categories')}>
  {options.map(([key,uz,ru,en])=><button type="button" key={key} aria-pressed={selected===key} onClick={()=>{tap();select(key)}}>
   <MarketCategoryIcon category={key||'all'}/><span className="mf-category-label">{t(uz,ru,en)}</span>
  </button>)}
 </div>;
}
export function CustomerProfile({locale,theme,onLocale,onTheme,phone,connected,displayName,children}:{locale:CustomerLocale;theme:CustomerTheme;onLocale:(v:CustomerLocale)=>void;onTheme:(v:CustomerTheme)=>void;phone:string;connected:boolean;displayName?:string|null;children?:ReactNode}){
 const t=(uz:string,ru:string,en:string)=>translate(locale,uz,ru,en);
 const themeName={system:t('Avtomatik','Системная','System'),light:t('Yorug‘','Светлая','Light'),dark:t('Qorong‘i','Тёмная','Dark')};
 return <section className="mf-view mf-profile">
  <header className="mf-screen-title"><p className="mf-eyebrow">MAXFUN / {t('HISOB','АККАУНТ','ACCOUNT')}</p><h1>{t('Profil','Профиль','Profile')}</h1></header>
  {connected&&<p className="mf-profile-phone"><ShopIcon name="profile"/><span>
   <small>{t('Telegram ulangan','Telegram подключён','Telegram connected')}</small>
   {displayName&&<strong>{displayName}</strong>}
   {phone&&<span>{phone}</span>}
  </span></p>}
  <fieldset className="mf-profile-card"><legend>{t('Ilova tili','Язык приложения','App language')}</legend>
   <div className="mf-profile-options">{(Object.keys(localeNames) as CustomerLocale[]).map(id=><button key={id} type="button" lang={id} aria-pressed={locale===id} onClick={()=>onLocale(id)}>{localeNames[id]}</button>)}</div>
  </fieldset>
  <fieldset className="mf-profile-card"><legend>{t('Ko‘rinish','Оформление','Appearance')}</legend>
   <p>{t('Avtomatik rejim qurilmangiz sozlamasiga moslashadi.','Системная тема следует настройкам устройства.','System mode follows your device settings.')}</p>
   <div className="mf-profile-options">{(Object.keys(themeName) as CustomerTheme[]).map(id=><button key={id} type="button" aria-pressed={theme===id} onClick={()=>onTheme(id)}>{themeName[id]}</button>)}</div>
  </fieldset>
  {connected&&<ShopShortcut locale={locale}/>}
  {children}
 </section>;
}
export function ShopEmpty({icon,title,description,action,onAction}:{icon:IconName;title:string;description:string;action?:string;onAction?:()=>void}){
 return <section className="mf-empty"><span className="mf-empty-icon"><ShopIcon name={icon}/></span>
  <h2>{title}</h2><p>{description}</p>{action&&<button type="button" className="mf-quiet" onClick={onAction}>{action}</button>}
 </section>;
}
export function ShopSkeleton({label}:{label:string}){
 return <div className="mf-skeletons" role="status" aria-label={label}>{[1,2,3,4].map(k=><div key={k} aria-hidden="true"><i/><i/><i/></div>)}</div>;
}
