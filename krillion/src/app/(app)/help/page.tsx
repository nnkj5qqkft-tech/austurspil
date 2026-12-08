import type { Metadata } from "next";
import Link from "next/link";
import { Kbd } from "@/components/ui";

export const metadata: Metadata = { title: "Help & Support" };

const FAQ: { id: string; q: string; a: React.ReactNode }[] = [
  { id: "statuses", q: "What do the library statuses mean?", a: <>Want to Play, Playing, Completed (finished the main story), Fully Completed (100%), On Hold, Dropped, Replaying and Owned (you own it but haven&apos;t started). Want to Play, Owned and On Hold games make up your <Link href="/backlog" className="text-accent">backlog</Link>.</> },
  { id: "ratings", q: "How do ratings work?", a: <>You rate from 1 to 10 in half-point steps, with optional category scores. The community score on a game page is the average of Krillion members&apos; ratings only. Critic scores are Metacritic numbers supplied by RAWG. You can show scores out of 5 or 100 in Settings → Gaming.</> },
  { id: "data", q: "Where does game information come from?", a: <>Game details, artwork, screenshots, trailers and release dates come from <a className="text-accent" href="https://rawg.io" target="_blank" rel="noreferrer">RAWG</a>. Prices, languages, controller and accessibility information come from the public Steam store when a game is sold there. We never fill in missing information — if a source doesn&apos;t have it, we say so.</> },
  { id: "privacy", q: "Who can see my library and activity?", a: <>You choose in <Link href="/settings?tab=privacy" className="text-accent">Settings → Privacy</Link>: everyone, friends only, or only you — separately for your profile, library, activity and statistics. Library notes are always private. Accounts for people under 18 start friends-only.</> },
  { id: "friends", q: "What's the difference between following and friends?", a: <>Following shows someone&apos;s activity in your feed and needs no approval. Friends is mutual: friends can see friends-only content and collaborate on collections.</> },
  { id: "spoilers", q: "How do I hide spoilers?", a: <>Wrap text in double bars, like <code className="rounded bg-bg-2 px-1">||this||</code>, or mark a whole review as containing spoilers. Readers click to reveal.</> },
  { id: "account", q: "I forgot my password", a: <>This Krillion server doesn&apos;t send email, so there&apos;s no self-service reset. Ask an administrator: they can help you regain access. If you&apos;re signed in elsewhere, change your password in Settings → Account.</> },
  { id: "report", q: "How do I report something?", a: <>Use the Report option on any review, comment, discussion, collection, activity or profile. Moderators review reports and can hide content or suspend accounts. You can also block or mute people from their profile.</> },
  { id: "export", q: "Can I export my data?", a: <>Yes. Download your library as CSV or JSON from the Library page, or everything Krillion stores about you from Settings → Account.</> },
];

const SHORTCUTS: [React.ReactNode, string][] = [
  [<><Kbd>⌘</Kbd>/<Kbd>Ctrl</Kbd> <Kbd>K</Kbd></>, "Open search"],
  [<Kbd key="s">/</Kbd>, "Open search"],
  [<Kbd key="b">[</Kbd>, "Collapse or expand the sidebar"],
  [<><Kbd>g</Kbd> <Kbd>h</Kbd></>, "Go home"],
  [<><Kbd>g</Kbd> <Kbd>d</Kbd></>, "Go to Discover"],
  [<><Kbd>g</Kbd> <Kbd>l</Kbd></>, "Go to your library"],
  [<><Kbd>g</Kbd> <Kbd>b</Kbd></>, "Go to your backlog"],
  [<><Kbd>g</Kbd> <Kbd>w</Kbd></>, "Go to your wishlist"],
  [<><Kbd>g</Kbd> <Kbd>s</Kbd></>, "Go to statistics"],
  [<><Kbd>g</Kbd> <Kbd>a</Kbd></>, "Go to the activity feed"],
  [<><Kbd>←</Kbd> <Kbd>→</Kbd></>, "Browse screenshots in the media viewer"],
];

export default function HelpPage() {
  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="text-2xl font-semibold tracking-tight">Help & Support</h1>
      <p className="mt-1 text-sm text-muted">Answers to common questions, keyboard shortcuts and community guidelines.</p>
      <section className="mt-8">
        <h2 className="mb-3 text-[15px] font-semibold">Frequently asked questions</h2>
        <div className="divide-y divide-line rounded-xl border border-line bg-card">
          {FAQ.map((f) => (
            <details key={f.id} id={f.id} className="group px-4 py-3 [&_summary::-webkit-details-marker]:hidden">
              <summary className="flex cursor-pointer items-center justify-between text-sm font-medium">{f.q}<span className="text-subtle transition-transform group-open:rotate-45">+</span></summary>
              <div className="mt-2 text-sm leading-relaxed text-muted">{f.a}</div>
            </details>
          ))}
        </div>
      </section>
      <section className="mt-10">
        <h2 className="mb-3 text-[15px] font-semibold">Keyboard shortcuts</h2>
        <ul className="divide-y divide-line rounded-xl border border-line bg-card">
          {SHORTCUTS.map(([k, d], i) => <li key={i} className="flex items-center justify-between px-4 py-2.5 text-sm"><span className="text-muted">{d}</span><span className="flex items-center gap-1">{k}</span></li>)}
        </ul>
      </section>
      <section className="mt-10" id="guidelines">
        <h2 className="mb-3 text-[15px] font-semibold">Community guidelines</h2>
        <ul className="list-disc space-y-1.5 pl-5 text-sm text-muted">
          <li>Review the game, not the people who play it. No harassment, hate speech or threats.</li>
          <li>Mark spoilers. Story twists and endings go behind <code className="rounded bg-bg-2 px-1">||spoiler tags||</code>.</li>
          <li>No spam, advertising, or posting the same thing repeatedly. Posting is rate-limited.</li>
          <li>Keep it honest. Don&apos;t post fake reviews or try to manipulate ratings.</li>
          <li>No sexual content involving minors, and no explicit content anywhere on Krillion.</li>
        </ul>
      </section>
      <section className="mt-10 rounded-xl border border-line bg-card p-5 text-sm">
        <h2 className="text-[15px] font-semibold">Still need help?</h2>
        <p className="mt-1 text-muted">Krillion is run by its administrators. Report a problem using the Report option on the content involved, or contact your server&apos;s administrator.</p>
      </section>
    </div>
  );
}
