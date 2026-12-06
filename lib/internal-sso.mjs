import {createSsoClient,APP_COOKIE} from './sgc-sso-client.mjs';
import {renderPortalSignIn,signInLocation} from './sign-in-view.mjs';
export const ORIGIN='https://sgc-internal-portal.pages.dev';
const AUTH='https://sgc-auth.sgc-gold.workers.dev';
// Official LINE WORKS app icon from https://line-works.com/presskit/.
const LOGIN_ICON='/image/line-works-app-icon.svg';
const AUTH_ASSET_PREFIX='/image/portal-auth';
const AUTH_VIEW_ASSETS=new Set(['portal.css','company-logo.jpg','portal-home-screen-login.js'].map(name=>AUTH_ASSET_PREFIX+'/'+name));
const safe={'cache-control':'private, no-store, max-age=0','pragma':'no-cache','referrer-policy':'same-origin','x-content-type-options':'nosniff'};
const text=(body,status)=>new Response(body,{status,headers:{...safe,'content-type':'text/plain; charset=utf-8'}});
const usesIos=/\b(?:iPhone|iPad|iPod)\b/;
const homeScreenLoginScript=`
  const login = document.getElementById('login');
  const standalone = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
  if (standalone) {
    login.addEventListener('click', (event) => {
      // Keep the cross-origin sign-in in an auxiliary window of this Home Screen web app.
      const signIn = window.open(login.href, '_blank');
      if (signIn) {
        event.preventDefault();
        signIn.opener = null;
      }
    });
  } else if (login.hasAttribute('data-auto-start')) {
    location.replace(login.href);
  }
`;
function authPage({title,message='',action,script='',logoutForm=false,status=200,embedded=false}) {
  const nonce=crypto.randomUUID();
  const scriptPolicy=script ? ` script-src 'nonce-${nonce}';` : '';
  const formPolicy=logoutForm ? "'self'" : "'none'";
  const framePolicy=embedded ? "'self'" : "'none'";
  return new Response(`<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<style nonce="${nonce}">
  body { margin: 0; color: #0e1f17; background: #fff; font: 1rem/1.55 system-ui, sans-serif; }
  main { max-width: 28rem; margin: 12vh auto 0; padding: 1.5rem 1.25rem; text-align: center; }
  h1 { margin: 0 0 1.5rem; font-size: 1.5rem; }
  main p { margin: 0 0 1.5rem; color: #586675; }
  #login, .auth-action {
    align-items: center;
    box-sizing: border-box;
    width: min(100%, 18rem);
    padding: 0.75rem;
    border: 0;
    border-radius: 0.5rem;
    background: #245f83;
    color: #fff;
    font-family: inherit;
    font-size: 0.9375rem;
    font-weight: 600;
    text-decoration: none;
    cursor: pointer;
  }
  #login {
    display: inline-grid;
    grid-template-columns: 3rem minmax(0, 1fr) 1rem;
    gap: 0.75rem;
    min-height: 4.5rem;
  }
  .auth-action { display: inline-flex; justify-content: center; min-height: 3rem; }
  #login:hover, #login:active, .auth-action:hover, .auth-action:active { background: #1f4f70; }
  #login:focus-visible, .auth-action:focus-visible { outline: 2px solid #17618a; outline-offset: 4px; }
  #login img { display: block; width: 3rem; height: 3rem; }
  .login-arrow { font-size: 1.125rem; line-height: 1; }
</style>
</head>
<body>
<main>
<h1>${title}</h1>
${message ? `<p>${message}</p>` : ''}
${action}
</main>
${script ? `<script nonce="${nonce}">${script}</script>` : ''}
</body>
</html>`,{status,headers:{...safe,'content-type':'text/html; charset=utf-8','content-security-policy':`default-src 'none';${scriptPolicy} style-src 'nonce-${nonce}'; img-src 'self'; frame-ancestors ${framePolicy}; base-uri 'none'; form-action ${formPolicy}`}});
}
function loginPage({returnPath='/',title='SGC 社内ポータル',message='',autoStart=false,status=200,homeScreenFlow=true}={}) {
  const loginPath=homeScreenFlow
    ? '/auth/login?'+new URLSearchParams({return:returnPath,start:'1'}).toString().replaceAll('&','&amp;')
    : '/auth/login';
  const action=`<a id="login" href="${loginPath}"${autoStart ? ' data-auto-start' : ''}>
  <img src="${LOGIN_ICON}" width="48" height="48" alt="">
  <span>LINE WORKSでログイン</span>
  <span class="login-arrow" aria-hidden="true">→</span>
</a>`;
  return authPage({title,message,action,script:homeScreenFlow ? homeScreenLoginScript : '',status});
}
function signInPage(url,autoStart=false) {
  return renderPortalSignIn({portalName:'社内ポータル',returnPath:url.searchParams.get('return'),autoStart,assetPrefix:AUTH_ASSET_PREFIX,iconPath:LOGIN_ICON});
}
const isFrameRequest=request=>['iframe','frame'].includes(request.headers.get('sec-fetch-dest'));
function isDocumentRequest(request) {
  const {pathname}=new URL(request.url);
  if(request.method!=='GET'||pathname.startsWith('/api/')||pathname.startsWith('/data/'))return false;
  return pathname==='/'||pathname.endsWith('.html')||isFrameRequest(request)||
    request.headers.get('sec-fetch-dest')==='document'||request.headers.get('accept')?.includes('text/html');
}
function recoveryPage(request,{status,title,message}) {
  return authPage({status,title,message,embedded:isFrameRequest(request),
    action:'<a class="auth-action" href="/" target="_top">ホームを開き直す</a>'});
}
function temporarilyUnavailable(request,status,title,message) {
  return isDocumentRequest(request) ? recoveryPage(request,{status,title,message}) : text(message,status);
}
const denied=request=>{
  const url=new URL(request.url);
  if(!isDocumentRequest(request))
    return Response.json({error:'LOGIN_REQUIRED'},{status:401,headers:safe});
  if(isFrameRequest(request))return recoveryPage(request,{status:401,title:'ログインが必要です',message:'LINE WORKSでログインし直してください。'});
  return new Response(null,{status:303,headers:{...safe,location:signInLocation(url.pathname+url.search)}});
};
function hasAppCookie(request){return (request.headers.get('cookie')??'').split(';').some(v=>v.trim().startsWith(APP_COOKIE+'='));}
function appToken(request){const values=(request.headers.get('cookie')??'').split(';').map(s=>s.trim()).filter(s=>s.startsWith(APP_COOKIE+'='));return values.length===1?values[0].slice(APP_COOKIE.length+1):'';}
async function protectedResponse(context){
  const result=await context.next(),h=new Headers(result.headers);
  for(const [k,v] of Object.entries(safe))h.set(k,v);
  return new Response(result.body,{status:result.status,statusText:result.statusText,headers:h});
}
const blocked=p=>['/scripts','/.github','/gas','/tools','/lib','/functions'].some(x=>p===x||p.startsWith(x+'/'))||['/data/diamonds.json','/package.json','/package-lock.json','/wrangler.toml','/wrangler.jsonc','/.env'].includes(p);
export function createInternalMiddleware() {
  return async context=>{
    const {request,env}=context,url=new URL(request.url);
    if(url.origin!==ORIGIN)return text('Not found',404); // Preview aliases must not serve protected content.
    if(blocked(url.pathname))return text('Not found',404);
    // The service worker and the public login icon must load even after a session expires.
    if((url.pathname==='/sw.js'||url.pathname===LOGIN_ICON||AUTH_VIEW_ASSETS.has(url.pathname))&&['GET','HEAD'].includes(request.method)){
      const result=await context.next();const h=new Headers(result.headers);
      for(const [k,v] of Object.entries(safe))h.set(k,v);
      return new Response(result.body,{status:result.status,headers:h});
    }
    const ios=usesIos.test(request.headers.get('user-agent')??'');
    if(url.pathname==='/auth/signed-out'&&request.method==='GET')
      return loginPage({title:'ログアウトしました',message:'SGC共通セッションを終了しました。',homeScreenFlow:ios});
    try {
      if(env.INTERNAL_PORTAL_SSO_MODE!=='required')return text('認証設定を確認できません。',503);
      if(!env.SGC_AUTH?.admit)return text('認証設定を確認できません。',503);
      if(await env.SGC_AUTH.admit(request.headers.get('cf-connecting-ip'),appToken(request))!==true)
        return temporarilyUnavailable(request,429,'アクセスが集中しています','しばらくしてからお試しください。');
      if(request.method==='GET'&&url.pathname==='/auth/sign-in')return signInPage(url);
      if(ios&&request.method==='GET'&&url.pathname==='/auth/login'&&url.searchParams.get('start')!=='1')return signInPage(url,true);
      const sso=createSsoClient({origin:ORIGIN,authOrigin:AUTH,appId:'internal-portal',binding:env.SGC_AUTH});
      const auth=await sso.handle(request);
      if(auth){
        if(ios&&url.pathname==='/auth/callback'&&auth.status===401)
          return loginPage({title:'ログインを確認できませんでした',message:'LINE WORKSでログインし直してください。',status:401});
        return auth;
      }
      if(url.pathname==='/auth/logout'&&request.method==='GET')
        return authPage({
          title:'ログアウトの確認',
          message:'SGC共通セッションを終了します。',
          action:'<form method="post" action="/auth/logout"><button class="auth-action" type="submit">ログアウト</button></form>',
          logoutForm:true,
        });
      if(url.pathname.startsWith('/auth/'))return text('Not found',404);
      let allowed=false;
      // A present shared cookie is always checked strictly, including empty/duplicate/broken cookies.
      if(hasAppCookie(request))allowed=!!await sso.principal(request);
      if(!allowed)return denied(request);
      if(url.pathname==='/api/session'&&request.method==='GET')return new Response(null,{status:204,headers:safe});
      return protectedResponse(context);
    }catch{
      return temporarilyUnavailable(request,503,'ページを開けません','ログイン状態を確認できません。しばらくしてから再度お試しください。');
    }
  };
}
