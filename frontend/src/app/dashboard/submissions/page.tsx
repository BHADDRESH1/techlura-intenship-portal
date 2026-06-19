'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useState } from 'react';
import { TableSkeleton } from '@/components/Skeleton';
import EmptyState from '@/components/EmptyState';

interface Role {
  name: string;
}

interface User {
  id: string;
  email: string;
  full_name?: string;
  role?: Role;
}

interface Task {
  id: string;
  title: string;
  program?: {
    title: string;
  };
}

interface Intern {
  id: string;
  full_name?: string;
  email: string;
}

interface Submission {
  id: string;
  submission_url: string;
  grade: string | null;
  feedback: string | null;
  status: string;
  created_at: string;
  task?: Task;
  user?: Intern;
}

import AccessDenied from '@/components/AccessDenied';

const GRADES = ['A+', 'A', 'B+', 'B', 'C', 'F'];

export default function SubmissionsHub() {
  const queryClient = useQueryClient();
  const [selectedSub, setSelectedSub] = useState<Submission | null>(null);
  const [grade, setGrade] = useState('A+');
  const [feedback, setFeedback] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Fetch logged in user to check roles
  const { data: user } = useQuery<User>({
    queryKey: ['me'],
    queryFn: async () => {
      const response = await api.get('/users/me');
      return response.data?.data;
    },
  });

  const isPrivileged = user?.role?.name === 'admin' || user?.role?.name === 'super_admin' || user?.role?.name === 'hr' || user?.role?.name === 'mentor';

  // Fetch all submissions
  const { data: submissions = [], isLoading, error } = useQuery<Submission[]>({
    queryKey: ['admin-submissions-all'],
    queryFn: async () => {
      const response = await api.get('/tasks/submissions/list');
      return response.data?.data?.items || [];
    },
    enabled: isPrivileged,
  });

  // Grade submission mutation
  const gradeMutation = useMutation({
    mutationFn: async ({ subId, grade, feedback }: { subId: string; grade: string; feedback: string }) => {
      const response = await api.put(`/tasks/submissions/${subId}/grade`, {
        grade,
        feedback,
      });
      return response.data?.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-submissions-all'] });
      setSelectedSub(null);
      setGrade('A+');
      setFeedback('');
      setErrorMsg('');
    },
    onError: (err: any) => {
      setErrorMsg(err.response?.data?.message || err.response?.data?.detail || 'Failed to submit grade.');
    },
  });

  const handleGradeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedSub) {
      gradeMutation.mutate({ subId: selectedSub.id, grade, feedback });
    }
  };

  if (!isPrivileged) {
    return <AccessDenied requiredRoles={['mentor', 'admin', 'hr']} />;
  }

  return (
    <div className="space-y-6">
      
      {/* Header card */}
      <div className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm flex flex-col sm:flex-row justify-between items-center">
        <div>
          <h2 className="text-xl font-bold text-gray-900">Grading Hub</h2>
          <p className="text-xs text-gray-400 mt-1">Review and grade deliverables submitted by interns in active tracks.</p>
        </div>
      </div>

      {/* Submissions list */}
      {isLoading ? (
        <TableSkeleton rows={5} cols={6} />
      ) : error ? (
        <div className="bg-white rounded-2xl border border-red-200 p-8 text-center text-red-500 font-semibold shadow-xs">
          Failed to retrieve submissions. Verify backend service.
        </div>
      ) : submissions.length === 0 ? (
        <EmptyState
          title="No Project Submissions"
          description="There are currently no capstone projects or learning tasks awaiting review."
          icon="clipboard"
        />
      ) : (
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-100 text-left">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Intern</th>
                  <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Task Assignment</th>
                  <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Submission Link</th>
                  <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Submitted On</th>
                  <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Status</th>
                  <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 text-sm">
                {submissions.map((sub) => (
                  <tr key={sub.id} className="hover:bg-gray-50 transition-colors">
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="font-bold text-gray-900">{sub.user?.full_name || 'Intern graduate'}</div>
                      <div className="text-xs text-gray-400">{sub.user?.email}</div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="font-semibold text-gray-700">{sub.task?.title}</div>
                      <div className="text-[10px] bg-blue-50 text-blue-700 font-bold px-1.5 py-0.5 rounded inline-block mt-0.5 uppercase tracking-wide">
                        {sub.task?.program?.title}
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <a
                        href={sub.submission_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-blue-600 hover:text-blue-800 text-xs font-bold flex items-center gap-1"
                      >
                        <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                        </svg>
                        Open Repository
                      </a>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-xs text-gray-500">
                      {new Date(sub.created_at).toLocaleDateString()}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        sub.status === 'Gradaded' ? 'bg-green-50 text-green-700 border border-green-200' : 'bg-blue-50 text-blue-700 border border-blue-200'
                      }`}>
                        {sub.status === 'Gradaded' ? `Graded: ${sub.grade}` : 'Submitted'}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <button
                        onClick={() => {
                          setSelectedSub(sub);
                          setGrade(sub.grade || 'A+');
                          setFeedback(sub.feedback || '');
                          setErrorMsg('');
                        }}
                        className="px-3 py-1 bg-[#0B5ED7] hover:bg-[#1E88E5] text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                      >
                        {sub.status === 'Gradaded' ? 'Edit Grade' : 'Grade work'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Grading Modal Dialog */}
      {selectedSub && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-gray-500 bg-opacity-75 transition-opacity" onClick={() => setSelectedSub(null)}></div>
          <div className="bg-white rounded-2xl border border-gray-200 shadow-xl overflow-hidden max-w-md w-full z-10">
            <form onSubmit={handleGradeSubmit}>
              <div className="p-6 border-b border-gray-100 flex justify-between items-center">
                <h3 className="text-lg font-bold text-gray-900">Grade Assignment Deliverable</h3>
                <button type="button" onClick={() => setSelectedSub(null)} className="text-gray-400 hover:text-gray-600">
                  <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>

              <div className="p-6 space-y-4">
                <div className="bg-zinc-50 p-4 rounded-xl border border-zinc-200/50 text-xs space-y-1">
                  <div>Intern: <strong className="text-gray-900">{selectedSub.user?.full_name}</strong></div>
                  <div>Task: <strong className="text-gray-900">{selectedSub.task?.title}</strong></div>
                  <div>
                    Deliverable: <a href={selectedSub.submission_url} target="_blank" rel="noopener noreferrer" className="text-blue-600 font-bold underline select-all">{selectedSub.submission_url}</a>
                  </div>
                </div>

                {errorMsg && <div className="bg-red-50 text-red-600 p-3 rounded-lg text-xs font-semibold">{errorMsg}</div>}

                <div>
                  <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1">Select Grade</label>
                  <select
                    value={grade}
                    onChange={(e) => setGrade(e.target.value)}
                    className="w-full px-3 py-2.5 border border-gray-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                  >
                    {GRADES.map((g) => (
                      <option key={g} value={g}>{g}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1">Mentor Feedback</label>
                  <textarea
                    rows={4}
                    value={feedback}
                    onChange={(e) => setFeedback(e.target.value)}
                    placeholder="Provide constructive feedback, suggestions for refactoring, or commendations..."
                    className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none"
                  />
                </div>
              </div>

              <div className="p-6 border-t border-gray-100 flex gap-4 bg-gray-50">
                <button
                  type="button"
                  onClick={() => setSelectedSub(null)}
                  className="w-1/2 py-2 px-4 border border-gray-200 rounded-lg text-gray-700 text-sm font-semibold hover:bg-gray-100 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={gradeMutation.isPending}
                  className="w-1/2 py-2 px-4 bg-green-600 hover:bg-green-700 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
                >
                  {gradeMutation.isPending ? 'Saving Grade...' : 'Submit Grade'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
