import Footer from '@/components/layout/Footer';
import Header from '@/components/layout/Header';
import TopStrip from '@/components/layout/TopStrip';
import CursorTrail from '@/components/ui/CursorTrail';

export default function MarketingLayout({ children }) {
  return (
    <>
      <CursorTrail />
      <TopStrip />
      <Header />
      <main>{children}</main>
      <Footer />
    </>
  );
}
