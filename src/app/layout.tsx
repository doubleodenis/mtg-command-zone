import type { Metadata } from "next";
import { Barlow, Chakra_Petch, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { Providers } from "@/components/providers";
import { createClient } from "@/lib/supabase/server";
import { Footer } from "@/components/layout/footer";
import { FeedbackWidget } from "@/components/feedback";

const chakraPetch = Chakra_Petch({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-display',
  display: 'swap',
})

const barlow = Barlow({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-body',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500'],
  variable: '--font-data',
  display: 'swap',
})

export const metadata: Metadata = {
  title: "CommandZone — Commander Tracker",
  description: "Ratings and stats for your Magic: The Gathering Commander pod",
  keywords: ["MTG", "Magic The Gathering", "Commander", "EDH", "match tracker", "stats"],
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  return (
    <html lang="en" className="dark">
      <body className={`${barlow.variable} ${chakraPetch.variable} ${jetbrainsMono.variable} font-body antialiased bg-bg-base text-text-1 min-h-screen flex flex-col`}>
        <Providers userId={user?.id}>
          <div className="relative isolate flex-1 flex flex-col">
            {/* A layer of its own: a blur on the wrapper would stop cards
                inside it from blurring the page art behind them */}
            <div
              aria-hidden
              className="pointer-events-none absolute inset-0 -z-10 bg-black/30 backdrop-blur-[2px]"
            />
            {children}
          </div>
          <Footer />
          <FeedbackWidget
            defaultEmail={user?.email ?? null}
            defaultName={user?.user_metadata?.full_name ?? user?.user_metadata?.name ?? null}
          />
        </Providers>
      </body>
    </html>
  );
}
