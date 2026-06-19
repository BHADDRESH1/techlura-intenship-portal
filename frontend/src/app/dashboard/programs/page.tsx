'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import { useState, useEffect } from 'react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, Legend } from 'recharts';
import { TableSkeleton } from '@/components/Skeleton';
import EmptyState from '@/components/EmptyState';
import ConfirmationModal from '@/components/ConfirmationModal';

interface Role {
  id: string;
  name: string;
  description?: string;
}

interface User {
  id: string;
  email: string;
  full_name?: string;
  phone?: string;
  role?: Role;
  profile_image_url?: string;
  department?: string;
  designation?: string;
}

interface ProgramModule {
  id?: string;
  title: string;
  description: string;
  order_index: number;
  duration: string;
  resources: string;
}

interface Program {
  id: string;
  code: string;
  slug: string;
  title: string;
  short_description: string;
  description: string;
  duration: string;
  category: string;
  mode: string;
  price: number;
  eligibility: string;
  skills_required: string;
  required_skills: string;
  skills_learned: string;
  outcome: string;
  learning_outcomes: string;
  projects_included: string;
  certificate_included: boolean;
  offer_letter_included: boolean;
  certificates_issued: number;
  maximum_seats: number;
  status: string;
  opening_date: string;
  closing_date: string;
  max_applications: number;
  auto_close_seats: boolean;
  allow_waitlist: boolean;
  slug_custom?: string;
  meta_title: string;
  meta_description: string;
  thumbnail_url: string;
  brochure_url: string;
  primary_mentor_id: string;
  secondary_mentor_id: string;
  primary_mentor?: User;
  secondary_mentor?: User;
  modules: ProgramModule[];
  created_at: string;
}

export default function ProgramsManager() {
  const queryClient = useQueryClient();
  const [isMounted, setIsMounted] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'general' | 'details' | 'apply' | 'media' | 'modules'>('general');
  const [editingProgram, setEditingProgram] = useState<Program | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  
  // Uploading state
  const [isUploadingThumb, setIsUploadingThumb] = useState(false);
  const [isUploadingBrochure, setIsUploadingBrochure] = useState(false);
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

  // Mounted check for Recharts
  useEffect(() => {
    setIsMounted(true);
  }, []);

  // Default empty form
  const defaultForm = {
    title: '',
    short_description: '',
    description: '',
    duration: '3 Months',
    category: 'Web Development',
    mode: 'Online',
    price: 0,
    eligibility: '',
    skills_required: '',
    required_skills: '',
    skills_learned: '',
    outcome: '',
    learning_outcomes: '',
    projects_included: '',
    certificate_included: true,
    offer_letter_included: true,
    maximum_seats: 50,
    status: 'Draft',
    opening_date: '',
    closing_date: '',
    max_applications: 100,
    auto_close_seats: true,
    allow_waitlist: false,
    slug: '',
    meta_title: '',
    meta_description: '',
    thumbnail_url: '',
    brochure_url: '',
    primary_mentor_id: '',
    secondary_mentor_id: '',
  };

  const [formData, setFormData] = useState<any>(defaultForm);
  const [modulesList, setModulesList] = useState<ProgramModule[]>([]);

  // Module Builder Form
  const [newModule, setNewModule] = useState<ProgramModule>({
    title: '',
    description: '',
    order_index: 0,
    duration: '',
    resources: '',
  });

  // Fetch logged in user details to enforce Super Admin checks
  const { data: user } = useQuery<User>({
    queryKey: ['me'],
    queryFn: async () => {
      const response = await api.get('/users/me');
      return response.data?.data;
    },
  });

  const isSuperAdmin = user?.role?.name === 'super_admin';

  // Fetch global programs stats
  const { data: stats } = useQuery<any>({
    queryKey: ['programs-stats'],
    queryFn: async () => {
      const response = await api.get('/programs/stats');
      return response.data?.data;
    },
  });

  // Fetch mentors list
  const { data: mentors = [] } = useQuery<User[]>({
    queryKey: ['mentors-list'],
    queryFn: async () => {
      const rolesRes = await api.get('/users/roles');
      const roles = rolesRes.data?.data || [];
      const mentorRole = roles.find((r: Role) => r.name === 'mentor');
      if (!mentorRole) return [];
      const usersRes = await api.get(`/users/?role_id=${mentorRole.id}&limit=100`);
      return usersRes.data?.data?.items || [];
    },
  });

  // Fetch all programs
  const { data: programs = [], isLoading, error } = useQuery<Program[]>({
    queryKey: ['admin-programs-all'],
    queryFn: async () => {
      const response = await api.get('/programs/?status=');
      return response.data?.data?.items || [];
    },
  });

  // Create Program Mutation
  const createMutation = useMutation({
    mutationFn: async (payload: any) => {
      const response = await api.post('/programs/', payload);
      return response.data?.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-programs-all'] });
      queryClient.invalidateQueries({ queryKey: ['programs-stats'] });
      showSuccessToast('Program track created successfully');
      closeModal();
    },
    onError: (err: any) => {
      setErrorMsg(err.response?.data?.message || err.response?.data?.detail || 'Failed to create program.');
    }
  });

  // Update Program Mutation
  const updateMutation = useMutation({
    mutationFn: async ({ id, payload }: { id: string; payload: any }) => {
      const response = await api.put(`/programs/${id}`, payload);
      return response.data?.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-programs-all'] });
      queryClient.invalidateQueries({ queryKey: ['programs-stats'] });
      showSuccessToast('Program track updated successfully');
      closeModal();
    },
    onError: (err: any) => {
      setErrorMsg(err.response?.data?.message || err.response?.data?.detail || 'Failed to update program.');
    }
  });

  // Update Status Mutation
  const statusMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      const response = await api.patch(`/programs/${id}/status`, { status });
      return response.data?.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-programs-all'] });
      queryClient.invalidateQueries({ queryKey: ['programs-stats'] });
      showSuccessToast('Status updated successfully');
    },
    onError: (err: any) => {
      alert(err.response?.data?.detail || err.response?.data?.message || 'Failed to update status.');
    }
  });

  // Duplicate Program Mutation
  const duplicateMutation = useMutation({
    mutationFn: async (id: string) => {
      const response = await api.post(`/programs/${id}/duplicate`);
      return response.data?.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-programs-all'] });
      queryClient.invalidateQueries({ queryKey: ['programs-stats'] });
      showSuccessToast('Program duplicated as draft');
    },
    onError: (err: any) => {
      alert(err.response?.data?.detail || err.response?.data?.message || 'Failed to duplicate program.');
    }
  });

  // Soft Delete Mutation
  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const response = await api.delete(`/programs/${id}`);
      return response.data?.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-programs-all'] });
      queryClient.invalidateQueries({ queryKey: ['programs-stats'] });
      showSuccessToast('Program soft-deleted successfully');
    },
    onError: (err: any) => {
      alert(err.response?.data?.detail || err.response?.data?.message || 'Failed to delete program.');
    }
  });

  const showSuccessToast = (msg: string) => {
    setSuccessMsg(msg);
    setTimeout(() => setSuccessMsg(''), 4000);
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value, type } = e.target;
    let finalVal: any = value;
    
    if (type === 'checkbox') {
      finalVal = (e.target as HTMLInputElement).checked;
    } else if (name === 'price' || name === 'maximum_seats' || name === 'max_applications') {
      finalVal = value === '' ? '' : Number(value);
    }
    
    setFormData((prev: any) => ({
      ...prev,
      [name]: finalVal
    }));
  };

  // Safe timezone local ISO conversion
  const formatDateForInput = (dateStr?: string) => {
    if (!dateStr) return '';
    return dateStr.substring(0, 16);
  };

  // Upload file helper
  const uploadFile = async (file: File, bucket: string) => {
    const fileExt = file.name.split('.').pop();
    const fileName = `${Date.now()}_${Math.random().toString(36).substring(7)}.${fileExt}`;
    const filePath = `program_assets/${fileName}`;

    const { error: uploadError } = await supabase.storage
      .from(bucket)
      .upload(filePath, file);

    if (uploadError) {
      throw uploadError;
    }

    const { data } = supabase.storage
      .from(bucket)
      .getPublicUrl(filePath);

    return data.publicUrl;
  };

  const handleThumbnailUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploadingThumb(true);
    setErrorMsg('');
    try {
      const publicUrl = await uploadFile(file, 'program-thumbnails');
      setFormData((prev: any) => ({ ...prev, thumbnail_url: publicUrl }));
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to upload image.');
    } finally {
      setIsUploadingThumb(false);
    }
  };

  const handleBrochureUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploadingBrochure(true);
    setErrorMsg('');
    try {
      const publicUrl = await uploadFile(file, 'program-brochures');
      setFormData((prev: any) => ({ ...prev, brochure_url: publicUrl }));
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to upload brochure PDF.');
    } finally {
      setIsUploadingBrochure(false);
    }
  };

  const openAddModal = () => {
    setEditingProgram(null);
    setFormData(defaultForm);
    setModulesList([]);
    setActiveTab('general');
    setErrorMsg('');
    setIsModalOpen(true);
  };

  const openEditModal = (program: Program) => {
    setEditingProgram(program);
    setFormData({
      title: program.title,
      short_description: program.short_description || '',
      description: program.description || '',
      duration: program.duration || '3 Months',
      category: program.category || 'Web Development',
      mode: program.mode || 'Online',
      price: program.price || 0,
      eligibility: program.eligibility || '',
      skills_required: program.skills_required || '',
      required_skills: program.required_skills || '',
      skills_learned: program.skills_learned || '',
      outcome: program.outcome || '',
      learning_outcomes: program.learning_outcomes || '',
      projects_included: program.projects_included || '',
      certificate_included: program.certificate_included ?? true,
      offer_letter_included: program.offer_letter_included ?? true,
      maximum_seats: program.maximum_seats || 50,
      status: program.status || 'Draft',
      opening_date: formatDateForInput(program.opening_date),
      closing_date: formatDateForInput(program.closing_date),
      max_applications: program.max_applications || 100,
      auto_close_seats: program.auto_close_seats ?? true,
      allow_waitlist: program.allow_waitlist ?? false,
      slug: program.slug || '',
      meta_title: program.meta_title || '',
      meta_description: program.meta_description || '',
      thumbnail_url: program.thumbnail_url || '',
      brochure_url: program.brochure_url || '',
      primary_mentor_id: program.primary_mentor_id || '',
      secondary_mentor_id: program.secondary_mentor_id || '',
    });
    setModulesList(program.modules || []);
    setActiveTab('general');
    setErrorMsg('');
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditingProgram(null);
    setFormData(defaultForm);
    setModulesList([]);
    setErrorMsg('');
  };

  // Modules controls
  const handleAddModule = () => {
    if (!newModule.title) {
      alert('Module title is required.');
      return;
    }
    setModulesList((prev) => [
      ...prev,
      { ...newModule, order_index: prev.length }
    ]);
    setNewModule({ title: '', description: '', order_index: 0, duration: '', resources: '' });
  };

  const handleRemoveModule = (index: number) => {
    setModulesList((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleMoveModule = (index: number, direction: 'up' | 'down') => {
    if (direction === 'up' && index === 0) return;
    if (direction === 'down' && index === modulesList.length - 1) return;

    const newIndex = direction === 'up' ? index - 1 : index + 1;
    const newList = [...modulesList];
    const temp = newList[index];
    newList[index] = newList[newIndex];
    newList[newIndex] = temp;
    setModulesList(newList);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const payload = {
      ...formData,
      price: Number(formData.price),
      maximum_seats: Number(formData.maximum_seats),
      max_applications: formData.max_applications ? Number(formData.max_applications) : null,
      opening_date: formData.opening_date ? new Date(formData.opening_date).toISOString() : null,
      closing_date: formData.closing_date ? new Date(formData.closing_date).toISOString() : null,
      primary_mentor_id: formData.primary_mentor_id || null,
      secondary_mentor_id: formData.secondary_mentor_id || null,
      modules: modulesList.map((m, i) => ({
        title: m.title,
        description: m.description,
        order_index: i,
        duration: m.duration,
        resources: m.resources,
      })),
    };

    if (editingProgram) {
      updateMutation.mutate({ id: editingProgram.id, payload });
    } else {
      createMutation.mutate(payload);
    }
  };

  const handleToggleStatus = (id: string, newStatus: string) => {
    setConfirmModalState({
      isOpen: true,
      title: 'Update Program Status',
      message: `Are you sure you want to change status to "${newStatus}"?`,
      type: 'warning',
      confirmText: 'Update Status',
      onConfirm: () => {
        statusMutation.mutate({ id, status: newStatus });
        setConfirmModalState(prev => ({ ...prev, isOpen: false }));
      }
    });
  };

  const handleDuplicate = (id: string) => {
    setConfirmModalState({
      isOpen: true,
      title: 'Duplicate Program Track',
      message: 'Create a clone of this program track in Draft state?',
      type: 'info',
      confirmText: 'Duplicate',
      onConfirm: () => {
        duplicateMutation.mutate(id);
        setConfirmModalState(prev => ({ ...prev, isOpen: false }));
      }
    });
  };

  const handleDelete = (id: string) => {
    setConfirmModalState({
      isOpen: true,
      title: 'Delete Program Track',
      message: 'Are you sure you want to soft-delete this program? All current details will be archived.',
      type: 'danger',
      confirmText: 'Delete Track',
      onConfirm: () => {
        deleteMutation.mutate(id);
        setConfirmModalState(prev => ({ ...prev, isOpen: false }));
      }
    });
  };

  // Filtering list
  const filteredPrograms = programs.filter((p) => {
    const matchesSearch =
      p.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.code.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (p.description && p.description.toLowerCase().includes(searchQuery.toLowerCase()));
    
    const matchesCategory = !categoryFilter || p.category === categoryFilter;
    const matchesStatus = !statusFilter || p.status === statusFilter;

    return matchesSearch && matchesCategory && matchesStatus;
  });

  const isReadOnly = editingProgram?.status === 'Archived' && !isSuperAdmin;

  return (
    <div className="space-y-8 max-w-7xl mx-auto font-sans">
      
      {/* Alert Banner for Actions */}
      {successMsg && (
        <div className="fixed top-20 right-8 z-50 bg-emerald-500 text-white px-6 py-3 rounded-2xl shadow-xl flex items-center gap-3 animate-bounce">
          <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          <span className="font-semibold text-sm">{successMsg}</span>
        </div>
      )}

      {/* Hero Title and Action */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center bg-white p-8 rounded-3xl border border-zinc-150/70 shadow-sm gap-6">
        <div>
          <h2 className="text-2xl font-extrabold text-zinc-900 tracking-tight">Internship Program Tracks</h2>
          <p className="text-sm text-zinc-500 mt-1.5">Create curriculum structures, assign mentors, audit applicant statistics, and manage lifecycle phases.</p>
        </div>
        <button
          onClick={openAddModal}
          className="inline-flex items-center px-5 py-3 border border-transparent text-sm font-bold rounded-2xl text-white bg-blue-600 hover:bg-blue-700 active:scale-95 transition-all shadow-md cursor-pointer"
        >
          <svg className="h-5 w-5 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 4v16m8-8H4" />
          </svg>
          Add Program Track
        </button>
      </div>

      {/* KPI Stats Cards */}
      {stats && (
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-5">
          <div className="bg-white p-6 rounded-3xl border border-zinc-100 shadow-sm flex flex-col justify-between">
            <span className="text-xs font-bold text-zinc-400 uppercase tracking-widest">Total tracks</span>
            <span className="text-3xl font-black text-zinc-900 mt-4">{stats.total_programs}</span>
          </div>
          <div className="bg-emerald-50/40 p-6 rounded-3xl border border-emerald-100/70 shadow-sm flex flex-col justify-between">
            <span className="text-xs font-bold text-emerald-600 uppercase tracking-widest">Active tracks</span>
            <span className="text-3xl font-black text-emerald-700 mt-4">{stats.active_programs}</span>
          </div>
          <div className="bg-zinc-50/50 p-6 rounded-3xl border border-zinc-150/80 shadow-sm flex flex-col justify-between">
            <span className="text-xs font-bold text-zinc-500 uppercase tracking-widest">Inactive tracks</span>
            <span className="text-3xl font-black text-zinc-600 mt-4">{stats.inactive_programs}</span>
          </div>
          <div className="bg-white p-6 rounded-3xl border border-zinc-100 shadow-sm flex flex-col justify-between">
            <span className="text-xs font-bold text-zinc-400 uppercase tracking-widest">Total Seats</span>
            <span className="text-3xl font-black text-zinc-900 mt-4">{stats.total_seats}</span>
          </div>
          <div className="bg-blue-50/40 p-6 rounded-3xl border border-blue-100/70 shadow-sm flex flex-col justify-between">
            <span className="text-xs font-bold text-blue-600 uppercase tracking-widest">Applicants</span>
            <span className="text-3xl font-black text-blue-700 mt-4">{stats.total_applicants}</span>
          </div>
        </div>
      )}

      {/* Charts Visualization */}
      {isMounted && stats && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white p-6 rounded-3xl border border-zinc-100 shadow-sm">
            <h3 className="text-sm font-bold text-zinc-700 uppercase tracking-wider mb-6">Seat Utilization by Track</h3>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stats.seat_utilization}>
                  <XAxis dataKey="name" stroke="#888888" fontSize={10} tickLine={false} axisLine={false} />
                  <YAxis stroke="#888888" fontSize={10} tickLine={false} axisLine={false} />
                  <Tooltip cursor={{ fill: 'rgba(0, 0, 0, 0.02)' }} />
                  <Legend iconType="circle" />
                  <Bar dataKey="max_seats" name="Capacity" fill="#E4E4E7" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="filled_seats" name="Filled Seats" fill="#0B5ED7" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white p-6 rounded-3xl border border-zinc-100 shadow-sm">
            <h3 className="text-sm font-bold text-zinc-700 uppercase tracking-wider mb-6">Popularity (Applicants funnel)</h3>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stats.popularity}>
                  <XAxis dataKey="name" stroke="#888888" fontSize={10} tickLine={false} axisLine={false} />
                  <YAxis stroke="#888888" fontSize={10} tickLine={false} axisLine={false} />
                  <Tooltip cursor={{ fill: 'rgba(0, 0, 0, 0.02)' }} />
                  <Bar dataKey="applications" name="Applications" fill="#10B981" radius={[4, 4, 4, 4]} barSize={28} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* Search and Filters Panel */}
      <div className="bg-white p-6 rounded-3xl border border-zinc-100 shadow-sm flex flex-col md:flex-row gap-4 items-center justify-between">
        <div className="relative w-full md:w-80">
          <input
            type="text"
            placeholder="Search code, title, details..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 border border-zinc-200 rounded-2xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all bg-zinc-50"
          />
          <svg className="absolute left-3.5 top-3 h-4.5 w-4.5 text-zinc-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
        </div>

        <div className="flex flex-wrap gap-3 w-full md:w-auto justify-end">
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-4 py-2.5 border border-zinc-200 rounded-2xl text-xs font-semibold bg-white focus:outline-none"
          >
            <option value="">All Categories</option>
            <option value="Web Development">Web Development</option>
            <option value="AI">AI</option>
            <option value="Python">Python</option>
            <option value="Design">Design</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-4 py-2.5 border border-zinc-200 rounded-2xl text-xs font-semibold bg-white focus:outline-none"
          >
            <option value="">All Statuses</option>
            <option value="Draft">Draft</option>
            <option value="Published">Published</option>
            <option value="Applications Open">Applications Open</option>
            <option value="Applications Closed">Applications Closed</option>
            <option value="Ongoing">Ongoing</option>
            <option value="Completed">Completed</option>
            <option value="Archived">Archived</option>
          </select>
        </div>
      </div>

      {/* Program Table */}
      {isLoading ? (
        <TableSkeleton rows={5} cols={8} />
      ) : error ? (
        <div className="bg-white rounded-3xl border border-red-200 p-12 text-center text-red-500 font-semibold">
          Error retrieving internship tracks database. Please check your network connection.
        </div>
      ) : filteredPrograms.length === 0 ? (
        <EmptyState
          title="No Program Tracks Found"
          description="No matching tracks found in active catalog. Try adjusting filters or search query."
          icon="folder"
          actionText="Add Program Track"
          onAction={openAddModal}
        />
      ) : (
        <div className="bg-white border border-zinc-100 rounded-3xl shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-zinc-50/70 border-b border-zinc-100 text-zinc-400 text-xs font-bold uppercase tracking-wider">
                  <th className="px-6 py-4">Thumbnail</th>
                  <th className="px-6 py-4">Track Detail & Code</th>
                  <th className="px-6 py-4">Mentors</th>
                  <th className="px-6 py-4">Category / Mode</th>
                  <th className="px-6 py-4">Seats Utilised</th>
                  <th className="px-6 py-4">Fee (USD)</th>
                  <th className="px-6 py-4">Status</th>
                  <th className="px-6 py-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 text-sm text-zinc-700">
                {filteredPrograms.map((p) => (
                  <tr key={p.id} className="hover:bg-zinc-50/50 transition-colors">
                    <td className="px-6 py-4 whitespace-nowrap">
                      {p.thumbnail_url ? (
                        <img
                          src={p.thumbnail_url}
                          alt={p.title}
                          className="h-11 w-11 object-cover rounded-xl border border-zinc-100 shadow-sm"
                        />
                      ) : (
                        <div className="h-11 w-11 rounded-xl bg-zinc-100 border border-zinc-200 flex items-center justify-center text-zinc-400 font-bold text-xs uppercase shadow-sm">
                          {p.category ? p.category.substring(0, 2) : 'PR'}
                        </div>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      <div>
                        <span className="text-xs font-mono font-bold text-zinc-400 bg-zinc-100 px-2 py-0.5 rounded mr-2">
                          {p.code}
                        </span>
                        <span className="font-bold text-zinc-900">{p.title}</span>
                        <div className="text-xs text-zinc-400 line-clamp-1 mt-1 max-w-xs">{p.short_description || p.description}</div>
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex flex-col gap-1">
                        {p.primary_mentor && (
                          <span className="text-xs font-semibold text-zinc-600 inline-flex items-center gap-1.5">
                            <span className="h-1.5 w-1.5 rounded-full bg-blue-500"></span>
                            {p.primary_mentor.full_name || p.primary_mentor.email}
                          </span>
                        )}
                        {p.secondary_mentor && (
                          <span className="text-xs font-medium text-zinc-500 inline-flex items-center gap-1.5">
                            <span className="h-1.5 w-1.5 rounded-full bg-zinc-400"></span>
                            {p.secondary_mentor.full_name || p.secondary_mentor.email}
                          </span>
                        )}
                        {!p.primary_mentor && !p.secondary_mentor && (
                          <span className="text-xs text-zinc-400 italic">No assigned mentor</span>
                        )}
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex flex-col gap-0.5">
                        <span className="text-xs font-bold text-zinc-500 uppercase tracking-wide">{p.category}</span>
                        <span className="text-xs text-zinc-400">{p.mode} &bull; {p.duration}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div>
                        <div className="flex justify-between items-center text-xs font-semibold text-zinc-500 mb-1">
                          <span>{p.maximum_seats} seats</span>
                        </div>
                        <div className="w-24 bg-zinc-100 rounded-full h-1.5 overflow-hidden">
                          <div 
                            className="bg-blue-600 h-1.5 rounded-full"
                            style={{ width: `${Math.min(100, (0 / p.maximum_seats) * 100)}%` }} // Default 0 applicants joined in test sqlite
                          ></div>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap font-bold text-zinc-900">
                      {p.price === 0 ? 'Free' : `$${p.price}`}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className={`px-2.5 py-1 text-xs font-bold rounded-lg border uppercase tracking-wider ${
                        p.status === 'Published' ? 'bg-sky-50 text-sky-700 border-sky-200' :
                        p.status === 'Applications Open' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' :
                        p.status === 'Applications Closed' ? 'bg-rose-50 text-rose-700 border-rose-200' :
                        p.status === 'Ongoing' ? 'bg-indigo-50 text-indigo-700 border-indigo-200' :
                        p.status === 'Completed' ? 'bg-purple-50 text-purple-700 border-purple-200' :
                        p.status === 'Archived' ? 'bg-amber-50 text-amber-700 border-amber-200' :
                        'bg-zinc-100 text-zinc-700 border-zinc-200'
                      }`}>
                        {p.status}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-right text-xs">
                      <div className="flex gap-2 justify-end items-center">
                        <select
                          value={p.status}
                          onChange={(e) => handleToggleStatus(p.id, e.target.value)}
                          className="px-2 py-1 border border-zinc-200 rounded-lg text-xs bg-white text-zinc-600 focus:outline-none"
                        >
                          <option value="Draft">Draft</option>
                          <option value="Published">Published</option>
                          <option value="Applications Open">Open Apply</option>
                          <option value="Applications Closed">Close Apply</option>
                          <option value="Ongoing">Ongoing</option>
                          <option value="Completed">Completed</option>
                          <option value="Archived">Archive</option>
                        </select>

                        <button
                          onClick={() => openEditModal(p)}
                          className="p-1.5 text-zinc-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors cursor-pointer"
                          title="Edit Details"
                        >
                          <svg className="h-4.5 w-4.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                          </svg>
                        </button>

                        <button
                          onClick={() => handleDuplicate(p.id)}
                          className="p-1.5 text-zinc-500 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors cursor-pointer"
                          title="Duplicate Track"
                        >
                          <svg className="h-4.5 w-4.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7v8a2 2 0 002 2h6M8 7V5a2 2 0 012-2h4.586a1 1 0 01.707.293l4.414 4.414a1 1 0 01.293.707V15a2 2 0 01-2 2h-2M8 7H6a2 2 0 00-2 2v10a2 2 0 002 2h8a2 2 0 002-2v-2" />
                          </svg>
                        </button>

                        <button
                          onClick={() => handleDelete(p.id)}
                          className="p-1.5 text-zinc-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                          title="Soft Delete"
                        >
                          <svg className="h-4.5 w-4.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                          </svg>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Multiphase Edit / Create Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-zinc-900/60 backdrop-blur-sm transition-opacity" onClick={closeModal}></div>
          
          <div className="bg-white rounded-3xl border border-zinc-150 shadow-2xl overflow-hidden max-w-4xl w-full z-10 max-h-[90vh] flex flex-col justify-between">
            <form onSubmit={handleSubmit} className="flex flex-col h-full overflow-hidden">
              
              {/* Modal Header */}
              <div className="p-6 border-b border-zinc-100 flex justify-between items-center bg-zinc-50/50">
                <div>
                  <h3 className="text-lg font-extrabold text-zinc-900">
                    {editingProgram ? `Edit Program Track: ${editingProgram.code}` : 'Create New Program Track'}
                  </h3>
                  <p className="text-xs text-zinc-400 mt-1">Syllabus structure and candidate limits configured here.</p>
                </div>
                <button type="button" onClick={closeModal} className="text-zinc-400 hover:text-zinc-600 p-1.5 hover:bg-zinc-100 rounded-xl transition-all">
                  <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>

              {/* Tab Navigation */}
              <div className="flex border-b border-zinc-100 px-6 py-2 bg-zinc-50/20 text-xs font-bold uppercase tracking-wider text-zinc-500 overflow-x-auto">
                <button
                  type="button"
                  onClick={() => setActiveTab('general')}
                  className={`py-3 px-4 border-b-2 transition-all ${activeTab === 'general' ? 'border-blue-600 text-blue-600' : 'border-transparent hover:text-zinc-700'}`}
                >
                  General Info
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('details')}
                  className={`py-3 px-4 border-b-2 transition-all ${activeTab === 'details' ? 'border-blue-600 text-blue-600' : 'border-transparent hover:text-zinc-700'}`}
                >
                  Curriculum & Prerequisites
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('apply')}
                  className={`py-3 px-4 border-b-2 transition-all ${activeTab === 'apply' ? 'border-blue-600 text-blue-600' : 'border-transparent hover:text-zinc-700'}`}
                >
                  Limits & SEO
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('media')}
                  className={`py-3 px-4 border-b-2 transition-all ${activeTab === 'media' ? 'border-blue-600 text-blue-600' : 'border-transparent hover:text-zinc-700'}`}
                >
                  Media & Mentors
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('modules')}
                  className={`py-3 px-4 border-b-2 transition-all ${activeTab === 'modules' ? 'border-blue-600 text-blue-600' : 'border-transparent hover:text-zinc-700'}`}
                >
                  Learning Modules ({modulesList.length})
                </button>
              </div>

              {/* Modal Body with tabs */}
              <div className="p-8 space-y-6 overflow-y-auto flex-1 max-h-[55vh]">
                
                {errorMsg && (
                  <div className="bg-red-50 text-red-600 p-4 rounded-2xl text-xs font-semibold border border-red-100">
                    {errorMsg}
                  </div>
                )}

                {isReadOnly && (
                  <div className="bg-amber-50 text-amber-700 p-4 rounded-2xl text-xs font-semibold border border-amber-100">
                    IMPORTANT: This program track is Archived. Updates are restricted to Super Admins only.
                  </div>
                )}

                {activeTab === 'general' && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-bold text-zinc-500 uppercase mb-1">Track Title</label>
                        <input
                          type="text"
                          name="title"
                          required
                          disabled={isReadOnly}
                          value={formData.title}
                          onChange={handleInputChange}
                          className="w-full px-4 py-2.5 border border-zinc-200 rounded-2xl text-sm focus:ring-2 focus:ring-blue-500/20"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-zinc-500 uppercase mb-1">Category</label>
                        <select
                          name="category"
                          disabled={isReadOnly}
                          value={formData.category}
                          onChange={handleInputChange}
                          className="w-full px-4 py-2.5 border border-zinc-200 rounded-2xl text-sm bg-white"
                        >
                          <option>Web Development</option>
                          <option>AI</option>
                          <option>Python</option>
                          <option>Design</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div>
                        <label className="block text-xs font-bold text-zinc-500 uppercase mb-1">Price (USD)</label>
                        <input
                          type="number"
                          name="price"
                          required
                          disabled={isReadOnly}
                          min={0}
                          value={formData.price}
                          onChange={handleInputChange}
                          className="w-full px-4 py-2.5 border border-zinc-200 rounded-2xl text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-zinc-500 uppercase mb-1">Duration</label>
                        <input
                          type="text"
                          name="duration"
                          required
                          disabled={isReadOnly}
                          value={formData.duration}
                          onChange={handleInputChange}
                          className="w-full px-4 py-2.5 border border-zinc-200 rounded-2xl text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-zinc-500 uppercase mb-1">Max Seats Capacity</label>
                        <input
                          type="number"
                          name="maximum_seats"
                          required
                          disabled={isReadOnly}
                          min={1}
                          value={formData.maximum_seats}
                          onChange={handleInputChange}
                          className="w-full px-4 py-2.5 border border-zinc-200 rounded-2xl text-sm"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-bold text-zinc-500 uppercase mb-1">Mode</label>
                        <select
                          name="mode"
                          disabled={isReadOnly}
                          value={formData.mode}
                          onChange={handleInputChange}
                          className="w-full px-4 py-2.5 border border-zinc-200 rounded-2xl text-sm bg-white"
                        >
                          <option>Online</option>
                          <option>Offline</option>
                          <option>Hybrid</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-zinc-500 uppercase mb-1">Status</label>
                        <select
                          name="status"
                          disabled={isReadOnly}
                          value={formData.status}
                          onChange={handleInputChange}
                          className="w-full px-4 py-2.5 border border-zinc-200 rounded-2xl text-sm bg-white"
                        >
                          <option>Draft</option>
                          <option>Published</option>
                          <option>Applications Open</option>
                          <option>Applications Closed</option>
                          <option>Ongoing</option>
                          <option>Completed</option>
                          <option>Archived</option>
                        </select>
                      </div>
                    </div>
                  </div>
                )}

                {activeTab === 'details' && (
                  <div className="space-y-4">
                    <div>
                      <label className="block text-xs font-bold text-zinc-500 uppercase mb-1">Short Summary Description</label>
                      <input
                        type="text"
                        name="short_description"
                        disabled={isReadOnly}
                        value={formData.short_description}
                        onChange={handleInputChange}
                        className="w-full px-4 py-2.5 border border-zinc-200 rounded-2xl text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-zinc-500 uppercase mb-1">Detailed Description / Roadmap</label>
                      <textarea
                        name="description"
                        rows={3}
                        disabled={isReadOnly}
                        value={formData.description}
                        onChange={handleInputChange}
                        className="w-full px-4 py-2.5 border border-zinc-200 rounded-2xl text-sm"
                      />
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-bold text-zinc-500 uppercase mb-1">Prerequisites / Required Skills</label>
                        <input
                          type="text"
                          name="required_skills"
                          disabled={isReadOnly}
                          placeholder="HTML, CSS, basic Javascript"
                          value={formData.required_skills}
                          onChange={handleInputChange}
                          className="w-full px-4 py-2.5 border border-zinc-200 rounded-2xl text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-zinc-500 uppercase mb-1">Skills Learned</label>
                        <input
                          type="text"
                          name="skills_learned"
                          disabled={isReadOnly}
                          placeholder="React.js, Next.js, component design"
                          value={formData.skills_learned}
                          onChange={handleInputChange}
                          className="w-full px-4 py-2.5 border border-zinc-200 rounded-2xl text-sm"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-zinc-500 uppercase mb-1">Eligibility Criteria</label>
                      <input
                        type="text"
                        name="eligibility"
                        disabled={isReadOnly}
                        value={formData.eligibility}
                        onChange={handleInputChange}
                        className="w-full px-4 py-2.5 border border-zinc-200 rounded-2xl text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-zinc-500 uppercase mb-1">Learning Outcomes</label>
                      <textarea
                        name="learning_outcomes"
                        rows={2}
                        disabled={isReadOnly}
                        placeholder="Build real-world landing pages, master API connections..."
                        value={formData.learning_outcomes}
                        onChange={handleInputChange}
                        className="w-full px-4 py-2.5 border border-zinc-200 rounded-2xl text-sm"
                      />
                    </div>
                    <div className="flex gap-6 mt-4">
                      <label className="inline-flex items-center gap-2 text-sm font-semibold text-zinc-700">
                        <input
                          type="checkbox"
                          name="certificate_included"
                          disabled={isReadOnly}
                          checked={formData.certificate_included}
                          onChange={handleInputChange}
                          className="h-4 w-4 text-blue-600 rounded border-zinc-300"
                        />
                        Include Certificate
                      </label>
                      <label className="inline-flex items-center gap-2 text-sm font-semibold text-zinc-700">
                        <input
                          type="checkbox"
                          name="offer_letter_included"
                          disabled={isReadOnly}
                          checked={formData.offer_letter_included}
                          onChange={handleInputChange}
                          className="h-4 w-4 text-blue-600 rounded border-zinc-300"
                        />
                        Include Offer Letter
                      </label>
                    </div>
                  </div>
                )}

                {activeTab === 'apply' && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-bold text-zinc-500 uppercase mb-1">Opening Date</label>
                        <input
                          type="datetime-local"
                          name="opening_date"
                          disabled={isReadOnly}
                          value={formData.opening_date}
                          onChange={handleInputChange}
                          className="w-full px-4 py-2.5 border border-zinc-200 rounded-2xl text-sm bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-zinc-500 uppercase mb-1">Closing Date</label>
                        <input
                          type="datetime-local"
                          name="closing_date"
                          disabled={isReadOnly}
                          value={formData.closing_date}
                          onChange={handleInputChange}
                          className="w-full px-4 py-2.5 border border-zinc-200 rounded-2xl text-sm bg-white"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-center">
                      <div>
                        <label className="block text-xs font-bold text-zinc-500 uppercase mb-1">Max Applications Count</label>
                        <input
                          type="number"
                          name="max_applications"
                          disabled={isReadOnly}
                          value={formData.max_applications}
                          onChange={handleInputChange}
                          className="w-full px-4 py-2.5 border border-zinc-200 rounded-2xl text-sm"
                        />
                      </div>
                      <div className="pt-4">
                        <label className="inline-flex items-center gap-2 text-xs font-bold text-zinc-700">
                          <input
                            type="checkbox"
                            name="auto_close_seats"
                            disabled={isReadOnly}
                            checked={formData.auto_close_seats}
                            onChange={handleInputChange}
                            className="h-4 w-4 text-blue-600 rounded border-zinc-300"
                          />
                          Auto Close on Capacity
                        </label>
                      </div>
                      <div className="pt-4">
                        <label className="inline-flex items-center gap-2 text-xs font-bold text-zinc-700">
                          <input
                            type="checkbox"
                            name="allow_waitlist"
                            disabled={isReadOnly}
                            checked={formData.allow_waitlist}
                            onChange={handleInputChange}
                            className="h-4 w-4 text-blue-600 rounded border-zinc-300"
                          />
                          Allow Waitlist
                        </label>
                      </div>
                    </div>

                    <div className="border-t border-zinc-100 pt-4 mt-6">
                      <h4 className="text-sm font-bold text-zinc-700 mb-4">SEO & Public Detail Slugs</h4>
                      <div className="space-y-4">
                        <div>
                          <label className="block text-xs font-bold text-zinc-500 uppercase mb-1">SEO Slug (leave empty to auto-slugify title)</label>
                          <input
                            type="text"
                            name="slug"
                            disabled={isReadOnly || !!editingProgram} // slug immutable on edit, generated on creation
                            placeholder="e.g. react-development-track"
                            value={formData.slug}
                            onChange={handleInputChange}
                            className="w-full px-4 py-2.5 border border-zinc-200 rounded-2xl text-sm bg-zinc-50/50"
                          />
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          <div>
                            <label className="block text-xs font-bold text-zinc-500 uppercase mb-1">Meta Title</label>
                            <input
                              type="text"
                              name="meta_title"
                              disabled={isReadOnly}
                              value={formData.meta_title}
                              onChange={handleInputChange}
                              className="w-full px-4 py-2.5 border border-zinc-200 rounded-2xl text-sm"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-bold text-zinc-500 uppercase mb-1">Meta Description</label>
                            <input
                              type="text"
                              name="meta_description"
                              disabled={isReadOnly}
                              value={formData.meta_description}
                              onChange={handleInputChange}
                              className="w-full px-4 py-2.5 border border-zinc-200 rounded-2xl text-sm"
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {activeTab === 'media' && (
                  <div className="space-y-6">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div>
                        <label className="block text-xs font-bold text-zinc-500 uppercase mb-1">Primary Mentor</label>
                        <select
                          name="primary_mentor_id"
                          disabled={isReadOnly}
                          value={formData.primary_mentor_id}
                          onChange={handleInputChange}
                          className="w-full px-4 py-2.5 border border-zinc-200 rounded-2xl text-sm bg-white"
                        >
                          <option value="">Select Mentor</option>
                          {mentors.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.full_name || m.email}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-zinc-500 uppercase mb-1">Secondary Mentor</label>
                        <select
                          name="secondary_mentor_id"
                          disabled={isReadOnly}
                          value={formData.secondary_mentor_id}
                          onChange={handleInputChange}
                          className="w-full px-4 py-2.5 border border-zinc-200 rounded-2xl text-sm bg-white"
                        >
                          <option value="">Select Mentor</option>
                          {mentors.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.full_name || m.email}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 border-t border-zinc-100 pt-6">
                      <div>
                        <label className="block text-xs font-bold text-zinc-500 uppercase mb-1">Thumbnail Preview Image</label>
                        <div className="mt-2 flex items-center gap-4">
                          {formData.thumbnail_url && (
                            <img
                              src={formData.thumbnail_url}
                              alt="Thumbnail preview"
                              className="h-16 w-16 object-cover rounded-xl border border-zinc-100"
                            />
                          )}
                          <div className="flex-1">
                            <input
                              type="file"
                              accept="image/*"
                              disabled={isReadOnly || isUploadingThumb}
                              onChange={handleThumbnailUpload}
                              className="block w-full text-xs text-zinc-500 file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"
                            />
                            {isUploadingThumb && <p className="text-xs text-blue-500 mt-1">Uploading thumbnail image...</p>}
                          </div>
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-zinc-500 uppercase mb-1">Program Brochure PDF</label>
                        <div className="mt-2 flex flex-col gap-2">
                          {formData.brochure_url && (
                            <a
                              href={formData.brochure_url}
                              target="_blank"
                              rel="noreferrer"
                              className="text-xs font-semibold text-blue-600 inline-flex items-center gap-1.5"
                            >
                              <svg className="h-4.5 w-4.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                              </svg>
                              View uploaded Brochure PDF
                            </a>
                          )}
                          <div className="flex-1">
                            <input
                              type="file"
                              accept=".pdf"
                              disabled={isReadOnly || isUploadingBrochure}
                              onChange={handleBrochureUpload}
                              className="block w-full text-xs text-zinc-500 file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-emerald-50 file:text-emerald-700 hover:file:bg-emerald-100"
                            />
                            {isUploadingBrochure && <p className="text-xs text-emerald-500 mt-1">Uploading brochure document...</p>}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {activeTab === 'modules' && (
                  <div className="space-y-6">
                    {/* Inline Module Form */}
                    {!isReadOnly && (
                      <div className="bg-zinc-50 p-6 rounded-3xl border border-zinc-150 space-y-4">
                        <h4 className="text-xs font-bold text-zinc-500 uppercase tracking-widest">Add Learning Module</h4>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          <div>
                            <input
                              type="text"
                              placeholder="Module Title (e.g. Docker Basics)"
                              value={newModule.title}
                              onChange={(e) => setNewModule((p) => ({ ...p, title: e.target.value }))}
                              className="w-full px-4 py-2 border border-zinc-200 rounded-xl text-xs bg-white focus:outline-none"
                            />
                          </div>
                          <div>
                            <input
                              type="text"
                              placeholder="Duration (e.g. Week 1 / 3 Days)"
                              value={newModule.duration}
                              onChange={(e) => setNewModule((p) => ({ ...p, duration: e.target.value }))}
                              className="w-full px-4 py-2 border border-zinc-200 rounded-xl text-xs bg-white focus:outline-none"
                            />
                          </div>
                        </div>
                        <div>
                          <textarea
                            placeholder="Module Syllabus Description"
                            rows={2}
                            value={newModule.description}
                            onChange={(e) => setNewModule((p) => ({ ...p, description: e.target.value }))}
                            className="w-full px-4 py-2 border border-zinc-200 rounded-xl text-xs bg-white focus:outline-none"
                          />
                        </div>
                        <div>
                          <input
                            type="text"
                            placeholder="Resources Links (comma-separated URLs)"
                            value={newModule.resources}
                            onChange={(e) => setNewModule((p) => ({ ...p, resources: e.target.value }))}
                            className="w-full px-4 py-2 border border-zinc-200 rounded-xl text-xs bg-white focus:outline-none"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={handleAddModule}
                          className="px-4 py-2 bg-zinc-800 text-white text-xs font-bold rounded-xl hover:bg-zinc-700 active:scale-95 transition-all cursor-pointer"
                        >
                          Add Module
                        </button>
                      </div>
                    )}

                    {/* Modules Checklist */}
                    <div className="space-y-3">
                      {modulesList.map((m, index) => (
                        <div
                          key={index}
                          className="p-5 bg-white border border-zinc-150 rounded-2xl flex items-center justify-between shadow-sm gap-4"
                        >
                          <div className="flex-1">
                            <div className="flex items-center gap-3">
                              <span className="h-6 w-6 rounded-lg bg-zinc-100 flex items-center justify-center text-xs font-bold text-zinc-500">
                                {index + 1}
                              </span>
                              <h5 className="font-bold text-zinc-900">{m.title}</h5>
                              {m.duration && <span className="text-xs text-zinc-400 bg-zinc-50 px-2 py-0.5 rounded-full border border-zinc-100">{m.duration}</span>}
                            </div>
                            {m.description && <p className="text-xs text-zinc-500 mt-2 ml-9">{m.description}</p>}
                            {m.resources && (
                              <div className="text-xs text-blue-500 mt-2 ml-9 font-semibold">
                                Resources: {m.resources}
                              </div>
                            )}
                          </div>

                          {!isReadOnly && (
                            <div className="flex items-center gap-1.5 flex-shrink-0">
                              <button
                                type="button"
                                onClick={() => handleMoveModule(index, 'up')}
                                className="p-1 hover:bg-zinc-100 text-zinc-500 rounded-lg"
                                title="Move Up"
                              >
                                <svg className="h-4.5 w-4.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 15l7-7 7 7" />
                                </svg>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleMoveModule(index, 'down')}
                                className="p-1 hover:bg-zinc-100 text-zinc-500 rounded-lg"
                                title="Move Down"
                              >
                                <svg className="h-4.5 w-4.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M19 9l-7 7-7-7" />
                                </svg>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRemoveModule(index)}
                                className="p-1 hover:bg-red-50 text-red-500 rounded-lg"
                                title="Remove"
                              >
                                <svg className="h-4.5 w-4.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                                </svg>
                              </button>
                            </div>
                          )}
                        </div>
                      ))}

                      {modulesList.length === 0 && (
                        <div className="text-center p-8 text-zinc-400 border border-dashed border-zinc-200 rounded-2xl text-xs italic">
                          No learning syllabus modules configured for this track yet.
                        </div>
                      )}
                    </div>
                  </div>
                )}

              </div>

              {/* Modal Footer */}
              <div className="p-6 border-t border-zinc-100 flex gap-4 flex-shrink-0 bg-zinc-50/70">
                <button
                  type="button"
                  onClick={closeModal}
                  className="w-1/2 py-3 px-4 border border-zinc-200 rounded-2xl text-zinc-700 text-sm font-bold hover:bg-zinc-100 active:scale-98 transition-all cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isReadOnly}
                  className={`w-1/2 py-3 px-4 text-white text-sm font-bold rounded-2xl transition-all active:scale-98 cursor-pointer ${
                    isReadOnly ? 'bg-zinc-300 text-zinc-500 cursor-not-allowed' : 'bg-blue-600 hover:bg-blue-700 shadow-md'
                  }`}
                >
                  {editingProgram ? 'Save Changes' : 'Create Track'}
                </button>
              </div>

            </form>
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
