import Hero from '@/components/home/Hero';
import ProductPreview from '@/components/home/product-preview/ProductPreview';
import Features from '@/components/home/Features';
import PlatformStack from '@/components/home/PlatformStack';

export default function HomePage() {
  return (
    <>
      <Hero />
      <ProductPreview />
      <Features />
      <PlatformStack />
    </>
  );
}
