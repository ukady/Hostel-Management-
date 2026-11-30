/* config.js - tells the frontend where the backend API lives.
   Loaded FIRST on every page (before api.js).

   LOCAL      : page opened from localhost / 127.0.0.1 / a file / a LAN IP  -> backend on port 5000
   DEPLOYED   : any other host (Netlify, Vercel, GitHub Pages, your domain)  -> PRODUCTION_API_URL

   >>> BEFORE YOU DEPLOY: set PRODUCTION_API_URL below to your deployed backend's address.
       - No trailing slash, e.g. 'https://hostel-api.onrender.com'
       - It MUST be https:// if the frontend is served over https, otherwise the browser
         blocks the requests ("mixed content").
       - On the backend host, set CORS_ORIGIN to your frontend's address (see backend .env.example).

   You can also override everything without editing this file by defining
   window.HOSTEL_API_URL in a <script> tag placed before config.js. */
(function () {
  const PRODUCTION_API_URL = 'https://hostel-amber-chi.vercel.app';
  const LOCAL_PORT = 5000;

  const host = location.hostname;
  const isFile = location.protocol === 'file:';
  const isLocalhost = host === 'localhost' || host === '127.0.0.1' || host === '[::1]';
  const isLanIp = /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host); // phone/tablet testing on the same Wi-Fi

  let base;
  if (window.HOSTEL_API_URL) {
    base = window.HOSTEL_API_URL;
  } else if (isFile || isLocalhost) {
    base = 'http://localhost:' + LOCAL_PORT;
  } else if (isLanIp) {
    base = 'http://' + host + ':' + LOCAL_PORT;
  } else {
    base = PRODUCTION_API_URL;
  }
  base = String(base).replace(/\/+$/, '');

  // Still the placeholder on a deployed site? api.js shows a clear error instead of failing mysteriously.
  const notConfigured = base.indexOf('YOUR-BACKEND-URL') !== -1;
  if (notConfigured) {
    console.error('[config] PRODUCTION_API_URL has not been set. Edit js/config.js before deploying.');
  }

  window.APP_CONFIG = {
    API_BASE: notConfigured ? '' : base,
    REQUEST_TIMEOUT_MS: 30000 // generous: free hosts can take ~30s to wake up after being idle
  };
})();
