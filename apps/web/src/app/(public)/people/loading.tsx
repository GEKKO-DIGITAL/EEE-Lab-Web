import { PeopleSectionSkeleton } from "@/components/shared/skeletons";

/** `/people` redirects to Supervisors, so it shows that tab's shape. */
export default function Loading() {
  return <PeopleSectionSkeleton variant="teachers" />;
}
