import Hero from '@/components/Hero';
import DomainsSection from '@/components/DomainsSection';
import StatsSection from '@/components/StatsSection';
import FeaturedResearch from '@/components/FeaturedResearch';
import CTASection from '@/components/CTASection';

export default function Home() {
  return (
    <>
      <Hero />
      <StatsSection />
      <DomainsSection />
      <FeaturedResearch />
      <CTASection />
    </>
  );
}
