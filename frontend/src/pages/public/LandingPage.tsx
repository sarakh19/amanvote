import { ShieldCheck } from 'lucide-react';

export function LandingPage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col items-center justify-center gap-6 px-6 text-center">
      <ShieldCheck aria-hidden="true" className="h-16 w-16 text-secondary" />
      <h1 className="text-heading font-bold">أمان فوت</h1>
      <p className="text-voter text-primary/90">صوتك أمانة، وخصوصيتك حق.</p>
      <p lang="en" className="text-base text-primary/70">
        AmanVote — project foundation. Features are not implemented yet.
      </p>
    </main>
  );
}
