import type {ReactNode} from 'react';
import type {CustomerScreen} from './CustomerUI';

const dockShapes:Record<CustomerScreen,ReactNode>={
 shop:<path fillRule="evenodd" d="M3.5 14.1v9.4a3 3 0 0 0 3 3H11v-6a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v6h4.5a3 3 0 0 0 3-3v-9.4a3 3 0 0 0-1.1-2.3l-8.5-7.1a3 3 0 0 0-3.8 0l-8.5 7.1a3 3 0 0 0-1.1 2.3Z"/>,
 cart:<><path fillRule="evenodd" d="M3 5a1.5 1.5 0 0 0 0 3h2.8l2.5 11.2a3 3 0 0 0 2.9 2.3h10.2a3 3 0 0 0 2.9-2.2l2.35-8.2A2 2 0 0 0 24.7 8H9.1l-.5-1.83A1.5 1.5 0 0 0 7.15 5H3Zm12 8a1.3 1.3 0 0 0 0 2.6h4a1.3 1.3 0 0 0 0-2.6h-4Z"/><circle cx="11.5" cy="25.8" r="2"/><circle cx="21.5" cy="25.8" r="2"/></>,
 history:<path fillRule="evenodd" d="M8 4a3.5 3.5 0 0 0-3.5 3.5v15A3.5 3.5 0 0 0 8 26h14a3.5 3.5 0 0 0 3.5-3.5v-15A3.5 3.5 0 0 0 22 4H8Zm2.75 5a1.25 1.25 0 1 0 0 2.5h8.5a1.25 1.25 0 1 0 0-2.5h-8.5Zm0 5a1.25 1.25 0 1 0 0 2.5h8.5a1.25 1.25 0 1 0 0-2.5h-8.5Zm0 5a1.25 1.25 0 1 0 0 2.5h5a1.25 1.25 0 1 0 0-2.5h-5Z"/>,
 profile:<><circle cx="15" cy="9" r="5.5"/><path d="M5 23c0-4.3 4.1-7 10-7s10 2.7 10 7c0 2.4-2.5 3.2-10 3.2S5 25.4 5 23Z"/></>,
};

export function DockGlyph({screen}:{screen:CustomerScreen}){
 return <svg className="mf-dock-glyph" width="31" height="31" viewBox="0 0 30 30" fill="currentColor" aria-hidden="true">{dockShapes[screen]}</svg>;
}

// Original category illustrations, decorative; the visible button label supplies the accessible name.
const categoryShapes:Record<string,ReactNode>={
 all:<><rect x="8" y="8" width="13" height="13" rx="4" fill="#ff873b"/><rect x="25" y="8" width="13" height="13" rx="4" fill="#844fca"/><rect x="8" y="25" width="13" height="13" rx="4" fill="#db573d"/><rect x="25" y="25" width="13" height="13" rx="4" fill="#f5b353"/></>,
 drinks:<><path d="M18 7h10v8l5 7v14q0 5-5 5H18q-5 0-5-5V22l5-7Z" fill="#2876d4"/><path d="M16 22h14v12H16Z" fill="#cfecff"/><rect x="17" y="6" width="12" height="6" rx="2" fill="#153f8a"/><path d="M23 24q-7 9 0 9t0-9Z" fill="#42a6ec"/></>,
 dairy:<><path d="M11 17 18 7h15l5 10v22H11Z" fill="#faffff"/><path d="M11 17h18v22H11Z" fill="#b3e6f4"/><path d="M18 7h15l5 10h-9Z" fill="#6ebed8"/><path d="M29 17h9v22h-9Z" fill="#4e9ebe"/><circle cx="20" cy="27" r="4.5" fill="#fff"/></>,
 bakery:<><path d="M6 30C6 18 18 9 32 12c8 2 11 9 6 16-6 8-23 11-30 8-2-1-3-3-2-6Z" fill="#cf7727"/><path d="M7 25C12 14 24 9 34 13c8 4 4 11-2 15-8 5-19 8-24 5-2-1-2-5-1-8Z" fill="#f6aa4c"/><path d="m16 21 6 4m1-9 6 4m1-6 5 3" fill="none" stroke="#ffe0a4" strokeWidth="2.5" strokeLinecap="round"/></>,
 meat:<><path d="M9 11c7-6 21-4 25 2s-1 10 3 13c6 5 1 12-9 13C6 43 1 24 9 11Z" fill="#a9344d"/><path d="M11 14c6-5 17-4 20 1 3 4-2 10 3 13 3 2 1 7-7 8C9 39 6 25 11 14Z" fill="#f37683"/><path d="M13 23c8-3 8 8 18 8m-12-14 5 5" fill="none" stroke="#ffd3ca" strokeWidth="2" strokeLinecap="round"/></>,
 oils:<><path d="M19 8h8v9l6 7v12q0 5-5 5H18q-5 0-5-5V24l6-7Z" fill="#de9220"/><path d="M14 25h18v10H14Z" fill="#ffda60"/><rect x="17" y="6" width="12" height="6" rx="2" fill="#a96c15"/><path d="M22 26q-6 7 0 7t0-7Z" fill="#b47710"/></>,
 pantry:<><path d="M13 10h20l5 7-3 23H11L8 17Z" fill="#c89bde"/><path d="M9 17h28l-2 5H11Z" fill="#7f52a7"/><path d="M16 26h14v9H16Z" fill="#f4c768"/><path d="M19 29h8m-7 3h6" stroke="#a86619" strokeWidth="1.3" strokeLinecap="round"/></>,
 chocolate:<><rect x="12" y="7" width="22" height="30" rx="4" fill="#623a63" transform="rotate(15 23 22)"/><path d="m13 23 21 6-4 11-21-6Z" fill="#9b61cd"/><path d="M18 13l12 3m-13 3 12 3m-6-9-3 11" fill="none" stroke="#b47c79" strokeWidth="1.4" strokeLinecap="round"/></>,
 snacks:<><path d="m13 8 6 3 4-3 4 3 6-3 4 31H9Z" fill="#f08152"/><path d="M11 27h24l2 12H9Z" fill="#cb4828"/><path d="M16 21q7-10 14 0-7 11-14 0Z" fill="#ffdf89"/><path d="m20 20 6 2" stroke="#b85a13" strokeWidth="2" strokeLinecap="round"/></>,
 tea:<><path d="M30 19h5a5 5 0 1 1 0 10h-5" fill="none" stroke="#377253" strokeWidth="3"/><path d="M10 18h22v9a11 11 0 0 1-22 0Z" fill="#51aa79"/><path d="M8 38h27" stroke="#26634a" strokeWidth="3" strokeLinecap="round"/><path d="M18 7c-4 4 3 4 0 8m8-9c-3 4 3 4 0 8" stroke="#69af8f" strokeWidth="2" fill="none" strokeLinecap="round"/></>,
 fresh:<><path d="M23 16c-9-7-17 0-16 9 1 9 7 15 12 12 3-2 5-2 8 0 6 3 12-5 12-12 1-9-8-16-16-9Z" fill="#e85348"/><path d="M24 16c-2-8 4-10 11-10-1 6-5 10-11 10Z" fill="#439958"/><path d="M24 17q-1-7-4-9" stroke="#80583c" strokeWidth="2" fill="none" strokeLinecap="round"/><path d="M12 24q1-5 5-5" stroke="#ffb0a4" strokeWidth="2" fill="none" strokeLinecap="round"/></>,
 household:<><path d="M13 11h15l4 6-4 4 6 10q3 8-5 9H16q-5-1-4-7l4-12Z" fill="#8e72d4"/><path d="M19 7h15v6H19Z" fill="#5b4d99"/><path d="M34 8h4m-3 4 5 2" stroke="#6d5f9f" strokeWidth="1.7" strokeLinecap="round"/><path d="M14 28h17l2 6H13Z" fill="#daccf6"/></>,
 other:<><path d="m8 17 15-8 15 8v14l-15 9-15-9Z" fill="#bc8255"/><path d="m8 17 15-8 15 8-15 8Z" fill="#f5bc83"/><path d="M23 25v15l15-9V17Z" fill="#ae6540"/><path d="m15 13 15 8v6" fill="none" stroke="#ffe0ad" strokeWidth="2.3" strokeLinecap="round"/></>,
};
export function MarketCategoryIcon({category}:{category:string}){
 return <span className={'mf-category-art mf-category-'+category} aria-hidden="true"><svg width="46" height="46" viewBox="0 0 46 46">
  <ellipse cx="23" cy="40" rx="14" ry="2.3" fill="currentColor" opacity=".13"/>{categoryShapes[category]??categoryShapes.other}
 </svg></span>;
}
