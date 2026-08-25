import FacultyReviewDetail from '@/components/faculty/FacultyReviewDetail';

export default async function FacultyReviewDetailPage({ params }) {
  const { id } = await params;
  return <FacultyReviewDetail submissionId={id} />;
}
