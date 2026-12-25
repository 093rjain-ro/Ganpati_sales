"use client";

import { AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="mx-auto max-w-lg px-4 py-12">
      <Card className="p-6 text-center">
        <AlertCircle
          className="mx-auto h-9 w-9 text-[var(--destructive)]"
          aria-hidden="true"
        />
        <h1 className="mt-3 text-xl font-bold">Something went wrong</h1>
        <p className="mt-2 text-sm text-[var(--muted-foreground)]">
          Please try again. If the problem keeps happening, refresh the page in
          a minute.
        </p>
        <Button onClick={reset} className="mt-5">
          Try again
        </Button>
      </Card>
    </div>
  );
}
