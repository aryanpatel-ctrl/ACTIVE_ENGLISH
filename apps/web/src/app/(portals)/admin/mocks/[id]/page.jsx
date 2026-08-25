import MockBuilder from '@/components/admin/MockBuilder';

export default async function EditMockTestPage({ params }) {
  const { id } = await params;
  return <MockBuilder mockId={id} />;
}
