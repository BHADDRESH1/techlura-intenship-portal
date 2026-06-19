'use client';

export function TableSkeleton({ rows = 5, cols = 4 }: { rows?: number; cols?: number }) {
  return (
    <div className="w-full bg-white rounded-xl border border-zinc-200 overflow-hidden animate-pulse">
      <div className="h-12 bg-zinc-50 border-b border-zinc-200 flex items-center px-6 gap-4">
        {Array.from({ length: cols }).map((_, i) => (
          <div key={i} className="h-4 bg-zinc-200 rounded-md flex-1" />
        ))}
      </div>
      <div className="divide-y divide-zinc-100">
        {Array.from({ length: rows }).map((_, r) => (
          <div key={r} className="h-16 flex items-center px-6 gap-4">
            {Array.from({ length: cols }).map((_, c) => (
              <div key={c} className="h-3.5 bg-zinc-100 rounded-md flex-1" />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export function CardSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="bg-white border border-zinc-200 rounded-xl p-6 space-y-4 animate-pulse">
          <div className="flex justify-between items-start">
            <div className="h-5 bg-zinc-200 rounded-md w-2/3" />
            <div className="h-5 bg-zinc-100 rounded-full w-12" />
          </div>
          <div className="space-y-2">
            <div className="h-3.5 bg-zinc-100 rounded-md w-full" />
            <div className="h-3.5 bg-zinc-100 rounded-md w-5/6" />
          </div>
          <div className="pt-4 border-t border-zinc-100 flex justify-between items-center">
            <div className="h-3 bg-zinc-100 rounded-md w-1/3" />
            <div className="h-3 bg-zinc-200 rounded-md w-1/4" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function StatsSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="bg-white border border-zinc-200 rounded-xl p-5 flex items-center space-x-4 animate-pulse">
          <div className="p-3 bg-zinc-100 rounded-lg h-12 w-12" />
          <div className="space-y-2 flex-1">
            <div className="h-3 bg-zinc-100 rounded-md w-1/2" />
            <div className="h-6 bg-zinc-200 rounded-md w-3/4" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function DetailSkeleton() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="bg-white border border-zinc-200 rounded-xl p-6 space-y-4">
        <div className="h-6 bg-zinc-200 rounded-md w-1/3" />
        <div className="h-4 bg-zinc-100 rounded-md w-1/2" />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white border border-zinc-200 rounded-xl p-6 space-y-6">
          <div className="space-y-3">
            <div className="h-4 bg-zinc-200 rounded-md w-1/4" />
            <div className="h-3.5 bg-zinc-100 rounded-md w-full" />
            <div className="h-3.5 bg-zinc-100 rounded-md w-full" />
            <div className="h-3.5 bg-zinc-100 rounded-md w-4/5" />
          </div>
          <div className="space-y-3 pt-6 border-t border-zinc-100">
            <div className="h-4 bg-zinc-200 rounded-md w-1/3" />
            <div className="h-8 bg-zinc-100 rounded-md w-full" />
            <div className="h-8 bg-zinc-100 rounded-md w-full" />
          </div>
        </div>
        <div className="bg-white border border-zinc-200 rounded-xl p-6 space-y-4">
          <div className="h-4 bg-zinc-200 rounded-md w-1/2" />
          <div className="space-y-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="flex justify-between py-2 border-b border-zinc-100">
                <div className="h-3 bg-zinc-100 rounded-md w-1/3" />
                <div className="h-3 bg-zinc-200 rounded-md w-1/4" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
