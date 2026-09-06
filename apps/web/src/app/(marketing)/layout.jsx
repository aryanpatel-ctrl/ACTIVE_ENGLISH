import Footer from '@/components/layout/Footer';
import Header from '@/components/layout/Header';
import CursorTrail from '@/components/ui/CursorTrail';

export default function MarketingLayout({ children }) {
  return (
    <>
      <CursorTrail />
      <Header />
      <main>{children}</main>
      <Footer />
    </>
  );
}
