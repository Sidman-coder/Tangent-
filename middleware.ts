import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { accessOf, gate, skipsSessionCheck } from "@/lib/auth/gate";
import { safeNext } from "@/lib/auth/safe-next";
import { clientIp } from "@/lib/auth/password";
import { ENTERED_COOKIE, entryRedirect } from "@/lib/entry";
import { RATE_LIMITS, RATE_LIMITED_MESSAGE, RateLimiter, limitKeys, limitKind, type LimitKind } from "@/lib/rate-limit";

// Runs on every app route (see matcher). Refreshes the Supabase session cookie,
// then applies lib/auth/gate.ts:
//   * /auth/*, /api/cron/*  skip the session check (they handle their own)
//   * /dev/*                development only; 404 in production
//   * signed out            pages go to /signin, APIs get 401
//   * waitlist              not on ALLOWED_EMAILS: session kept, pages go to
//                           /waitlist, APIs get 403
//   * under 13              pages go to /not-yet, APIs get 403

/** Redirect that keeps any session cookies Supabase just set or cleared. */
function withCookies<T extends NextResponse>(res: T, from: NextResponse): T {
  from.cookies.getAll().forEach((c) => res.cookies.set(c));
  return res;
}

// Bug bash Phase 2: per-student and per-IP limits (lib/rate-limit.ts).
const limiter: RateLimiter = ((globalThis as { __tangentRateLimiter?: RateLimiter }).__tangentRateLimiter ??= new RateLimiter());

/** A friendly 429 when this request is over a limit, else null (and it's counted). */
function overLimit(kind: LimitKind, who: string | null, ip: string | null): NextResponse | null {
  const r = limiter.hit(limitKeys(kind, who, ip), RATE_LIMITS[kind].windowMs);
  if (r.ok) return null;
  return NextResponse.json(
    { ok: false, code: "rate_limited", error: RATE_LIMITED_MESSAGE },
    { status: 429, headers: { "Retry-After": String(r.retryAfterSec) } }
  );
}

export async function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const kind = limitKind(request.method, pathname);
  const ip = clientIp(request.headers);
  if (kind === "auth") {
    // Sign-in routes: per email (from the JSON body) and per IP.
    const body = (await request.clone().json().catch(() => null)) as { email?: unknown } | null;
    const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() || null : null;
    const refused = overLimit("auth", email, ip);
    if (refused) return refused;
  }
  if (skipsSessionCheck(pathname)) return NextResponse.next({ request });

  const isDev = process.env.NODE_ENV === "development";
  // Local design previews (app/dev/*, sample data, no account).
  if (pathname === "/dev" || pathname.startsWith("/dev/")) {
    return isDev ? NextResponse.next({ request }) : new NextResponse("Not found", { status: 404 });
  }

  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    }
  );

  // getUser() validates the session with Supabase Auth (not just the cookie)
  // and refreshes an expired access token. Don't run code between creating the
  // client and this call.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // AI and write routes: per student and per IP, signed-in only (signed-out
  // API calls get the gate's 401 below).
  if (user && (kind === "ai" || kind === "write")) {
    const refused = overLimit(kind, user.id, ip);
    if (refused) return withCookies(refused, response);
  }

  const decision = gate({
    pathname,
    search,
    access: accessOf(user),
    isDev,
    next: safeNext(request.nextUrl.searchParams.get("next")),
  });

  switch (decision.kind) {
    case "next": {
      // Opening the app starts on the capture home; old addresses move (lib/entry.ts, B10).
      const entry = entryRedirect(pathname, request.nextUrl.searchParams, Boolean(request.cookies.get(ENTERED_COOKIE)));
      return entry ? withCookies(NextResponse.redirect(new URL(entry, request.url)), response) : response;
    }
    case "not_found":
      return new NextResponse("Not found", { status: 404 });
    case "json":
      return withCookies(NextResponse.json({ ok: false, error: decision.error }, { status: decision.status }), response);
    case "redirect":
      return withCookies(NextResponse.redirect(new URL(decision.to, request.url)), response);
    case "rewrite":
      return withCookies(NextResponse.rewrite(new URL(decision.to, request.url)), response);
  }
}

export const config = {
  matcher: [
    // Everything except Next internals and static files. The manifest is
    // fetched without cookies, so it must not be redirected to /signin.
    "/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|glb|gltf|mp3|wav|woff2?)$).*)",
  ],
};
