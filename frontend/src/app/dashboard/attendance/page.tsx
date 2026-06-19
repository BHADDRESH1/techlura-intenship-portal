'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useState, useEffect } from 'react';

interface Role {
  name: string;
}

interface User {
  id: string;
  email: string;
  full_name?: string;
  role?: Role;
}

interface AttendanceLog {
  id: string;
  date: string;
  check_in: string | null;
  check_out: string | null;
  status: string;
}

export default function AttendancePage() {
  const queryClient = useQueryClient();
  const [time, setTime] = useState<string>('');
  const [dateStr, setDateStr] = useState<string>('');
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Keep a digital clock ticking
  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setTime(now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
      setDateStr(now.toLocaleDateString([], { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }));
    };
    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  // Fetch logged in user to check roles
  const { data: user } = useQuery<User>({
    queryKey: ['me'],
    queryFn: async () => {
      const response = await api.get('/users/me');
      return response.data?.data;
    },
  });

  const isRoleAdmin = user?.role?.name === 'admin' || user?.role?.name === 'super_admin' || user?.role?.name === 'hr';

  // Fetch attendance logs
  const { data: logsData, isLoading } = useQuery({
    queryKey: ['attendance', isRoleAdmin],
    queryFn: async () => {
      const endpoint = isRoleAdmin ? '/attendance/' : '/attendance/me';
      const response = await api.get(endpoint);
      return response.data?.data?.items || [];
    },
  });

  // Clock-in mutation
  const checkInMutation = useMutation({
    mutationFn: async () => {
      const now = new Date();
      // Format YYYY-MM-DD
      const dateVal = now.toISOString().split('T')[0];
      // Format HH:MM:SS
      const timeVal = now.toTimeString().split(' ')[0];
      const response = await api.post('/attendance/check-in', {
        date: dateVal,
        time: timeVal,
      });
      return response.data;
    },
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['attendance'] });
      setMessage({ type: 'success', text: res?.message || 'Checked in successfully.' });
      setTimeout(() => setMessage(null), 4000);
    },
    onError: (err: any) => {
      setMessage({ type: 'error', text: err.response?.data?.message || err.response?.data?.detail || 'Failed to check in.' });
      setTimeout(() => setMessage(null), 4000);
    },
  });

  // Clock-out mutation
  const checkOutMutation = useMutation({
    mutationFn: async () => {
      const now = new Date();
      // Format HH:MM:SS
      const timeVal = now.toTimeString().split(' ')[0];
      const response = await api.post('/attendance/check-out', {
        time: timeVal,
      });
      return response.data;
    },
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['attendance'] });
      setMessage({ type: 'success', text: res?.message || 'Checked out successfully.' });
      setTimeout(() => setMessage(null), 4000);
    },
    onError: (err: any) => {
      setMessage({ type: 'error', text: err.response?.data?.message || err.response?.data?.detail || 'Failed to check out.' });
      setTimeout(() => setMessage(null), 4000);
    },
  });

  // Check if user checked in today
  const todayISO = new Date().toISOString().split('T')[0];
  const todayLog = (logsData || []).find((log: AttendanceLog) => log.date === todayISO);

  return (
    <div className="space-y-8">
      {/* Upper Clockin card */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-1 bg-white p-8 rounded-2xl border border-gray-100 shadow-sm flex flex-col justify-between items-center text-center">
          <div>
            <h3 className="text-sm font-bold text-gray-400 uppercase tracking-wider mb-2">Workspace Time clock</h3>
            <p className="text-xs text-gray-500 font-medium">{dateStr}</p>
            <div className="text-4xl font-extrabold text-gray-900 tracking-tight my-4 font-mono bg-zinc-50 py-3 px-6 rounded-xl border border-zinc-200">
              {time || '00:00:00 AM'}
            </div>
            {todayLog ? (
              <div className="text-xs font-semibold text-gray-600 mb-6 flex flex-col gap-1 items-center bg-blue-50/50 p-3 rounded-lg">
                <span>Checked In: <strong className="text-blue-700">{todayLog.check_in || '--'}</strong></span>
                <span>Checked Out: <strong className="text-blue-700">{todayLog.check_out || 'Active'}</strong></span>
              </div>
            ) : (
              <p className="text-xs text-amber-600 font-semibold mb-6">No session logged for today. Clock in to begin.</p>
            )}
          </div>

          {message && (
            <div className={`w-full p-3 rounded-lg text-xs font-semibold leading-relaxed mb-4 ${
              message.type === 'success' ? 'bg-green-50 text-green-700 border border-green-200' : 'bg-red-50 text-red-700 border border-red-200'
            }`}>
              {message.text}
            </div>
          )}

          <div className="w-full flex gap-4">
            <button
              onClick={() => checkInMutation.mutate()}
              disabled={!!todayLog?.check_in || checkInMutation.isPending}
              className="w-1/2 py-2.5 px-4 bg-[#0B5ED7] hover:bg-[#1E88E5] disabled:opacity-40 disabled:cursor-not-allowed text-white text-sm font-bold rounded-lg transition-colors cursor-pointer"
            >
              {checkInMutation.isPending ? 'Logging...' : 'Clock In'}
            </button>
            <button
              onClick={() => checkOutMutation.mutate()}
              disabled={!todayLog?.check_in || !!todayLog?.check_out || checkOutMutation.isPending}
              className="w-1/2 py-2.5 px-4 bg-zinc-800 hover:bg-zinc-700 disabled:opacity-40 disabled:cursor-not-allowed text-white text-sm font-bold rounded-lg transition-colors cursor-pointer"
            >
              {checkOutMutation.isPending ? 'Logging...' : 'Clock Out'}
            </button>
          </div>
        </div>

        {/* Informational Guidelines Card */}
        <div className="lg:col-span-2 bg-gradient-to-br from-blue-600 to-indigo-700 p-8 rounded-2xl text-white shadow-md flex flex-col justify-between">
          <div>
            <h2 className="text-2xl font-extrabold mb-3">Techlura Daily Attendance Standards</h2>
            <p className="text-sm text-blue-100 leading-relaxed mb-6">
              Interns are required to clock-in at the beginning of their working day and clock-out once hours are completed.
              Log entries are compiled automatically, audit logs are updated, and attendance forms a core metric for completion certificates.
            </p>
          </div>
          <div className="grid grid-cols-3 gap-4 border-t border-blue-500/50 pt-6">
            <div>
              <span className="text-[10px] text-blue-200 uppercase font-bold tracking-wider">Required Hours</span>
              <p className="text-lg font-bold">8 hrs / Day</p>
            </div>
            <div>
              <span className="text-[10px] text-blue-200 uppercase font-bold tracking-wider">Standard Grace</span>
              <p className="text-lg font-bold">15 Mins</p>
            </div>
            <div>
              <span className="text-[10px] text-blue-200 uppercase font-bold tracking-wider">Approval Mode</span>
              <p className="text-lg font-bold">System Checked</p>
            </div>
          </div>
        </div>
      </div>

      {/* Attendance Logs Table */}
      <div className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm">
        <div className="mb-6 flex justify-between items-center">
          <div>
            <h4 className="text-base font-bold text-gray-900">
              {isRoleAdmin ? 'All System Attendance Logs' : 'Your Attendance Logs History'}
            </h4>
            <p className="text-xs text-gray-400">Chronological list of work sessions</p>
          </div>
        </div>

        {isLoading ? (
          <div className="text-center py-12">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-4 border-blue-500 border-t-transparent mb-2"></div>
            <p className="text-gray-500 text-sm">Loading logs...</p>
          </div>
        ) : (logsData || []).length === 0 ? (
          <div className="text-center py-12 text-gray-400 text-sm">
            No attendance entries recorded.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-100 text-left">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Date</th>
                  <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Clocked In</th>
                  <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Clocked Out</th>
                  <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 text-sm">
                {(logsData || []).map((log: AttendanceLog) => (
                  <tr key={log.id} className="hover:bg-gray-50 transition-colors">
                    <td className="px-6 py-4 whitespace-nowrap font-bold text-gray-900">{log.date}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-gray-700 font-medium">{log.check_in || '--'}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-gray-700 font-medium">{log.check_out || 'Session Active'}</td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className={`text-xs font-bold px-2.5 py-1 rounded-full ${
                        log.status === 'Present' ? 'bg-green-50 text-green-700 border border-green-200' :
                        log.status === 'Late' ? 'bg-amber-50 text-amber-700 border border-amber-200' :
                        'bg-red-50 text-red-700 border border-red-200'
                      }`}>
                        {log.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
