import Link from "next/link";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

/** The centered card used by log in, profile setup and password reset. */
export function AuthCard({
  children,
  footer,
  className,
}: {
  children: React.ReactNode;
  footer?: React.ReactNode;
  className?: string;
}) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center p-4">
      <Link href="/" className="mb-6 text-wordmark text-xl text-text-1">
        Command<span className="text-accent">Zone</span>
      </Link>
      <Card className={cn("w-full max-w-md p-6", className)}>{children}</Card>
      {footer}
    </main>
  );
}
