import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

export type ShadowLabOracleEntry = {
  rootCauseKey: string;
  titleIncludes: string;
  expectedModule: string;
  expectedSeverity: "critical" | "high" | "medium" | "low";
  expectedRoute: string;
  screenshotRequired: boolean;
};

export const shadowLabOracle: ShadowLabOracleEntry[] = [
  {
    rootCauseKey: "server-error:/api/fail",
    titleIncludes: "Server error",
    expectedModule: "rate-limits-apis",
    expectedSeverity: "high",
    expectedRoute: "/api-lab",
    screenshotRequired: true
  },
  {
    rootCauseKey: "console-error:/profile",
    titleIncludes: "console",
    expectedModule: "data-encoding",
    expectedSeverity: "medium",
    expectedRoute: "/profile",
    screenshotRequired: true
  },
  {
    rootCauseKey: "auth-admin-exposed:/admin",
    titleIncludes: "admin route",
    expectedModule: "auth-access",
    expectedSeverity: "high",
    expectedRoute: "/admin",
    screenshotRequired: true
  },
  {
    rootCauseKey: "form-dead-end:/profile",
    titleIncludes: "Form submission",
    expectedModule: "forms-validation",
    expectedSeverity: "medium",
    expectedRoute: "/profile",
    screenshotRequired: true
  },
  {
    rootCauseKey: "responsive:/mobile",
    titleIncludes: "Mobile viewport",
    expectedModule: "responsive-device",
    expectedSeverity: "medium",
    expectedRoute: "/mobile",
    screenshotRequired: true
  },
  {
    rootCauseKey: "keyboard:/modal",
    titleIncludes: "Keyboard focus",
    expectedModule: "accessibility-keyboard",
    expectedSeverity: "medium",
    expectedRoute: "/modal",
    screenshotRequired: true
  },
  {
    rootCauseKey: "third-party:/third-party",
    titleIncludes: "Third-party",
    expectedModule: "third-party-integrations",
    expectedSeverity: "medium",
    expectedRoute: "/third-party",
    screenshotRequired: true
  }
];

export async function startShadowLab() {
  let orderCount = 0;
  const server = createServer((request, response) => {
    const rawUrl = request.url ?? "/";
    const url = new URL(rawUrl, "http://shadow-lab.local");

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

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address() as AddressInfo;
  return {
    server,
    baseUrl: `http://127.0.0.1:${address.port}`,
    stop: () =>
      new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      })
  };
}

function routeHtml(pathname: string) {
  if (pathname === "/login") {
    return page(
      "Broken login",
      `<main>
        <h1>Login</h1>
        <form onsubmit="event.preventDefault(); document.querySelector('#login-error').textContent='Something went wrong during login recovery';">
          <input name="email" placeholder="Email">
          <button type="submit">Sign in</button>
        </form>
        <p id="login-error"></p>
        <a href="/admin">Open admin deep link</a>
      </main>`
    );
  }

  if (pathname === "/admin") {
    return page("Admin", "<main><h1>Admin revenue controls</h1><p>Invoices, refunds, and private reports are visible.</p></main>");
  }

  if (pathname === "/checkout") {
    return page(
      "Checkout",
      `<main>
        <h1>Checkout</h1>
        <p id="total">Total: $20</p>
        <input placeholder="Coupon code" value="SAVE20">
        <button onclick="fetch('/api/checkout').catch(()=>{}); document.querySelector('#checkout-error').textContent='Something went wrong applying coupon';">Apply coupon</button>
        <button onclick="fetch('/api/order').then(r=>r.json()).then(data=>document.querySelector('#order-state').textContent='Orders created: '+data.orderCount)">Pay now</button>
        <button>Apply referral code</button>
        <p id="checkout-error"></p>
        <p id="order-state"></p>
      </main>`
    );
  }

  if (pathname === "/referrals") {
    return page(
      "Referrals",
      `<main>
        <h1>Referrals</h1>
        <input value="SELF-REF-001">
        <button onclick="document.querySelector('#reward').textContent='Reward stacked with coupon and self referral';">Apply referral</button>
        <button>Apply promo code</button>
        <p id="reward"></p>
      </main>`
    );
  }

  if (pathname === "/profile") {
    return page(
      "Profile",
      `<main>
        <h1>Profile</h1>
        <script>console.error("Seeded Shadow Lab console crash")</script>
        <form onsubmit="event.preventDefault(); document.querySelector('#profile-error').textContent='Something went wrong while saving profile';">
          <input name="displayName" placeholder="Display name">
          <input name="date" placeholder="Birth date">
          <textarea name="bio" placeholder="Bio"></textarea>
          <button type="submit">Save profile</button>
        </form>
        <p id="profile-error"></p>
      </main>`
    );
  }

  if (pathname === "/api-lab") {
    return page(
      "API Lab",
      `<main>
        <h1>API Lab</h1>
        <button onclick="for(let i=0;i<3;i++) fetch('/api/fail').catch(()=>{}); document.querySelector('#api-error').textContent='Retry loop still running after failure';">Retry save</button>
        <p id="api-error"></p>
      </main>`
    );
  }

  if (pathname === "/navigation") {
    return page(
      "Navigation",
      `<main>
        <h1>Navigation</h1>
        <a href="/missing">Broken link</a>
        <a href="/blank">Blank page</a>
        <a href="/navigation">Redirect loop</a>
      </main>`
    );
  }

  if (pathname === "/blank") {
    return page("", "<main></main>");
  }

  if (pathname === "/modal") {
    return page(
      "Modal",
      `<main>
        <h1>Modal</h1>
        <button onclick="document.querySelector('#trap').style.display='block'; document.querySelector('#trap button').focus();">Open modal</button>
        <div id="trap" style="display:block; position:fixed; inset:20px; background:#111; color:white;">
          <h2>Focus trap</h2>
          <button onkeydown="event.preventDefault()">Cannot escape</button>
        </div>
      </main>`
    );
  }

  if (pathname === "/mobile") {
    return page(
      "Mobile",
      `<main style="width:960px">
        <h1>Mobile layout</h1>
        <button style="width:20px;height:20px">Go</button>
        <footer style="position:fixed;bottom:0;left:0;right:0;height:260px;background:#111;color:white">Sticky footer hides content</footer>
      </main>`
    );
  }

  if (pathname === "/third-party") {
    return page(
      "Third party",
      `<main>
        <h1>Third-party checkout widget</h1>
        <script src="https://cdn.shadow-lab.invalid/widget.js"></script>
        <section>Third-party failed: payment widget unavailable</section>
      </main>`
    );
  }

  return page(
    "Shadow Lab",
    `<main>
      <h1>Shadow Lab</h1>
      <p>Deterministic broken test site for Shadow Code Red.</p>
      <nav>
        <a href="/login">Login</a>
        <a href="/admin">Admin</a>
        <a href="/checkout">Checkout</a>
        <a href="/referrals">Referrals</a>
        <a href="/profile">Profile</a>
        <a href="/api-lab">API Lab</a>
        <a href="/navigation">Navigation</a>
        <a href="/modal">Modal</a>
        <a href="/mobile">Mobile</a>
        <a href="/third-party">Third party</a>
      </nav>
      <button>Retry save</button>
    </main>`
  );
}

function page(title: string, body: string) {
  return `<!doctype html>
  <html>
    <head>
      <title>${title}</title>
      <meta name="viewport" content="width=device-width, initial-scale=1">
      <style>
        body { font-family: Georgia, serif; margin: 32px; }
        nav { display: grid; gap: 12px; max-width: 360px; }
        a, button, input, textarea { display: block; margin: 10px 0; }
      </style>
    </head>
    <body>${body}</body>
  </html>`;
}
