const login = document.querySelector('[data-home-screen-login]');
const ios = /\b(?:iPhone|iPad|iPod)\b/.test(navigator.userAgent);
const standalone = navigator.standalone === true || (ios && matchMedia('(display-mode: standalone)').matches);

if (standalone) {
  let signIn;
  login.addEventListener('click', (event) => {
    if (signIn && !signIn.closed) {
      event.preventDefault();
      return;
    }
    // Keep LINE WORKS authentication inside the Home Screen web app.
    signIn = window.open(login.href, '_blank');
    if (signIn) {
      event.preventDefault();
      signIn.opener = null;
    }
  });
} else if (login.hasAttribute('data-auto-start')) {
  location.replace(login.href);
}
