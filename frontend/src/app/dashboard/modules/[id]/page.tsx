'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import { useState, use } from 'react';
import Link from 'next/link';

interface Program {
  id: string;
  code: string;
  title: string;
}

interface ModuleResource {
  id: string;
  module_id: string;
  resource_title: string;
  resource_description?: string;
  resource_category: string;
  resource_type: string;
  storage_url?: string;
  external_url?: string;
  display_order: number;
}

interface ProgramModule {
  id: string;
  program_id: string;
  module_title: string;
  module_description?: string;
  learning_objectives?: string;
  estimated_duration?: string;
  unlock_type: string;
  unlock_date?: string;
  is_published: boolean;
  program?: Program;
  resources: ModuleResource[];
}

export default function ModuleDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id: moduleId } = use(params);
  const queryClient = useQueryClient();

  const [isUploading, setIsUploading] = useState(false);
  const [sourceType, setSourceType] = useState<'file' | 'url'>('url');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  const [formData, setFormData] = useState({
    resource_title: '',
    resource_description: '',
    resource_category: 'resource', // resource, activity, announcement, reference
    resource_type: 'External URL', // PDF, PowerPoint, Video, GitHub Repository, Google Drive, ZIP, Image, etc.
    external_url: '',
    display_order: 0,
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

  // 2. Fetch module details
  const { data: module, isLoading: isModuleLoading } = useQuery<ProgramModule>({
    queryKey: ['admin-module-detail', moduleId],
    queryFn: async () => {
      const res = await api.get(`/modules/${moduleId}`);
      return res.data?.data;
    },
  });

  // 3. Fetch module analytics
  const { data: analytics, isLoading: isAnalyticsLoading } = useQuery({
    queryKey: ['admin-module-analytics', moduleId],
    queryFn: async () => {
      const res = await api.get(`/modules/${moduleId}/analytics`);
      return res.data?.data;
    },
  });

  // File upload helper to Supabase bucket
  const uploadResourceFile = async (file: File) => {
    const fileExt = file.name.split('.').pop();
    const fileName = `${Date.now()}_${Math.random().toString(36).substring(7)}.${fileExt}`;
    const filePath = `learning_resources/${fileName}`;

    const { error: uploadError } = await supabase.storage
      .from('program-resources')
      .upload(filePath, file);

    if (uploadError) {
      throw uploadError;
    }

    const { data } = supabase.storage
      .from('program-resources')
      .getPublicUrl(filePath);

    return data.publicUrl;
  };

  // Add Resource Mutation
  const addResourceMutation = useMutation({
    mutationFn: async (payload: any) => {
      return await api.post(`/modules/${moduleId}/resources`, payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-module-detail', moduleId] });
      queryClient.invalidateQueries({ queryKey: ['modules-stats'] });
      setSuccessMsg('Resource added successfully!');
      // Reset form
      setFormData({
        resource_title: '',
        resource_description: '',
        resource_category: 'resource',
        resource_type: 'External URL',
        external_url: '',
        display_order: (module?.resources?.length || 0) * 10,
      });
      setSelectedFile(null);
      setErrorMsg('');
    },
    onError: (err: any) => {
      setErrorMsg(err.response?.data?.message || 'Failed to add resource.');
    },
  });

  // Delete Resource Mutation
  const deleteResourceMutation = useMutation({
    mutationFn: async (resId: string) => {
      return await api.delete(`/modules/resources/${resId}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-module-detail', moduleId] });
      queryClient.invalidateQueries({ queryKey: ['modules-stats'] });
      setSuccessMsg('Resource removed successfully.');
    },
    onError: (err: any) => {
      setErrorMsg(err.response?.data?.message || 'Failed to delete resource.');
    },
  });

  const handleAddResource = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    setIsUploading(true);

    if (!formData.resource_title.trim()) {
      setErrorMsg('Please specify resource title.');
      setIsUploading(false);
      return;
    }

    try {
      const payload: any = {
        resource_title: formData.resource_title,
        resource_description: formData.resource_description || null,
        resource_category: formData.resource_category,
        resource_type: formData.resource_type,
        display_order: Number(formData.display_order) || 0,
      };

      if (sourceType === 'file') {
        if (!selectedFile) {
          setErrorMsg('Please select a file to upload.');
          setIsUploading(false);
          return;
        }
        // Upload to Supabase
        const fileUrl = await uploadResourceFile(selectedFile);
        payload.storage_url = fileUrl;
        payload.external_url = null;
      } else {
        if (!formData.external_url.trim()) {
          setErrorMsg('Please specify external URL.');
          setIsUploading(false);
          return;
        }
        payload.external_url = formData.external_url;
        payload.storage_url = null;
      }

      addResourceMutation.mutate(payload);
    } catch (err: any) {
      setErrorMsg(err.message || 'File upload failed.');
    } finally {
      setIsUploading(false);
    }
  };

  const handleDeleteResource = (resId: string) => {
    if (confirm('Are you sure you want to remove this resource attachment?')) {
      deleteResourceMutation.mutate(resId);
    }
  };

  // Icon mapping helper based on resource type
  const getResourceIcon = (type: string, category: string) => {
    if (category === 'announcement') {
      return (
        <span className="p-2 rounded-lg bg-rose-50 text-rose-600 block">
          <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5.882V19.24a1.76 1.76 0 01-3.417.592l-2.147-6.15M18 13a3 3 0 100-6M5.436 13.683A4.001 4.001 0 017 6h1.832c4.1 0 7.625-1.234 9.168-3v14c-1.543-1.766-5.067-3-9.168-3H7a3.988 3.988 0 01-1.564-.317z" />
          </svg>
        </span>
      );
    }
    if (category === 'activity') {
      return (
        <span className="p-2 rounded-lg bg-emerald-50 text-emerald-600 block">
          <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2" />
          </svg>
        </span>
      );
    }

    const t = type.toLowerCase();
    if (t.includes('pdf')) {
      return (
        <span className="p-2 rounded-lg bg-red-50 text-red-600 block">
          <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
          </svg>
        </span>
      );
    }
    if (t.includes('video') || t.includes('youtube')) {
      return (
        <span className="p-2 rounded-lg bg-purple-50 text-purple-600 block">
          <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
          </svg>
        </span>
      );
    }
    if (t.includes('github') || t.includes('repository')) {
      return (
        <span className="p-2 rounded-lg bg-zinc-800 text-white block">
          <svg className="h-5 w-5" fill="currentColor" viewBox="0 0 24 24">
            <path fillRule="evenodd" clipRule="evenodd" d="M12 2C6.477 2 2 6.477 2 12c0 4.42 2.865 8.166 6.839 9.489.5.092.682-.217.682-.482 0-.237-.008-.866-.013-1.7-2.782.603-3.369-1.34-3.369-1.34-.454-1.156-1.11-1.464-1.11-1.464-.908-.62.069-.608.069-.608 1.003.07 1.531 1.03 1.531 1.03.892 1.529 2.341 1.087 2.91.831.092-.646.35-1.086.636-1.336-2.22-.253-4.555-1.11-4.555-4.943 0-1.091.39-1.984 1.029-2.683-.103-.253-.446-1.27.098-2.647 0 0 .84-.269 2.75 1.025A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.294 2.747-1.025 2.747-1.025.546 1.377.203 2.394.1 2.647.64.699 1.028 1.592 1.028 2.683 0 3.842-2.339 4.687-4.566 4.935.359.309.678.919.678 1.852 0 1.336-.012 2.415-.012 2.743 0 .267.18.577.688.479C19.138 20.162 22 16.418 22 12c0-5.523-4.477-10-10-10z" />
          </svg>
        </span>
      );
    }
    return (
      <span className="p-2 rounded-lg bg-blue-50 text-blue-600 block">
        <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" />
        </svg>
      </span>
    );
  };

  if (isModuleLoading) {
    return (
      <div className="py-20 text-center font-sans">
        <div className="inline-block animate-spin rounded-full h-8 w-8 border-4 border-blue-500 border-t-transparent"></div>
        <p className="mt-2 text-gray-500 text-sm font-medium">Loading learning module detail...</p>
      </div>
    );
  }

  if (!module) {
    return (
      <div className="py-20 text-center font-sans">
        <p className="text-rose-500 font-bold">Error: Module not found.</p>
        <Link href="/dashboard/modules" className="text-blue-600 font-semibold hover:underline mt-2 inline-block">
          &larr; Back to Modules
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-8 animate-fade-in font-sans">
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

      {/* Breadcrumb Header */}
      <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-xs">
        <div className="flex items-center gap-2 text-xs text-gray-400 font-semibold uppercase tracking-wider mb-2">
          <Link href="/dashboard/modules" className="hover:text-blue-600">Syllabus Modules</Link>
          <span>/</span>
          <span className="text-gray-600">Module Resources Manager</span>
        </div>
        <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
          <div>
            <h2 className="text-2xl font-black text-gray-900">{module.module_title}</h2>
            <p className="text-sm text-gray-500 mt-1">
              Program: <span className="font-bold text-gray-800">{module.program?.title} ({module.program?.code})</span>
            </p>
          </div>
          <div className="flex items-center gap-3">
            <span className={`inline-flex items-center px-3 py-0.5 rounded-full text-xs font-semibold ${
              module.is_published ? 'bg-emerald-100 text-emerald-800' : 'bg-zinc-100 text-zinc-600'
            }`}>
              {module.is_published ? 'Published' : 'Draft'}
            </span>
            <span className="text-sm text-gray-400 font-semibold bg-gray-50 border border-gray-100 px-3 py-1 rounded-lg">
              {module.estimated_duration || 'Duration Not Specified'}
            </span>
          </div>
        </div>
        {module.module_description && (
          <p className="text-gray-600 text-sm mt-4 border-t border-gray-100 pt-4 bg-gray-50/50 p-3 rounded-lg leading-relaxed">
            {module.module_description}
          </p>
        )}
      </div>

      {/* Telemetry Analytics cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Module Views', value: analytics?.views ?? '--', desc: 'Total intern clicks', color: 'border-l-indigo-500' },
          { label: 'Completion Rate', value: analytics ? `${analytics.completion_pct}%` : '--', desc: 'Intern progress status', color: 'border-l-emerald-500' },
          { label: 'Avg. Study Time', value: analytics ? `${analytics.avg_completion_time_hours} hrs` : '--', desc: 'Time taken to complete', color: 'border-l-amber-500' },
          { label: 'Most Viewed Resource', value: analytics?.most_viewed_resource || 'None Yet', desc: 'Top telemetry hit', color: 'border-l-rose-500' }
        ].map((a, i) => (
          <div key={i} className={`bg-white p-5 rounded-xl border border-gray-200 border-l-4 ${a.color} shadow-xs`}>
            <span className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block">{a.label}</span>
            <h4 className="text-xl font-black text-gray-900 mt-1 truncate">{a.value}</h4>
            <span className="text-[10px] text-gray-500 font-medium block mt-1">{a.desc}</span>
          </div>
        ))}
      </div>

      {/* Main Content Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        
        {/* Attachment Resources List */}
        <div className="lg:col-span-2 bg-white p-6 rounded-xl border border-gray-200 space-y-6 shadow-xs">
          <div className="flex items-center justify-between border-b border-gray-100 pb-4">
            <h3 className="text-lg font-bold text-gray-900">Resource Materials & Activities</h3>
            <span className="bg-zinc-100 text-zinc-700 px-2 py-0.5 rounded text-xs font-semibold font-mono">
              {module.resources?.length || 0} attachments
            </span>
          </div>

          {module.resources?.length === 0 ? (
            <div className="py-16 text-center bg-gray-50 rounded-xl border border-dashed border-gray-200">
              <svg className="mx-auto h-10 w-10 text-gray-300" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
              <p className="text-gray-400 font-semibold text-sm mt-3">No resources have been attached to this learning module yet.</p>
              <p className="text-xs text-gray-400 mt-1">Use the upload tool on the right to add documents, links or assignments.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {module.resources.map((res) => (
                <div key={res.id} className="flex items-center justify-between p-4 rounded-xl border border-gray-200 bg-white hover:border-blue-200 hover:shadow-xs transition-all duration-200">
                  <div className="flex items-center gap-4 min-w-0">
                    {getResourceIcon(res.resource_type, res.resource_category)}
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h4 className="text-sm font-bold text-gray-900 truncate">{res.resource_title}</h4>
                        <span className="text-[9px] font-bold tracking-wider uppercase px-1.5 py-0.5 rounded bg-gray-100 text-gray-500 select-none">
                          {res.resource_category}
                        </span>
                      </div>
                      {res.resource_description && (
                        <p className="text-xs text-gray-400 line-clamp-1 mt-0.5">{res.resource_description}</p>
                      )}
                      <span className="text-[10px] font-semibold text-gray-400 block mt-1 truncate">
                        Type: <span className="text-gray-500 font-bold">{res.resource_type}</span>
                        {res.storage_url && ' • Supabase Cloud File'}
                        {res.external_url && ' • External Link'}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    {res.storage_url && (
                      <a
                        href={res.storage_url}
                        target="_blank"
                        rel="noreferrer"
                        className="px-3 py-1 bg-gray-100 hover:bg-gray-200 text-gray-600 hover:text-gray-900 text-xs font-semibold rounded-md select-none transition-colors"
                      >
                        Download File
                      </a>
                    )}
                    {res.external_url && (
                      <a
                        href={res.external_url}
                        target="_blank"
                        rel="noreferrer"
                        className="px-3 py-1 bg-blue-50 hover:bg-blue-100 text-blue-600 hover:text-blue-800 text-xs font-semibold rounded-md select-none transition-colors"
                      >
                        Open Link &rarr;
                      </a>
                    )}
                    {!isReadOnly && (
                      <button
                        onClick={() => handleDeleteResource(res.id)}
                        className="p-1.5 hover:bg-rose-50 text-gray-400 hover:text-rose-600 rounded-lg transition-colors cursor-pointer"
                        title="Delete attachment"
                      >
                        <svg className="h-4.5 w-4.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                        </svg>
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Upload Attachment sidebar card */}
        <div className="bg-white p-6 rounded-xl border border-gray-200 h-fit space-y-5 shadow-xs">
          <h3 className="text-lg font-bold text-gray-900 border-b border-gray-100 pb-3">
            {isReadOnly ? 'Attachment Access Details' : 'Upload Resource Attachment'}
          </h3>

          {isReadOnly ? (
            <div className="bg-amber-50 border border-amber-100 rounded-lg p-4 text-amber-800 text-xs leading-relaxed">
              <strong>Read-Only Mode:</strong> Your HR or Mentor role gives you view access to student telemetry analytics and syllabus contents. You are not authorized to upload files or delete resources.
            </div>
          ) : (
            <form onSubmit={handleAddResource} className="space-y-4">
              {/* Resource Title */}
              <div>
                <label className="block text-xs font-bold text-gray-600 uppercase tracking-wider mb-1">
                  Resource Title *
                </label>
                <input
                  type="text"
                  placeholder="e.g. Supabase DB Schema Walkthrough"
                  value={formData.resource_title}
                  onChange={(e) => setFormData({ ...formData, resource_title: e.target.value })}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-hidden focus:ring-2 focus:ring-blue-500"
                  required
                />
              </div>

              {/* Category */}
              <div>
                <label className="block text-xs font-bold text-gray-600 uppercase tracking-wider mb-1">
                  Resource Category
                </label>
                <select
                  value={formData.resource_category}
                  onChange={(e) => setFormData({ ...formData, resource_category: e.target.value })}
                  className="w-full bg-white border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500"
                >
                  <option value="resource">Reference Resource File</option>
                  <option value="activity">Practical Learning Activity</option>
                  <option value="announcement">Important Notice Announcement</option>
                  <option value="reference">External Reference URL Link</option>
                </select>
              </div>

              {/* Resource Type */}
              <div>
                <label className="block text-xs font-bold text-gray-600 uppercase tracking-wider mb-1">
                  Resource Format Type
                </label>
                <select
                  value={formData.resource_type}
                  onChange={(e) => setFormData({ ...formData, resource_type: e.target.value })}
                  className="w-full bg-white border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500"
                >
                  <option value="External URL">Web Link / General URL</option>
                  <option value="PDF">PDF Document</option>
                  <option value="PowerPoint">PowerPoint Slides</option>
                  <option value="Word">Word Document</option>
                  <option value="Excel">Excel Spreadsheet</option>
                  <option value="Video">Video File (MP4/WebM)</option>
                  <option value="YouTube">YouTube Video URL</option>
                  <option value="GitHub Repository">GitHub Repo Link</option>
                  <option value="Google Drive">Google Drive Folder/File</option>
                  <option value="ZIP">ZIP/RAR Archive</option>
                  <option value="Image">Graphic Image File</option>
                </select>
              </div>

              {/* Display Order */}
              <div>
                <label className="block text-xs font-bold text-gray-600 uppercase tracking-wider mb-1">
                  Display Order Position Index
                </label>
                <input
                  type="number"
                  value={formData.display_order}
                  onChange={(e) => setFormData({ ...formData, display_order: Number(e.target.value) })}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-hidden focus:ring-2 focus:ring-blue-500"
                  min={0}
                />
              </div>

              {/* Source Type Selector */}
              <div>
                <label className="block text-xs font-bold text-gray-600 uppercase tracking-wider mb-1">
                  Source Material Provider
                </label>
                <div className="flex gap-4 mt-1 bg-gray-50 p-2 rounded-lg border border-gray-200">
                  <label className="flex-1 flex items-center justify-center py-1.5 px-3 text-xs font-semibold rounded-md border border-gray-200 bg-white hover:bg-zinc-50 cursor-pointer shadow-2xs select-none">
                    <input
                      type="radio"
                      name="sourceType"
                      checked={sourceType === 'url'}
                      onChange={() => setSourceType('url')}
                      className="mr-2 text-blue-600"
                    />
                    External Link
                  </label>
                  <label className="flex-1 flex items-center justify-center py-1.5 px-3 text-xs font-semibold rounded-md border border-gray-200 bg-white hover:bg-zinc-50 cursor-pointer shadow-2xs select-none">
                    <input
                      type="radio"
                      name="sourceType"
                      checked={sourceType === 'file'}
                      onChange={() => setSourceType('file')}
                      className="mr-2 text-blue-600"
                    />
                    File Upload
                  </label>
                </div>
              </div>

              {sourceType === 'url' ? (
                <div>
                  <label className="block text-xs font-bold text-gray-600 uppercase tracking-wider mb-1">
                    Resource Web URL *
                  </label>
                  <input
                    type="url"
                    placeholder="https://example.com/materials"
                    value={formData.external_url}
                    onChange={(e) => setFormData({ ...formData, external_url: e.target.value })}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-hidden focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-bold text-gray-600 uppercase tracking-wider mb-1">
                    Attach Resource File *
                  </label>
                  <input
                    type="file"
                    onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                    className="w-full border border-gray-300 rounded-lg px-3 py-1.5 text-sm file:mr-4 file:py-1 file:px-3 file:rounded-md file:border-0 file:text-xs file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"
                  />
                  <p className="text-[10px] text-gray-400 mt-1">Maximum upload size is 50MB. Uploads to Supabase storage bucket.</p>
                </div>
              )}

              {/* Submit button */}
              <button
                type="submit"
                disabled={isUploading || addResourceMutation.isPending}
                className="w-full py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-lg shadow-xs hover:shadow-md transition-all flex items-center justify-center gap-1 cursor-pointer mt-2"
              >
                {isUploading || addResourceMutation.isPending ? (
                  <>
                    <div className="inline-block animate-spin rounded-full h-3.5 w-3.5 border-2 border-white border-t-transparent mr-1"></div>
                    Saving Resource File...
                  </>
                ) : (
                  'Add Resource Attachment'
                )}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
