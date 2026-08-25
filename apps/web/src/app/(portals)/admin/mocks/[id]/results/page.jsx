import MockResults from '@/components/admin/MockResults';

export default async function MockResultsPage({ params }) {
  const { id } = await params;
  return <MockResults key={id} mockId={id} />;
}
