// Password gate for pages under /share/. Each shared page has its own password.
// Only a salted SHA-256 hash of each password is stored here, never the password itself.
// To add a share: put the page at share/<name>.html, then add an entry below with a new salt and hash:
//   python3 -c "import hashlib;print(hashlib.sha256(b'<salt>:<password>').hexdigest())"
// To revoke a share: delete its entry. Visitors see the browser's own sign-in prompt; any user name works.

const SHARES = {
  'jobs-analysis': { salt: '4c5e54798b56e3f7', hash: '65ee0deaa51a6b11a19a0c4da95ef45a2a455d7c6c4a8a67057429d15275d3f1' },
};

export const config = { matcher: ['/share/:path*'] };

async function sha256(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
}

function same(a, b) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

function ask(name) {
  return new Response('This page is private. Ask ObservedFlow for the password.', {
    status: 401,
    headers: {
      'WWW-Authenticate': `Basic realm="ObservedFlow share: ${name}", charset="UTF-8"`,
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex, nofollow',
    },
  });
}

export default async function middleware(request) {
  const path = new URL(request.url).pathname;
  const name = path.replace(/^\/share\/?/, '').replace(/\.html$/, '').split('/')[0];
  const share = SHARES[name];
  if (!share) return new Response('Not found', { status: 404, headers: { 'Cache-Control': 'no-store' } });
  const auth = request.headers.get('authorization') || '';
  if (auth.startsWith('Basic ')) {
    let decoded = '';
    try { decoded = atob(auth.slice(6)); } catch (e) { return ask(name); }
    const pw = decoded.slice(decoded.indexOf(':') + 1);
    if (same(await sha256(share.salt + ':' + pw), share.hash)) {
      // continue to the static page
      return new Response(null, { headers: { 'x-middleware-next': '1' } });
    }
  }
  return ask(name);
}
