'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import { useState } from 'react';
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
  role_id?: string;
  profile_image_url?: string;
  department?: string;
  designation?: string;
  status: 'active' | 'inactive' | 'suspended';
  last_login?: string;
  created_at: string;
}

interface UserStats {
  total_users: number;
  super_admins: number;
  admins: number;
  hr: number;
  mentors: number;
  interns: number;
  active_users: number;
  inactive_users: number;
}

export default function UsersDirectory() {
  const queryClient = useQueryClient();

  // Search, sorting, filtering, and pagination state
  const [searchTerm, setSearchTerm] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [sortBy, setSortBy] = useState('created_at');
  const [sortOrder, setSortOrder] = useState('desc');
  const [page, setPage] = useState(1);
  const limit = 10;

  // Modals state
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);

  // Import modal state
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [selectedSupabaseUserId, setSelectedSupabaseUserId] = useState('');
  const [importFormData, setImportFormData] = useState({
    supabase_id: '',
    email: '',
    full_name: '',
    phone: '',
    role_id: '',
    department: '',
    designation: '',
    status: 'active' as 'active' | 'inactive' | 'suspended',
    profile_image_url: '',
  });

  // Password links modals / notifications state
  const [createdUserLink, setCreatedUserLink] = useState<{ email: string; link: string } | null>(null);
  const [resetPasswordLink, setResetPasswordLink] = useState<{ email: string; link: string } | null>(null);

  // Form states
  const defaultForm: {
    email: string;
    password: string;
    full_name: string;
    phone: string;
    role_id: string;
    department: string;
    designation: string;
    status: 'active' | 'inactive' | 'suspended';
    profile_image_url: string;
  } = {
    email: '',
    password: '',
    full_name: '',
    phone: '',
    role_id: '',
    department: '',
    designation: '',
    status: 'active',
    profile_image_url: '',
  };

  const [addFormData, setAddFormData] = useState(defaultForm);
  const [editFormData, setEditFormData] = useState(defaultForm);
  const [isUploading, setIsUploading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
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

  // Fetch roles list for form select dropdowns
  const { data: roles = [] } = useQuery<Role[]>({
    queryKey: ['roles-list'],
    queryFn: async () => {
      const response = await api.get('/users/roles');
      return response.data?.data || [];
    },
  });

  // Fetch users stats
  const { data: stats } = useQuery<UserStats>({
    queryKey: ['users-stats'],
    queryFn: async () => {
      const response = await api.get('/users/stats');
      return response.data?.data;
    },
  });

  // Fetch unlinked Supabase users
  const { data: supabaseUsers = [], refetch: refetchSupabaseUsers } = useQuery<any[]>({
    queryKey: ['supabase-users-list'],
    queryFn: async () => {
      const response = await api.get('/users/supabase-users');
      return response.data?.data || [];
    },
    enabled: isImportModalOpen,
  });

  // Fetch paginated users directory
  const { data, isLoading, error } = useQuery({
    queryKey: ['users-directory', page, searchTerm, roleFilter, statusFilter, sortBy, sortOrder],
    queryFn: async () => {
      const params = new URLSearchParams({
        page: page.toString(),
        limit: limit.toString(),
        sort: sortBy,
        order: sortOrder,
      });

      if (searchTerm) params.append('search', searchTerm);
      if (roleFilter) params.append('role_id', roleFilter);
      if (statusFilter) params.append('status', statusFilter);

      const response = await api.get(`/users/?${params.toString()}`);
      return response.data?.data;
    },
  });

  const usersList = data?.items || [];
  const totalPages = data?.pages || 1;
  const totalUsersCount = data?.total || 0;

  // Mutation to create a user
  const createUserMutation = useMutation({
    mutationFn: async (payload: typeof defaultForm) => {
      const response = await api.post('/users/', payload);
      return response.data?.data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['users-directory'] });
      queryClient.invalidateQueries({ queryKey: ['users-stats'] });
      setCreatedUserLink({
        email: data.user.email,
        link: data.password_setup_link,
      });
      setIsAddModalOpen(false);
      setAddFormData(defaultForm);
    },
    onError: (err: any) => {
      setErrorMsg(err.response?.data?.message || err.response?.data?.detail || 'Failed to create user profile.');
    },
  });

  // Mutation to import and link a user
  const importUserMutation = useMutation({
    mutationFn: async (payload: typeof importFormData) => {
      const response = await api.post('/users/import', payload);
      return response.data?.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users-directory'] });
      queryClient.invalidateQueries({ queryKey: ['users-stats'] });
      queryClient.invalidateQueries({ queryKey: ['supabase-users-list'] });
      setIsImportModalOpen(false);
      setSelectedSupabaseUserId('');
      showToast('Existing Supabase user successfully linked.');
    },
    onError: (err: any) => {
      setErrorMsg(err.response?.data?.message || err.response?.data?.detail || 'Failed to import and link user.');
    },
  });

  // Mutation to edit a user
  const updateUserMutation = useMutation({
    mutationFn: async ({ id, payload }: { id: string; payload: Partial<User> }) => {
      const response = await api.put(`/users/${id}`, payload);
      return response.data?.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users-directory'] });
      queryClient.invalidateQueries({ queryKey: ['users-stats'] });
      setIsEditModalOpen(false);
      setEditingUser(null);
      showToast('User profile updated successfully.');
    },
    onError: (err: any) => {
      setErrorMsg(err.response?.data?.message || err.response?.data?.detail || 'Failed to update user profile.');
    },
  });

  // Mutation to soft-delete a user
  const deleteUserMutation = useMutation({
    mutationFn: async (id: string) => {
      const response = await api.delete(`/users/${id}`);
      return response.data?.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users-directory'] });
      queryClient.invalidateQueries({ queryKey: ['users-stats'] });
      showToast('User profile soft-deleted successfully.');
    },
    onError: (err: any) => {
      alert(err.response?.data?.message || err.response?.data?.detail || 'Failed to delete user.');
    },
  });

  // Mutation to reset password link
  const resetPasswordMutation = useMutation({
    mutationFn: async (id: string) => {
      const response = await api.post(`/users/${id}/reset-password`);
      return response.data?.data;
    },
    onSuccess: (data) => {
      setResetPasswordLink({
        email: data.email,
        link: data.reset_link,
      });
    },
    onError: (err: any) => {
      alert(err.response?.data?.message || err.response?.data?.detail || 'Failed to trigger password recovery.');
    },
  });

  const showToast = (msg: string) => {
    setSuccessMsg(msg);
    setTimeout(() => setSuccessMsg(''), 4000);
  };

  // Profile image upload handler
  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>, type: 'add' | 'edit') => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const file = files[0];

    // File check limit (2MB)
    if (file.size > 2 * 1024 * 1024) {
      alert('File size exceeds 2MB limit.');
      return;
    }

    try {
      setIsUploading(true);
      setErrorMsg('');

      const fileExt = file.name.split('.').pop();
      const fileName = `${Math.random().toString(36).substring(2)}.${fileExt}`;
      const filePath = `profile-images/${fileName}`;

      // Upload file to Supabase storage bucket 'profile-images'
      const { error: uploadError } = await supabase.storage
        .from('profile-images')
        .upload(filePath, file, { cacheControl: '3600', upsert: true });

      if (uploadError) {
        throw new Error(uploadError.message);
      }

      // Get public URL
      const { data: urlData } = supabase.storage
        .from('profile-images')
        .getPublicUrl(filePath);

      const publicUrl = urlData.publicUrl;

      if (type === 'add') {
        setAddFormData((prev) => ({ ...prev, profile_image_url: publicUrl }));
      } else {
        setEditFormData((prev) => ({ ...prev, profile_image_url: publicUrl }));
      }
      showToast('Profile image uploaded successfully.');
    } catch (err: any) {
      setErrorMsg(err.message || 'Image upload failed.');
    } finally {
      setIsUploading(false);
    }
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!addFormData.role_id) {
      setErrorMsg('Please select a user role.');
      return;
    }
    createUserMutation.mutate(addFormData);
  };

  const handleEditSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!editingUser) return;
    updateUserMutation.mutate({ id: editingUser.id, payload: editFormData });
  };

  const handleSupabaseUserSelect = (userId: string) => {
    setSelectedSupabaseUserId(userId);
    const selectedUser = supabaseUsers.find((u) => u.id === userId);
    if (selectedUser) {
      setImportFormData((prev) => ({
        ...prev,
        supabase_id: selectedUser.id,
        email: selectedUser.email,
        full_name: selectedUser.full_name || '',
        profile_image_url: selectedUser.avatar_url || '',
      }));
    } else {
      setImportFormData((prev) => ({
        ...prev,
        supabase_id: '',
        email: '',
        full_name: '',
        profile_image_url: '',
      }));
    }
  };

  const handleImportImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const file = files[0];

    if (file.size > 2 * 1024 * 1024) {
      alert('File size exceeds 2MB limit.');
      return;
    }

    try {
      setIsUploading(true);
      setErrorMsg('');

      const fileExt = file.name.split('.').pop();
      const fileName = `${Math.random().toString(36).substring(2)}.${fileExt}`;
      const filePath = `profile-images/${fileName}`;

      const { error: uploadError } = await supabase.storage
        .from('profile-images')
        .upload(filePath, file, { cacheControl: '3600', upsert: true });

      if (uploadError) {
        throw new Error(uploadError.message);
      }

      const { data: urlData } = supabase.storage
        .from('profile-images')
        .getPublicUrl(filePath);

      setImportFormData((prev) => ({ ...prev, profile_image_url: urlData.publicUrl }));
      showToast('Profile image uploaded successfully.');
    } catch (err: any) {
      setErrorMsg(err.message || 'Image upload failed.');
    } finally {
      setIsUploading(false);
    }
  };

  const handleImportSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!importFormData.supabase_id) {
      setErrorMsg('Please select a Supabase user.');
      return;
    }
    if (!importFormData.role_id) {
      setErrorMsg('Please select a user role.');
      return;
    }
    importUserMutation.mutate(importFormData);
  };

  const openImportUser = () => {
    setErrorMsg('');
    setSelectedSupabaseUserId('');
    setImportFormData({
      supabase_id: '',
      email: '',
      full_name: '',
      phone: '',
      role_id: roles[0]?.id || '',
      department: '',
      designation: '',
      status: 'active',
      profile_image_url: '',
    });
    setIsImportModalOpen(true);
  };

  const triggerResetPassword = (user: User) => {
    setConfirmModalState({
      isOpen: true,
      title: 'Reset Password Link',
      message: `Generate password recovery link for ${user.full_name || user.email}?`,
      type: 'info',
      confirmText: 'Generate Link',
      onConfirm: () => {
        resetPasswordMutation.mutate(user.id);
        setConfirmModalState(prev => ({ ...prev, isOpen: false }));
      }
    });
  };

  const triggerDeleteUser = (user: User) => {
    setConfirmModalState({
      isOpen: true,
      title: 'Suspend & Soft-Delete User',
      message: `Are you sure you want to suspend and soft-delete ${user.full_name || user.email}? This user will lose dashboard access.`,
      type: 'danger',
      confirmText: 'Delete User',
      onConfirm: () => {
        deleteUserMutation.mutate(user.id);
        setConfirmModalState(prev => ({ ...prev, isOpen: false }));
      }
    });
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    showToast('Copied to clipboard!');
  };

  const openAddUser = () => {
    setErrorMsg('');
    setAddFormData({
      ...defaultForm,
      role_id: roles[0]?.id || '',
    });
    setIsAddModalOpen(true);
  };

  const openEditUser = (user: User) => {
    setErrorMsg('');
    setEditingUser(user);
    setEditFormData({
      email: user.email,
      password: '', // do not display password
      full_name: user.full_name || '',
      phone: user.phone || '',
      role_id: user.role_id || user.role?.id || '',
      department: user.department || '',
      designation: user.designation || '',
      status: user.status || 'active',
      profile_image_url: user.profile_image_url || '',
    });
    setIsEditModalOpen(true);
  };

  return (
    <div className="space-y-6">
      {/* Toast Alert */}
      {successMsg && (
        <div className="fixed top-4 right-4 z-50 bg-green-500 text-white px-4 py-3 rounded-xl shadow-lg flex items-center gap-2 animate-bounce">
          <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
          </svg>
          <span className="text-xs font-semibold">{successMsg}</span>
        </div>
      )}

      {/* Header with Title and Add Button */}
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center bg-white p-6 rounded-2xl border border-gray-100 shadow-sm gap-4">
        <div>
          <h2 className="text-2xl font-black text-gray-900 tracking-tight">User Administration</h2>
          <p className="text-xs text-gray-400 mt-1">Manage system accounts, assign RBAC permissions, and track active sessions.</p>
        </div>
        <div className="flex flex-col sm:flex-row gap-3">
          <button
            onClick={openImportUser}
            className="inline-flex items-center justify-center px-4 py-2.5 border border-gray-200 text-sm font-semibold rounded-xl text-gray-700 bg-white hover:bg-gray-50 hover:text-gray-900 transition-all shadow-sm cursor-pointer"
          >
            <svg className="h-5 w-5 mr-1.5 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
            </svg>
            Import Existing User
          </button>
          <button
            onClick={openAddUser}
            className="inline-flex items-center justify-center px-4 py-2.5 border border-transparent text-sm font-semibold rounded-xl text-white bg-blue-600 hover:bg-blue-700 transition-all shadow-md hover:shadow-blue-200 cursor-pointer"
          >
            <svg className="h-5 w-5 mr-1.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 4v16m8-8H4" />
            </svg>
            Add System User
          </button>
        </div>
      </div>

      {/* Stats Section */}
      {stats && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm flex flex-col justify-between">
            <span className="text-gray-400 text-xs font-semibold uppercase tracking-wider">Total Members</span>
            <div className="flex items-baseline gap-2 mt-2">
              <span className="text-3xl font-black text-gray-900">{stats.total_users}</span>
              <span className="text-xs text-gray-400">Registered</span>
            </div>
          </div>
          <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm flex flex-col justify-between">
            <span className="text-gray-400 text-xs font-semibold uppercase tracking-wider">Administrators</span>
            <div className="flex items-baseline gap-2 mt-2">
              <span className="text-3xl font-black text-blue-600">{stats.super_admins + stats.admins}</span>
              <span className="text-xs text-gray-400">SA / Admin</span>
            </div>
          </div>
          <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm flex flex-col justify-between">
            <span className="text-gray-400 text-xs font-semibold uppercase tracking-wider">Mentors & HR</span>
            <div className="flex items-baseline gap-2 mt-2">
              <span className="text-3xl font-black text-indigo-600">{stats.mentors + stats.hr}</span>
              <span className="text-xs text-gray-400">Advisors</span>
            </div>
          </div>
          <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm flex flex-col justify-between">
            <span className="text-gray-400 text-xs font-semibold uppercase tracking-wider">Active Interns</span>
            <div className="flex items-baseline gap-2 mt-2">
              <span className="text-3xl font-black text-green-600">{stats.interns}</span>
              <span className="text-xs text-green-500 font-bold bg-green-50 px-1.5 py-0.5 rounded">
                {stats.active_users} Active
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Filter and Query Section */}
      <div className="bg-white p-4 rounded-2xl border border-gray-100 shadow-sm flex flex-col md:flex-row gap-4 items-center justify-between">
        {/* Search */}
        <div className="relative w-full md:w-80">
          <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
            <svg className="h-5 w-5 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
          </span>
          <input
            type="text"
            placeholder="Search by name, email, or phone..."
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setPage(1);
            }}
            className="w-full pl-10 pr-4 py-2 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all"
          />
        </div>

        {/* Filters and Sorting */}
        <div className="flex flex-wrap gap-3 w-full md:w-auto justify-end">
          {/* Role Filter */}
          <select
            value={roleFilter}
            onChange={(e) => {
              setRoleFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 border border-gray-200 bg-white rounded-xl text-xs font-semibold text-gray-600 focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all cursor-pointer"
          >
            <option value="">All Roles</option>
            {roles.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name.replace('_', ' ').toUpperCase()}
              </option>
            ))}
          </select>

          {/* Status Filter */}
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 border border-gray-200 bg-white rounded-xl text-xs font-semibold text-gray-600 focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all cursor-pointer"
          >
            <option value="">All Statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
            <option value="suspended">Suspended</option>
          </select>

          {/* Sort Field */}
          <select
            value={sortBy}
            onChange={(e) => {
              setSortBy(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 border border-gray-200 bg-white rounded-xl text-xs font-semibold text-gray-600 focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all cursor-pointer"
          >
            <option value="created_at">Date Joined</option>
            <option value="full_name">Full Name</option>
            <option value="last_login">Last Active</option>
          </select>

          {/* Sort Order */}
          <button
            onClick={() => {
              setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
              setPage(1);
            }}
            className="p-2 border border-gray-200 rounded-xl bg-white text-gray-500 hover:text-gray-800 transition-all cursor-pointer"
            title={sortOrder === 'asc' ? 'Sort Ascending' : 'Sort Descending'}
          >
            {sortOrder === 'asc' ? (
              <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 4h13M3 8h9m-9 4h6m4 0l4-4m0 0l4 4m-4-4v12" />
              </svg>
            ) : (
              <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 4h13M3 8h9m-9 4h6m4 0l4 4m0 0l4-4m-4 4V4" />
              </svg>
            )}
          </button>
        </div>
      </div>

      {/* Created User Setup Alert */}
      {createdUserLink && (
        <div className="bg-blue-50 border border-blue-200 rounded-2xl p-5 shadow-sm space-y-3">
          <div className="flex justify-between items-start">
            <div className="flex gap-2.5">
              <div className="h-9 w-9 rounded-full bg-blue-100 flex items-center justify-center text-blue-600 flex-shrink-0">
                <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </div>
              <div>
                <h4 className="text-sm font-bold text-blue-900">User Account Initialized Successfully</h4>
                <p className="text-xs text-blue-700 mt-0.5">
                  The credentials for <strong>{createdUserLink.email}</strong> have been created. Provide the setup link to complete authentication.
                </p>
              </div>
            </div>
            <button
              onClick={() => setCreatedUserLink(null)}
              className="text-blue-400 hover:text-blue-700 font-semibold text-xs"
            >
              Dismiss
            </button>
          </div>
          <div className="flex items-center gap-2 bg-white p-2.5 rounded-xl border border-blue-100">
            <input
              type="text"
              readOnly
              value={createdUserLink.link}
              className="flex-1 text-xs text-gray-500 bg-transparent border-none outline-none select-all font-mono truncate"
            />
            <button
              onClick={() => copyToClipboard(createdUserLink.link)}
              className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-[10px] font-bold transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 5H6a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2v-1M8 5a2 2 0 002 2h2a2 2 0 002-2M8 5a2 2 0 012-2h2a2 2 0 012 2" />
              </svg>
              Copy Link
            </button>
          </div>
        </div>
      )}

      {/* Reset Password Recovery Alert */}
      {resetPasswordLink && (
        <div className="bg-indigo-50 border border-indigo-200 rounded-2xl p-5 shadow-sm space-y-3">
          <div className="flex justify-between items-start">
            <div className="flex gap-2.5">
              <div className="h-9 w-9 rounded-full bg-indigo-100 flex items-center justify-center text-indigo-600 flex-shrink-0">
                <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z" />
                </svg>
              </div>
              <div>
                <h4 className="text-sm font-bold text-indigo-900">Recovery Link Compiled</h4>
                <p className="text-xs text-indigo-700 mt-0.5">
                  Secure magic recovery link created for <strong>{resetPasswordLink.email}</strong>.
                </p>
              </div>
            </div>
            <button
              onClick={() => setResetPasswordLink(null)}
              className="text-indigo-400 hover:text-indigo-700 font-semibold text-xs"
            >
              Dismiss
            </button>
          </div>
          <div className="flex items-center gap-2 bg-white p-2.5 rounded-xl border border-indigo-100">
            <input
              type="text"
              readOnly
              value={resetPasswordLink.link}
              className="flex-1 text-xs text-gray-500 bg-transparent border-none outline-none select-all font-mono truncate"
            />
            <button
              onClick={() => copyToClipboard(resetPasswordLink.link)}
              className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-[10px] font-bold transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 5H6a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2v-1M8 5a2 2 0 002 2h2a2 2 0 002-2M8 5a2 2 0 012-2h2a2 2 0 012 2" />
              </svg>
              Copy Recovery URL
            </button>
          </div>
        </div>
      )}

      {/* Users List Table */}
      {isLoading ? (
        <TableSkeleton rows={5} cols={5} />
      ) : error ? (
        <div className="bg-white rounded-2xl border border-red-200 p-8 text-center text-red-500 font-semibold shadow-xs">
          Error loading user records. Please verify service connection.
        </div>
      ) : usersList.length === 0 ? (
        <EmptyState
          title="No Users Found"
          description="No registered system users matched the active filters or search query."
          icon="users"
          actionText="Add System User"
          onAction={openAddUser}
        />
      ) : (
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-100 text-left text-sm">
              <thead className="bg-gray-50 text-gray-400 text-[10px] font-bold uppercase tracking-wider">
                <tr>
                  <th className="px-6 py-4">User Details</th>
                  <th className="px-6 py-4">Contact</th>
                  <th className="px-6 py-4">Role & Status</th>
                  <th className="px-6 py-4">Organizational Unit</th>
                  <th className="px-6 py-4">Activity logs</th>
                  <th className="px-6 py-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 bg-white">
                {usersList.map((user: User) => {
                  const userRole = user.role?.name || 'intern';
                  const roleColors: Record<string, string> = {
                    super_admin: 'bg-red-50 text-red-700 border-red-100',
                    admin: 'bg-blue-50 text-blue-700 border-blue-100',
                    hr: 'bg-purple-50 text-purple-700 border-purple-100',
                    mentor: 'bg-indigo-50 text-indigo-700 border-indigo-100',
                    intern: 'bg-green-50 text-green-700 border-green-100',
                  };
                  const statusColors: Record<string, string> = {
                    active: 'bg-green-500/10 text-green-600',
                    inactive: 'bg-gray-400/10 text-gray-500',
                    suspended: 'bg-red-500/10 text-red-600',
                  };

                  return (
                    <tr key={user.id} className="hover:bg-gray-50/50 transition-colors">
                      {/* Name / Profile */}
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="flex items-center gap-3">
                          {user.profile_image_url ? (
                            <img
                              src={user.profile_image_url}
                              alt={user.full_name || 'User'}
                              className="h-10 w-10 rounded-full object-cover border border-gray-100 shadow-inner"
                            />
                          ) : (
                            <div className="h-10 w-10 rounded-full bg-gradient-to-tr from-blue-500 to-indigo-600 flex items-center justify-center font-bold text-white text-xs uppercase shadow-inner">
                              {user.full_name?.substring(0, 2) || user.email.substring(0, 2)}
                            </div>
                          )}
                          <div>
                            <div className="font-bold text-gray-900 text-xs">{user.full_name || 'System Operator'}</div>
                            <div className="text-[10px] text-gray-400 font-mono mt-0.5">{user.email}</div>
                          </div>
                        </div>
                      </td>

                      {/* Contact */}
                      <td className="px-6 py-4 whitespace-nowrap text-xs text-gray-600">
                        {user.phone || <span className="text-gray-300 italic">No phone record</span>}
                      </td>

                      {/* Role & Status */}
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md border uppercase tracking-wider ${roleColors[userRole] || 'bg-gray-50 text-gray-600 border-gray-100'}`}>
                            {userRole.replace('_', ' ')}
                          </span>
                          <span className={`h-1.5 w-1.5 rounded-full ${user.status === 'active' ? 'bg-green-500' : user.status === 'suspended' ? 'bg-red-500' : 'bg-gray-400'}`}></span>
                          <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded uppercase ${statusColors[user.status]}`}>
                            {user.status}
                          </span>
                        </div>
                      </td>

                      {/* Dept / Designation */}
                      <td className="px-6 py-4 whitespace-nowrap text-xs">
                        {user.department || user.designation ? (
                          <div>
                            <div className="font-semibold text-gray-700">{user.designation || 'Specialist'}</div>
                            <div className="text-[10px] text-gray-400 mt-0.5">{user.department || 'Operations'}</div>
                          </div>
                        ) : (
                          <span className="text-gray-300 italic">Not set</span>
                        )}
                      </td>

                      {/* Activity logs */}
                      <td className="px-6 py-4 whitespace-nowrap text-[10px]">
                        <div>
                          <span className="font-semibold text-gray-500">Joined: </span>
                          <span className="text-gray-700">{new Date(user.created_at).toLocaleDateString()}</span>
                        </div>
                        {user.last_login ? (
                          <div className="mt-0.5">
                            <span className="font-semibold text-gray-500">Active: </span>
                            <span className="text-gray-700">{new Date(user.last_login).toLocaleString()}</span>
                          </div>
                        ) : (
                          <div className="mt-0.5 text-gray-400 italic">Never logged in</div>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="px-6 py-4 whitespace-nowrap text-right text-xs font-semibold space-x-1.5">
                        <button
                          onClick={() => openEditUser(user)}
                          className="px-2 py-1.5 border border-gray-200 hover:bg-gray-50 text-gray-600 rounded-lg transition-all cursor-pointer inline-flex items-center"
                          title="Edit Profile"
                        >
                          Edit
                        </button>
                        <button
                          onClick={() => triggerResetPassword(user)}
                          className="px-2 py-1.5 border border-gray-200 hover:bg-gray-50 text-indigo-600 rounded-lg transition-all cursor-pointer inline-flex items-center"
                          title="Generate Recovery Setup Link"
                        >
                          Reset Pass
                        </button>
                        <button
                          onClick={() => triggerDeleteUser(user)}
                          className="px-2 py-1.5 border border-red-100 bg-red-50 hover:bg-red-100 text-red-600 rounded-lg transition-all cursor-pointer inline-flex items-center"
                          title="Soft Delete/Suspend User"
                        >
                          Suspend
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Pagination bar */}
          <div className="p-4 bg-gray-50 border-t border-gray-100 flex items-center justify-between">
            <span className="text-xs text-gray-400 font-semibold">
              Showing {usersList.length} of {totalUsersCount} registered users
            </span>
            <div className="flex gap-2">
              <button
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="px-3 py-1.5 border border-gray-200 rounded-lg text-xs font-semibold text-gray-600 bg-white hover:bg-gray-50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                Previous
              </button>
              <span className="px-3 py-1.5 text-xs font-bold text-gray-700">
                Page {page} of {totalPages}
              </span>
              <button
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="px-3 py-1.5 border border-gray-200 rounded-lg text-xs font-semibold text-gray-600 bg-white hover:bg-gray-50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                Next
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 1. ADD USER MODAL */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-gray-900/50 backdrop-blur-sm transition-opacity" onClick={() => setIsAddModalOpen(false)}></div>
          
          <div className="bg-white rounded-2xl border border-gray-100 shadow-xl overflow-hidden max-w-lg w-full z-10 max-h-[90vh] flex flex-col justify-between animate-in fade-in zoom-in-95 duration-150">
            <form onSubmit={handleCreateSubmit} className="flex flex-col h-full">
              
              <div className="p-6 border-b border-gray-100 flex justify-between items-center flex-shrink-0">
                <h3 className="text-lg font-black text-gray-900">Add System User Account</h3>
                <button type="button" onClick={() => setIsAddModalOpen(false)} className="text-gray-400 hover:text-gray-600">
                  <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>

              <div className="p-6 space-y-4 overflow-y-auto flex-1">
                {errorMsg && (
                  <div className="bg-red-50 text-red-600 p-3.5 rounded-xl text-xs font-semibold border border-red-100">
                    {errorMsg}
                  </div>
                )}

                {/* Profile Image selector */}
                <div>
                  <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1">Profile Image</label>
                  <div className="flex items-center gap-3">
                    {addFormData.profile_image_url ? (
                      <img src={addFormData.profile_image_url} alt="Profile preview" className="h-12 w-12 rounded-full object-cover border" />
                    ) : (
                      <div className="h-12 w-12 rounded-full bg-gray-100 border border-dashed flex items-center justify-center text-[10px] text-gray-400 uppercase">
                        None
                      </div>
                    )}
                    <label className="px-3 py-1.5 border border-gray-200 rounded-lg text-xs font-semibold text-gray-700 hover:bg-gray-50 cursor-pointer transition-colors">
                      {isUploading ? 'Uploading...' : 'Upload Image'}
                      <input
                        type="file"
                        accept="image/*"
                        disabled={isUploading}
                        onChange={(e) => handleImageUpload(e, 'add')}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1">Full Name</label>
                    <input
                      type="text"
                      required
                      value={addFormData.full_name}
                      onChange={(e) => setAddFormData((p) => ({ ...p, full_name: e.target.value }))}
                      className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1">Email Address</label>
                    <input
                      type="email"
                      required
                      value={addFormData.email}
                      onChange={(e) => setAddFormData((p) => ({ ...p, email: e.target.value }))}
                      className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1">Contact Phone</label>
                    <input
                      type="text"
                      placeholder="e.g. +1555019"
                      value={addFormData.phone}
                      onChange={(e) => setAddFormData((p) => ({ ...p, phone: e.target.value }))}
                      className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1">Temporary Password</label>
                    <input
                      type="password"
                      required
                      value={addFormData.password}
                      onChange={(e) => setAddFormData((p) => ({ ...p, password: e.target.value }))}
                      className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1">System Role (RBAC)</label>
                  <select
                    required
                    value={addFormData.role_id}
                    onChange={(e) => setAddFormData((p) => ({ ...p, role_id: e.target.value }))}
                    className="w-full px-3 py-2 border border-gray-200 bg-white rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 cursor-pointer"
                  >
                    <option value="" disabled>Select User Role...</option>
                    {roles.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name.replace('_', ' ').toUpperCase()} - {r.description || 'Access Privilege'}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1">Department</label>
                    <input
                      type="text"
                      placeholder="e.g. Engineering, Sales"
                      value={addFormData.department}
                      onChange={(e) => setAddFormData((p) => ({ ...p, department: e.target.value }))}
                      className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1">Designation</label>
                    <input
                      type="text"
                      placeholder="e.g. Intern, Manager"
                      value={addFormData.designation}
                      onChange={(e) => setAddFormData((p) => ({ ...p, designation: e.target.value }))}
                      className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    />
                  </div>
                </div>
              </div>

              <div className="p-6 border-t border-gray-100 flex gap-4 bg-gray-50 flex-shrink-0">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="w-1/2 py-2 px-4 border border-gray-200 rounded-xl text-gray-700 text-sm font-semibold hover:bg-gray-100 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createUserMutation.isPending}
                  className="w-1/2 py-2 px-4 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-xl transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  {createUserMutation.isPending ? 'Provisioning...' : 'Provision User'}
                </button>
              </div>

            </form>
          </div>
        </div>
      )}

      {/* 2. EDIT USER MODAL */}
      {isEditModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-gray-900/50 backdrop-blur-sm transition-opacity" onClick={() => setIsEditModalOpen(false)}></div>
          
          <div className="bg-white rounded-2xl border border-gray-100 shadow-xl overflow-hidden max-w-lg w-full z-10 max-h-[90vh] flex flex-col justify-between animate-in fade-in zoom-in-95 duration-150">
            <form onSubmit={handleEditSubmit} className="flex flex-col h-full">
              
              <div className="p-6 border-b border-gray-100 flex justify-between items-center flex-shrink-0">
                <h3 className="text-lg font-black text-gray-900">Modify User Profile</h3>
                <button type="button" onClick={() => setIsEditModalOpen(false)} className="text-gray-400 hover:text-gray-600">
                  <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>

              <div className="p-6 space-y-4 overflow-y-auto flex-1">
                {errorMsg && (
                  <div className="bg-red-50 text-red-600 p-3.5 rounded-xl text-xs font-semibold border border-red-100">
                    {errorMsg}
                  </div>
                )}

                {/* Profile Image selector */}
                <div>
                  <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1">Profile Image</label>
                  <div className="flex items-center gap-3">
                    {editFormData.profile_image_url ? (
                      <img src={editFormData.profile_image_url} alt="Profile preview" className="h-12 w-12 rounded-full object-cover border" />
                    ) : (
                      <div className="h-12 w-12 rounded-full bg-gray-100 border border-dashed flex items-center justify-center text-[10px] text-gray-400 uppercase">
                        None
                      </div>
                    )}
                    <label className="px-3 py-1.5 border border-gray-200 rounded-lg text-xs font-semibold text-gray-700 hover:bg-gray-50 cursor-pointer transition-colors">
                      {isUploading ? 'Uploading...' : 'Change Image'}
                      <input
                        type="file"
                        accept="image/*"
                        disabled={isUploading}
                        onChange={(e) => handleImageUpload(e, 'edit')}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1">Full Name</label>
                  <input
                    type="text"
                    required
                    value={editFormData.full_name}
                    onChange={(e) => setEditFormData((p) => ({ ...p, full_name: e.target.value }))}
                    className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1">Contact Phone</label>
                    <input
                      type="text"
                      value={editFormData.phone}
                      onChange={(e) => setEditFormData((p) => ({ ...p, phone: e.target.value }))}
                      className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1">Account Status</label>
                    <select
                      value={editFormData.status}
                      onChange={(e) => setEditFormData((p) => ({ ...p, status: e.target.value as any }))}
                      className="w-full px-3 py-2 border border-gray-200 bg-white rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 cursor-pointer"
                    >
                      <option value="active">Active</option>
                      <option value="inactive">Inactive</option>
                      <option value="suspended">Suspended</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1">System Role (RBAC)</label>
                  <select
                    required
                    value={editFormData.role_id}
                    onChange={(e) => setEditFormData((p) => ({ ...p, role_id: e.target.value }))}
                    className="w-full px-3 py-2 border border-gray-200 bg-white rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 cursor-pointer"
                  >
                    {roles.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name.replace('_', ' ').toUpperCase()} - {r.description || 'Access Privilege'}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1">Department</label>
                    <input
                      type="text"
                      value={editFormData.department}
                      onChange={(e) => setEditFormData((p) => ({ ...p, department: e.target.value }))}
                      className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1">Designation</label>
                    <input
                      type="text"
                      value={editFormData.designation}
                      onChange={(e) => setEditFormData((p) => ({ ...p, designation: e.target.value }))}
                      className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    />
                  </div>
                </div>
              </div>

              <div className="p-6 border-t border-gray-100 flex gap-4 bg-gray-50 flex-shrink-0">
                <button
                  type="button"
                  onClick={() => setIsEditModalOpen(false)}
                  className="w-1/2 py-2 px-4 border border-gray-200 rounded-xl text-gray-700 text-sm font-semibold hover:bg-gray-100 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={updateUserMutation.isPending}
                  className="w-1/2 py-2 px-4 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-xl transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  {updateUserMutation.isPending ? 'Saving...' : 'Save Changes'}
                </button>
              </div>

            </form>
          </div>
        </div>
      )}

      {/* 3. IMPORT EXISTING USER MODAL */}
      {isImportModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-gray-900/50 backdrop-blur-sm transition-opacity" onClick={() => setIsImportModalOpen(false)}></div>
          
          <div className="bg-white rounded-2xl border border-gray-100 shadow-xl overflow-hidden max-w-lg w-full z-10 max-h-[90vh] flex flex-col justify-between animate-in fade-in zoom-in-95 duration-150">
            <form onSubmit={handleImportSubmit} className="flex flex-col h-full">
              
              <div className="p-6 border-b border-gray-100 flex justify-between items-center flex-shrink-0">
                <h3 className="text-lg font-black text-gray-900">Import Existing Supabase User</h3>
                <button type="button" onClick={() => setIsImportModalOpen(false)} className="text-gray-400 hover:text-gray-600">
                  <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>

              <div className="p-6 space-y-4 overflow-y-auto flex-1">
                {errorMsg && (
                  <div className="bg-red-50 text-red-600 p-3.5 rounded-xl text-xs font-semibold border border-red-100">
                    {errorMsg}
                  </div>
                )}

                {/* Supabase User Selector */}
                <div>
                  <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1">Select Auth Account</label>
                  <select
                    required
                    value={selectedSupabaseUserId}
                    onChange={(e) => handleSupabaseUserSelect(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-200 bg-white rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 cursor-pointer"
                  >
                    <option value="">Choose an existing user...</option>
                    {supabaseUsers.map((u: any) => (
                      <option key={u.id} value={u.id}>
                        {u.full_name ? `${u.full_name} (${u.email})` : u.email}
                      </option>
                    ))}
                  </select>
                  {supabaseUsers.length === 0 && (
                    <p className="text-[10px] text-amber-600 mt-1 font-semibold">No unlinked Supabase Auth accounts found.</p>
                  )}
                </div>

                {selectedSupabaseUserId && (
                  <>
                    {/* User Metadata Preview */}
                    <div className="bg-blue-50/50 border border-blue-100 rounded-xl p-3.5 flex items-center gap-3">
                      {importFormData.profile_image_url ? (
                        <img src={importFormData.profile_image_url} alt="Profile preview" className="h-10 w-10 rounded-full object-cover border" />
                      ) : (
                        <div className="h-10 w-10 rounded-full bg-blue-100 flex items-center justify-center font-bold text-blue-600 text-xs uppercase">
                          {importFormData.full_name?.substring(0, 2) || importFormData.email?.substring(0, 2)}
                        </div>
                      )}
                      <div>
                        <div className="text-xs font-bold text-gray-800">{importFormData.full_name || 'No Display Name'}</div>
                        <div className="text-[10px] text-gray-500 font-mono mt-0.5">{importFormData.email}</div>
                        <div className="text-[9px] text-gray-400 font-mono mt-0.5">UUID: {importFormData.supabase_id}</div>
                      </div>
                    </div>

                    {/* Profile Image selector / Upload */}
                    <div>
                      <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1">Custom Profile Image (Optional)</label>
                      <div className="flex items-center gap-3">
                        {importFormData.profile_image_url ? (
                          <img src={importFormData.profile_image_url} alt="Profile preview" className="h-12 w-12 rounded-full object-cover border" />
                        ) : (
                          <div className="h-12 w-12 rounded-full bg-gray-100 border border-dashed flex items-center justify-center text-[10px] text-gray-400 uppercase">
                            None
                          </div>
                        )}
                        <label className="px-3 py-1.5 border border-gray-200 rounded-lg text-xs font-semibold text-gray-700 hover:bg-gray-50 cursor-pointer transition-colors">
                          {isUploading ? 'Uploading...' : 'Upload New'}
                          <input
                            type="file"
                            accept="image/*"
                            disabled={isUploading}
                            onChange={handleImportImageUpload}
                            className="hidden"
                          />
                        </label>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1">Contact Phone</label>
                        <input
                          type="text"
                          placeholder="e.g. +1555019"
                          value={importFormData.phone}
                          onChange={(e) => setImportFormData((p) => ({ ...p, phone: e.target.value }))}
                          className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1">Account Status</label>
                        <select
                          value={importFormData.status}
                          onChange={(e) => setImportFormData((p) => ({ ...p, status: e.target.value as any }))}
                          className="w-full px-3 py-2 border border-gray-200 bg-white rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 cursor-pointer"
                        >
                          <option value="active">Active</option>
                          <option value="inactive">Inactive</option>
                          <option value="suspended">Suspended</option>
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1">Assign System Role (RBAC)</label>
                      <select
                        required
                        value={importFormData.role_id}
                        onChange={(e) => setImportFormData((p) => ({ ...p, role_id: e.target.value }))}
                        className="w-full px-3 py-2 border border-gray-200 bg-white rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 cursor-pointer"
                      >
                        <option value="" disabled>Select Role...</option>
                        {roles.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.name.replace('_', ' ').toUpperCase()} - {r.description || 'Access Privilege'}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1">Department</label>
                        <input
                          type="text"
                          placeholder="e.g. Engineering, HR"
                          value={importFormData.department}
                          onChange={(e) => setImportFormData((p) => ({ ...p, department: e.target.value }))}
                          className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1">Designation</label>
                        <input
                          type="text"
                          placeholder="e.g. Principal Lead, Specialist"
                          value={importFormData.designation}
                          onChange={(e) => setImportFormData((p) => ({ ...p, designation: e.target.value }))}
                          className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                        />
                      </div>
                    </div>
                  </>
                )}
              </div>

              <div className="p-6 border-t border-gray-100 flex gap-4 bg-gray-50 flex-shrink-0">
                <button
                  type="button"
                  onClick={() => setIsImportModalOpen(false)}
                  className="w-1/2 py-2 px-4 border border-gray-200 rounded-xl text-gray-700 text-sm font-semibold hover:bg-gray-100 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={importUserMutation.isPending || !selectedSupabaseUserId}
                  className="w-1/2 py-2 px-4 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-xl transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  {importUserMutation.isPending ? 'Linking...' : 'Link Account'}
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
