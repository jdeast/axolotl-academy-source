// Visual checks without a browser driver. `chrome --headless --screenshot` captures at the `load` event,
// before IndexedDB resolves, so the app looks blank. This server serves a page that iframes the dev server
// and loads a deliberately slow image to hold `load` open.
//
//   npm run dev -- --port 4180 --strictPort      (in one terminal)
//   node tools/shot-wrapper.cjs                   (serves on :4181)
//   chrome --headless=new --user-data-dir=<tmp> --window-size=800,1280 --hide-scrollbars \
//     --screenshot=<out.png> "http://localhost:4181/?w=800&h=1280&path=/&delay=3000"
//
// Use a fresh --user-data-dir per shot for a first-run state. To seed data, put a throwaway page in
// public/ that writes localStorage `aa:<scope>:<key>` (imported once on launch) and redirects to `/`.
const http = require('http');
const APP = process.env.APP_URL || 'http://localhost:4180';
http
  .createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    if (u.pathname === '/slow') {
      return setTimeout(() => {
        res.writeHead(200, { 'content-type': 'image/gif' });
        res.end();
      }, +(u.searchParams.get('d') || 3000));
    }
    const w = u.searchParams.get('w') || 800;
    const h = u.searchParams.get('h') || 1280;
    const path = u.searchParams.get('path') || '/';
    const delay = u.searchParams.get('delay') || 3000;
    res.writeHead(200, { 'content-type': 'text/html' });
    res.end(
      `<body style="margin:0"><iframe src="${APP}${path}" style="border:0;width:${w}px;height:${h}px"></iframe>` +
        `<img src="/slow?d=${delay}"></body>`,
    );
  })
  .listen(4181, () => console.log('shot wrapper on http://localhost:4181'));
