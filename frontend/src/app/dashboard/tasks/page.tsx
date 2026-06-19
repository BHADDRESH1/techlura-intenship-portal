'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useState } from 'react';
import { CardSkeleton } from '@/components/Skeleton';
import EmptyState from '@/components/EmptyState';

interface Role {
  name: string;
}

interface User {
  id: string;
  email: string;
  full_name?: string;
  role?: Role;
}

interface Program {
  id: string;
  title: string;
}

interface Task {
  id: string;
  title: string;
  description: string;
  due_date: string;
  status: string;
  program_id: string;
  program?: Program;
}

interface Submission {
  id: string;
  submission_url: string;
  grade: string | null;
  feedback: string | null;
  status: string;
  task_id: string;
}

export default function TasksPage() {
  const queryClient = useQueryClient();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [submitTask, setSubmitTask] = useState<Task | null>(null);
  const [subUrl, setSubUrl] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Form states for creating a task (Mentor/Admin only)
  const [taskForm, setTaskForm] = useState({
    title: '',
    description: '',
    due_date: '',
    program_id: '',
  });

  // Fetch current user
  const { data: user } = useQuery<User>({
    queryKey: ['me'],
    queryFn: async () => {
      const response = await api.get('/users/me');
      return response.data?.data;
    },
  });

  const roleName = user?.role?.name || 'intern';
  const isPrivileged = roleName === 'admin' || roleName === 'super_admin' || roleName === 'hr' || roleName === 'mentor';

  // Fetch all tasks
  const { data: tasksData, isLoading: tasksLoading } = useQuery({
    queryKey: ['tasks'],
    queryFn: async () => {
      const response = await api.get('/tasks/');
      return response.data?.data?.items || [];
    },
  });

  // Fetch all submissions for the logged in user (or all if privileged)
  const { data: submissionsData } = useQuery({
    queryKey: ['submissions'],
    queryFn: async () => {
      const response = await api.get('/tasks/submissions/list');
      return response.data?.data?.items || [];
    },
  });

  // Fetch active programs (for new task creation dropdown)
  const { data: programs = [] } = useQuery<Program[]>({
    queryKey: ['admin-programs'],
    queryFn: async () => {
      const response = await api.get('/programs/?status=active');
      return response.data?.data?.items || [];
    },
    enabled: isPrivileged,
  });

  // Task creation mutation (Mentors/Admins)
  const createTaskMutation = useMutation({
    mutationFn: async (newT: typeof taskForm) => {
      const response = await api.post('/tasks/', newT);
      return response.data?.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
      setIsModalOpen(false);
      setTaskForm({ title: '', description: '', due_date: '', program_id: '' });
      setErrorMsg('');
    },
    onError: (err: any) => {
      setErrorMsg(err.response?.data?.message || err.response?.data?.detail || 'Failed to create task.');
    },
  });

  // Submission mutation (Interns)
  const submitWorkMutation = useMutation({
    mutationFn: async ({ taskId, url }: { taskId: string; url: string }) => {
      const response = await api.post('/tasks/submissions', {
        task_id: taskId,
        submission_url: url,
      });
      return response.data?.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['submissions'] });
      setSubmitTask(null);
      setSubUrl('');
      setErrorMsg('');
    },
    onError: (err: any) => {
      setErrorMsg(err.response?.data?.message || err.response?.data?.detail || 'Failed to submit assignment.');
    },
  });

  const handleCreateTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskForm.program_id) {
      setErrorMsg('Please select a program track.');
      return;
    }
    createTaskMutation.mutate(taskForm);
  };

  const handleSubmitWork = (e: React.FormEvent) => {
    e.preventDefault();
    if (!subUrl.startsWith('http://') && !subUrl.startsWith('https://')) {
      setErrorMsg('Please enter a valid URL (e.g. starting with https://).');
      return;
    }
    if (submitTask) {
      submitWorkMutation.mutate({ taskId: submitTask.id, url: subUrl });
    }
  };

  const getTaskSubmission = (taskId: string): Submission | undefined => {
    return (submissionsData || []).find((sub: Submission) => sub.task_id === taskId);
  };

  return (
    <div className="space-y-6">
      
      {/* Header section */}
      <div className="flex justify-between items-center bg-white p-6 rounded-2xl border border-gray-100 shadow-sm">
        <div>
          <h2 className="text-xl font-bold text-gray-900">Task Assignments</h2>
          <p className="text-xs text-gray-400 mt-1">
            {isPrivileged 
              ? 'Create, manage, and view tasks assigned to various internship tracks.' 
              : 'Review learning roadmap tasks and submit your completed project deliverables.'}
          </p>
        </div>
        {isPrivileged && (
          <button
            onClick={() => setIsModalOpen(true)}
            className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-semibold rounded-lg text-white bg-[#0B5ED7] hover:bg-[#1E88E5] transition-colors cursor-pointer"
          >
            <svg className="h-5 w-5 mr-1.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
            </svg>
            Create Task
          </button>
        )}
      </div>

      {/* Tasks display */}
      {tasksLoading ? (
        <CardSkeleton count={4} />
      ) : (tasksData || []).length === 0 ? (
        <EmptyState
          title="No Tasks Assigned"
          description="There are currently no learning tasks or program track assignments listed."
          icon="clipboard"
          actionText={isPrivileged ? "Create Task" : undefined}
          onAction={isPrivileged ? () => setIsModalOpen(true) : undefined}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {(tasksData || []).map((task: Task) => {
            const sub = getTaskSubmission(task.id);
            return (
              <div key={task.id} className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm flex flex-col justify-between">
                <div>
                  <div className="flex justify-between items-start mb-4">
                    <span className="bg-blue-50 text-blue-700 text-[10px] font-bold px-2 py-0.5 rounded uppercase tracking-wider">
                      {task.program?.title || 'General Track'}
                    </span>
                    <span className="text-xs font-semibold text-red-600 flex items-center bg-red-50 px-2 py-0.5 rounded">
                      Due: {new Date(task.due_date).toLocaleDateString()}
                    </span>
                  </div>
                  <h3 className="text-lg font-bold text-gray-900 mb-2">{task.title}</h3>
                  <p className="text-gray-500 text-xs leading-relaxed mb-6">{task.description}</p>
                </div>

                {/* Intern submission controls */}
                {!isPrivileged && (
                  <div className="border-t border-gray-100 pt-4 mt-auto flex justify-between items-center">
                    <div>
                      <span className="text-[10px] font-bold text-gray-400 uppercase block">My Submission</span>
                      {sub ? (
                        <div className="flex gap-2 items-center mt-1">
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            sub.status === 'Gradaded' ? 'bg-green-50 text-green-700 border border-green-200' : 'bg-blue-50 text-blue-700 border border-blue-200'
                          }`}>
                            {sub.status === 'Gradaded' ? `Graded: ${sub.grade || 'A'}` : 'Submitted'}
                          </span>
                        </div>
                      ) : (
                        <span className="text-xs font-medium text-amber-600 mt-1 block">Not Submitted</span>
                      )}
                    </div>

                    <div className="flex gap-2">
                      {sub?.submission_url && (
                        <a
                          href={sub.submission_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3 py-1.5 border border-gray-200 rounded-lg text-xs font-semibold text-gray-700 hover:bg-gray-50 transition-colors"
                        >
                          View Work
                        </a>
                      )}
                      {(!sub || sub.status !== 'Gradaded') && (
                        <button
                          onClick={() => {
                            setSubmitTask(task);
                            setSubUrl(sub?.submission_url || '');
                            setErrorMsg('');
                          }}
                          className="px-3 py-1.5 bg-[#0B5ED7] hover:bg-[#1E88E5] text-white rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                        >
                          {sub ? 'Resubmit' : 'Submit Project'}
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {/* Admin/Mentor stats view */}
                {isPrivileged && (
                  <div className="border-t border-gray-100 pt-4 mt-auto flex justify-between items-center text-xs text-gray-400">
                    <span>Task ID: {task.id.substring(0, 8)}...</span>
                    <span>Status: <strong className="text-green-600 uppercase font-semibold">{task.status}</strong></span>
                  </div>
                )}

              </div>
            );
          })}
        </div>
      )}

      {/* Mentor/Admin: Create Task Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-gray-500 bg-opacity-75 transition-opacity" onClick={() => setIsModalOpen(false)}></div>
          <div className="bg-white rounded-2xl border border-gray-200 shadow-xl overflow-hidden max-w-md w-full z-10">
            <form onSubmit={handleCreateTask}>
              <div className="p-6 border-b border-gray-100 flex justify-between items-center">
                <h3 className="text-lg font-bold text-gray-900">Assign New Task</h3>
                <button type="button" onClick={() => setIsModalOpen(false)} className="text-gray-400 hover:text-gray-600">
                  <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>

              <div className="p-6 space-y-4">
                {errorMsg && <div className="bg-red-50 text-red-600 p-3 rounded-lg text-xs font-semibold">{errorMsg}</div>}

                <div>
                  <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1">Target Program Track</label>
                  <select
                    value={taskForm.program_id}
                    onChange={(e) => setTaskForm({ ...taskForm, program_id: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                  >
                    <option value="">Select a Program...</option>
                    {programs.map((prog) => (
                      <option key={prog.id} value={prog.id}>{prog.title}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1">Task Title</label>
                  <input
                    type="text"
                    required
                    value={taskForm.title}
                    onChange={(e) => setTaskForm({ ...taskForm, title: e.target.value })}
                    placeholder="e.g. Build RESTful APIs"
                    className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1">Due Date</label>
                  <input
                    type="date"
                    required
                    value={taskForm.due_date}
                    onChange={(e) => setTaskForm({ ...taskForm, due_date: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1">Roadmap Requirements</label>
                  <textarea
                    required
                    rows={4}
                    value={taskForm.description}
                    onChange={(e) => setTaskForm({ ...taskForm, description: e.target.value })}
                    placeholder="Provide detailed roadmap tasks, outcome objectives, and capstone rules..."
                    className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none"
                  />
                </div>
              </div>

              <div className="p-6 border-t border-gray-100 flex gap-4 bg-gray-50">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="w-1/2 py-2 px-4 border border-gray-200 rounded-lg text-gray-700 text-sm font-semibold hover:bg-gray-100 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createTaskMutation.isPending}
                  className="w-1/2 py-2 px-4 bg-[#0B5ED7] hover:bg-[#1E88E5] text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
                >
                  {createTaskMutation.isPending ? 'Saving...' : 'Create'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Intern: Submit/Upload Project Modal */}
      {submitTask && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-gray-500 bg-opacity-75 transition-opacity" onClick={() => setSubmitTask(null)}></div>
          <div className="bg-white rounded-2xl border border-gray-200 shadow-xl overflow-hidden max-w-md w-full z-10">
            <form onSubmit={handleSubmitWork}>
              <div className="p-6 border-b border-gray-100 flex justify-between items-center">
                <h3 className="text-lg font-bold text-gray-900">Submit Project Work</h3>
                <button type="button" onClick={() => setSubmitTask(null)} className="text-gray-400 hover:text-gray-600">
                  <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>

              <div className="p-6 space-y-4">
                <p className="text-xs text-gray-500 leading-normal">
                  Submit your code sandbox repository, GitHub branch, or Google Drive folder details for <strong>{submitTask.title}</strong>.
                </p>

                {errorMsg && <div className="bg-red-50 text-red-600 p-3 rounded-lg text-xs font-semibold">{errorMsg}</div>}

                <div>
                  <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1.5">Deliverable URL</label>
                  <input
                    type="url"
                    required
                    value={subUrl}
                    onChange={(e) => setSubUrl(e.target.value)}
                    placeholder="https://github.com/username/project"
                    className="w-full px-3.5 py-2.5 border border-gray-200 rounded-lg text-sm focus:ring-1 focus:ring-blue-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="p-6 border-t border-gray-100 flex gap-4 bg-gray-50">
                <button
                  type="button"
                  onClick={() => setSubmitTask(null)}
                  className="w-1/2 py-2 px-4 border border-gray-200 rounded-lg text-gray-700 text-sm font-semibold hover:bg-gray-100 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitWorkMutation.isPending}
                  className="w-1/2 py-2 px-4 bg-green-600 hover:bg-green-700 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
                >
                  {submitWorkMutation.isPending ? 'Submitting...' : 'Upload Work'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
