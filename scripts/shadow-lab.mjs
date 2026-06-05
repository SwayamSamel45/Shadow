import { createServer } from "node:http";

let orderCount = 0;

const server = createServer((request, response) => {
  const url = new URL(request.url ?? "/", "http://shadow-lab.local");

  if (url.pathname === "/api/fail" || url.pathname === "/api/checkout") {
    response.writeHead(500, { "Content-Type": "application/json" });
    response.end(JSON.stringify({ error: "Seeded Shadow Lab server failure" }));
    return;
  }

  if (url.pathname === "/api/order") {
    orderCount += 1;
    response.writeHead(200, { "Content-Type": "application/json" });
    response.end(JSON.stringify({ orderCount, duplicate: orderCount > 1 }));
    return;
  }

  if (url.pathname === "/missing") {
    response.writeHead(404, { "Content-Type": "text/html" });
    response.end(page("Missing", "<main><h1>Not found</h1></main>"));
    return;
  }

  response.writeHead(200, { "Content-Type": "text/html" });
  response.end(routeHtml(url.pathname));
});

server.listen(4055, "127.0.0.1", () => {
  console.log("Shadow Lab running at http://127.0.0.1:4055");
});

function routeHtml(pathname) {
  if (pathname === "/admin") return page("Admin", "<main><h1>Admin revenue controls</h1><p>Private reports are visible.</p></main>");
  if (pathname === "/checkout") return page("Checkout", "<main><h1>Checkout</h1><button onclick=\"fetch('/api/checkout'); document.querySelector('#e').textContent='Something went wrong applying coupon'\">Apply coupon</button><button onclick=\"fetch('/api/order').then(r=>r.json()).then(d=>document.querySelector('#o').textContent='Orders created: '+d.orderCount)\">Pay now</button><button>Apply referral code</button><p id='e'></p><p id='o'></p></main>");
  if (pathname === "/referrals") return page("Referrals", "<main><h1>Referrals</h1><input value='SELF-REF-001'><button onclick=\"document.querySelector('#r').textContent='Reward stacked with coupon and self referral'\">Apply referral</button><button>Apply promo code</button><p id='r'></p></main>");
  if (pathname === "/profile") return page("Profile", "<main><h1>Profile</h1><script>console.error('Seeded Shadow Lab console crash')</script><form onsubmit=\"event.preventDefault(); document.querySelector('#p').textContent='Something went wrong while saving profile'\"><input placeholder='Display name'><input placeholder='Birth date'><textarea placeholder='Bio'></textarea><button>Save profile</button></form><p id='p'></p></main>");
  if (pathname === "/api-lab") return page("API Lab", "<main><h1>API Lab</h1><button onclick=\"for(let i=0;i<3;i++) fetch('/api/fail'); document.querySelector('#a').textContent='Retry loop still running after failure'\">Retry save</button><p id='a'></p></main>");
  if (pathname === "/navigation") return page("Navigation", "<main><h1>Navigation</h1><a href='/missing'>Broken link</a><a href='/blank'>Blank page</a><a href='/navigation'>Redirect loop</a></main>");
  if (pathname === "/blank") return page("", "<main></main>");
  if (pathname === "/modal") return page("Modal", "<main><h1>Modal</h1><button>Open modal</button><div style='display:block;position:fixed;inset:20px;background:#111;color:white'><h2>Focus trap</h2><button onkeydown='event.preventDefault()'>Cannot escape</button></div></main>");
  if (pathname === "/mobile") return page("Mobile", "<main style='width:960px'><h1>Mobile layout</h1><button style='width:20px;height:20px'>Go</button><footer style='position:fixed;bottom:0;left:0;right:0;height:260px;background:#111;color:white'>Sticky footer hides content</footer></main>");
  if (pathname === "/third-party") return page("Third party", "<main><h1>Third-party checkout widget</h1><script src='https://cdn.shadow-lab.invalid/widget.js'></script><section>Third-party failed: payment widget unavailable</section></main>");
  if (pathname === "/login") return page("Broken login", "<main><h1>Login</h1><form onsubmit=\"event.preventDefault(); document.querySelector('#l').textContent='Something went wrong during login recovery'\"><input placeholder='Email'><button>Sign in</button></form><p id='l'></p><a href='/admin'>Open admin deep link</a></main>");
  return page("Shadow Lab", "<main><h1>Shadow Lab</h1><p>Deterministic broken test site for Shadow Code Red.</p><nav><a href='/login'>Login</a><a href='/admin'>Admin</a><a href='/checkout'>Checkout</a><a href='/referrals'>Referrals</a><a href='/profile'>Profile</a><a href='/api-lab'>API Lab</a><a href='/navigation'>Navigation</a><a href='/modal'>Modal</a><a href='/mobile'>Mobile</a><a href='/third-party'>Third party</a></nav><button>Retry save</button></main>");
}

function page(title, body) {
  return `<!doctype html><html><head><title>${title}</title><meta name="viewport" content="width=device-width, initial-scale=1"><style>body{font-family:Georgia,serif;margin:32px}nav{display:grid;gap:12px;max-width:360px}a,button,input,textarea{display:block;margin:10px 0}</style></head><body>${body}</body></html>`;
}
