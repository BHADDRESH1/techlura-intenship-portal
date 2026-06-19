'use client';

import Navbar from '@/components/Navbar';
import { useParams, useRouter } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useState } from 'react';
import Link from 'next/link';

interface ModuleResource {
  id: string;
  module_id: string;
  resource_title: string;
  resource_description?: string;
  resource_category: 'resource' | 'activity' | 'announcement' | 'reference';
  resource_type: string;
  storage_url?: string;
  external_url?: string;
  display_order: number;
  user_progress?: 'Not Started' | 'In Progress' | 'Completed';
}

interface PrerequisiteModule {
  id: string;
  module_title: string;
  module_order: number;
}

interface ProgramModule {
  id: string;
  program_id: string;
  module_title: string;
  module_description?: string;
  learning_objectives?: string;
  estimated_duration?: string;
  module_order: number;
  unlock_type: 'sequential' | 'manual' | 'date_based' | 'immediate';
  unlock_date?: string;
  is_manually_unlocked: boolean;
  prerequisite_module_id?: string;
  is_published: boolean;
  resources?: ModuleResource[];
  prerequisite?: PrerequisiteModule;
  is_unlocked?: boolean;
  completion_status?: 'Not Started' | 'In Progress' | 'Completed';
}


interface User {
  full_name?: string;
  email: string;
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
  maximum_seats: number;
  status: string;
  opening_date?: string;
  closing_date?: string;
  max_applications?: number;
  auto_close_seats: boolean;
  allow_waitlist: boolean;
  thumbnail_url?: string;
  brochure_url?: string;
  primary_mentor?: User;
  secondary_mentor?: User;
  modules: ProgramModule[];
}

const STATUS_COLORS: Record<string, string> = {
  Pending: 'bg-gray-100 text-gray-700',
  Draft: 'bg-yellow-50 text-yellow-700',
  Submitted: 'bg-blue-50 text-blue-700',
  'Under Review': 'bg-purple-50 text-purple-700',
  Approved: 'bg-green-50 text-green-700',
  Rejected: 'bg-red-50 text-red-700',
  'Needs Revision': 'bg-orange-50 text-orange-700',
};

const ACTIVITY_TYPE_ICONS: Record<string, string> = {
  'Coding Assignment': '💻',
  Project: '🏗️',
  Documentation: '📄',
  'GitHub Repository': '🐙',
  'Google Drive Submission': '📁',
  'File Upload': '📎',
  'External Link': '🔗',
  'Research Task': '🔬',
  'Mini Project': '🎯',
};

function isOverdue(due_date?: string) {
  if (!due_date) return false;
  return new Date(due_date) < new Date();
}

function formatDate(d?: string) {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export default function ProgramDetail() {
  const router = useRouter();
  const { slug } = useParams();
  const queryClient = useQueryClient();
  const [openModuleId, setOpenModuleId] = useState<string | null>(null);
  
  const [step, setStep] = useState(1);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Form states
  const [formData, setFormData] = useState({
    full_name: '',
    email: '',
    phone: '',
    college: '',
    branch: '',
    year: 'Final Year',
    resume_url: '',
    linkedin_url: '',
    github_url: '',
    portfolio_url: '',
    skills: '',
    experience: '',
    preferred_duration: '3 Months',
    why_join: '',
    declaration: false,
  });

  // Fetch single program by slug
  const { data: program, isLoading, error } = useQuery<Program>({
    queryKey: ['program-by-slug', slug],
    queryFn: async () => {
      const response = await api.get(`/programs/by-slug/${slug}`);
      return response.data?.data;
    },
    enabled: !!slug,
  });

  // Fetch active interactive modules if logged in (failing over to public modules if unenrolled)
  const { data: activeModules } = useQuery<any[]>({
    queryKey: ['program-active-modules', program?.id],
    queryFn: async () => {
      const response = await api.get(`/modules/?program_id=${program?.id}`);
      return response.data?.data?.items || [];
    },
    enabled: !!program?.id,
    retry: false,
  });
  // Fetch learning activities (if logged in, will resolve successfully)
  const { data: activitiesData } = useQuery<any[]>({
    queryKey: ['program-activities', program?.id],
    queryFn: async () => {
      const response = await api.get('/assignments/', { params: { limit: 100 } });
      return response.data?.data?.items || [];
    },
    enabled: !!program?.id,
    retry: false,
  });

  const progressMutation = useMutation({
    mutationFn: async ({ resourceId, status }: { resourceId: string; status: string }) => {
      return await api.post(`/modules/resources/${resourceId}/progress`, { status });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['program-active-modules', program?.id] });
    },
  });

  const handleToggleResource = (resourceId: string, currentStatus: string) => {
    const nextStatus = currentStatus === 'Completed' ? 'Not Started' : 'Completed';
    progressMutation.mutate({ resourceId, status: nextStatus });
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value, type } = e.target;
    if (type === 'checkbox') {
      const target = e.target as HTMLInputElement;
      setFormData((prev) => ({ ...prev, [name]: target.checked }));
    } else {
      setFormData((prev) => ({ ...prev, [name]: value }));
    }
  };

  const handleNextStep = () => {
    if (step === 1) {
      if (!formData.full_name || !formData.email || !formData.phone) {
        setErrorMsg('Please fill in all contact information fields.');
        return;
      }
    } else if (step === 2) {
      if (!formData.college || !formData.branch) {
        setErrorMsg('Please fill in college and branch/course fields.');
        return;
      }
    } else if (step === 3) {
      if (!formData.resume_url) {
        setErrorMsg('Please provide a valid resume link.');
        return;
      }
    }
    setErrorMsg('');
    setStep((prev) => prev + 1);
  };

  const handlePrevStep = () => {
    setErrorMsg('');
    setStep((prev) => prev - 1);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.declaration) {
      setErrorMsg('You must agree to the declaration statement.');
      return;
    }
    setErrorMsg('');
    setIsSubmitting(true);

    try {
      await api.post('/applications/', {
        ...formData,
        program_id: program?.id,
      });
      setSubmitSuccess(true);
    } catch (err: any) {
      setErrorMsg(err.response?.data?.message || err.response?.data?.detail || 'An error occurred during submission. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-zinc-50 flex flex-col font-sans">
        <Navbar />
        <div className="flex-grow flex items-center justify-center">
          <div className="text-center">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-4 border-blue-600 border-t-transparent"></div>
            <p className="mt-2 text-zinc-500 font-medium">Resolving program details...</p>
          </div>
        </div>
      </div>
    );
  }

  if (error || !program) {
    return (
      <div className="min-h-screen bg-zinc-50 flex flex-col font-sans">
        <Navbar />
        <div className="flex-grow flex items-center justify-center px-4">
          <div className="max-w-md w-full bg-white p-8 rounded-3xl shadow-sm border border-zinc-150 text-center">
            <div className="inline-flex items-center justify-center h-12 w-12 rounded-full bg-red-100 text-red-600 mb-4">
              <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
            </div>
            <h3 className="text-lg font-bold text-zinc-900 mb-2">Program Track Not Found</h3>
            <p className="text-zinc-500 mb-6 text-sm">The requested internship track slug was not found or is currently offline.</p>
            <Link href="/programs" className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold rounded-2xl transition-all inline-block shadow-sm">
              Return to Programs
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // Application Availability Guard Checks
  const isApplicationsOpen = program.status === 'Applications Open';
  const now = new Date();
  
  let isPastDeadline = false;
  if (program.closing_date) {
    isPastDeadline = now > new Date(program.closing_date);
  }

  let isBeforeOpening = false;
  if (program.opening_date) {
    isBeforeOpening = now < new Date(program.opening_date);
  }

  const isClosed = !isApplicationsOpen || isPastDeadline || isBeforeOpening;

  let closedReason = '';
  if (!isApplicationsOpen) {
    closedReason = `Applications are currently in status "${program.status}".`;
  } else if (isBeforeOpening) {
    closedReason = `Applications for this program open on ${new Date(program.opening_date!).toLocaleDateString()}.`;
  } else if (isPastDeadline) {
    closedReason = `The application deadline (${new Date(program.closing_date!).toLocaleDateString()}) has passed.`;
  }

  return (
    <div className="min-h-screen bg-zinc-50 flex flex-col font-sans">
      <Navbar />

      <main className="flex-grow max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-24 py-12">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-10">
          
          {/* Program Details Section */}
          <div className="lg:col-span-2 space-y-8">
            <div className="bg-white p-8 rounded-3xl border border-zinc-150/70 shadow-sm relative overflow-hidden">
              {program.thumbnail_url && (
                <div className="w-full h-56 rounded-2xl overflow-hidden mb-6 border border-zinc-100">
                  <img src={program.thumbnail_url} alt={program.title} className="w-full h-full object-cover" />
                </div>
              )}
              
              <div className="flex justify-between items-start flex-wrap gap-3">
                <span className="bg-blue-50 text-blue-700 text-xs font-bold px-2.5 py-1 rounded-lg border border-blue-100 uppercase tracking-widest">
                  {program.category}
                </span>
                <span className="text-xs font-mono text-zinc-400 font-bold bg-zinc-100 px-2 py-0.5 rounded border border-zinc-200">
                  {program.code}
                </span>
              </div>

              <h1 className="text-3xl font-extrabold text-zinc-900 mt-4 mb-2">{program.title}</h1>
              <p className="text-sm font-semibold text-zinc-500 mb-6">{program.short_description}</p>
              
              <div className="flex flex-wrap gap-5 text-xs text-zinc-500 mb-8 border-y border-zinc-100 py-4 font-bold uppercase tracking-wider">
                <span className="flex items-center gap-1.5">
                  <svg className="h-4 w-4 text-zinc-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  {program.duration}
                </span>
                <span className="flex items-center gap-1.5">
                  <svg className="h-4 w-4 text-zinc-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                  </svg>
                  {program.mode} Mode
                </span>
                <span className="flex items-center gap-1.5">
                  <svg className="h-4 w-4 text-zinc-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M9 8h6m-6 2h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                  </svg>
                  Fee: {program.price === 0 ? 'Free' : `$${program.price}`}
                </span>
              </div>
              
              <h3 className="text-base font-bold text-zinc-800 uppercase tracking-widest mb-3">About the Program</h3>
              <p className="text-zinc-600 leading-relaxed mb-8 text-sm whitespace-pre-wrap">{program.description}</p>
              
              {program.eligibility && (
                <div className="mb-8">
                  <h3 className="text-base font-bold text-zinc-800 uppercase tracking-widest mb-3">Eligibility Requirements</h3>
                  <p className="text-zinc-600 leading-relaxed text-sm bg-zinc-50 p-4 border border-zinc-150 rounded-2xl">{program.eligibility}</p>
                </div>
              )}

              {program.required_skills && (
                <div className="mb-8">
                  <h3 className="text-base font-bold text-zinc-800 uppercase tracking-widest mb-3">Technical Prerequisites</h3>
                  <div className="flex flex-wrap gap-2">
                    {program.required_skills.split(',').map((skill, idx) => (
                      <span key={idx} className="bg-zinc-100 text-zinc-800 text-xs font-semibold px-3 py-1.5 rounded-xl border border-zinc-200">
                        {skill.trim()}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {program.skills_learned && (
                <div className="mb-8">
                  <h3 className="text-base font-bold text-zinc-800 uppercase tracking-widest mb-3">Key Skills You Will Master</h3>
                  <div className="flex flex-wrap gap-2">
                    {program.skills_learned.split(',').map((skill, idx) => (
                      <span key={idx} className="bg-blue-50 text-blue-700 text-xs font-semibold px-3 py-1.5 rounded-xl border border-blue-100">
                        {skill.trim()}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {program.brochure_url && (
                <div className="mt-8 border-t border-zinc-100 pt-6">
                  <a
                    href={program.brochure_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-2 px-5 py-3 border border-blue-200 text-sm font-bold rounded-2xl text-blue-700 bg-blue-50/50 hover:bg-blue-50 transition-all shadow-sm"
                  >
                    <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                    </svg>
                    Download Course Syllabus / Brochure PDF
                  </a>
                </div>
              )}
            </div>

            {/* Syllabus Modules Accordion */}
            {(() => {
              const hasInteractiveAccess = Array.isArray(activeModules) && activeModules.length > 0;
              const displayModules = hasInteractiveAccess 
                ? [...activeModules].sort((a, b) => (a.module_order ?? 0) - (b.module_order ?? 0))
                : [...(program.modules || [])].sort((a, b) => (a.module_order ?? 0) - (b.module_order ?? 0));

              if (displayModules.length === 0) return null;

              if (hasInteractiveAccess) {
                return (
                  <div className="bg-white p-8 rounded-3xl border border-zinc-150/70 shadow-sm space-y-6">
                    <div className="flex justify-between items-center mb-2">
                      <h3 className="text-base font-bold text-zinc-800 uppercase tracking-widest">Interactive Curriculum</h3>
                      <span className="text-[10px] bg-emerald-50 text-emerald-700 font-extrabold px-2.5 py-1 rounded-lg border border-emerald-100 uppercase tracking-wider">
                        Enrolled Access
                      </span>
                    </div>

                    <div className="space-y-4">
                      {displayModules.map((m, index) => {
                        const isUnlocked = m.is_unlocked ?? true;
                        const isOpen = openModuleId === m.id;
                        const completion = m.completion_status || 'Not Started';

                        return (
                          <div
                            key={m.id}
                            className={`border rounded-2xl overflow-hidden transition-all duration-200 ${
                              !isUnlocked 
                                ? 'border-zinc-200 bg-zinc-50/50 opacity-80' 
                                : isOpen 
                                  ? 'border-blue-500 shadow-sm ring-1 ring-blue-500/20' 
                                  : 'border-zinc-150 bg-white hover:border-zinc-300'
                            }`}
                          >
                            {/* Header */}
                            <button
                              type="button"
                              onClick={() => isUnlocked && setOpenModuleId(isOpen ? null : m.id)}
                              disabled={!isUnlocked}
                              className={`w-full flex items-center justify-between p-5 text-left transition-colors ${
                                isUnlocked ? 'cursor-pointer' : 'cursor-not-allowed'
                              }`}
                            >
                              <div className="flex items-center gap-4">
                                <span className={`h-8 w-8 rounded-full font-bold text-xs flex items-center justify-center border shadow-sm ${
                                  !isUnlocked 
                                    ? 'bg-zinc-100 text-zinc-400 border-zinc-200' 
                                    : completion === 'Completed'
                                      ? 'bg-emerald-100 text-emerald-700 border-emerald-200'
                                      : completion === 'In Progress'
                                        ? 'bg-amber-100 text-amber-700 border-amber-200'
                                        : 'bg-blue-100 text-blue-600 border-blue-200'
                                }`}>
                                  {!isUnlocked ? (
                                    <svg className="h-3.5 w-3.5 text-zinc-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                                    </svg>
                                  ) : completion === 'Completed' ? (
                                    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                                    </svg>
                                  ) : (
                                    index + 1
                                  )}
                                </span>
                                <div>
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <h4 className="font-extrabold text-zinc-900 text-sm">{m.module_title}</h4>
                                    {m.estimated_duration && (
                                      <span className="text-[9px] font-bold text-zinc-400 bg-zinc-100 px-2 py-0.5 rounded border border-zinc-150 uppercase">
                                        {m.estimated_duration}
                                      </span>
                                    )}
                                    {isUnlocked && (
                                      <span className={`text-[9px] font-bold px-2 py-0.5 rounded border uppercase ${
                                        completion === 'Completed'
                                          ? 'bg-emerald-50 text-emerald-700 border-emerald-100'
                                          : completion === 'In Progress'
                                            ? 'bg-amber-50 text-amber-700 border-amber-100'
                                            : 'bg-zinc-50 text-zinc-500 border-zinc-150'
                                      }`}>
                                        {completion}
                                      </span>
                                    )}
                                  </div>
                                  {!isUnlocked && (
                                    <p className="text-[10px] text-zinc-400 font-bold mt-1 uppercase tracking-wider flex items-center gap-1">
                                      <span>Locked</span>
                                      {m.unlock_type === 'date_based' && m.unlock_date && (
                                        <span>• Unlocks on {new Date(m.unlock_date).toLocaleDateString()}</span>
                                      )}
                                      {m.unlock_type === 'sequential' && m.prerequisite && (
                                        <span>• Requires: "{m.prerequisite.module_title}"</span>
                                      )}
                                      {m.unlock_type === 'manual' && (
                                        <span>• Awaiting release</span>
                                      )}
                                    </p>
                                  )}
                                </div>
                              </div>

                              {isUnlocked && (
                                <svg
                                  className={`h-5 w-5 text-zinc-400 transition-transform duration-200 ${isOpen ? 'transform rotate-180 text-blue-500' : ''}`}
                                  fill="none"
                                  viewBox="0 0 24 24"
                                  stroke="currentColor"
                                >
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M19 9l-7 7-7-7" />
                                </svg>
                              )}
                            </button>

                            {/* Body */}
                            {isUnlocked && isOpen && (
                              <div className="p-5 border-t border-zinc-100 bg-zinc-50/30 space-y-5">
                                {m.module_description && (
                                  <div>
                                    <h5 className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest mb-1">Module Description</h5>
                                    <p className="text-xs text-zinc-600 leading-relaxed whitespace-pre-wrap">{m.module_description}</p>
                                  </div>
                                )}
                                {m.learning_objectives && (
                                  <div>
                                    <h5 className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest mb-1">Learning Objectives</h5>
                                    <p className="text-xs text-zinc-600 leading-relaxed whitespace-pre-wrap">{m.learning_objectives}</p>
                                  </div>
                                )}

                                {/* Resources & Activities */}
                                <div className="space-y-3">
                                  <h5 className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest">Resources & Activities</h5>
                                  {m.resources && m.resources.length > 0 ? (
                                    <div className="space-y-2.5">
                                      {m.resources.map((res: any) => {
                                        const resProgress = res.user_progress || 'Not Started';
                                        const isResCompleted = resProgress === 'Completed';

                                        return (
                                          <div
                                            key={res.id}
                                            className="flex items-center justify-between p-3.5 bg-white border border-zinc-150 rounded-xl hover:border-zinc-250 transition-colors"
                                          >
                                            <div className="flex items-center gap-3">
                                              <label className="flex items-center gap-3 cursor-pointer select-none">
                                                <input
                                                  type="checkbox"
                                                  checked={isResCompleted}
                                                  onChange={() => handleToggleResource(res.id, resProgress)}
                                                  className="h-4.5 w-4.5 text-blue-600 rounded border-zinc-300 focus:ring-blue-500/20 focus:ring-2 transition-all cursor-pointer"
                                                />
                                                <div>
                                                  <div className="flex items-center gap-2">
                                                    <span className="font-extrabold text-zinc-800 text-xs">{res.resource_title}</span>
                                                    <span className={`text-[8px] font-bold px-1.5 py-0.5 rounded border uppercase tracking-wider ${
                                                      res.resource_category === 'activity'
                                                        ? 'bg-purple-50 text-purple-700 border-purple-100'
                                                        : res.resource_category === 'announcement'
                                                          ? 'bg-amber-50 text-amber-700 border-amber-100'
                                                          : res.resource_category === 'reference'
                                                            ? 'bg-teal-50 text-teal-700 border-teal-100'
                                                            : 'bg-blue-50 text-blue-700 border-blue-100'
                                                    }`}>
                                                      {res.resource_category}
                                                    </span>
                                                    <span className="text-[8px] font-mono text-zinc-400 bg-zinc-50 border border-zinc-150 px-1 rounded">
                                                      {res.resource_type}
                                                    </span>
                                                  </div>
                                                  {res.resource_description && (
                                                    <p className="text-[11px] text-zinc-400 mt-0.5">{res.resource_description}</p>
                                                  )}
                                                </div>
                                              </label>
                                            </div>

                                            {(res.storage_url || res.external_url) && (
                                              <a
                                                href={res.storage_url || res.external_url}
                                                target="_blank"
                                                rel="noreferrer"
                                                onClick={() => {
                                                  if (resProgress === 'Not Started') {
                                                    progressMutation.mutate({ resourceId: res.id, status: 'In Progress' });
                                                  }
                                                }}
                                                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-zinc-50 hover:bg-zinc-100 text-zinc-700 text-xs font-bold rounded-lg border border-zinc-200 transition-colors shadow-sm"
                                              >
                                                <span>Access</span>
                                                <svg className="h-3.5 w-3.5 text-zinc-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                                                </svg>
                                              </a>
                                            )}
                                          </div>
                                        );
                                      })}
                                    </div>
                                  ) : (
                                    <p className="text-xs text-zinc-400 italic">No resources uploaded for this module.</p>
                                  )}

                                  {/* Activities Section */}
                                  {activitiesData && activitiesData.filter((a: any) => a.module_id === m.id).length > 0 && (
                                    <div className="space-y-2 mt-4 pt-4 border-t border-zinc-100">
                                      <h5 className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest">Learning Activities</h5>
                                      <div className="space-y-2.5">
                                        {activitiesData
                                          .filter((act: any) => act.module_id === m.id)
                                          .map((act: any) => {
                                            const status = act.my_submission_status || 'Not Started';
                                            const overdue = isOverdue(act.due_date);
                                            const isDone = status === 'Approved';

                                            return (
                                              <div
                                                key={act.id}
                                                className="flex items-center justify-between p-3.5 bg-white border border-zinc-150 rounded-xl hover:border-zinc-250 transition-colors"
                                              >
                                                <div className="flex items-center gap-3">
                                                  <span className="text-lg">
                                                    {ACTIVITY_TYPE_ICONS[act.assignment_type] || '🎯'}
                                                  </span>
                                                  <div>
                                                    <div className="flex items-center gap-2">
                                                      <span className="font-extrabold text-zinc-800 text-xs">
                                                        {act.assignment_title}
                                                      </span>
                                                      {act.is_mandatory && (
                                                        <span className="text-[8px] font-bold px-1.5 py-0.5 rounded bg-red-50 text-red-650 text-red-700 border border-red-100 uppercase">
                                                          Mandatory
                                                        </span>
                                                      )}
                                                      <span className={`text-[8px] font-bold px-1.5 py-0.5 rounded border uppercase ${
                                                        STATUS_COLORS[status] || 'bg-gray-100 text-gray-700'
                                                      }`}>
                                                        {status}
                                                      </span>
                                                    </div>
                                                    <div className="flex items-center gap-2 mt-1">
                                                      {act.due_date && (
                                                        <span className={`text-[9px] font-semibold ${overdue && !isDone ? 'text-red-600 font-bold' : 'text-zinc-450 text-zinc-500'}`}>
                                                          Due: {formatDate(act.due_date)} {overdue && !isDone && '(Overdue)'}
                                                        </span>
                                                      )}
                                                      <span className="text-[9px] text-zinc-450 text-zinc-500">
                                                        Max Marks: {act.maximum_marks} · Mode: {act.submission_mode}
                                                      </span>
                                                    </div>
                                                  </div>
                                                </div>

                                                <div className="flex items-center gap-2">
                                                  <Link
                                                    href="/dashboard/assignments"
                                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-zinc-50 hover:bg-zinc-100 text-zinc-700 text-xs font-bold rounded-lg border border-zinc-250 border-zinc-200 transition-colors shadow-sm font-medium"
                                                  >
                                                    {status === 'Not Started' || status === 'Draft' ? 'Submit' : 'View'}
                                                  </Link>
                                                </div>
                                              </div>
                                            );
                                          })}
                                      </div>
                                    </div>
                                  )}
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              }

              // Fallback for public / unenrolled users: static numbered list with lock badges
              return (
                <div className="bg-white p-8 rounded-3xl border border-zinc-150/70 shadow-sm">
                  <h3 className="text-base font-bold text-zinc-800 uppercase tracking-widest mb-6">Learning Path Syllabus</h3>
                  <div className="space-y-6">
                    {displayModules.map((m, index) => (
                      <div key={m.id} className="relative flex gap-4 items-start group">
                        <div className="flex flex-col items-center">
                          <span className="h-8 w-8 rounded-full bg-zinc-100 text-zinc-400 border border-zinc-200 font-bold text-xs flex items-center justify-center border-2 border-white shadow-sm z-10">
                            <svg className="h-3.5 w-3.5 text-zinc-450" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                            </svg>
                          </span>
                          {index < displayModules.length - 1 && (
                            <span className="h-full w-0.5 bg-zinc-100 absolute top-8 left-4 -z-0"></span>
                          )}
                        </div>
                        <div className="flex-1 pb-4">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <span className="text-xs text-zinc-400 font-bold">Module {index + 1}:</span>
                              <h4 className="font-extrabold text-zinc-900 text-sm">{m.module_title}</h4>
                            </div>
                            {m.estimated_duration && (
                              <span className="text-[10px] font-bold text-zinc-400 bg-zinc-100 px-2 py-0.5 rounded border border-zinc-150 uppercase">
                                {m.estimated_duration}
                              </span>
                            )}
                          </div>
                          {m.module_description && (
                            <p className="text-xs text-zinc-500 mt-1.5 leading-relaxed">{m.module_description}</p>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="mt-6 p-4 bg-zinc-50 border border-zinc-200 rounded-2xl text-center">
                    <p className="text-xs text-zinc-500">
                      🔒 Log in and enroll in this internship program to access detailed resources, learning activities, and track your syllabus progress.
                    </p>
                  </div>
                </div>
              );
            })()}


            {/* Secondary outcomes */}
            <div className="bg-white p-8 rounded-3xl border border-zinc-150/70 shadow-sm grid grid-cols-1 md:grid-cols-2 gap-8">
              <div>
                <h3 className="text-sm font-bold text-zinc-700 uppercase tracking-wider mb-2">Learning Outcomes</h3>
                <p className="text-zinc-500 text-xs leading-relaxed">{program.learning_outcomes || "Build production-level APIs, master schemas, deploy components."}</p>
              </div>
              <div>
                <h3 className="text-sm font-bold text-zinc-700 uppercase tracking-wider mb-2">Projects Included</h3>
                <p className="text-zinc-500 text-xs leading-relaxed">{program.projects_included || "Capstones and microtasks designed for candidate review."}</p>
              </div>
            </div>
          </div>

          {/* Apply Form Side Card */}
          <div className="lg:col-span-1">
            <div className="bg-white p-6 rounded-3xl border border-zinc-150/70 shadow-sm sticky top-24">
              
              {submitSuccess ? (
                <div className="text-center py-8">
                  <div className="inline-flex items-center justify-center h-16 w-16 rounded-full bg-emerald-100 text-emerald-600 mb-6">
                    <svg className="h-8 w-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                    </svg>
                  </div>
                  <h2 className="text-xl font-bold text-zinc-950 mb-2">Application Submitted!</h2>
                  <p className="text-zinc-500 text-xs mb-6 leading-relaxed">
                    Your candidate registration was logged. Our HR team will evaluate details and setup next steps.
                  </p>
                  <button
                    onClick={() => router.push('/programs')}
                    className="w-full py-2.5 px-4 bg-zinc-100 hover:bg-zinc-200 text-zinc-700 text-xs font-bold rounded-xl transition-all cursor-pointer"
                  >
                    Back to Catalog
                  </button>
                </div>
              ) : isClosed ? (
                <div className="py-6 text-center">
                  <div className="inline-flex items-center justify-center h-12 w-12 rounded-full bg-amber-50 border border-amber-200 text-amber-600 mb-4">
                    <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                    </svg>
                  </div>
                  <h3 className="text-sm font-extrabold text-zinc-900 mb-2">Applications Unavailable</h3>
                  <p className="text-zinc-400 text-xs leading-normal px-2 mb-6">
                    {closedReason || 'This program track is currently closed for new candidate applications.'}
                  </p>
                  <button
                    disabled
                    className="w-full py-3 px-4 bg-zinc-200 text-zinc-400 text-xs font-bold rounded-xl cursor-not-allowed border border-zinc-300"
                  >
                    Applications Closed
                  </button>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-5">
                  <div className="border-b border-zinc-100 pb-4">
                    <h2 className="text-lg font-extrabold text-zinc-900">Apply for Track</h2>
                    <p className="text-[10px] text-zinc-400 font-bold uppercase tracking-wider mt-1">Step {step} of 4</p>
                    
                    {/* Visual Progress Bar */}
                    <div className="w-full bg-zinc-100 h-1.5 rounded-full mt-3 overflow-hidden">
                      <div 
                        className="bg-blue-600 h-full transition-all duration-300"
                        style={{ width: `${(step / 4) * 100}%` }}
                      ></div>
                    </div>
                  </div>

                  {errorMsg && (
                    <div className="bg-red-50 text-red-600 p-3.5 rounded-xl text-xs font-semibold leading-relaxed border border-red-100">
                      {errorMsg}
                    </div>
                  )}

                  {/* Step 1: Contact */}
                  {step === 1 && (
                    <div className="space-y-4">
                      <div>
                        <label className="block text-xs font-bold text-zinc-500 uppercase mb-1.5">Full Name</label>
                        <input
                          type="text"
                          name="full_name"
                          required
                          value={formData.full_name}
                          onChange={handleInputChange}
                          className="w-full px-3.5 py-2 border border-zinc-250 rounded-xl text-xs focus:ring-2 focus:ring-blue-500/20"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-zinc-500 uppercase mb-1.5">Email Address</label>
                        <input
                          type="email"
                          name="email"
                          required
                          value={formData.email}
                          onChange={handleInputChange}
                          className="w-full px-3.5 py-2 border border-zinc-250 rounded-xl text-xs focus:ring-2 focus:ring-blue-500/20"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-zinc-500 uppercase mb-1.5">Phone Number</label>
                        <input
                          type="tel"
                          name="phone"
                          required
                          placeholder="+1 (555) 000-0000"
                          value={formData.phone}
                          onChange={handleInputChange}
                          className="w-full px-3.5 py-2 border border-zinc-250 rounded-xl text-xs focus:ring-2 focus:ring-blue-500/20"
                        />
                      </div>
                    </div>
                  )}

                  {/* Step 2: Academics */}
                  {step === 2 && (
                    <div className="space-y-4">
                      <div>
                        <label className="block text-xs font-bold text-zinc-500 uppercase mb-1.5">College/University</label>
                        <input
                          type="text"
                          name="college"
                          required
                          value={formData.college}
                          onChange={handleInputChange}
                          className="w-full px-3.5 py-2 border border-zinc-250 rounded-xl text-xs focus:ring-2 focus:ring-blue-500/20"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-zinc-500 uppercase mb-1.5">Branch/Major</label>
                        <input
                          type="text"
                          name="branch"
                          required
                          placeholder="Computer Science, IT, etc."
                          value={formData.branch}
                          onChange={handleInputChange}
                          className="w-full px-3.5 py-2 border border-zinc-250 rounded-xl text-xs focus:ring-2 focus:ring-blue-500/20"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-zinc-500 uppercase mb-1.5">Year of Study</label>
                        <select
                          name="year"
                          value={formData.year}
                          onChange={handleInputChange}
                          className="w-full px-3.5 py-2 border border-zinc-250 rounded-xl text-xs bg-white focus:outline-none"
                        >
                          <option>First Year</option>
                          <option>Second Year</option>
                          <option>Third Year</option>
                          <option>Final Year</option>
                          <option>Graduated</option>
                        </select>
                      </div>
                    </div>
                  )}

                  {/* Step 3: URLs */}
                  {step === 3 && (
                    <div className="space-y-4">
                      <div>
                        <label className="block text-xs font-bold text-zinc-500 uppercase mb-1.5">Resume Link (Google Drive / Dropbox)</label>
                        <input
                          type="url"
                          name="resume_url"
                          required
                          placeholder="https://drive.google.com/..."
                          value={formData.resume_url}
                          onChange={handleInputChange}
                          className="w-full px-3.5 py-2 border border-zinc-250 rounded-xl text-xs focus:ring-2 focus:ring-blue-500/20"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-zinc-500 uppercase mb-1.5">LinkedIn Profile</label>
                        <input
                          type="url"
                          name="linkedin_url"
                          value={formData.linkedin_url}
                          onChange={handleInputChange}
                          className="w-full px-3.5 py-2 border border-zinc-250 rounded-xl text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-zinc-500 uppercase mb-1.5">GitHub Profile</label>
                        <input
                          type="url"
                          name="github_url"
                          value={formData.github_url}
                          onChange={handleInputChange}
                          className="w-full px-3.5 py-2 border border-zinc-250 rounded-xl text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-zinc-500 uppercase mb-1.5">Portfolio Website</label>
                        <input
                          type="url"
                          name="portfolio_url"
                          value={formData.portfolio_url}
                          onChange={handleInputChange}
                          className="w-full px-3.5 py-2 border border-zinc-250 rounded-xl text-xs"
                        />
                      </div>
                    </div>
                  )}

                  {/* Step 4: Statement & Submit */}
                  {step === 4 && (
                    <div className="space-y-4">
                      <div>
                        <label className="block text-xs font-bold text-zinc-500 uppercase mb-1.5">Skills (Comma-separated)</label>
                        <input
                          type="text"
                          name="skills"
                          placeholder="HTML, CSS, Python, SQL"
                          value={formData.skills}
                          onChange={handleInputChange}
                          className="w-full px-3.5 py-2 border border-zinc-250 rounded-xl text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-zinc-500 uppercase mb-1.5">Why join TECHLURA?</label>
                        <textarea
                          name="why_join"
                          rows={3}
                          value={formData.why_join}
                          onChange={handleInputChange}
                          className="w-full px-3.5 py-2 border border-zinc-250 rounded-xl text-xs"
                        />
                      </div>
                      <div className="flex items-start mt-2">
                        <input
                          id="declaration"
                          name="declaration"
                          type="checkbox"
                          checked={formData.declaration}
                          onChange={handleInputChange}
                          className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-zinc-300 rounded mt-0.5"
                        />
                        <label htmlFor="declaration" className="ml-2 block text-[10px] text-zinc-500 leading-normal">
                          I declare that the information provided is correct and complete.
                        </label>
                      </div>
                    </div>
                  )}

                  {/* Navigation buttons */}
                  <div className="flex gap-4 pt-4 border-t border-zinc-100">
                    {step > 1 && (
                      <button
                        type="button"
                        onClick={handlePrevStep}
                        className="w-1/2 py-2.5 px-4 border border-zinc-200 text-zinc-700 text-xs font-bold rounded-xl hover:bg-zinc-50 transition-colors cursor-pointer"
                      >
                        Back
                      </button>
                    )}
                    {step < 4 ? (
                      <button
                        type="button"
                        onClick={handleNextStep}
                        className={`${step === 1 ? 'w-full' : 'w-1/2'} py-2.5 px-4 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl transition-all shadow-sm cursor-pointer`}
                      >
                        Next
                      </button>
                    ) : (
                      <button
                        type="submit"
                        disabled={isSubmitting}
                        className="w-1/2 py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl transition-all disabled:opacity-50 cursor-pointer shadow-sm"
                      >
                        {isSubmitting ? 'Submitting...' : 'Apply'}
                      </button>
                    )}
                  </div>
                </form>
              )}

            </div>
          </div>

        </div>
      </main>
    </div>
  );
}
