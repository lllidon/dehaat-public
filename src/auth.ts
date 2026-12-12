export interface PanelUser { id:string; email:string; username?:string; roles:string[]; access:string[]; assignments?:Array<{id:string;zoneId:string;branchId:string|null;roleCode:string;permissions:string[]}>; profile?:{displayName?:string;avatarUrl?:string;locale?:string}; }
export interface AuthSession { accessToken:string; tokenType:'Bearer'; expiresAt:number; user:PanelUser; }
const SESSION_KEY='dehaat:panel-session';
export function readAuthSession():AuthSession|null { try { const raw=sessionStorage.getItem(SESSION_KEY);if(!raw)return null;const value=JSON.parse(raw) as AuthSession;if(!value.accessToken||!value.expiresAt||value.expiresAt<=Date.now()){sessionStorage.removeItem(SESSION_KEY);return null;}return value;}catch{return null;} }
export function saveAuthSession(session:AuthSession,remember:boolean):void {try{if(remember)sessionStorage.setItem(SESSION_KEY,JSON.stringify(session));else sessionStorage.removeItem(SESSION_KEY);}catch{/* memory-only session fallback */}}
export function clearAuthSession():void {try{sessionStorage.removeItem(SESSION_KEY);}catch{/* no-op */}}
