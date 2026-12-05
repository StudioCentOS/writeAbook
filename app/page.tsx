import EditorialWorkspace from '@/components/EditorialWorkspace';
import FirestoreErrorBoundary from '@/components/FirestoreErrorBoundary';

export default function HomePage() {
  return (
    <FirestoreErrorBoundary>
      <EditorialWorkspace />
    </FirestoreErrorBoundary>
  );
}
