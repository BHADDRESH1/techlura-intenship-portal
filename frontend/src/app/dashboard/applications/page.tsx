'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useState } from 'react';

interface Program {
  id: string;
  title: string;
}

interface Application {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  college: string;
  branch: string;
  year: string;
  resume_url: string;
  linkedin_url: string;
  github_url: string;
  portfolio_url: string;
  skills: string;
  experience: string;
  preferred_duration: string;
  why_join: string;
  status: string;
  created_at: string;
  program?: Program;
}

const STATUSES = [
  'Submitted',
  'Under Review',
  'Interview Scheduled',
  'Selected',
  'Rejected',
  'Offer Sent',
  'Joined',
  'Completed',
];

export default function ApplicationsManager() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('All');
  const [selectedProgramId, setSelectedProgramId] = useState('All');
  const [selectedApp, setSelectedApp] = useState<Application | null>(null);

  // Fetch applications list
  const { data: applications = [], isLoading, error } = useQuery<Application[]>({
    queryKey: ['applications'],
    queryFn: async () => {
      const response = await api.get('/applications/');
      return response.data?.data?.items || [];
    },
  });

  // Fetch programs list (for filter dropdown)
  const { data: programs = [] } = useQuery<Program[]>({
    queryKey: ['admin-programs'],
    queryFn: async () => {
      const response = await api.get('/programs/?status=active');
      return response.data?.data?.items || [];
    },
  });

  // Mutation to update application status
  const updateStatusMutation = useMutation({
    mutationFn: async ({ appId, newStatus }: { appId: string; newStatus: string }) => {
      const response = await api.put(`/applications/${appId}/status`, { status: newStatus });
      return response.data?.data;
    },
    onSuccess: (updatedApp) => {
      // Refresh queries
      queryClient.invalidateQueries({ queryKey: ['applications'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-stats'] });
      
      // Update selected drawer content if it's currently open
      if (selectedApp && selectedApp.id === updatedApp.id) {
        setSelectedApp(updatedApp);
      }
    },
  });

  const handleStatusChange = (appId: string, newStatus: string) => {
    updateStatusMutation.mutate({ appId, newStatus });
  };

  // Filters
  const filteredApps = applications.filter((app) => {
    const matchesSearch =
      app.full_name.toLowerCase().includes(search.toLowerCase()) ||
      app.email.toLowerCase().includes(search.toLowerCase()) ||
      (app.college && app.college.toLowerCase().includes(search.toLowerCase()));

    const matchesStatus = selectedStatus === 'All' || app.status === selectedStatus;
    const matchesProgram = selectedProgramId === 'All' || app.program?.id === selectedProgramId;

    return matchesSearch && matchesStatus && matchesProgram;
  });

  return (
    <div className="space-y-6">
      
      {/* Search and Filters Header */}
      <div className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm flex flex-col md:flex-row gap-4 justify-between items-center">
        <div className="relative w-full md:w-80">
          <input
            type="text"
            placeholder="Search candidates by name, email, college..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0B5ED7] focus:border-transparent text-sm bg-zinc-50"
          />
          <div className="absolute left-3.5 top-2.5 text-gray-400">
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-4 w-full md:w-auto">
          {/* Status Dropdown */}
          <select
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
            className="px-3.5 py-2 border border-gray-200 rounded-xl text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#0B5ED7]"
          >
            <option value="All">All Statuses</option>
            {STATUSES.map((status) => (
              <option key={status} value={status}>{status}</option>
            ))}
          </select>

          {/* Program Dropdown */}
          <select
            value={selectedProgramId}
            onChange={(e) => setSelectedProgramId(e.target.value)}
            className="px-3.5 py-2 border border-gray-200 rounded-xl text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#0B5ED7]"
          >
            <option value="All">All Tracks</option>
            {programs.map((prog) => (
              <option key={prog.id} value={prog.id}>{prog.title}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Applications Table */}
      {isLoading ? (
        <div className="bg-white rounded-2xl border border-gray-100 p-8 text-center">
          <div className="inline-block animate-spin rounded-full h-8 w-8 border-4 border-blue-500 border-t-transparent mb-2"></div>
          <p className="text-gray-500 text-sm">Loading applications...</p>
        </div>
      ) : error ? (
        <div className="bg-white rounded-2xl border border-gray-100 p-8 text-center text-red-500 font-medium">
          Failed to load applications. Make sure the backend service is running.
        </div>
      ) : filteredApps.length === 0 ? (
        <div className="bg-white rounded-2xl border border-gray-100 p-12 text-center text-gray-500 font-medium">
          No applications match the search or filter options.
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-100 text-left">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Candidate</th>
                  <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">College / Year</th>
                  <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Applied Track</th>
                  <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Applied Date</th>
                  <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Status</th>
                  <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filteredApps.map((app) => (
                  <tr
                    key={app.id}
                    onClick={() => setSelectedApp(app)}
                    className="hover:bg-gray-50 transition-colors cursor-pointer"
                  >
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="font-bold text-sm text-gray-900">{app.full_name}</div>
                      <div className="text-xs text-gray-400">{app.email}</div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-sm text-gray-700 font-medium">{app.college || 'N/A'}</div>
                      <div className="text-xs text-gray-400">{app.branch} ({app.year})</div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-semibold text-gray-600">
                      {app.program?.title}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-xs text-gray-500">
                      {new Date(app.created_at).toLocaleDateString()}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className={`text-xs font-bold px-2.5 py-1 rounded-full ${
                        app.status === 'Selected' ? 'bg-green-50 text-green-700 border border-green-200' :
                        app.status === 'Rejected' ? 'bg-red-50 text-red-700 border border-red-200' :
                        app.status === 'Under Review' ? 'bg-amber-50 text-amber-700 border border-amber-200' :
                        'bg-blue-50 text-blue-700 border border-blue-200'
                      }`}>
                        {app.status}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm" onClick={(e) => e.stopPropagation()}>
                      <select
                        value={app.status}
                        onChange={(e) => handleStatusChange(app.id, e.target.value)}
                        className="px-2 py-1 border border-gray-200 rounded-lg text-xs bg-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                      >
                        {STATUSES.map((status) => (
                          <option key={status} value={status}>{status}</option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Side Drawer for Application Details */}
      {selectedApp && (
        <div className="fixed inset-0 z-40 overflow-hidden" aria-labelledby="slide-over-title" role="dialog" aria-modal="true">
          <div className="absolute inset-0 overflow-hidden">
            {/* Overlay backdrop */}
            <div
              className="absolute inset-0 bg-gray-500 bg-opacity-75 transition-opacity"
              onClick={() => setSelectedApp(null)}
            ></div>

            <div className="pointer-events-none fixed inset-y-0 right-0 flex max-w-full pl-10">
              <div className="pointer-events-auto w-screen max-w-lg bg-white border-l border-gray-200 flex flex-col justify-between">
                
                {/* Drawer Content */}
                <div className="flex-1 overflow-y-auto p-6 space-y-6">
                  
                  {/* Header */}
                  <div className="flex justify-between items-start border-b border-gray-100 pb-4">
                    <div>
                      <h2 className="text-xl font-bold text-gray-900">{selectedApp.full_name}</h2>
                      <span className="text-xs text-gray-400">Application #{selectedApp.id}</span>
                    </div>
                    <button
                      onClick={() => setSelectedApp(null)}
                      className="text-gray-400 hover:text-gray-600 h-8 w-8 rounded-lg hover:bg-gray-100 flex items-center justify-center cursor-pointer"
                    >
                      <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                      </svg>
                    </button>
                  </div>

                  {/* Program & Status */}
                  <div className="grid grid-cols-2 gap-4 bg-zinc-50 p-4 rounded-xl border border-gray-100">
                    <div>
                      <span className="text-[10px] font-bold uppercase text-gray-400">Track Applied</span>
                      <p className="text-sm font-semibold text-gray-800">{selectedApp.program?.title}</p>
                    </div>
                    <div>
                      <span className="text-[10px] font-bold uppercase text-gray-400">Current Status</span>
                      <div>
                        <span className={`inline-block mt-1 text-xs font-bold px-2 py-0.5 rounded-full ${
                          selectedApp.status === 'Selected' ? 'bg-green-50 text-green-700 border border-green-200' :
                          selectedApp.status === 'Rejected' ? 'bg-red-50 text-red-700 border border-red-200' :
                          selectedApp.status === 'Under Review' ? 'bg-amber-50 text-amber-700 border border-amber-200' :
                          'bg-blue-50 text-blue-700 border border-blue-200'
                        }`}>
                          {selectedApp.status}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Academics */}
                  <div>
                    <h3 className="text-xs font-bold uppercase text-gray-400 tracking-wider mb-2">Academics</h3>
                    <div className="grid grid-cols-2 gap-4 bg-white p-3 rounded-lg border border-gray-100 text-sm">
                      <div>
                        <span className="text-gray-400 text-xs">College</span>
                        <p className="font-semibold text-gray-700 leading-normal">{selectedApp.college || 'N/A'}</p>
                      </div>
                      <div>
                        <span className="text-gray-400 text-xs">Year & Major</span>
                        <p className="font-semibold text-gray-700 leading-normal">{selectedApp.branch} ({selectedApp.year})</p>
                      </div>
                    </div>
                  </div>

                  {/* Contact */}
                  <div>
                    <h3 className="text-xs font-bold uppercase text-gray-400 tracking-wider mb-2">Contact Details</h3>
                    <div className="grid grid-cols-2 gap-4 bg-white p-3 rounded-lg border border-gray-100 text-sm">
                      <div>
                        <span className="text-gray-400 text-xs">Email</span>
                        <p className="font-semibold text-gray-700 select-all">{selectedApp.email}</p>
                      </div>
                      <div>
                        <span className="text-gray-400 text-xs">Phone</span>
                        <p className="font-semibold text-gray-700 select-all">{selectedApp.phone || 'N/A'}</p>
                      </div>
                    </div>
                  </div>

                  {/* Resume & Links */}
                  <div>
                    <h3 className="text-xs font-bold uppercase text-gray-400 tracking-wider mb-2">Portfolio & Links</h3>
                    <div className="flex flex-col gap-2.5">
                      {selectedApp.resume_url && (
                        <a
                          href={selectedApp.resume_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center px-4 py-2 border border-gray-200 rounded-lg text-sm text-[#0B5ED7] bg-blue-50 font-semibold hover:bg-blue-100 transition-colors"
                        >
                          <svg className="h-5 w-5 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                          </svg>
                          View Candidate Resume
                        </a>
                      )}
                      
                      <div className="grid grid-cols-3 gap-2">
                        {selectedApp.linkedin_url ? (
                          <a href={selectedApp.linkedin_url} target="_blank" rel="noopener noreferrer" className="px-3 py-1.5 border border-gray-200 text-center rounded-lg text-xs font-medium hover:bg-gray-50 text-gray-700">
                            LinkedIn
                          </a>
                        ) : (
                          <span className="px-3 py-1.5 border border-dashed border-gray-200 text-center rounded-lg text-xs font-medium text-gray-300">
                            No LinkedIn
                          </span>
                        )}

                        {selectedApp.github_url ? (
                          <a href={selectedApp.github_url} target="_blank" rel="noopener noreferrer" className="px-3 py-1.5 border border-gray-200 text-center rounded-lg text-xs font-medium hover:bg-gray-50 text-gray-700">
                            GitHub
                          </a>
                        ) : (
                          <span className="px-3 py-1.5 border border-dashed border-gray-200 text-center rounded-lg text-xs font-medium text-gray-300">
                            No GitHub
                          </span>
                        )}

                        {selectedApp.portfolio_url ? (
                          <a href={selectedApp.portfolio_url} target="_blank" rel="noopener noreferrer" className="px-3 py-1.5 border border-gray-200 text-center rounded-lg text-xs font-medium hover:bg-gray-50 text-gray-700">
                            Portfolio
                          </a>
                        ) : (
                          <span className="px-3 py-1.5 border border-dashed border-gray-200 text-center rounded-lg text-xs font-medium text-gray-300">
                            No Portfolio
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Skills Statement */}
                  {selectedApp.skills && (
                    <div>
                      <h3 className="text-xs font-bold uppercase text-gray-400 tracking-wider mb-2">Technical Skills</h3>
                      <p className="text-sm bg-zinc-50 border border-gray-100 p-3.5 rounded-xl text-gray-700 leading-normal">
                        {selectedApp.skills}
                      </p>
                    </div>
                  )}

                  {/* Candidate Statement */}
                  {selectedApp.why_join && (
                    <div>
                      <h3 className="text-xs font-bold uppercase text-gray-400 tracking-wider mb-2">Why Join TECHLURA Statement</h3>
                      <p className="text-sm bg-zinc-50 border border-gray-100 p-3.5 rounded-xl text-gray-700 leading-normal">
                        {selectedApp.why_join}
                      </p>
                    </div>
                  )}

                  {/* Experience */}
                  {selectedApp.experience && (
                    <div>
                      <h3 className="text-xs font-bold uppercase text-gray-400 tracking-wider mb-2">Prior Experience</h3>
                      <p className="text-sm bg-zinc-50 border border-gray-100 p-3.5 rounded-xl text-gray-700 leading-normal">
                        {selectedApp.experience}
                      </p>
                    </div>
                  )}

                </div>

                {/* Footer status buttons */}
                <div className="bg-gray-50 p-6 border-t border-gray-100">
                  <span className="text-xs font-bold uppercase text-gray-400 mb-3 block">Change Status Track</span>
                  <div className="flex flex-wrap gap-2">
                    <button
                      onClick={() => handleStatusChange(selectedApp.id, 'Under Review')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                        selectedApp.status === 'Under Review'
                          ? 'bg-amber-100 text-amber-800 border-amber-300'
                          : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-100'
                      }`}
                    >
                      Review
                    </button>
                    <button
                      onClick={() => handleStatusChange(selectedApp.id, 'Selected')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                        selectedApp.status === 'Selected'
                          ? 'bg-green-100 text-green-800 border-green-300'
                          : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-100'
                      }`}
                    >
                      Select
                    </button>
                    <button
                      onClick={() => handleStatusChange(selectedApp.id, 'Rejected')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                        selectedApp.status === 'Rejected'
                          ? 'bg-red-100 text-red-800 border-red-300'
                          : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-100'
                      }`}
                    >
                      Reject
                    </button>
                    <button
                      onClick={() => handleStatusChange(selectedApp.id, 'Interview Scheduled')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                        selectedApp.status === 'Interview Scheduled'
                          ? 'bg-purple-100 text-purple-800 border-purple-300'
                          : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-100'
                      }`}
                    >
                      Interview
                    </button>
                    <button
                      onClick={() => handleStatusChange(selectedApp.id, 'Offer Sent')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                        selectedApp.status === 'Offer Sent'
                          ? 'bg-indigo-100 text-indigo-800 border-indigo-300'
                          : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-100'
                      }`}
                    >
                      Offer
                    </button>
                  </div>
                </div>

              </div>
            </div>

          </div>
        </div>
      )}

    </div>
  );
}
