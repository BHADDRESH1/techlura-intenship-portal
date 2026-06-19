'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useState, useEffect } from 'react';
import Link from 'next/link';

interface Program {
  id: string;
  code: string;
  title: string;
}

interface PrerequisiteModule {
  id: string;
  module_title: string;
}

interface ProgramModule {
  id: string;
  program_id: string;
  module_title: string;
  module_description?: string;
  learning_objectives?: string;
  estimated_duration?: string;
  module_order: number;
  unlock_type: string;
  unlock_date?: string;
  is_manually_unlocked: boolean;
  prerequisite_module_id?: string;
  is_published: boolean;
  created_at: string;
  resources: any[];
  program?: Program;
  prerequisite?: PrerequisiteModule;
}

export default function ModulesManager() {
  const queryClient = useQueryClient();
  const [searchQuery, setSearchQuery] = useState('');
  const [programFilter, setProgramFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingModule, setEditingModule] = useState<ProgramModule | null>(null);
  
  // Local state for module ordering before saving
  const [localModules, setLocalModules] = useState<ProgramModule[]>([]);
  const [hasOrderChanges, setHasOrderChanges] = useState(false);

  const [formData, setFormData] = useState({
    program_id: '',
    module_title: '',
    module_description: '',
    learning_objectives: '',
    estimated_duration: '',
    module_order: 1,
    unlock_type: 'immediate',
    unlock_date: '',
    is_manually_unlocked: false,
    prerequisite_module_id: '',
    is_published: false,
  });

  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // 1. Fetch user to check role
  const { data: user } = useQuery({
    queryKey: ['me'],
    queryFn: async () => {
      const res = await api.get('/users/me');
      return res.data?.data;
    },
  });

  const roleName = user?.role?.name || 'intern';
  const isReadOnly = roleName === 'hr' || roleName === 'mentor';
  const isAdmin = roleName === 'admin' || roleName === 'super_admin';

  // 2. Fetch global modules statistics
  const { data: stats } = useQuery({
    queryKey: ['modules-stats'],
    queryFn: async () => {
      const res = await api.get('/modules/stats');
      return res.data?.data;
    },
  });

  // 3. Fetch programs for selector
  const { data: programs = [] } = useQuery<Program[]>({
    queryKey: ['selector-programs'],
    queryFn: async () => {
      const res = await api.get('/programs/?status=');
      return res.data?.data?.items || [];
    },
  });

  // 4. Fetch modules list
  const { data: modulesData, isLoading } = useQuery({
    queryKey: ['admin-modules-list', searchQuery, programFilter, statusFilter],
    queryFn: async () => {
      let url = '/modules/?limit=100';
      if (searchQuery) url += `&search=${encodeURIComponent(searchQuery)}`;
      if (programFilter) url += `&program_id=${programFilter}`;
      if (statusFilter) {
        url += `&is_published=${statusFilter === 'published'}`;
      }
      const res = await api.get(url);
      return res.data?.data?.items || [];
    },
  });

  // Sync query results to local list for drag-and-drop / ordering
  useEffect(() => {
    if (modulesData) {
      setLocalModules(modulesData);
      setHasOrderChanges(false);
    }
  }, [modulesData]);

  // Handle reordering in local state
  const moveModule = (index: number, direction: 'up' | 'down') => {
    if (isReadOnly) return;
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= localModules.length) return;

    const updated = [...localModules];
    const temp = updated[index];
    updated[index] = updated[targetIndex];
    updated[targetIndex] = temp;

    // Recalculate module_order values based on position
    const ordered = updated.map((m, idx) => ({
      ...m,
      module_order: (idx + 1) * 10,
    }));

    setLocalModules(ordered);
    setHasOrderChanges(true);
  };

  // Reorder mutation
  const reorderMutation = useMutation({
    mutationFn: async (payload: { id: string; module_order: number }[]) => {
      return await api.patch('/modules/reorder', { reorders: payload });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-modules-list'] });
      setSuccessMsg('Module sequence updated successfully!');
      setHasOrderChanges(false);
    },
    onError: (err: any) => {
      setErrorMsg(err.response?.data?.message || 'Failed to update reorder ranks.');
    },
  });

  const saveOrder = () => {
    const payload = localModules.map((m) => ({
      id: m.id,
      module_order: m.module_order,
    }));
    reorderMutation.mutate(payload);
  };

  // Create & Edit Mutations
  const createMutation = useMutation({
    mutationFn: async (payload: any) => {
      return await api.post('/modules/', payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-modules-list'] });
      queryClient.invalidateQueries({ queryKey: ['modules-stats'] });
      setSuccessMsg('Learning module created successfully!');
      closeModal();
    },
    onError: (err: any) => {
      setErrorMsg(err.response?.data?.message || 'Failed to create module.');
    },
  });

  const updateMutation = useMutation({
    mutationFn: async (payload: { id: string; data: any }) => {
      return await api.put(`/modules/${payload.id}`, payload.data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-modules-list'] });
      queryClient.invalidateQueries({ queryKey: ['modules-stats'] });
      setSuccessMsg('Learning module updated successfully!');
      closeModal();
    },
    onError: (err: any) => {
      setErrorMsg(err.response?.data?.message || 'Failed to update module.');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      return await api.delete(`/modules/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-modules-list'] });
      queryClient.invalidateQueries({ queryKey: ['modules-stats'] });
      setSuccessMsg('Learning module soft deleted successfully.');
    },
    onError: (err: any) => {
      setErrorMsg(err.response?.data?.message || 'Failed to delete module.');
    },
  });

  const togglePublishMutation = useMutation({
    mutationFn: async (payload: { id: string; is_published: boolean }) => {
      return await api.patch(`/modules/${payload.id}/publish`, { is_published: payload.is_published });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-modules-list'] });
      queryClient.invalidateQueries({ queryKey: ['modules-stats'] });
      setSuccessMsg('Module publication status toggled successfully.');
    },
    onError: (err: any) => {
      setErrorMsg(err.response?.data?.message || 'Failed to update publish state.');
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!formData.program_id) {
      setErrorMsg('Please select a program.');
      return;
    }
    if (!formData.module_title.trim()) {
      setErrorMsg('Please provide a module title.');
      return;
    }

    const payload: any = {
      program_id: formData.program_id,
      module_title: formData.module_title,
      module_description: formData.module_description || null,
      learning_objectives: formData.learning_objectives || null,
      estimated_duration: formData.estimated_duration || null,
      module_order: Number(formData.module_order) || 0,
      unlock_type: formData.unlock_type,
      is_manually_unlocked: formData.is_manually_unlocked,
      is_published: formData.is_published,
    };

    if (formData.unlock_type === 'date_based' && formData.unlock_date) {
      payload.unlock_date = new Date(formData.unlock_date).toISOString();
    } else {
      payload.unlock_date = null;
    }

    if (formData.unlock_type === 'sequential' && formData.prerequisite_module_id) {
      payload.prerequisite_module_id = formData.prerequisite_module_id;
    } else {
      payload.prerequisite_module_id = null;
    }

    if (editingModule) {
      updateMutation.mutate({ id: editingModule.id, data: payload });
    } else {
      createMutation.mutate(payload);
    }
  };

  const openCreateModal = () => {
    setEditingModule(null);
    setFormData({
      program_id: programs[0]?.id || '',
      module_title: '',
      module_description: '',
      learning_objectives: '',
      estimated_duration: '2 Weeks',
      module_order: (localModules.length + 1) * 10,
      unlock_type: 'immediate',
      unlock_date: '',
      is_manually_unlocked: false,
      prerequisite_module_id: '',
      is_published: false,
    });
    setErrorMsg('');
    setIsModalOpen(true);
  };

  const openEditModal = (mod: ProgramModule) => {
    setEditingModule(mod);
    setFormData({
      program_id: mod.program_id,
      module_title: mod.module_title,
      module_description: mod.module_description || '',
      learning_objectives: mod.learning_objectives || '',
      estimated_duration: mod.estimated_duration || '2 Weeks',
      module_order: mod.module_order,
      unlock_type: mod.unlock_type,
      unlock_date: mod.unlock_date ? new Date(mod.unlock_date).toISOString().slice(0, 16) : '',
      is_manually_unlocked: mod.is_manually_unlocked,
      prerequisite_module_id: mod.prerequisite_module_id || '',
      is_published: mod.is_published,
    });
    setErrorMsg('');
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditingModule(null);
  };

  const handleDelete = (id: string) => {
    if (confirm('Are you sure you want to delete this module? This is a soft delete.')) {
      deleteMutation.mutate(id);
    }
  };

  // Get modules belonging to the currently selected program for prerequisite dropdown
  const potentialPrereqs = localModules.filter(
    (m) => m.program_id === formData.program_id && (!editingModule || m.id !== editingModule.id)
  );

  return (
    <div className="space-y-8 animate-fade-in">
      {/* Toast Notification System */}
      {(successMsg || errorMsg) && (
        <div className="fixed top-4 right-4 z-50 flex flex-col gap-2 max-w-md">
          {successMsg && (
            <div className="bg-emerald-500 text-white px-4 py-3 rounded-lg shadow-lg flex items-center justify-between transition-opacity duration-300">
              <span className="text-sm font-medium">{successMsg}</span>
              <button onClick={() => setSuccessMsg('')} className="ml-3 text-white hover:text-gray-200">
                &times;
              </button>
            </div>
          )}
          {errorMsg && (
            <div className="bg-rose-500 text-white px-4 py-3 rounded-lg shadow-lg flex items-center justify-between transition-opacity duration-300">
              <span className="text-sm font-medium">{errorMsg}</span>
              <button onClick={() => setErrorMsg('')} className="ml-3 text-white hover:text-gray-200">
                &times;
              </button>
            </div>
          )}
        </div>
      )}

      {/* Hero Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-white p-6 rounded-xl border border-gray-200 shadow-xs">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">Internship Syllabus & Modules</h2>
          <p className="text-sm text-gray-500 mt-1">
            Build and manage chronological curriculum chapters, attachment files, and unlocking schedules.
          </p>
        </div>
        {!isReadOnly && (
          <button
            onClick={openCreateModal}
            className="px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-lg shadow-xs hover:shadow-md transition-all duration-200 flex items-center gap-2 cursor-pointer"
          >
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
            </svg>
            Create Learning Module
          </button>
        )}
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        {[
          { label: 'Total Modules', value: stats?.total_modules || 0, color: 'border-l-blue-500 text-blue-600 bg-blue-50/50' },
          { label: 'Published Modules', value: stats?.published_modules || 0, color: 'border-l-emerald-500 text-emerald-600 bg-emerald-50/50' },
          { label: 'Draft Modules', value: stats?.draft_modules || 0, color: 'border-l-amber-500 text-amber-600 bg-amber-50/50' },
          { label: 'Resources Uploaded', value: stats?.resources_uploaded || 0, color: 'border-l-indigo-500 text-indigo-600 bg-indigo-50/50' },
          { label: 'Average Duration', value: stats?.avg_duration || 'N/A', color: 'border-l-rose-500 text-rose-600 bg-rose-50/50' }
        ].map((c, i) => (
          <div key={i} className={`bg-white p-5 rounded-xl border border-gray-200 border-l-4 ${c.color} shadow-xs`}>
            <p className="text-xs text-gray-500 font-semibold uppercase tracking-wider">{c.label}</p>
            <h3 className="text-2xl font-black mt-2 text-gray-900">{c.value}</h3>
          </div>
        ))}
      </div>

      {/* Filters bar */}
      <div className="bg-white p-5 rounded-xl border border-gray-200 flex flex-col md:flex-row gap-4 items-center justify-between shadow-xs">
        <div className="relative w-full md:w-80">
          <input
            type="text"
            placeholder="Search module title..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg text-sm focus:outline-hidden focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          />
          <svg className="absolute left-3.5 top-2.5 h-4.5 w-4.5 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
        </div>

        <div className="flex flex-wrap w-full md:w-auto gap-3 items-center">
          <select
            value={programFilter}
            onChange={(e) => setProgramFilter(e.target.value)}
            className="bg-white border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500"
          >
            <option value="">All Programs</option>
            {programs.map((p) => (
              <option key={p.id} value={p.id}>
                [{p.code}] {p.title}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="bg-white border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500"
          >
            <option value="">All Statuses</option>
            <option value="published">Published</option>
            <option value="draft">Draft</option>
          </select>

          {hasOrderChanges && !isReadOnly && (
            <button
              onClick={saveOrder}
              disabled={reorderMutation.isPending}
              className="px-4 py-2 bg-amber-500 text-white text-sm font-semibold rounded-lg shadow-xs hover:bg-amber-600 transition-colors flex items-center gap-1 cursor-pointer"
            >
              {reorderMutation.isPending ? 'Saving...' : 'Save Module Order'}
            </button>
          )}
        </div>
      </div>

      {/* Syllabus Table */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden shadow-xs">
        {isLoading ? (
          <div className="py-20 text-center">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-4 border-blue-500 border-t-transparent"></div>
            <p className="mt-2 text-gray-500 text-sm font-medium">Loading syllabus data...</p>
          </div>
        ) : localModules.length === 0 ? (
          <div className="py-20 text-center">
            <p className="text-gray-400 font-medium">No learning modules matched your criteria.</p>
            {!isReadOnly && (
              <button onClick={openCreateModal} className="text-blue-600 font-bold hover:underline mt-2 text-sm">
                Add one now
              </button>
            )}
          </div>
        ) : (
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200 text-xs font-bold text-gray-600 uppercase tracking-wider">
                {!isReadOnly && <th className="px-6 py-4.5 text-center w-16">Seq</th>}
                <th className="px-6 py-4.5">Module Name</th>
                <th className="px-6 py-4.5">Program Track</th>
                <th className="px-6 py-4.5">Duration</th>
                <th className="px-6 py-4.5">Unlock Rules</th>
                <th className="px-6 py-4.5">Resources</th>
                <th className="px-6 py-4.5">Status</th>
                <th className="px-6 py-4.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200 text-sm text-gray-700">
              {localModules.map((m, idx) => (
                <tr key={m.id} className="hover:bg-zinc-50/50 transition-colors">
                  {!isReadOnly && (
                    <td className="px-6 py-4 text-center">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          onClick={() => moveModule(idx, 'up')}
                          disabled={idx === 0}
                          className={`p-1.5 rounded-sm transition-colors ${idx === 0 ? 'text-gray-300' : 'text-gray-500 hover:bg-gray-100 hover:text-gray-900 cursor-pointer'}`}
                          title="Move up"
                        >
                          &uarr;
                        </button>
                        <button
                          onClick={() => moveModule(idx, 'down')}
                          disabled={idx === localModules.length - 1}
                          className={`p-1.5 rounded-sm transition-colors ${idx === localModules.length - 1 ? 'text-gray-300' : 'text-gray-500 hover:bg-gray-100 hover:text-gray-900 cursor-pointer'}`}
                          title="Move down"
                        >
                          &darr;
                        </button>
                      </div>
                    </td>
                  )}
                  <td className="px-6 py-4 max-w-sm">
                    <div className="font-semibold text-gray-900 hover:underline">
                      <Link href={`/dashboard/modules/${m.id}`}>
                        {m.module_title}
                      </Link>
                    </div>
                    {m.module_description && (
                      <p className="text-xs text-gray-400 mt-1 line-clamp-1">{m.module_description}</p>
                    )}
                  </td>
                  <td className="px-6 py-4 font-medium text-gray-600">
                    {m.program ? (
                      <span className="bg-zinc-100 text-zinc-700 font-semibold px-2 py-0.5 rounded text-xs select-none">
                        {m.program.code}
                      </span>
                    ) : (
                      '--'
                    )}
                  </td>
                  <td className="px-6 py-4 text-gray-500 font-medium">{m.estimated_duration || '--'}</td>
                  <td className="px-6 py-4 capitalize font-medium text-gray-600">
                    <div className="flex flex-col gap-0.5">
                      <span className="font-semibold">{m.unlock_type.replace('_', ' ')}</span>
                      {m.unlock_type === 'date_based' && m.unlock_date && (
                        <span className="text-[10px] text-gray-400 font-medium">
                          {new Date(m.unlock_date).toLocaleDateString()}
                        </span>
                      )}
                      {m.unlock_type === 'sequential' && m.prerequisite && (
                        <span className="text-[10px] text-blue-500 hover:underline">
                          Prereq: {m.prerequisite.module_title}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <span className="bg-blue-50 text-blue-700 font-bold px-2 py-0.5 rounded-full text-xs">
                      {m.resources?.length || 0} files
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    <button
                      onClick={() => !isReadOnly && togglePublishMutation.mutate({ id: m.id, is_published: !m.is_published })}
                      disabled={isReadOnly}
                      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold select-none ${
                        m.is_published
                          ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                          : 'bg-zinc-100 text-zinc-600 border border-zinc-200'
                      } ${!isReadOnly ? 'cursor-pointer hover:opacity-85' : ''}`}
                    >
                      <span className={`h-1.5 w-1.5 rounded-full mr-1.5 ${m.is_published ? 'bg-emerald-600 animate-pulse' : 'bg-zinc-400'}`}></span>
                      {m.is_published ? 'Published' : 'Draft'}
                    </button>
                  </td>
                  <td className="px-6 py-4 text-right">
                    <div className="flex items-center justify-end gap-3.5">
                      <Link href={`/dashboard/modules/${m.id}`} className="text-indigo-600 font-bold hover:text-indigo-900 flex items-center gap-1 select-none">
                        Manage Resources &rarr;
                      </Link>
                      {!isReadOnly && (
                        <>
                          <button
                            onClick={() => openEditModal(m)}
                            className="text-blue-600 font-semibold hover:text-blue-900 cursor-pointer"
                          >
                            Edit
                          </button>
                          <button
                            onClick={() => handleDelete(m.id)}
                            className="text-rose-600 font-semibold hover:text-rose-900 cursor-pointer"
                          >
                            Delete
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Module Edit/Create Modal Dialog */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-xl shadow-2xl max-w-lg w-full overflow-hidden border border-gray-200 transform scale-100 transition-all duration-300">
            <div className="bg-gray-50 border-b border-gray-100 px-6 py-4 flex items-center justify-between">
              <h3 className="text-lg font-bold text-gray-900">
                {editingModule ? 'Modify Learning Module' : 'Create Learning Module'}
              </h3>
              <button onClick={closeModal} className="text-gray-400 hover:text-gray-600 text-xl font-bold cursor-pointer">
                &times;
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              {/* Program selection */}
              <div>
                <label className="block text-xs font-bold text-gray-600 uppercase tracking-wider mb-1">
                  Program Track *
                </label>
                <select
                  value={formData.program_id}
                  onChange={(e) => setFormData({ ...formData, program_id: e.target.value })}
                  disabled={!!editingModule}
                  className="w-full bg-white border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-hidden focus:ring-2 focus:ring-blue-500"
                >
                  {programs.map((p) => (
                    <option key={p.id} value={p.id}>
                      [{p.code}] {p.title}
                    </option>
                  ))}
                </select>
              </div>

              {/* Title */}
              <div>
                <label className="block text-xs font-bold text-gray-600 uppercase tracking-wider mb-1">
                  Module Title *
                </label>
                <input
                  type="text"
                  placeholder="e.g., Introduction to React Context API"
                  value={formData.module_title}
                  onChange={(e) => setFormData({ ...formData, module_title: e.target.value })}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-hidden focus:ring-2 focus:ring-blue-500"
                  required
                />
              </div>

              {/* Description */}
              <div>
                <label className="block text-xs font-bold text-gray-600 uppercase tracking-wider mb-1">
                  Description
                </label>
                <textarea
                  placeholder="Summarize what this chapter covers."
                  value={formData.module_description}
                  onChange={(e) => setFormData({ ...formData, module_description: e.target.value })}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-hidden focus:ring-2 focus:ring-blue-500 h-20"
                />
              </div>

              {/* Learning Objectives */}
              <div>
                <label className="block text-xs font-bold text-gray-600 uppercase tracking-wider mb-1">
                  Learning Objectives (Markdown support)
                </label>
                <textarea
                  placeholder="Objectives interns will achieve, bulleted."
                  value={formData.learning_objectives}
                  onChange={(e) => setFormData({ ...formData, learning_objectives: e.target.value })}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-hidden focus:ring-2 focus:ring-blue-500 h-20"
                />
              </div>

              {/* Duration and Status */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-gray-600 uppercase tracking-wider mb-1">
                    Estimated Duration
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. 1 Week"
                    value={formData.estimated_duration}
                    onChange={(e) => setFormData({ ...formData, estimated_duration: e.target.value })}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-hidden focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-600 uppercase tracking-wider mb-1">
                    Module Sequence Order
                  </label>
                  <input
                    type="number"
                    value={formData.module_order}
                    onChange={(e) => setFormData({ ...formData, module_order: Number(e.target.value) })}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-hidden focus:ring-2 focus:ring-blue-500"
                    min={0}
                  />
                </div>
              </div>

              {/* Unlock Type Selector */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-gray-600 uppercase tracking-wider mb-1">
                    Unlock Trigger Rule
                  </label>
                  <select
                    value={formData.unlock_type}
                    onChange={(e) => setFormData({ ...formData, unlock_type: e.target.value })}
                    className="w-full bg-white border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-hidden focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="immediate">Immediate (Default)</option>
                    <option value="sequential">Sequential Progression</option>
                    <option value="date_based">Date-based</option>
                    <option value="manual">Manual Admin Toggle</option>
                  </select>
                </div>

                {formData.unlock_type === 'date_based' && (
                  <div>
                    <label className="block text-xs font-bold text-gray-600 uppercase tracking-wider mb-1">
                      Unlock Release Date *
                    </label>
                    <input
                      type="datetime-local"
                      value={formData.unlock_date}
                      onChange={(e) => setFormData({ ...formData, unlock_date: e.target.value })}
                      className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-hidden focus:ring-2 focus:ring-blue-500"
                      required
                    />
                  </div>
                )}

                {formData.unlock_type === 'sequential' && (
                  <div>
                    <label className="block text-xs font-bold text-gray-600 uppercase tracking-wider mb-1">
                      Prerequisite Module
                    </label>
                    <select
                      value={formData.prerequisite_module_id}
                      onChange={(e) => setFormData({ ...formData, prerequisite_module_id: e.target.value })}
                      className="w-full bg-white border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-hidden focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="">Choose previous module...</option>
                      {potentialPrereqs.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.module_title}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {formData.unlock_type === 'manual' && (
                  <div className="flex items-center mt-6">
                    <input
                      type="checkbox"
                      id="is_manually_unlocked"
                      checked={formData.is_manually_unlocked}
                      onChange={(e) => setFormData({ ...formData, is_manually_unlocked: e.target.checked })}
                      className="h-4 w-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
                    />
                    <label htmlFor="is_manually_unlocked" className="ml-2 text-sm font-semibold text-gray-700">
                      Force Unlocked?
                    </label>
                  </div>
                )}
              </div>

              {/* Publish Toggle */}
              <div className="flex items-center bg-gray-50 p-3 rounded-lg border border-gray-100">
                <input
                  type="checkbox"
                  id="is_published"
                  checked={formData.is_published}
                  onChange={(e) => setFormData({ ...formData, is_published: e.target.checked })}
                  className="h-4.5 w-4.5 text-blue-600 border-gray-300 rounded focus:ring-blue-500 cursor-pointer"
                />
                <div className="ml-3">
                  <label htmlFor="is_published" className="text-sm font-bold text-gray-900 cursor-pointer">
                    Publish Learning Module immediately
                  </label>
                  <p className="text-xs text-gray-500">
                    Enrolled interns will immediately gain access to materials if unlocked.
                  </p>
                </div>
              </div>

              {/* Form Buttons */}
              <div className="bg-gray-50 border-t border-gray-100 px-6 py-4 -mx-6 -mb-6 flex justify-end gap-3 mt-6">
                <button
                  type="button"
                  onClick={closeModal}
                  className="px-4 py-2 border border-gray-300 hover:bg-gray-100 text-gray-700 text-sm font-semibold rounded-lg transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createMutation.isPending || updateMutation.isPending}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-lg shadow-xs hover:shadow-md transition-all cursor-pointer"
                >
                  {createMutation.isPending || updateMutation.isPending ? 'Saving...' : 'Save Module'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
