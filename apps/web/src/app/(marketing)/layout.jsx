import Footer from '@/components/layout/Footer';
import Header from '@/components/layout/Header';
import TopStrip from '@/components/layout/TopStrip';

export default function MarketingLayout({ children }) {
  return (
    <>
      <TopStrip />
      <Header />
      <main>{children}</main>
      <Footer />
    </>
  );
}
