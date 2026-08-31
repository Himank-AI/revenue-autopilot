import { Skeleton } from "@/components/ui/states";

export default function Loading() {
  return (
    <div className="space-y-4 p-6">
      <Skeleton className="h-10 w-64" />
      <div className="grid gap-3 md:grid-cols-4">
        <Skeleton className="h-24" />
        <Skeleton className="h-24" />
        <Skeleton className="h-24" />
        <Skeleton className="h-24" />
      </div>
      <Skeleton className="h-72" />
    </div>
  );
}
