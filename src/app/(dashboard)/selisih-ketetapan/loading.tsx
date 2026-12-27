import { Skeleton } from "@/components/ui/skeleton";

export default function SelisihKetetapanLoading() {
  return (
    <div className="mx-auto max-w-6xl space-y-6 animate-in fade-in duration-500">
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <Skeleton className="h-8 w-8 rounded-lg" />
          <Skeleton className="h-8 w-72" />
        </div>
        <Skeleton className="h-4 w-96" />
      </div>
      <div className="overflow-hidden rounded-3xl border border-zinc-100 bg-white shadow-sm dark:border-zinc-900 dark:bg-zinc-950">
        <div className="border-b border-zinc-50 px-6 pt-6 pb-5 dark:border-zinc-900/50">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="mt-2 h-3 w-56" />
        </div>
        <div className="divide-y divide-zinc-50 dark:divide-zinc-900/50">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="flex items-center gap-4 px-6 py-4">
              <Skeleton className="h-4 w-48" />
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-4 w-24" />
              <Skeleton className="ml-auto h-9 w-44 rounded-lg" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
