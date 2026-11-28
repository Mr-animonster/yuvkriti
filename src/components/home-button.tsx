import { House } from "lucide-react";
import { Link } from "@tanstack/react-router";

/** Small round house icon that returns whoever is looking at the screen to the landing page. */
export function HomeButton({ className = "" }: { className?: string }) {
  return (
    <Link
      to="/"
      aria-label="Home"
      title="Back to the home screen"
      className={`inline-flex size-9 shrink-0 items-center justify-center rounded-full border border-wedding-gold/70 bg-card/85 text-maroon shadow-sm backdrop-blur-sm transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${className}`}
    >
      <House aria-hidden="true" className="size-4" />
    </Link>
  );
}
