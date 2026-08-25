import Contact from '@/components/home/Contact';
import Features from '@/components/home/Features';
import Hero from '@/components/home/Hero';
import PlatformStack from '@/components/home/PlatformStack';
import ProductPreview from '@/components/home/product-preview/ProductPreview';
import Testimonials from '@/components/home/Testimonials';

export default function HomePage() {
  return (
    <>
      <Hero />
      <ProductPreview />
      <Features />
      <PlatformStack />
      <Testimonials />
      <Contact />
    </>
  );
}
