import TodayHome from "@/components/today/TodayHome";

// Home inside the app is Today. Opening the app (a new browser session, sign-in,
// the installed app, the end of onboarding) starts on the capture home instead:
// middleware.ts sends / to /capture until the session cookie is set
// (lib/entry.ts). Links with a query (?ask=1, ?capture=1) keep their meaning.
export default function HomePage() {
  return <TodayHome />;
}
