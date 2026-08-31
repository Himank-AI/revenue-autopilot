import Link from "next/link";

import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 px-6">
      <p className="font-mono text-xs uppercase tracking-[0.2em] text-muted-foreground">404</p>
      <h1 className="font-display text-3xl">This desk does not exist.</h1>
      <Button asChild>
        <Link href="/dashboard">Back to command</Link>
      </Button>
    </main>
  );
}
