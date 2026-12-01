function localSignInReturn(path) {
  if (typeof path !== 'string' || !path.startsWith('/') || path.startsWith('//') || path.length > 2048 ||
      /[\\\x00-\x20#]/.test(path) || /%(?:2f|5c|0[0-9a-f]|1[0-9a-f]|7f)/i.test(path)) return '/';
  if (/^\/auth(?:\/|$)/.test(new URL(path, 'https://portal.invalid').pathname)) return '/';
  return path;
}

export function signInLocation(returnPath) {
  const path = localSignInReturn(returnPath);
  return path === '/' ? '/auth/sign-in' : '/auth/sign-in?' + new URLSearchParams({return: path});
}

export function renderPortalSignIn({portalName, returnPath, autoStart = false, assetPrefix = '', iconPath = assetPrefix + '/line-works-app-icon.svg'}) {
  const query = new URLSearchParams({return: localSignInReturn(returnPath), start: '1'});
  const loginPath = '/auth/login?' + query.toString().replaceAll('&', '&amp;');
  const html = `<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>ログイン | SGC ${portalName}</title>
<link rel="stylesheet" href="${assetPrefix}/portal.css">
<script src="${assetPrefix}/portal-home-screen-login.js" defer></script>
</head>
<body class="signed-out">
<a class="skip" href="#main">本文へ移動</a>
<header><a class="brand" href="/" aria-label="SGC ${portalName} ホーム"><img src="${assetPrefix}/company-logo.jpg" alt="SGC"><span>${portalName}</span></a></header>
<main id="main">
<h1>ログイン</h1>
<div class="system-grid">
  <a class="system-card signed-out-login" href="${loginPath}" data-home-screen-login${autoStart ? ' data-auto-start' : ''}>
    <img src="${iconPath}" width="48" height="48" alt="">
    <span class="system-copy"><strong>LINE WORKSでログイン</strong></span>
    <span class="arrow" aria-hidden="true">↗</span>
  </a>
</div>
</main>
</body>
</html>`;
  return new Response(html, {headers: {
    'cache-control': 'no-store',
    'content-type': 'text/html; charset=utf-8',
    'referrer-policy': 'no-referrer',
    'x-content-type-options': 'nosniff',
    'content-security-policy': "default-src 'none'; style-src 'self'; script-src 'self'; img-src 'self'; form-action 'none'; frame-ancestors 'none'; base-uri 'none'",
  }});
}
