import type { Metadata } from "next";
import { ReadsTheRoom } from "@/components/ReadsTheRoom";
import { BetweenYouTwo, FinalCta, Hero, LanguageMarquee, NotEvenUs, Remembers } from "@/components/Sections";
import { WaitlistProvider } from "@/components/Waitlist";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  alternates: { canonical: site.url },
};

const website = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: site.name,
  alternateName: "Oye Sun",
  url: site.url,
};

export default function Home() {
  return (
    <WaitlistProvider>
      <main>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(website).replace(/</g, "\\u003c") }} />
        <Hero />
        <LanguageMarquee />
        <ReadsTheRoom />
        <Remembers />
        <NotEvenUs />
        <BetweenYouTwo />
        <FinalCta />
      </main>
    </WaitlistProvider>
  );
}
