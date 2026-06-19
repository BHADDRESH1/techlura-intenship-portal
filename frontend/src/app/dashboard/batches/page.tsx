'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import Link from 'next/link';
import { TableSkeleton } from '@/components/Skeleton';
import EmptyState from '@/components/EmptyState';
import ConfirmationModal from '@/components/ConfirmationModal';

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
  created_at: string;
}

interface BatchStats {
  total_batches: number;
  open_batches: number;
  completed_batches: number;
  total_interns: number;
  completed_interns: number;
  ready_for_certificate: number;
  average_progress: number;
}

const STATUS_COLORS: Record<string, string> = {
  Draft: 'bg-gray-100 text-gray-700 border-gray-200',
  Open: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Closed: 'bg-red-50 text-red-700 border-red-200',
  Completed: 'bg-blue-50 text-blue-700 border-blue-200',
  Archived: 'bg-zinc-100 text-zinc-600 border-zinc-200',
};

export default function BatchesPage() {
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('');
  
  // Dialog State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingBatch, setEditingBatch] = useState<Batch | null>(null);

  // Form State
  const [form, setForm] = useState({
    program_id: '',
    batch_name: '',
    batch_code: '',
    description: '',
    start_date: '',
    end_date: '',
    max_interns: 50,
    primary_mentor_id: '',
    secondary_mentor_id: '',
    batch_status: 'Draft' as any,
  });

  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [confirmModalState, setConfirmModalState] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    confirmText?: string;
    cancelText?: string;
    onConfirm: () => void;
    type?: 'danger' | 'warning' | 'info';
  }>({
    isOpen: false,
    title: '',
    message: '',
    onConfirm: () => {},
  });

  // 1. Fetch current user context
  const { data: currentUser } = useQuery<UserSummary>({
    queryKey: ['me'],
    queryFn: async () => (await api.get('/users/me')).data?.data,
  });

  const userRole = currentUser?.role?.name || 'intern';
  const isAdmin = ['admin', 'super_admin', 'hr'].includes(userRole);

  // 2. Fetch Batches Stats
  const { data: stats } = useQuery<BatchStats>({
    queryKey: ['batches-stats'],
    queryFn: async () => (await api.get('/batches/stats')).data?.data,
    enabled: isAdmin || userRole === 'mentor',
  });

  // 3. Fetch Batches list
  const { data: batchesData, isLoading: isLoadingBatches } = useQuery({
    queryKey: ['batches', page, search, statusFilter],
    queryFn: async () => {
      const params: any = { page, limit: 20 };
      if (search) params.search = search;
      if (statusFilter) params.batch_status = statusFilter;
      const res = await api.get('/batches/', { params });
      return res.data?.data;
    },
  });

  // 4. Fetch Programs list (for create form)
  const { data: programs = [] } = useQuery<ProgramSummary[]>({
    queryKey: ['all-programs'],
    queryFn: async () => (await api.get('/programs/?limit=100')).data?.data?.items || [],
    enabled: isModalOpen && isAdmin,
  });

  // 5. Fetch Roles then Mentors list (for create form)
  const { data: roles = [] } = useQuery<Role[]>({
    queryKey: ['roles'],
    queryFn: async () => (await api.get('/users/roles')).data?.data || [],
    enabled: isModalOpen && isAdmin,
  });

  const mentorRoleId = roles.find(r => r.name.toLowerCase() === 'mentor' || r.name.toLowerCase() === 'mentor_role')?.id;

  const { data: mentors = [] } = useQuery<UserSummary[]>({
    queryKey: ['mentors-list', mentorRoleId],
    queryFn: async () => {
      const res = await api.get('/users/', { params: { role_id: mentorRoleId, limit: 100 } });
      return res.data?.data?.items || [];
    },
    enabled: !!mentorRoleId && isModalOpen && isAdmin,
  });

  // Mutations
  const createBatchMut = useMutation({
    mutationFn: (data: any) => api.post('/batches/', data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['batches'] });
      queryClient.invalidateQueries({ queryKey: ['batches-stats'] });
      setIsModalOpen(false);
      resetForm();
    },
    onError: (err: any) => {
      const msg = err.response?.data?.message || 'Failed to create batch';
      setFormErrors({ submit: msg });
    }
  });

  const updateBatchMut = useMutation({
    mutationFn: ({ id, data }: { id: string; data: any }) => api.put(`/batches/${id}`, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['batches'] });
      queryClient.invalidateQueries({ queryKey: ['batches-stats'] });
      setIsModalOpen(false);
      resetForm();
    },
    onError: (err: any) => {
      const msg = err.response?.data?.message || 'Failed to update batch';
      setFormErrors({ submit: msg });
    }
  });

  const deleteBatchMut = useMutation({
    mutationFn: (id: string) => api.delete(`/batches/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['batches'] });
      queryClient.invalidateQueries({ queryKey: ['batches-stats'] });
    },
    onError: (err: any) => {
      alert(err.response?.data?.message || 'Failed to delete batch');
    }
  });

  const resetForm = () => {
    setForm({
      program_id: '',
      batch_name: '',
      batch_code: '',
      description: '',
      start_date: '',
      end_date: '',
      max_interns: 50,
      primary_mentor_id: '',
      secondary_mentor_id: '',
      batch_status: 'Draft',
    });
    setEditingBatch(null);
    setFormErrors({});
  };

  const handleOpenCreateModal = () => {
    resetForm();
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (batch: Batch) => {
    setEditingBatch(batch);
    setForm({
      program_id: batch.program_id,
      batch_name: batch.batch_name,
      batch_code: batch.batch_code,
      description: batch.description || '',
      start_date: batch.start_date ? batch.start_date.split('T')[0] : '',
      end_date: batch.end_date ? batch.end_date.split('T')[0] : '',
      max_interns: batch.max_interns,
      primary_mentor_id: batch.primary_mentor_id || '',
      secondary_mentor_id: batch.secondary_mentor_id || '',
      batch_status: batch.batch_status,
    });
    setFormErrors({});
    setIsModalOpen(true);
  };

  const handleSave = () => {
    const errors: Record<string, string> = {};
    if (!form.program_id) errors.program_id = 'Program is required';
    if (!form.batch_name.trim()) errors.batch_name = 'Batch name is required';
    if (!form.batch_code.trim()) errors.batch_code = 'Batch code is required';
    if (form.max_interns <= 0) errors.max_interns = 'Capacity must be greater than 0';

    if (Object.keys(errors).length > 0) {
      setFormErrors(errors);
      return;
    }

    const payload = {
      ...form,
      start_date: form.start_date ? new Date(form.start_date).toISOString() : null,
      end_date: form.end_date ? new Date(form.end_date).toISOString() : null,
      primary_mentor_id: form.primary_mentor_id || null,
      secondary_mentor_id: form.secondary_mentor_id || null,
    };

    if (editingBatch) {
      updateBatchMut.mutate({ id: editingBatch.id, data: payload });
    } else {
      createBatchMut.mutate(payload);
    }
  };

  const handleDelete = (id: string) => {
    setConfirmModalState({
      isOpen: true,
      title: 'Delete Internship Batch',
      message: 'Are you sure you want to delete this batch? All inactive enrollments will be archived.',
      type: 'danger',
      confirmText: 'Delete Batch',
      onConfirm: () => {
        deleteBatchMut.mutate(id);
        setConfirmModalState(prev => ({ ...prev, isOpen: false }));
      }
    });
  };

  const batches: Batch[] = batchesData?.items || [];
  const totalPages = batchesData?.pages || 1;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-8">
        <div>
          <h1 className="text-2xl font-extrabold text-gray-900 tracking-tight">Batch Management</h1>
          <p className="text-sm text-gray-500 mt-1">
            Manage cohort batches, assign program mentors, and control intern intake strength.
          </p>
        </div>
        {isAdmin && (
          <button
            onClick={handleOpenCreateModal}
            className="inline-flex items-center justify-center px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-xl transition-all shadow-md hover:shadow-lg active:scale-95 duration-200"
          >
            <span className="mr-2 text-lg font-bold leading-none">+</span> Create Batch
          </button>
        )}
      </div>

      {/* Stats Section */}
      {stats && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
          <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm flex items-center justify-between transition-all hover:shadow duration-200">
            <div>
              <p className="text-xs text-gray-500 font-bold uppercase tracking-wider">Total Batches</p>
              <h3 className="text-2xl font-extrabold text-gray-900 mt-1">{stats.total_batches}</h3>
            </div>
            <div className="h-10 w-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold text-lg">
              📦
            </div>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm flex items-center justify-between transition-all hover:shadow duration-200">
            <div>
              <p className="text-xs text-gray-500 font-bold uppercase tracking-wider">Active Cohorts</p>
              <h3 className="text-2xl font-extrabold text-emerald-600 mt-1">{stats.open_batches}</h3>
            </div>
            <div className="h-10 w-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold text-lg">
              ⚡
            </div>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm flex items-center justify-between transition-all hover:shadow duration-200">
            <div>
              <p className="text-xs text-gray-500 font-bold uppercase tracking-wider">Total Interns</p>
              <h3 className="text-2xl font-extrabold text-indigo-600 mt-1">{stats.total_interns}</h3>
            </div>
            <div className="h-10 w-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold text-lg">
              👥
            </div>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm flex items-center justify-between transition-all hover:shadow duration-200">
            <div>
              <p className="text-xs text-gray-500 font-bold uppercase tracking-wider">Avg Progress</p>
              <h3 className="text-2xl font-extrabold text-purple-600 mt-1">{(stats.average_progress || 0).toFixed(1)}%</h3>
            </div>
            <div className="h-10 w-10 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center font-bold text-lg">
              📈
            </div>
          </div>
        </div>
      )}

      {/* Filters Toolbar */}
      <div className="bg-white p-4 rounded-2xl border border-gray-100 shadow-sm mb-6 flex flex-col sm:flex-row items-center gap-4">
        <div className="relative flex-1 w-full">
          <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-gray-400">🔍</span>
          <input
            type="text"
            placeholder="Search batches by name or code..."
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            className="w-full pl-9 pr-4 py-2 text-sm border rounded-xl outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all bg-gray-50/50"
          />
        </div>
        <div className="flex items-center gap-2 w-full sm:w-auto">
          <select
            value={statusFilter}
            onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
            className="w-full sm:w-44 border rounded-xl px-3 py-2 text-sm bg-gray-50/50 outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
          >
            <option value="">All Statuses</option>
            <option value="Draft">Draft</option>
            <option value="Open">Open</option>
            <option value="Closed">Closed</option>
            <option value="Completed">Completed</option>
            <option value="Archived">Archived</option>
          </select>
        </div>
      </div>

      {/* Batches Table Grid */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
        {isLoadingBatches ? (
          <TableSkeleton rows={5} cols={6} />
        ) : batches.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-gray-50 text-gray-500 text-xs font-bold uppercase tracking-wider border-b border-gray-100">
                  <th className="p-4">Batch Details</th>
                  <th className="p-4">Program Track</th>
                  <th className="p-4">Assigned Mentors</th>
                  <th className="p-4">Capacity strength</th>
                  <th className="p-4">Status</th>
                  <th className="p-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 text-sm">
                {batches.map((batch) => {
                  const strengthPct = Math.min(100, (batch.current_strength / batch.max_interns) * 100);
                  return (
                    <tr key={batch.id} className="hover:bg-gray-50/50 transition-colors">
                      <td className="p-4">
                        <Link href={`/dashboard/batches/${batch.id}`} className="font-bold text-gray-900 hover:text-blue-600 block transition-colors">
                          {batch.batch_name}
                        </Link>
                        <span className="text-xs font-mono text-gray-400 mt-0.5 block">{batch.batch_code}</span>
                      </td>
                      <td className="p-4 text-gray-700">
                        {batch.program ? (
                          <div>
                            <span className="font-medium">{batch.program.title}</span>
                            <span className="text-[10px] bg-zinc-100 px-1.5 py-0.5 rounded text-gray-600 ml-1.5 uppercase font-semibold">
                              {batch.program.code}
                            </span>
                          </div>
                        ) : (
                          <span className="text-gray-400 font-medium">No program track</span>
                        )}
                      </td>
                      <td className="p-4">
                        <div className="text-xs space-y-1">
                          {batch.primary_mentor ? (
                            <div className="text-gray-800 font-medium">
                              👤 <span className="text-gray-500 font-normal">Primary:</span> {batch.primary_mentor.full_name || batch.primary_mentor.email}
                            </div>
                          ) : (
                            <div className="text-gray-400 italic">No primary mentor</div>
                          )}
                          {batch.secondary_mentor && (
                            <div className="text-gray-600">
                              👥 <span className="text-gray-500">Secondary:</span> {batch.secondary_mentor.full_name || batch.secondary_mentor.email}
                            </div>
                          )}
                        </div>
                      </td>
                      <td className="p-4 w-48">
                        <div className="space-y-1.5">
                          <div className="flex justify-between items-center text-xs font-bold text-gray-600">
                            <span>{batch.current_strength} / {batch.max_interns}</span>
                            <span>{strengthPct.toFixed(0)}%</span>
                          </div>
                          <div className="w-full bg-gray-100 h-2 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all duration-300 ${
                                strengthPct >= 90 ? 'bg-red-500' : strengthPct >= 75 ? 'bg-amber-500' : 'bg-blue-600'
                              }`}
                              style={{ width: `${strengthPct}%` }}
                            ></div>
                          </div>
                        </div>
                      </td>
                      <td className="p-4">
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold border uppercase tracking-wider ${STATUS_COLORS[batch.batch_status] || 'bg-gray-100 text-gray-700'}`}>
                          {batch.batch_status}
                        </span>
                      </td>
                      <td className="p-4 text-right space-x-2">
                        <Link
                          href={`/dashboard/batches/${batch.id}`}
                          className="text-xs font-semibold px-3 py-1.5 rounded-lg border bg-white hover:bg-gray-50 text-gray-700 transition-colors inline-block align-middle"
                        >
                          View Cohort
                        </Link>
                        {isAdmin && (
                          <>
                            <button
                              onClick={() => handleOpenEditModal(batch)}
                              className="text-xs font-semibold px-2 py-1.5 text-blue-600 hover:bg-blue-50 rounded-lg transition-colors align-middle"
                            >
                              Edit
                            </button>
                            <button
                              onClick={() => handleDelete(batch.id)}
                              className="text-xs font-semibold px-2 py-1.5 text-red-600 hover:bg-red-50 rounded-lg transition-colors align-middle"
                            >
                              Delete
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            title="No Batches Found"
            description="There are currently no internship batches matching the active filters or search queries."
            icon="folder"
            actionText={isAdmin ? "Create Batch" : undefined}
            onAction={isAdmin ? handleOpenCreateModal : undefined}
          />
        )}

        {/* Pagination footer */}
        {totalPages > 1 && (
          <div className="px-6 py-4 bg-gray-50 border-t flex justify-between items-center text-xs">
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page === 1}
              className="px-3 py-1.5 bg-white border rounded-lg hover:bg-gray-100 disabled:opacity-50 transition-colors"
            >
              Previous
            </button>
            <span className="font-semibold text-gray-700">Page {page} of {totalPages}</span>
            <button
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page === totalPages}
              className="px-3 py-1.5 bg-white border rounded-lg hover:bg-gray-100 disabled:opacity-50 transition-colors"
            >
              Next
            </button>
          </div>
        )}
      </div>

      {/* Create / Edit Batch Dialog */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4 backdrop-blur-xs animate-fade-in">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-xl max-h-[90vh] overflow-hidden flex flex-col transform transition-all scale-100">
            <div className="flex items-center justify-between px-6 py-4 border-b">
              <h2 className="text-lg font-bold text-gray-900">{editingBatch ? 'Edit' : 'Create'} Internship Batch</h2>
              <button onClick={() => setIsModalOpen(false)} className="text-gray-400 hover:text-gray-700 text-2xl leading-none">&times;</button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              {formErrors.submit && (
                <div className="bg-red-50 text-red-800 text-xs font-semibold p-3.5 rounded-xl border border-red-100">
                  ⚠️ {formErrors.submit}
                </div>
              )}

              {/* Program selection */}
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1">Internship Program *</label>
                <select
                  value={form.program_id}
                  onChange={(e) => setForm({ ...form, program_id: e.target.value })}
                  disabled={!!editingBatch}
                  className={`w-full border rounded-xl px-3 py-2 text-sm bg-gray-50/50 outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all ${
                    formErrors.program_id ? 'border-red-500' : 'border-gray-200'
                  }`}
                >
                  <option value="">Select program track...</option>
                  {programs.map((p) => (
                    <option key={p.id} value={p.id}>{p.title} ({p.code})</option>
                  ))}
                </select>
                {formErrors.program_id && <p className="text-xs text-red-500 mt-1 font-semibold">{formErrors.program_id}</p>}
              </div>

              {/* Batch name and Batch code */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-1">Batch Name *</label>
                  <input
                    type="text"
                    placeholder="e.g. Winter Cohort A"
                    value={form.batch_name}
                    onChange={(e) => setForm({ ...form, batch_name: e.target.value })}
                    className={`w-full border rounded-xl px-3 py-2 text-sm bg-gray-50/50 outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all ${
                      formErrors.batch_name ? 'border-red-500' : 'border-gray-200'
                    }`}
                  />
                  {formErrors.batch_name && <p className="text-xs text-red-500 mt-1 font-semibold">{formErrors.batch_name}</p>}
                </div>
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-1">Batch Code *</label>
                  <input
                    type="text"
                    placeholder="e.g. PY-2026-B1"
                    value={form.batch_code}
                    onChange={(e) => setForm({ ...form, batch_code: e.target.value })}
                    className={`w-full border rounded-xl px-3 py-2 text-sm bg-gray-50/50 outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all ${
                      formErrors.batch_code ? 'border-red-500' : 'border-gray-200'
                    }`}
                  />
                  {formErrors.batch_code && <p className="text-xs text-red-500 mt-1 font-semibold">{formErrors.batch_code}</p>}
                </div>
              </div>

              {/* Description */}
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1">Description</label>
                <textarea
                  rows={2}
                  placeholder="Optional details about this cohort..."
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm bg-gray-50/50 outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all resize-none"
                />
              </div>

              {/* Dates */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-1">Start Date</label>
                  <input
                    type="date"
                    value={form.start_date}
                    onChange={(e) => setForm({ ...form, start_date: e.target.value })}
                    className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm bg-gray-50/50 outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-1">End Date</label>
                  <input
                    type="date"
                    value={form.end_date}
                    onChange={(e) => setForm({ ...form, end_date: e.target.value })}
                    className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm bg-gray-50/50 outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>
              </div>

              {/* Capacity and Status */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-1">Max Capacity (Interns)</label>
                  <input
                    type="number"
                    value={form.max_interns}
                    onChange={(e) => setForm({ ...form, max_interns: parseInt(e.target.value) || 0 })}
                    className={`w-full border rounded-xl px-3 py-2 text-sm bg-gray-50/50 outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all ${
                      formErrors.max_interns ? 'border-red-500' : 'border-gray-200'
                    }`}
                  />
                  {formErrors.max_interns && <p className="text-xs text-red-500 mt-1 font-semibold">{formErrors.max_interns}</p>}
                </div>
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-1">Batch Status</label>
                  <select
                    value={form.batch_status}
                    onChange={(e) => setForm({ ...form, batch_status: e.target.value as any })}
                    className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm bg-gray-50/50 outline-none focus:ring-2"
                  >
                    <option value="Draft">Draft</option>
                    <option value="Open">Open</option>
                    <option value="Closed">Closed</option>
                    <option value="Completed">Completed</option>
                    <option value="Archived">Archived</option>
                  </select>
                </div>
              </div>

              {/* Mentor selection */}
              <div className="grid grid-cols-2 gap-4 border-t pt-4">
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-1">Primary Mentor</label>
                  <select
                    value={form.primary_mentor_id}
                    onChange={(e) => setForm({ ...form, primary_mentor_id: e.target.value })}
                    className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm bg-gray-50/50 outline-none focus:ring-2 focus:ring-blue-500/20"
                  >
                    <option value="">Unassigned</option>
                    {mentors.map((m) => (
                      <option key={m.id} value={m.id}>{m.full_name || m.email}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-1">Secondary Mentor</label>
                  <select
                    value={form.secondary_mentor_id}
                    onChange={(e) => setForm({ ...form, secondary_mentor_id: e.target.value })}
                    className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm bg-gray-50/50 outline-none focus:ring-2"
                  >
                    <option value="">Unassigned</option>
                    {mentors.map((m) => (
                      <option key={m.id} value={m.id}>{m.full_name || m.email}</option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-3 px-6 py-4 border-t bg-gray-50">
              <button
                onClick={() => setIsModalOpen(false)}
                className="px-4 py-2 text-sm text-gray-700 bg-white border rounded-lg hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                onClick={handleSave}
                className="px-5 py-2 text-sm text-white bg-blue-600 rounded-lg hover:bg-blue-700 font-semibold shadow transition-colors"
              >
                {editingBatch ? 'Save Changes' : 'Create Batch'}
              </button>
            </div>
          </div>
        </div>
      )}
      <ConfirmationModal
        isOpen={confirmModalState.isOpen}
        title={confirmModalState.title}
        message={confirmModalState.message}
        confirmText={confirmModalState.confirmText}
        cancelText={confirmModalState.cancelText}
        type={confirmModalState.type}
        onConfirm={confirmModalState.onConfirm}
        onCancel={() => setConfirmModalState(prev => ({ ...prev, isOpen: false }))}
      />
    </div>
  );
}
