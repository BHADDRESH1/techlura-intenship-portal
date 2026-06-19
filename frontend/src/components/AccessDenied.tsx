'use client';

import React from 'react';
import Link from 'next/link';

interface AccessDeniedProps {
  requiredRoles?: string[];
}

export default function AccessDenied({ requiredRoles }: AccessDeniedProps) {
  return (
    <div className="min-h-[60vh] flex flex-col items-center justify-center p-4">
      <div className="max-w-md w-full bg-white border border-zinc-200 rounded-3xl p-8 text-center shadow-lg space-y-6">
        <div className="mx-auto h-16 w-16 bg-red-50 rounded-2xl flex items-center justify-center text-red-500">
          <svg className="h-9 w-9" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
          </svg>
        </div>
        
        <div className="space-y-2">
          <h2 className="text-xl font-black text-zinc-900 tracking-tight">403: Access Denied</h2>
          <p className="text-sm text-zinc-500 leading-relaxed">
            Your current account credentials do not authorize access to this module. 
            {requiredRoles && requiredRoles.length > 0 && (
              <span> This page requires <strong>{requiredRoles.join(', ')}</strong> permissions.</span>
            )}
          </p>
        </div>

        <div className="pt-2 flex flex-col gap-3">
          <Link
            href="/dashboard"
            className="w-full inline-flex items-center justify-center px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold rounded-xl shadow-md transition-colors cursor-pointer"
          >
            Return to Console
          </Link>
          <Link
            href="/"
            className="w-full inline-flex items-center justify-center px-4 py-2.5 border border-zinc-200 hover:bg-zinc-50 text-zinc-700 text-sm font-semibold rounded-xl transition-colors cursor-pointer"
          >
            Back to Homepage
          </Link>
        </div>
      </div>
    </div>
  );
}
