'use client';

import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import Link from 'next/link';

interface User {
  id: string;
  email: string;
  full_name?: string;
  role?: { name: string };
}

interface Program {
  id: string;
  title: string;
}

interface Application {
  id: string;
  full_name: string;
  email: string;
  status: string;
  created_at: string;
  program?: Program;
}

interface DashboardStats {
  total_applications: number;
  under_review_applications: number;
  selected_applications: number;
  rejected_applications: number;
  active_programs: number;
}

interface ActivityStats {
  total_activities: number;
  my_submitted: number;
  my_approved: number;
  my_pending: number;
  overall_progress_pct: number;
  ready_for_certificate: boolean;
  modules_completed: number;
  total_modules: number;
  program_title?: string;
  program_slug?: string;
}

const COLORS = ['#0B5ED7', '#1E88E5', '#4CAF50', '#F44336'];

export default function DashboardHome() {
  // 0. Fetch current logged-in user
  const { data: user, isLoading: userLoading } = useQuery<User>({
    queryKey: ['me'],
    queryFn: async () => (await api.get('/users/me')).data?.data,
    staleTime: 5 * 60 * 1000,
  });

  const roleName = user?.role?.name || 'intern';
  const isAdmin = ['admin', 'super_admin', 'hr'].includes(roleName);
  const isMentor = roleName === 'mentor';
  const isIntern = roleName === 'intern';

  // 1. Fetch dashboard count stats (Admin/HR/Mentor only)
  const { data: stats, isLoading: statsLoading } = useQuery<DashboardStats>({
    queryKey: ['dashboard-stats'],
    queryFn: async () => (await api.get('/applications/stats')).data?.data,
    enabled: isAdmin || isMentor,
  });

  // 2. Fetch all applications (Admin/HR/Mentor only)
  const { data: applications = [], isLoading: appsLoading } = useQuery<Application[]>({
    queryKey: ['applications'],
    queryFn: async () => (await api.get('/applications/')).data?.data?.items || [],
    enabled: isAdmin || isMentor,
  });

  // 3. Fetch all programs (Admin/HR/Mentor only)
  const { data: programs = [] } = useQuery<Program[]>({
    queryKey: ['admin-programs'],
    queryFn: async () => (await api.get('/programs/?status=active')).data?.data?.items || [],
    enabled: isAdmin || isMentor,
  });

  // 4. Fetch intern specific stats
  const { data: activityStats, isLoading: activityStatsLoading } = useQuery<ActivityStats>({
    queryKey: ['activity-stats'],
    queryFn: async () => (await api.get('/assignments/stats')).data?.data,
    enabled: isIntern,
  });

  const isLoading = userLoading || (isIntern ? activityStatsLoading : (statsLoading || appsLoading));

  // Calculate dynamic bar chart data
  const chartData = programs.map((prog) => {
    const count = applications.filter((app) => app.program?.id === prog.id).length;
    const shortTitle = prog.title.length > 20 ? `${prog.title.substring(0, 20)}...` : prog.title;
    return {
      name: shortTitle,
      count: count,
    };
  });

  // Get recent 3 applications
  const recentApplications = applications.slice(0, 3);

  if (isLoading) {
    return (
      <div className="space-y-8 animate-pulse">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="bg-white h-28 rounded-2xl border border-gray-100 animate-pulse"></div>
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 animate-pulse">
          <div className="lg:col-span-2 bg-white h-96 rounded-2xl border border-gray-100"></div>
          <div className="bg-white h-96 rounded-2xl border border-gray-100"></div>
        </div>
      </div>
    );
  }

  // Render Intern Dashboard
  if (isIntern) {
    const progress = activityStats?.overall_progress_pct ?? 0;
    const ready = activityStats?.ready_for_certificate ?? false;
    const progTitle = activityStats?.program_title || 'Enrolled Program Track';

    return (
      <div className="space-y-8 max-w-5xl mx-auto">
        {/* Welcome Banner */}
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-blue-600 to-indigo-600 p-8 md:p-10 shadow-lg text-white">
          <div className="relative z-10 space-y-4">
            <span className="inline-block px-3 py-1 bg-white/20 backdrop-blur-md rounded-xl text-xs font-semibold uppercase tracking-wider">
              Candidate Workspace
            </span>
            <h2 className="text-3xl md:text-4xl font-extrabold tracking-tight">
              Welcome back, {user?.full_name || 'Intern Candidate'}!
            </h2>
            <p className="text-blue-100 text-sm md:text-base max-w-xl font-medium leading-relaxed">
              Track your learning syllabus, complete mandatory exercises, and check progress eligibility to unlock your official internship completion certificate.
            </p>
          </div>
          <div className="absolute right-0 bottom-0 top-0 w-1/3 opacity-15 hidden md:block select-none pointer-events-none">
            <svg className="w-full h-full text-white" viewBox="0 0 100 100" fill="currentColor">
              <path d="M50 15 L80 45 L50 75 L20 45 Z" />
            </svg>
          </div>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
          <div className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm flex items-center justify-between transition-transform hover:-translate-y-1 duration-200">
            <div>
              <p className="text-xs text-gray-500 font-bold uppercase tracking-wider">Overall Progress</p>
              <h3 className="text-3xl font-extrabold text-blue-600 mt-1">{progress}%</h3>
            </div>
            <div className="h-12 w-12 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
              <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M13 10V3L4 14h7v7l9-11h-7z" />
              </svg>
            </div>
          </div>

          <div className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm flex items-center justify-between transition-transform hover:-translate-y-1 duration-200">
            <div>
              <p className="text-xs text-gray-500 font-bold uppercase tracking-wider">Modules Finished</p>
              <h3 className="text-3xl font-extrabold text-zinc-800 mt-1">
                {activityStats?.modules_completed ?? 0} / {activityStats?.total_modules ?? 0}
              </h3>
            </div>
            <div className="h-12 w-12 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
          </div>

          <div className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm flex items-center justify-between transition-transform hover:-translate-y-1 duration-200">
            <div>
              <p className="text-xs text-gray-500 font-bold uppercase tracking-wider">Activities Approved</p>
              <h3 className="text-3xl font-extrabold text-purple-600 mt-1">
                {activityStats?.my_approved ?? 0} / {activityStats?.total_activities ?? 0}
              </h3>
            </div>
            <div className="h-12 w-12 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center">
              <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
              </svg>
            </div>
          </div>

          <div className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm flex items-center justify-between transition-transform hover:-translate-y-1 duration-200">
            <div>
              <p className="text-xs text-gray-500 font-bold uppercase tracking-wider">Status</p>
              <span className={`inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-bold border uppercase mt-2 ${
                ready
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-amber-50 text-amber-700 border-amber-200'
              }`}>
                {ready ? 'Completed' : 'In Progress'}
              </span>
            </div>
            <div className={`h-12 w-12 rounded-xl flex items-center justify-center ${ready ? 'bg-emerald-50 text-emerald-600' : 'bg-amber-50 text-amber-600'}`}>
              <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.782 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
              </svg>
            </div>
          </div>
        </div>

        {/* Progress & Certificate Box */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Detailed progress list */}
          <div className="lg:col-span-2 bg-white p-8 rounded-3xl border border-gray-100 shadow-sm space-y-6 flex flex-col justify-between">
            <div>
              <h4 className="text-lg font-bold text-gray-900">{progTitle}</h4>
              <p className="text-xs text-gray-400">Your custom learning progress overview</p>
            </div>

            <div className="space-y-6">
              {/* Overall progress bar */}
              <div>
                <div className="flex justify-between items-center text-sm font-semibold text-gray-700 mb-2">
                  <span>Track Syllabus Completion</span>
                  <span>{progress}%</span>
                </div>
                <div className="w-full bg-gray-100 h-3 rounded-full overflow-hidden">
                  <div
                    className="bg-gradient-to-r from-blue-600 to-indigo-600 h-full rounded-full transition-all duration-500"
                    style={{ width: `${progress}%` }}
                  ></div>
                </div>
              </div>

              {/* Progress metrics detailed */}
              <div className="grid grid-cols-2 gap-4 border-t pt-6 text-sm text-gray-600">
                <div className="flex flex-col gap-1">
                  <span className="text-xs text-gray-400 font-bold uppercase">Learning activities</span>
                  <span className="font-semibold text-gray-800">
                    {activityStats?.my_submitted ?? 0} submitted (
                    {activityStats?.my_approved ?? 0} approved)
                  </span>
                </div>
              </div>
            </div>

            <div className="flex gap-4 border-t pt-6">
              {activityStats?.program_slug ? (
                <Link
                  href={`/programs/${activityStats.program_slug}`}
                  className="flex-1 py-3 px-4 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl transition-all shadow-sm text-center font-medium"
                >
                  Open Learning Syllabus
                </Link>
              ) : (
                <Link
                  href="/programs"
                  className="flex-1 py-3 px-4 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl transition-all shadow-sm text-center font-medium"
                >
                  Browse Program tracks
                </Link>
              )}
              <Link
                href="/dashboard/assignments"
                className="flex-1 py-3 px-4 border border-gray-200 hover:bg-gray-50 text-gray-700 text-xs font-bold rounded-xl transition-colors text-center font-medium"
              >
                Go to Assignments
              </Link>
            </div>
          </div>

          {/* Certificate unlock card */}
          <div className="bg-white p-8 rounded-3xl border border-gray-100 shadow-sm flex flex-col justify-between items-center text-center">
            <div className="space-y-4 flex flex-col items-center">
              <div className={`h-16 w-16 rounded-full flex items-center justify-center text-3xl shadow-sm ${
                ready ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-100 text-gray-400'
              }`}>
                🏆
              </div>
              <h4 className="text-lg font-bold text-gray-900">Internship Certificate</h4>
              <p className="text-xs text-gray-500 max-w-xs leading-relaxed">
                {ready
                  ? "Congratulations! You have successfully completed all modules and mandatory learning activities."
                  : "Complete 100% of all curriculum tracks and mandatory modules to unlock certificate evaluation."
                }
              </p>
            </div>

            <div className="w-full mt-6">
              {ready ? (
                <div className="bg-emerald-50 text-emerald-800 text-xs font-bold p-4 rounded-2xl border border-emerald-100 leading-relaxed">
                  🎉 Ready for Certificate!
                  <p className="text-[10px] text-emerald-600 mt-1 font-medium leading-normal">
                    HR will review your submissions and issue your internship certificate shortly.
                  </p>
                </div>
              ) : (
                <div className="bg-gray-50 text-gray-400 text-xs font-semibold p-4 rounded-2xl border border-gray-100">
                  🔒 Locked
                  <p className="text-[10px] text-gray-400 mt-1 font-medium leading-normal">
                    Requirement: Approve all mandatory learning activities to unlock.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Render Admin/HR/Mentor Dashboard (Original Layout)
  return (
    <div className="space-y-8">
      {/* Metric Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        
        <div className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-sm font-medium text-gray-500 uppercase tracking-wider">Total Applications</p>
            <h3 className="text-3xl font-bold text-gray-900 mt-1">{stats?.total_applications ?? 0}</h3>
          </div>
          <div className="h-12 w-12 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
            <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
          </div>
        </div>

        <div className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-sm font-medium text-gray-500 uppercase tracking-wider">Under Review</p>
            <h3 className="text-3xl font-bold text-amber-600 mt-1">{stats?.under_review_applications ?? 0}</h3>
          </div>
          <div className="h-12 w-12 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
            <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>
        </div>

        <div className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-sm font-medium text-gray-500 uppercase tracking-wider">Selected Candidates</p>
            <h3 className="text-3xl font-bold text-green-600 mt-1">{stats?.selected_applications ?? 0}</h3>
          </div>
          <div className="h-12 w-12 rounded-xl bg-green-50 text-green-600 flex items-center justify-center">
            <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>
        </div>

        <div className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-sm font-medium text-gray-500 uppercase tracking-wider">Active Tracks</p>
            <h3 className="text-3xl font-bold text-[#0B5ED7] mt-1">{stats?.active_programs ?? 0}</h3>
          </div>
          <div className="h-12 w-12 rounded-xl bg-blue-50 text-[#0B5ED7] flex items-center justify-center">
            <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
            </svg>
          </div>
        </div>

      </div>

      {/* Charts and Recents Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        
        {/* Recharts Bar Chart */}
        <div className="lg:col-span-2 bg-white p-6 rounded-2xl border border-gray-100 shadow-sm flex flex-col justify-between">
          <div className="mb-4">
            <h4 className="text-base font-bold text-gray-900">Application Breakdown by Track</h4>
            <p className="text-xs text-gray-400">Real-time candidate submissions per program</p>
          </div>
          
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#F3F4F6" />
                <XAxis dataKey="name" tick={{ fill: '#9CA3AF', fontSize: 11 }} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fill: '#9CA3AF', fontSize: 11 }} tickLine={false} />
                <Tooltip cursor={{ fill: 'rgba(229, 231, 235, 0.4)' }} />
                <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                  {chartData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Recent Applications Sidebar */}
        <div className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex justify-between items-center mb-6">
              <h4 className="text-base font-bold text-gray-900">Recent Submissions</h4>
              <Link href="/dashboard/applications" className="text-[#0B5ED7] hover:text-[#1E88E5] text-xs font-semibold">
                View All
              </Link>
            </div>

            <div className="space-y-4">
              {recentApplications.map((app) => (
                <div key={app.id} className="p-3.5 rounded-xl border border-gray-50 bg-zinc-50 flex flex-col justify-between">
                  <div className="flex justify-between items-start mb-1.5">
                    <span className="font-bold text-sm text-gray-900">{app.full_name}</span>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                      app.status === 'Selected' ? 'bg-green-50 text-green-700 border border-green-200' :
                      app.status === 'Rejected' ? 'bg-red-50 text-red-700 border border-red-200' :
                      app.status === 'Under Review' ? 'bg-amber-50 text-amber-700 border border-amber-200' :
                      'bg-blue-50 text-blue-700 border border-blue-200'
                    }`}>
                      {app.status}
                    </span>
                  </div>
                  <span className="text-xs text-gray-500 font-medium line-clamp-1">{app.program?.title}</span>
                  <span className="text-[10px] text-gray-400 mt-1">
                    Applied: {new Date(app.created_at).toLocaleDateString()}
                  </span>
                </div>
              ))}

              {recentApplications.length === 0 && (
                <div className="text-center py-12 text-gray-400 text-sm">
                  No applications received yet.
                </div>
              )}
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}
