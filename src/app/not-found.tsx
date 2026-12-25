import Link from "next/link";
import { Card } from "@/components/ui/card";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-lg px-4 py-12">
      <Card className="p-6 text-center">
        <h1 className="text-2xl font-bold">Page not found</h1>
        <p className="mt-2 text-sm text-[var(--muted-foreground)]">
          This product or page may have moved or is no longer listed.
        </p>
        <Link
          href="/"
          className="mt-5 inline-flex h-12 items-center justify-center rounded-lg bg-[var(--primary)] px-6 text-base font-medium text-white hover:bg-[var(--primary-hover)]"
        >
          Back to shop
        </Link>
      </Card>
    </div>
  );
}
