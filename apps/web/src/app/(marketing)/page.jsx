import Hero from '@/components/home/Hero';
import ProductPreview from '@/components/home/product-preview/ProductPreview';
import Features from '@/components/home/Features';
import PlatformStack from '@/components/home/PlatformStack';
import Testimonials from '@/components/home/Testimonials';
import Contact from '@/components/home/Contact';

export default function HomePage() {
  return (
    <>
      <Hero />
      <ProductPreview />
      <Features />
      <Testimonials />
      <PlatformStack />
    </>
  );
}
