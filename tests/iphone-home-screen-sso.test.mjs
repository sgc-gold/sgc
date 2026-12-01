import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash,randomBytes} from 'node:crypto';
import test from 'node:test';
import {runInNewContext} from 'node:vm';
import {createInternalMiddleware,ORIGIN} from '../lib/internal-sso.mjs';

const iphone='Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148';
const middleware=createInternalMiddleware();

function request(path,{agent=iphone,binding={admit:async()=>true},cookie}={}) {
  const headers={'user-agent':agent,accept:'text/html'};
  if(cookie)headers.cookie=cookie;
  return middleware({
    request:new Request(new URL(path,ORIGIN),{headers}),
    env:{INTERNAL_PORTAL_SSO_MODE:'required',SGC_AUTH:binding},
    next:()=>new Response('Protected page'),
  });
}

async function runLoginPage(response,{standalone=false,displayMode=false,blocked=false}={}) {
  const html=await response.text();
  const inline=html.match(/<script nonce="([^"]+)">([\s\S]+)<\/script>/);
  const script=inline ? inline[2] : readFileSync(new URL('../image/portal-auth/portal-home-screen-login.js',import.meta.url),'utf8');
  assert.ok(response.headers.get('content-security-policy').includes(inline ? `script-src 'nonce-${inline[1]}'` : "script-src 'self'"));
  assert.match(response.headers.get('cache-control'),/no-store/);
  const [,path,autoStart]=html.match(/<a (?:id="login"|class="system-card signed-out-login") href="([^"]+)"(?: data-home-screen-login)?( data-auto-start)?>/);
  const href=new URL(path.replaceAll('&amp;','&'),ORIGIN).href;
  const browser={opened:[],replaced:[],prevented:false,popup:{opener:{},closed:false}};
  const link=()=>({
      href,
      hasAttribute:()=>!!autoStart,
      addEventListener:(type,listener)=>{
        assert.equal(type,'click');
        browser.click=()=>listener({preventDefault:()=>{browser.prevented=true;}});
      },
  });
  const context={
    document:{getElementById:link,querySelector:link},
    navigator:{standalone,userAgent:iphone},
    matchMedia:()=>({matches:displayMode}),
    location:{replace:url=>browser.replaced.push(url)},
    window:{open:(url,target)=>{
      browser.opened.push({url,target});
      return blocked ? null : browser.popup;
    }},
  };
  runInNewContext(script,context);
  return {...browser,href,html,click:()=>{browser.click?.();return browser;}};
}

test('home screen login waits for a tap and opens the same-origin start URL',async()=>{
  const entry=await request('/news.html?tab=company');
  assert.equal(entry.status,303);
  assert.equal(new URL(entry.headers.get('location'),ORIGIN).pathname,'/auth/sign-in');
  const page=await runLoginPage(await request(entry.headers.get('location')),{standalone:true});
  assert.deepEqual(page.replaced,[]);
  assert.deepEqual(page.opened,[]);
  const clicked=page.click();
  assert.deepEqual(clicked.opened,[{url:page.href,target:'_blank'}]);
  assert.equal(clicked.prevented,true);
  assert.equal(clicked.popup.opener,null);
  assert.equal(page.click().opened.length,1);

  const authStart=await request(page.href);
  assert.equal(authStart.status,303);
  const destination=new URL(authStart.headers.get('location'));
  assert.equal(destination.origin,'https://sgc-auth.sgc-gold.workers.dev');
  assert.equal(destination.searchParams.get('app'),'internal-portal');
  assert.equal(destination.searchParams.get('return'),'/news.html?tab=company');
  assert.match(authStart.headers.get('set-cookie'),/__Host-sgc_appflow=.+; HttpOnly; Secure; SameSite=Lax/);
});

test('direct desktop visits show the branded sign-in page before starting authorization',async()=>{
  const entry=await request('/',{agent:'Edge'});
  const page=await runLoginPage(await request(entry.headers.get('location'),{agent:'Edge'}));
  assert.match(page.html,/SGC 社内ポータル/);
  assert.match(page.html,/portal-auth\/portal.css/);
  assert.deepEqual(page.replaced,[]);
  assert.equal((await request(page.href,{agent:'Edge'})).status,303);
});

test('browser login continues automatically and a blocked popup leaves the sign-in link usable',async()=>{
  const page=await runLoginPage(await request('/auth/login',{agent:iphone+' EdgiOS/26.0'}));
  assert.deepEqual(page.replaced,[page.href]);
  assert.deepEqual(page.opened,[]);
  const desktop=await request('/auth/login',{agent:'Mozilla/5.0 (Windows NT 10.0) Edg/140.0'});
  assert.equal(desktop.status,303);
  assert.equal(new URL(desktop.headers.get('location')).pathname,'/login');
  const standalone=await runLoginPage(await request('/auth/login'),{displayMode:true,blocked:true});
  assert.equal(standalone.click().prevented,false);
  assert.equal(standalone.opened.length,1);
});

test('home screen login offers a fresh start after an invalid portal callback or sign-out',async()=>{
  const invalid=await request('/auth/callback');
  assert.equal(invalid.status,401);
  const retry=await runLoginPage(invalid,{standalone:true});
  assert.match(retry.html,/ログインを確認できませんでした/);
  assert.equal(new URL(retry.href).pathname,'/auth/login');
  assert.deepEqual(retry.replaced,[]);
  assert.equal(retry.click().opened.length,1);

  const logout=await runLoginPage(await request('/auth/signed-out'),{standalone:true});
  assert.match(logout.html,/ログアウトしました/);
  assert.equal(logout.click().opened.length,1);
});

test('a completed login returns to the original portal page with a valid app session',async()=>{
  const page=await runLoginPage(await request('/auth/login?return=%2Fcontacts.html'),{standalone:true});
  const start=await request(page.click().opened[0].url);
  const central=new URL(start.headers.get('location'));
  const flow=start.headers.getSetCookie()[0].split(';')[0];
  const grant=randomBytes(32).toString('base64url');
  const session=randomBytes(32).toString('base64url');
  const callback=new URL('/auth/callback',ORIGIN);
  callback.search=new URLSearchParams({state:central.searchParams.get('state'),code:grant});
  const binding={
    admit:async()=>true,
    redeem:async(code,verifier)=>{
      assert.equal(code,grant);
      assert.equal(createHash('sha256').update(verifier).digest('base64url'),central.searchParams.get('challenge'));
      return {token:session,expires:Math.floor(Date.now()/1000)+600,returnPath:central.searchParams.get('return')};
    },
    principal:async(token)=>token===session ? {personId:'sample'} : null,
  };
  const completed=await request(callback,{binding,cookie:flow});
  assert.equal(completed.status,303);
  assert.equal(completed.headers.get('location'),'/contacts.html');
  const appCookie=completed.headers.getSetCookie()[0].split(';')[0];
  const portal=await request(completed.headers.get('location'),{binding,cookie:appCookie});
  assert.equal(await portal.text(),'Protected page');
});

test('an authenticated request serves the portal and an anonymous API request still gets 401',async()=>{
  const protectedPage=await request('/index.html',{
    cookie:'__Host-sgc_app=sample',
    binding:{admit:async()=>true,principal:async()=>({personId:'sample'})},
  });
  assert.equal(await protectedPage.text(),'Protected page');
  const anonymous=await request('/api/exhibitions');
  assert.equal(anonymous.status,401);
  assert.deepEqual(await anonymous.json(),{error:'LOGIN_REQUIRED'});
});
