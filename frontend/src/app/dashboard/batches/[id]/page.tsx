'use client';

import { useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import CSVImporter from '@/components/CSVImporter';
import Link from 'next/link';

interface Role {
  id: string;
  name: string;
}

interface UserSummary {
  id: string;
  email: string;
  full_name?: string;
  role?: Role;
}

interface ProgramSummary {
  id: string;
  title: string;
  code: string;
}

interface Batch {
  id: string;
  program_id: string;
  batch_name: string;
  batch_code: string;
  description?: string;
  start_date?: string;
  end_date?: string;
  max_interns: number;
  current_strength: number;
  batch_status: 'Draft' | 'Open' | 'Closed' | 'Completed' | 'Archived';
  primary_mentor_id?: string;
  secondary_mentor_id?: string;
  program?: ProgramSummary;
  primary_mentor?: UserSummary;
  secondary_mentor?: UserSummary;
}

interface Enrollment {
  id: string;
  batch_id: string;
  intern_id: string;
  enrollment_status: 'Invited' | 'Active' | 'Completed' | 'Dropped' | 'Suspended';
  joined_at?: string;
  completed_at?: string;
  progress_percentage: number;
  certificate_eligibility: boolean;
  intern?: UserSummary;
  mentor?: UserSummary;
}

const STATUS_COLORS: Record<string, string> = {
  Invited: 'bg-zinc-100 text-zinc-700 border-zinc-200',
  Active: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Completed: 'bg-blue-50 text-blue-700 border-blue-200',
  Dropped: 'bg-red-50 text-red-700 border-red-200',
  Suspended: 'bg-amber-50 text-amber-700 border-amber-200',
};

export default function BatchDetailsPage() {
  const params = useParams();
  const router = useRouter();
  const queryClient = useQueryClient();
  const id = params.id as string;

  // UI Modals
  const [showCSVModal, setShowCSVModal] = useState(false);
  const [transferringEnrollment, setTransferringEnrollment] = useState<Enrollment | null>(null);
  const [selectedTargetBatchId, setSelectedTargetBatchId] = useState('');
  const [selectedInternToEnroll, setSelectedInternToEnroll] = useState('');
  const [overrideCapacity, setOverrideCapacity] = useState(false);
  const [enrollError, setEnrollError] = useState<string | null>(null);

  // 1. Current user session
  const { data: currentUser } = useQuery<UserSummary>({
    queryKey: ['me'],
    queryFn: async () => (await api.get('/users/me')).data?.data,
  });
  
  const userRole = currentUser?.role?.name || 'intern';
  const isAdmin = ['admin', 'super_admin', 'hr'].includes(userRole);

  // 2. Fetch Batch details
  const { data: batch, isLoading: isLoadingBatch } = useQuery<Batch>({
    queryKey: ['batch', id],
    queryFn: async () => (await api.get(`/batches/${id}`)).data?.data,
  });

  // 3. Fetch Enrollments list
  const { data: enrollmentsData, isLoading: isLoadingEnrollments } = useQuery({
    queryKey: ['enrollments', id],
    queryFn: async () => (await api.get('/enrollments/', { params: { batch_id: id, limit: 100 } })).data?.data,
  });

  const enrollments: Enrollment[] = enrollmentsData?.items || [];

  // 4. Fetch all available Open/Draft batches (for transfer options)
  const { data: allBatchesData } = useQuery({
    queryKey: ['batches-all-list'],
    queryFn: async () => (await api.get('/batches/', { params: { limit: 100 } })).data?.data,
    enabled: !!transferringEnrollment && isAdmin,
  });

  const transferBatchOptions = (allBatchesData?.items || []).filter(
    (b: Batch) => b.id !== id && ['Draft', 'Open'].includes(b.batch_status) && b.program_id === batch?.program_id
  );

  // 5. Fetch Roles then all Intern users (for enrollment modal)
  const { data: roles = [] } = useQuery<Role[]>({
    queryKey: ['roles'],
    queryFn: async () => (await api.get('/users/roles')).data?.data || [],
    enabled: isAdmin,
  });

  const internRoleId = roles.find(r => r.name.toLowerCase() === 'intern')?.id;
  const mentorRoleId = roles.find(r => r.name.toLowerCase() === 'mentor' || r.name.toLowerCase() === 'mentor_role')?.id;

  const { data: allInterns = [] } = useQuery<UserSummary[]>({
    queryKey: ['all-interns', internRoleId],
    queryFn: async () => {
      const res = await api.get('/users/', { params: { role_id: internRoleId, limit: 100 } });
      return res.data?.data?.items || [];
    },
    enabled: !!internRoleId && isAdmin,
  });

  // Filter interns not already enrolled in this program/batch
  const enrolledInternIds = enrollments.map(e => e.intern_id);
  const eligibleInterns = allInterns.filter(u => !enrolledInternIds.includes(u.id));

  // Mentors list for transfer assignment
  const { data: mentors = [] } = useQuery<UserSummary[]>({
    queryKey: ['mentors-list', mentorRoleId],
    queryFn: async () => {
      const res = await api.get('/users/', { params: { role_id: mentorRoleId, limit: 100 } });
      return res.data?.data?.items || [];
    },
    enabled: !!mentorRoleId && isAdmin,
  });

  // Mutations
  const enrollInternMut = useMutation({
    mutationFn: (data: { batch_id: string; intern_id: string; override_capacity?: boolean }) =>
      api.post('/enrollments/', data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['enrollments', id] });
      queryClient.invalidateQueries({ queryKey: ['batch', id] });
      setSelectedInternToEnroll('');
      setOverrideCapacity(false);
      setEnrollError(null);
    },
    onError: (err: any) => {
      setEnrollError(err.response?.data?.message || 'Failed to enroll intern');
    }
  });

  const updateEnrollmentMut = useMutation({
    mutationFn: ({ enrollmentId, data }: { enrollmentId: string; data: any }) =>
      api.put(`/enrollments/${enrollmentId}`, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['enrollments', id] });
      queryClient.invalidateQueries({ queryKey: ['batch', id] });
      setTransferringEnrollment(null);
      setSelectedTargetBatchId('');
    },
    onError: (err: any) => {
      alert(err.response?.data?.message || 'Failed to update enrollment');
    }
  });

  const removeEnrollmentMut = useMutation({
    mutationFn: (enrollmentId: string) => api.delete(`/enrollments/${enrollmentId}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['enrollments', id] });
      queryClient.invalidateQueries({ queryKey: ['batch', id] });
    },
    onError: (err: any) => {
      alert(err.response?.data?.message || 'Failed to remove enrollment');
    }
  });

  const updateBatchMentorMut = useMutation({
    mutationFn: (data: { primary_mentor_id?: string | null; secondary_mentor_id?: string | null }) =>
      api.put(`/batches/${id}`, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['batch', id] });
    },
    onError: (err: any) => {
      alert(err.response?.data?.message || 'Failed to update mentors');
    }
  });

  const handleEnrollSingle = () => {
    if (!selectedInternToEnroll) return;
    setEnrollError(null);
    enrollInternMut.mutate({
      batch_id: id,
      intern_id: selectedInternToEnroll,
      override_capacity: overrideCapacity
    });
  };

  const handleTransferIntern = () => {
    if (!transferringEnrollment || !selectedTargetBatchId) return;
    updateEnrollmentMut.mutate({
      enrollmentId: transferringEnrollment.id,
      data: { batch_id: selectedTargetBatchId }
    });
  };

  const handleStatusChange = (enrollmentId: string, status: string) => {
    updateEnrollmentMut.mutate({
      enrollmentId,
      data: { enrollment_status: status }
    });
  };

  const handleRemove = (enrollmentId: string) => {
    if (confirm('Are you sure you want to remove this enrollment record?')) {
      removeEnrollmentMut.mutate(enrollmentId);
    }
  };

  const handleCSVImportSuccess = (result: any) => {
    setShowCSVModal(false);
    queryClient.invalidateQueries({ queryKey: ['enrollments', id] });
    queryClient.invalidateQueries({ queryKey: ['batch', id] });
    alert(`Import Complete!\nSuccessful: ${result.enrolled_count}\nFailed: ${result.failed_records.length}`);
  };

  if (isLoadingBatch) {
    return <div className="p-12 text-center text-gray-400 text-sm animate-pulse">Loading batch details...</div>;
  }

  if (!batch) {
    return (
      <div className="max-w-3xl mx-auto py-12 px-4 text-center">
        <h2 className="text-xl font-bold text-gray-900">Batch Not Found</h2>
        <p className="text-gray-500 mt-2">The cohort batch details could not be loaded.</p>
        <Link href="/dashboard/batches" className="text-blue-600 hover:underline mt-4 inline-block">
          &larr; Back to Batches
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8 animate-fade-in">
      
      {/* Back button & Breadcrumbs */}
      <div>
        <Link href="/dashboard/batches" className="text-xs text-gray-500 hover:text-blue-600 transition-colors font-semibold">
          &larr; Back to Cohorts List
        </Link>
      </div>

      {/* Hero Banner Grid */}
      <div className="bg-white rounded-3xl border border-gray-100 shadow-sm p-6 md:p-8 flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
        <div className="space-y-2">
          <div className="flex items-center gap-3">
            <span className="text-xs font-bold uppercase bg-blue-50 text-blue-600 border border-blue-200 px-2 py-0.5 rounded-lg tracking-wider">
              {batch.batch_code}
            </span>
            <span className="text-xs font-bold uppercase bg-zinc-100 text-zinc-700 px-2 py-0.5 rounded-lg tracking-wider">
              {batch.batch_status}
            </span>
          </div>
          <h1 className="text-2xl font-extrabold text-gray-950 tracking-tight">{batch.batch_name}</h1>
          <p className="text-sm text-gray-500 max-w-2xl leading-relaxed">{batch.description || 'No cohort description provided.'}</p>
        </div>

        {/* Action Panel for Mentor Assignment */}
        {isAdmin && (
          <div className="bg-gray-50 p-4 rounded-2xl border border-gray-200/60 w-full md:w-80 space-y-3">
            <div className="text-xs font-bold text-gray-800 uppercase tracking-wider">Assigned Batch Mentors</div>
            
            <div className="space-y-2 text-xs">
              <div>
                <label className="block text-gray-500 mb-1">Primary Mentor</label>
                <select
                  value={batch.primary_mentor_id || ''}
                  onChange={(e) => updateBatchMentorMut.mutate({ primary_mentor_id: e.target.value || null })}
                  className="w-full border border-gray-200 rounded-lg p-1.5 bg-white outline-none focus:ring-2 focus:ring-blue-500/20"
                >
                  <option value="">Unassigned</option>
                  {mentors.map(m => (
                    <option key={m.id} value={m.id}>{m.full_name || m.email}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-gray-500 mb-1">Secondary Mentor</label>
                <select
                  value={batch.secondary_mentor_id || ''}
                  onChange={(e) => updateBatchMentorMut.mutate({ secondary_mentor_id: e.target.value || null })}
                  className="w-full border border-gray-200 rounded-lg p-1.5 bg-white outline-none focus:ring-2 focus:ring-blue-500/20"
                >
                  <option value="">Unassigned</option>
                  {mentors.map(m => (
                    <option key={m.id} value={m.id}>{m.full_name || m.email}</option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Main split dashboard view */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        
        {/* Enrolled Interns list */}
        <div className="lg:col-span-2 bg-white rounded-3xl border border-gray-100 shadow-sm overflow-hidden flex flex-col justify-between">
          <div>
            <div className="px-6 py-5 border-b border-gray-100 flex justify-between items-center">
              <div>
                <h3 className="text-base font-bold text-gray-950">Enrolled Intern Cohort</h3>
                <p className="text-xs text-gray-400 mt-0.5">List of active candidates in this batch</p>
              </div>
              <span className="text-xs font-bold bg-zinc-100 px-2 py-0.5 rounded text-gray-700">
                Total: {batch.current_strength} / {batch.max_interns}
              </span>
            </div>

            {isLoadingEnrollments ? (
              <div className="p-12 text-center text-gray-400 text-sm animate-pulse">Loading enrollments...</div>
            ) : enrollments.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-gray-50 text-gray-500 font-bold uppercase tracking-wider border-b border-gray-100">
                      <th className="p-3">Intern Profile</th>
                      <th className="p-3">Syllabus Progress</th>
                      <th className="p-3">Enrollment Status</th>
                      <th className="p-3">Certificate</th>
                      {isAdmin && <th className="p-3 text-right">Actions</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 text-sm">
                    {enrollments.map((enrollment) => (
                      <tr key={enrollment.id} className="hover:bg-gray-50/50 transition-colors">
                        <td className="p-3">
                          <span className="font-bold text-gray-900 block">
                            {enrollment.intern?.full_name || 'Intern graduate'}
                          </span>
                          <span className="text-[10px] text-gray-400 block font-medium">{enrollment.intern?.email}</span>
                        </td>
                        <td className="p-3">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-gray-800">{enrollment.progress_percentage}%</span>
                            <div className="w-20 bg-gray-100 h-1.5 rounded-full overflow-hidden">
                              <div
                                className="bg-blue-600 h-full rounded-full"
                                style={{ width: `${enrollment.progress_percentage}%` }}
                              ></div>
                            </div>
                          </div>
                        </td>
                        <td className="p-3">
                          <span className={`inline-flex items-center px-2 py-0.5 rounded-lg text-[10px] font-bold border uppercase tracking-wide ${STATUS_COLORS[enrollment.enrollment_status] || 'bg-gray-100 text-gray-700'}`}>
                            {enrollment.enrollment_status}
                          </span>
                        </td>
                        <td className="p-3 text-[10px] font-bold">
                          {enrollment.certificate_eligibility ? (
                            <span className="text-emerald-600">🎉 Eligible</span>
                          ) : (
                            <span className="text-gray-400">Locked</span>
                          )}
                        </td>
                        {isAdmin && (
                          <td className="p-3 text-right space-x-1.5">
                            {/* Complete Option */}
                            {enrollment.enrollment_status === 'Active' && (
                              <button
                                onClick={() => handleStatusChange(enrollment.id, 'Completed')}
                                className="text-[10px] font-bold px-2 py-1 text-emerald-700 hover:bg-emerald-50 rounded border border-emerald-100 transition-colors"
                              >
                                Complete
                              </button>
                            )}
                            {/* Drop/Suspend Options */}
                            {['Active', 'Invited'].includes(enrollment.enrollment_status) && (
                              <button
                                onClick={() => handleStatusChange(enrollment.id, 'Dropped')}
                                className="text-[10px] font-bold px-2 py-1 text-red-600 hover:bg-red-50 rounded border border-red-100 transition-colors"
                              >
                                Drop
                              </button>
                            )}
                            {/* Transfer Option */}
                            <button
                              onClick={() => {
                                setTransferringEnrollment(enrollment);
                                setSelectedTargetBatchId('');
                              }}
                              className="text-[10px] font-bold px-2 py-1 text-blue-600 hover:bg-blue-50 rounded border border-blue-100 transition-colors"
                            >
                              Transfer
                            </button>
                            <button
                              onClick={() => handleRemove(enrollment.id)}
                              className="text-[10px] font-bold px-1 py-1 text-red-500 hover:text-red-700 hover:bg-red-50 rounded"
                            >
                              🗑️
                            </button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="p-12 text-center text-gray-400 text-sm">No interns currently enrolled in this cohort.</div>
            )}
          </div>
        </div>

        {/* Enrollment actions panel */}
        {isAdmin && (
          <div className="space-y-6">
            
            {/* Add Existing candidates manually */}
            <div className="bg-white p-6 rounded-3xl border border-gray-100 shadow-sm space-y-4">
              <div>
                <h3 className="text-base font-bold text-gray-950">Add Intern Manual</h3>
                <p className="text-xs text-gray-400 mt-0.5">Enroll an existing candidate database record into this cohort.</p>
              </div>

              {enrollError && (
                <div className="bg-red-50 text-red-800 text-xs font-semibold p-3.5 rounded-xl border border-red-100">
                  ⚠️ {enrollError}
                </div>
              )}

              <div className="space-y-3.5">
                <div>
                  <label className="block text-xs font-bold text-gray-500 mb-1">Select Candidate Profile</label>
                  <select
                    value={selectedInternToEnroll}
                    onChange={(e) => setSelectedInternToEnroll(e.target.value)}
                    className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm bg-gray-50/50 outline-none focus:ring-2 focus:ring-blue-500/20"
                  >
                    <option value="">Choose candidate...</option>
                    {eligibleInterns.map(i => (
                      <option key={i.id} value={i.id}>{i.full_name || i.email} ({i.email})</option>
                    ))}
                  </select>
                </div>

                {/* Over capacity checkbox (Super admin only) */}
                {userRole === 'super_admin' && (
                  <label className="flex items-center gap-2 cursor-pointer border p-2.5 rounded-xl bg-gray-50/50 border-gray-150">
                    <input
                      type="checkbox"
                      checked={overrideCapacity}
                      onChange={(e) => setOverrideCapacity(e.target.checked)}
                      className="rounded"
                    />
                    <div className="text-xs font-semibold text-gray-700">
                      Override batch capacity limits
                      <span className="text-[10px] text-gray-400 font-medium block mt-0.5">Allows enrolling past the max capacity limit</span>
                    </div>
                  </label>
                )}

                <button
                  type="button"
                  onClick={handleEnrollSingle}
                  disabled={!selectedInternToEnroll || enrollInternMut.isPending}
                  className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl transition-all shadow shadow-blue-500/10 disabled:bg-gray-300 disabled:cursor-not-allowed cursor-pointer"
                >
                  {enrollInternMut.isPending ? 'Enrolling...' : 'Enroll Intern'}
                </button>
              </div>
            </div>

            {/* CSV bulk loader action card */}
            <div className="bg-gradient-to-br from-blue-50 to-indigo-50 border border-blue-100 p-6 rounded-3xl shadow-sm flex flex-col justify-between items-center text-center gap-4">
              <div className="space-y-1">
                <h4 className="text-sm font-extrabold text-blue-950">Bulk CSV Intake</h4>
                <p className="text-xs text-blue-700/80 max-w-xs leading-relaxed">
                  Have a spreadsheet of new or existing candidates? Import and auto-provision user profiles at once.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCSVModal(true)}
                className="w-full py-2.5 px-4 bg-white border border-blue-200 hover:bg-blue-100/50 text-blue-700 text-xs font-extrabold rounded-xl transition-colors cursor-pointer"
              >
                Launch CSV Importer
              </button>
            </div>
          </div>
        )}
      </div>

      {/* CSV importer modal */}
      {showCSVModal && (
        <CSVImporter
          batchId={id}
          onClose={() => setShowCSVModal(false)}
          onSuccess={handleCSVImportSuccess}
        />
      )}

      {/* Transfer Intern Modal */}
      {transferringEnrollment && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4 backdrop-blur-xs animate-fade-in">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden flex flex-col transform transition-all scale-100">
            <div className="flex items-center justify-between px-6 py-4 border-b">
              <h2 className="text-sm font-bold text-gray-900">Transfer Intern Cohort</h2>
              <button onClick={() => setTransferringEnrollment(null)} className="text-gray-400 hover:text-gray-700 text-xl leading-none">&times;</button>
            </div>

            <div className="p-6 space-y-4">
              <div className="text-xs text-gray-500">
                You are transferring <span className="font-bold text-gray-800">{transferringEnrollment.intern?.full_name || transferringEnrollment.intern?.email}</span> to a different batch in the same program track.
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-500 mb-1">Select Target Batch</label>
                <select
                  value={selectedTargetBatchId}
                  onChange={(e) => setSelectedTargetBatchId(e.target.value)}
                  className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm bg-gray-50/50 outline-none focus:ring-2 focus:ring-blue-500/20"
                >
                  <option value="">Choose target batch...</option>
                  {transferBatchOptions.map((b: Batch) => (
                    <option key={b.id} value={b.id}>
                      {b.batch_name} ({b.batch_code}) — {b.current_strength} / {b.max_interns}
                    </option>
                  ))}
                </select>
                {transferBatchOptions.length === 0 && (
                  <p className="text-[10px] text-amber-600 mt-1">No other active batches found for this program.</p>
                )}
              </div>
            </div>

            <div className="flex justify-end gap-2 px-6 py-3 border-t bg-gray-50">
              <button
                onClick={() => setTransferringEnrollment(null)}
                className="px-3 py-1.5 text-xs text-gray-700 bg-white border rounded-lg hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                onClick={handleTransferIntern}
                disabled={!selectedTargetBatchId}
                className="px-4 py-1.5 text-xs text-white bg-blue-600 rounded-lg hover:bg-blue-700 font-semibold disabled:bg-gray-300 shadow cursor-pointer"
              >
                Transfer Cohort
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
