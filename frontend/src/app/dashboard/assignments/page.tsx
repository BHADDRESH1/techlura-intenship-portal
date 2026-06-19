'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useQuery, useMutation, useQueryClient, useInfiniteQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';

// ─── Types ────────────────────────────────────────────────────────────

interface User {
  id: string;
  email: string;
  full_name?: string;
  role?: { name: string };
}

interface Activity {
  id: string;
  module_id: string;
  assignment_title: string;
  assignment_description?: string;
  assignment_type: string;
  instructions?: string;
  checklist?: string[];
  expected_output?: string;
  reference_files?: string[];
  maximum_marks: number;
  weightage: number;
  due_date?: string;
  submission_mode: string;
  allowed_file_types?: string;
  max_file_size_mb: number;
  max_submission_files: number;
  allow_resubmission: boolean;
  max_attempts: number;
  is_mandatory: boolean;
  display_order: number;
  my_submission_status?: string;
  my_attempt_number?: number;
}

interface Submission {
  id: string;
  assignment_id: string;
  intern_id: string;
  status: string;
  submission_url?: string;
  text_answer?: string;
  remarks?: string;
  marks?: number;
  feedback?: string;
  attempt_number: number;
  submitted_at?: string;
  reviewed_at?: string;
  intern?: { id: string; email: string; full_name?: string };
  reviewer?: { id: string; email: string; full_name?: string };
}

interface Comment {
  id: string;
  author_id: string;
  comment_text: string;
  created_at: string;
  parent_id?: string;
  author?: { id: string; email: string; full_name?: string };
  replies: Comment[];
}

interface Stats {
  total_activities: number;
  pending_reviews: number;
  approved: number;
  rejected: number;
  needs_revision: number;
  my_submitted?: number;
  my_approved?: number;
  my_pending?: number;
  overall_progress_pct?: number;
  ready_for_certificate?: boolean;
}

interface Module {
  id: string;
  module_title: string;
}

// ─── Helpers ─────────────────────────────────────────────────────────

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

function StatusBadge({ status }: { status: string }) {
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold ${STATUS_COLORS[status] || 'bg-gray-100 text-gray-700'}`}>
      {status}
    </span>
  );
}

function isOverdue(due_date?: string) {
  if (!due_date) return false;
  return new Date(due_date) < new Date();
}

function formatDate(d?: string) {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

// ─── Modal: Create/Edit Activity ─────────────────────────────────────

function ActivityModal({
  activity,
  modules,
  onClose,
  onSave,
}: {
  activity?: Activity | null;
  modules: Module[];
  onClose: () => void;
  onSave: (data: Partial<Activity>) => void;
}) {
  const [tab, setTab] = useState<'basic' | 'instructions' | 'files' | 'schedule'>('basic');
  const [form, setForm] = useState<Partial<Activity>>({
    assignment_title: activity?.assignment_title || '',
    assignment_description: activity?.assignment_description || '',
    assignment_type: activity?.assignment_type || 'Project',
    module_id: activity?.module_id || (modules[0]?.id ?? ''),
    is_mandatory: activity?.is_mandatory ?? true,
    maximum_marks: activity?.maximum_marks ?? 100,
    weightage: activity?.weightage ?? 0,
    submission_mode: activity?.submission_mode || 'Text Answer',
    instructions: activity?.instructions || '',
    expected_output: activity?.expected_output || '',
    checklist: activity?.checklist || [],
    reference_files: activity?.reference_files || [],
    allowed_file_types: activity?.allowed_file_types || '',
    max_file_size_mb: activity?.max_file_size_mb ?? 10,
    max_submission_files: activity?.max_submission_files ?? 1,
    allow_resubmission: activity?.allow_resubmission ?? true,
    max_attempts: activity?.max_attempts ?? 3,
    due_date: activity?.due_date ? activity.due_date.split('T')[0] : '',
    display_order: activity?.display_order ?? 0,
  });
  const [checklistInput, setChecklistInput] = useState('');

  const set = (k: string, v: unknown) => setForm(p => ({ ...p, [k]: v }));

  const addChecklistItem = () => {
    if (!checklistInput.trim()) return;
    set('checklist', [...(form.checklist || []), checklistInput.trim()]);
    setChecklistInput('');
  };

  const removeChecklistItem = (i: number) => {
    set('checklist', (form.checklist || []).filter((_, idx) => idx !== i));
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-hidden flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b">
          <h2 className="text-lg font-bold text-gray-900">{activity ? 'Edit' : 'Create'} Learning Activity</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-700 text-2xl leading-none">&times;</button>
        </div>

        {/* Tabs */}
        <div className="flex border-b px-6">
          {(['basic', 'instructions', 'files', 'schedule'] as const).map(t => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors capitalize ${
                tab === t ? 'border-blue-600 text-blue-700' : 'border-transparent text-gray-500 hover:text-gray-700'
              }`}
            >
              {t === 'instructions' ? 'Instructions & Checklist' : t === 'files' ? 'File Settings' : t}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {tab === 'basic' && (
            <>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Activity Title *</label>
                <input value={form.assignment_title || ''} onChange={e => set('assignment_title', e.target.value)}
                  className="w-full border rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 outline-none" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
                <textarea value={form.assignment_description || ''} onChange={e => set('assignment_description', e.target.value)}
                  rows={2} className="w-full border rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 outline-none resize-none" />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Activity Type *</label>
                  <select value={form.assignment_type} onChange={e => set('assignment_type', e.target.value)}
                    className="w-full border rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 outline-none">
                    {['Coding Assignment','Project','Documentation','GitHub Repository','Google Drive Submission','File Upload','External Link','Research Task','Mini Project'].map(t => (
                      <option key={t}>{t}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Module *</label>
                  <select value={form.module_id || ''} onChange={e => set('module_id', e.target.value)}
                    className="w-full border rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 outline-none">
                    {modules.map(m => <option key={m.id} value={m.id}>{m.module_title}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Maximum Marks</label>
                  <input type="number" value={form.maximum_marks} onChange={e => set('maximum_marks', parseInt(e.target.value))}
                    className="w-full border rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 outline-none" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Weightage (%)</label>
                  <input type="number" step="0.5" value={form.weightage} onChange={e => set('weightage', parseFloat(e.target.value))}
                    className="w-full border rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 outline-none" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Submission Mode</label>
                  <select value={form.submission_mode} onChange={e => set('submission_mode', e.target.value)}
                    className="w-full border rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 outline-none">
                    {['File Upload','GitHub URL','Google Drive URL','External URL','Text Answer'].map(t => (
                      <option key={t}>{t}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Display Order</label>
                  <input type="number" value={form.display_order} onChange={e => set('display_order', parseInt(e.target.value))}
                    className="w-full border rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 outline-none" />
                </div>
              </div>
              <div className="flex items-center gap-6">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={form.is_mandatory} onChange={e => set('is_mandatory', e.target.checked)} className="rounded" />
                  <span className="text-sm font-medium text-gray-700">Mandatory Activity</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={form.allow_resubmission} onChange={e => set('allow_resubmission', e.target.checked)} className="rounded" />
                  <span className="text-sm font-medium text-gray-700">Allow Resubmission</span>
                </label>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Max Attempts</label>
                <input type="number" min="1" value={form.max_attempts} onChange={e => set('max_attempts', parseInt(e.target.value))}
                  className="w-full border rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 outline-none" />
              </div>
            </>
          )}

          {tab === 'instructions' && (
            <>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Instructions (Markdown)</label>
                <textarea value={form.instructions || ''} onChange={e => set('instructions', e.target.value)}
                  rows={4} className="w-full border rounded-lg px-3 py-2 text-sm font-mono focus:ring-2 focus:ring-blue-500 outline-none resize-none" placeholder="Step-by-step instructions for the intern..." />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Expected Output</label>
                <textarea value={form.expected_output || ''} onChange={e => set('expected_output', e.target.value)}
                  rows={2} className="w-full border rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 outline-none resize-none" placeholder="Describe the expected deliverable..." />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Submission Checklist</label>
                <div className="flex gap-2 mb-2">
                  <input value={checklistInput} onChange={e => setChecklistInput(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && (e.preventDefault(), addChecklistItem())}
                    placeholder="Add checklist item (press Enter)..."
                    className="flex-1 border rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 outline-none" />
                  <button onClick={addChecklistItem} className="px-3 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700">Add</button>
                </div>
                <ul className="space-y-1">
                  {(form.checklist || []).map((item, i) => (
                    <li key={i} className="flex items-center gap-2 text-sm text-gray-700 bg-gray-50 px-3 py-1.5 rounded">
                      <span className="text-blue-500">☐</span>
                      <span className="flex-1">{item}</span>
                      <button onClick={() => removeChecklistItem(i)} className="text-red-400 hover:text-red-600">&times;</button>
                    </li>
                  ))}
                </ul>
              </div>
            </>
          )}

          {tab === 'files' && (
            <>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Allowed File Types</label>
                  <input value={form.allowed_file_types || ''} onChange={e => set('allowed_file_types', e.target.value)}
                    placeholder="e.g. pdf,zip,py" className="w-full border rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 outline-none" />
                  <p className="text-xs text-gray-400 mt-1">Comma-separated extensions</p>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Max File Size (MB)</label>
                  <input type="number" value={form.max_file_size_mb} onChange={e => set('max_file_size_mb', parseInt(e.target.value))}
                    className="w-full border rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 outline-none" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Max Submission Files</label>
                  <input type="number" value={form.max_submission_files} onChange={e => set('max_submission_files', parseInt(e.target.value))}
                    className="w-full border rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 outline-none" />
                </div>
              </div>
            </>
          )}

          {tab === 'schedule' && (
            <>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Due Date</label>
                <input type="date" value={form.due_date || ''} onChange={e => set('due_date', e.target.value)}
                  className="w-full border rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 outline-none" />
              </div>
            </>
          )}
        </div>

        <div className="flex justify-end gap-3 px-6 py-4 border-t bg-gray-50">
          <button onClick={onClose} className="px-4 py-2 text-sm text-gray-700 bg-white border rounded-lg hover:bg-gray-50">Cancel</button>
          <button onClick={() => onSave(form)} className="px-4 py-2 text-sm text-white bg-blue-600 rounded-lg hover:bg-blue-700 font-medium">
            {activity ? 'Save Changes' : 'Create Activity'}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Modal: Submit Activity ───────────────────────────────────────────

function SubmitModal({
  activity,
  onClose,
  onSubmit,
}: {
  activity: Activity;
  onClose: () => void;
  onSubmit: (data: { submission_url?: string; text_answer?: string; remarks?: string }) => void;
}) {
  const [url, setUrl] = useState('');
  const [text, setText] = useState('');
  const [remarks, setRemarks] = useState('');
  const [autoSaveStatus, setAutoSaveStatus] = useState<'idle' | 'saving' | 'saved'>('idle');
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const isText = activity.submission_mode === 'Text Answer';

  // Restore from localStorage on mount
  useEffect(() => {
    const draft = localStorage.getItem(`draft_${activity.id}`);
    if (draft) setText(draft);
  }, [activity.id]);

  // Auto-save to localStorage + backend
  const handleTextChange = (val: string) => {
    setText(val);
    localStorage.setItem(`draft_${activity.id}`, val);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    setAutoSaveStatus('saving');
    debounceRef.current = setTimeout(async () => {
      try {
        await api.put(`/assignments/${activity.id}/submissions/draft`, { text_answer: val });
        setAutoSaveStatus('saved');
        setTimeout(() => setAutoSaveStatus('idle'), 2000);
      } catch {
        setAutoSaveStatus('idle');
      }
    }, 3000);
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[90vh] overflow-hidden flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b">
          <div>
            <h2 className="text-base font-bold text-gray-900">{activity.assignment_title}</h2>
            <p className="text-xs text-gray-500 mt-0.5">{activity.assignment_type} · Mode: {activity.submission_mode}</p>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-700 text-2xl leading-none">&times;</button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {/* Checklist */}
          {activity.checklist && activity.checklist.length > 0 && (
            <div className="bg-blue-50 rounded-xl p-4">
              <p className="text-sm font-semibold text-blue-800 mb-2">Before you submit, confirm:</p>
              <ul className="space-y-1">
                {activity.checklist.map((item, i) => (
                  <li key={i} className="flex items-center gap-2 text-sm text-blue-700">
                    <span>☐</span><span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Expected Output */}
          {activity.expected_output && (
            <div className="bg-yellow-50 rounded-xl p-3">
              <p className="text-xs font-semibold text-yellow-800 uppercase tracking-wide mb-1">Expected Output</p>
              <p className="text-sm text-yellow-900">{activity.expected_output}</p>
            </div>
          )}

          {/* Submission Input */}
          {isText ? (
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-sm font-medium text-gray-700">Your Answer</label>
                {autoSaveStatus === 'saving' && <span className="text-xs text-gray-400">Saving draft...</span>}
                {autoSaveStatus === 'saved' && <span className="text-xs text-green-600">Draft saved ✓</span>}
              </div>
              <textarea
                value={text}
                onChange={e => handleTextChange(e.target.value)}
                rows={6}
                placeholder="Write your answer here. It auto-saves every 3 seconds."
                className="w-full border rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 outline-none resize-none"
              />
            </div>
          ) : (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Submission URL *</label>
              <input
                value={url}
                onChange={e => setUrl(e.target.value)}
                placeholder={
                  activity.submission_mode === 'GitHub URL' ? 'https://github.com/...' :
                  activity.submission_mode === 'Google Drive URL' ? 'https://drive.google.com/...' :
                  'https://'
                }
                className="w-full border rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
              />
              {activity.allowed_file_types && (
                <p className="text-xs text-gray-400 mt-1">Allowed: {activity.allowed_file_types} · Max {activity.max_file_size_mb}MB</p>
              )}
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Additional Remarks (optional)</label>
            <textarea value={remarks} onChange={e => setRemarks(e.target.value)}
              rows={2} placeholder="Any notes for the reviewer..."
              className="w-full border rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 outline-none resize-none" />
          </div>

          <div className="text-xs text-gray-500 bg-gray-50 rounded-lg px-3 py-2">
            Attempt {(activity.my_attempt_number || 0) + 1} of {activity.max_attempts} · Max marks: {activity.maximum_marks}
            {activity.due_date && <> · Due: {formatDate(activity.due_date)}</>}
          </div>
        </div>

        <div className="flex justify-end gap-3 px-6 py-4 border-t bg-gray-50">
          <button onClick={onClose} className="px-4 py-2 text-sm text-gray-700 bg-white border rounded-lg hover:bg-gray-50">Cancel</button>
          <button
            onClick={() => {
              localStorage.removeItem(`draft_${activity.id}`);
              onSubmit({
                submission_url: isText ? undefined : url,
                text_answer: isText ? text : undefined,
                remarks: remarks || undefined,
              });
            }}
            className="px-4 py-2 text-sm text-white bg-blue-600 rounded-lg hover:bg-blue-700 font-medium"
          >
            Submit Activity
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Modal: Review Submission ─────────────────────────────────────────

function ReviewModal({
  submission,
  activity,
  onClose,
  onReview,
}: {
  submission: Submission;
  activity?: Activity;
  onClose: () => void;
  onReview: (data: { status: string; marks?: number; feedback?: string }) => void;
}) {
  const [status, setStatus] = useState<string>('Approved');
  const [marks, setMarks] = useState<number | undefined>(submission.marks ?? undefined);
  const [feedback, setFeedback] = useState(submission.feedback || '');
  const [comments, setComments] = useState<Comment[]>([]);
  const [newComment, setNewComment] = useState('');
  const [loadingComments, setLoadingComments] = useState(false);
  const [replyTo, setReplyTo] = useState<string | null>(null);

  useEffect(() => {
    setLoadingComments(true);
    api.get(`/assignments/submissions/${submission.id}/comments`).then(r => {
      setComments(r.data?.data || []);
    }).finally(() => setLoadingComments(false));
  }, [submission.id]);

  const addComment = async () => {
    if (!newComment.trim()) return;
    await api.post(`/assignments/submissions/${submission.id}/comments`, {
      comment_text: newComment,
      parent_id: replyTo,
    });
    setNewComment('');
    setReplyTo(null);
    const r = await api.get(`/assignments/submissions/${submission.id}/comments`);
    setComments(r.data?.data || []);
  };

  const renderComment = (c: Comment, depth = 0) => (
    <div key={c.id} className={`${depth > 0 ? 'ml-6 border-l-2 border-gray-100 pl-4' : ''}`}>
      <div className="flex items-start gap-2 py-2">
        <div className="h-7 w-7 rounded-full bg-blue-100 flex items-center justify-center text-xs font-bold text-blue-700 flex-shrink-0">
          {(c.author?.full_name || c.author?.email || '?').substring(0, 2).toUpperCase()}
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-xs font-medium text-gray-700">{c.author?.full_name || c.author?.email}</p>
          <p className="text-sm text-gray-800 mt-0.5">{c.comment_text}</p>
          <button onClick={() => setReplyTo(c.id)} className="text-xs text-blue-600 hover:underline mt-1">Reply</button>
        </div>
      </div>
      {c.replies?.map(r => renderComment(r, depth + 1))}
    </div>
  );

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-hidden flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b">
          <div>
            <h2 className="text-base font-bold text-gray-900">Review Submission</h2>
            <p className="text-xs text-gray-500 mt-0.5">
              {submission.intern?.full_name || submission.intern?.email} · Attempt {submission.attempt_number}
            </p>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-700 text-2xl leading-none">&times;</button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {/* Submission content */}
          {submission.submission_url && (
            <div className="bg-gray-50 rounded-xl p-3">
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">Submitted URL</p>
              <a href={submission.submission_url} target="_blank" rel="noreferrer"
                className="text-blue-600 hover:underline text-sm break-all">{submission.submission_url}</a>
            </div>
          )}
          {submission.text_answer && (
            <div className="bg-gray-50 rounded-xl p-3">
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">Text Answer</p>
              <p className="text-sm text-gray-800 whitespace-pre-wrap">{submission.text_answer}</p>
            </div>
          )}
          {submission.remarks && (
            <div className="bg-yellow-50 rounded-xl p-3">
              <p className="text-xs font-semibold text-yellow-700 uppercase tracking-wide mb-1">Intern Remarks</p>
              <p className="text-sm text-gray-700">{submission.remarks}</p>
            </div>
          )}

          {/* Review form */}
          <div className="border-t pt-4">
            <p className="text-sm font-semibold text-gray-700 mb-3">Your Review</p>
            <div className="grid grid-cols-3 gap-2 mb-4">
              {(['Approved', 'Needs Revision', 'Rejected'] as const).map(s => (
                <button key={s} onClick={() => setStatus(s)}
                  className={`py-2 rounded-lg text-sm font-medium border transition-colors ${
                    status === s
                      ? s === 'Approved' ? 'bg-green-600 text-white border-green-600'
                        : s === 'Rejected' ? 'bg-red-600 text-white border-red-600'
                        : 'bg-orange-500 text-white border-orange-500'
                      : 'border-gray-200 text-gray-700 hover:bg-gray-50'
                  }`}>{s}</button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-4 mb-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Marks {activity ? `(out of ${activity.maximum_marks})` : ''}
                </label>
                <input type="number" min={0} max={activity?.maximum_marks ?? 100} value={marks ?? ''}
                  onChange={e => setMarks(e.target.value ? parseInt(e.target.value) : undefined)}
                  className="w-full border rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 outline-none" />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Feedback</label>
              <textarea value={feedback} onChange={e => setFeedback(e.target.value)} rows={3}
                placeholder="Detailed feedback for the intern..."
                className="w-full border rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 outline-none resize-none" />
            </div>
          </div>

          {/* Comment thread */}
          <div className="border-t pt-4">
            <p className="text-sm font-semibold text-gray-700 mb-3">Comments</p>
            {loadingComments ? (
              <p className="text-sm text-gray-400">Loading comments...</p>
            ) : comments.length > 0 ? (
              <div className="space-y-1">{comments.map(c => renderComment(c))}</div>
            ) : (
              <p className="text-sm text-gray-400">No comments yet.</p>
            )}
            {replyTo && (
              <div className="text-xs text-blue-600 mb-1">
                Replying to a comment · <button onClick={() => setReplyTo(null)} className="hover:underline">Cancel</button>
              </div>
            )}
            <div className="flex gap-2 mt-3">
              <input value={newComment} onChange={e => setNewComment(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && addComment()}
                placeholder="Add a comment..." className="flex-1 border rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 outline-none" />
              <button onClick={addComment} className="px-3 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700">Post</button>
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-3 px-6 py-4 border-t bg-gray-50">
          <button onClick={onClose} className="px-4 py-2 text-sm text-gray-700 bg-white border rounded-lg hover:bg-gray-50">Cancel</button>
          <button onClick={() => onReview({ status, marks, feedback: feedback || undefined })}
            className="px-4 py-2 text-sm text-white bg-blue-600 rounded-lg hover:bg-blue-700 font-medium">
            Submit Review
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Main Dashboard ───────────────────────────────────────────────────

export default function AssignmentsPage() {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<'activities' | 'submissions'>('activities');
  const [activityModal, setActivityModal] = useState<Activity | null | false>(false);
  const [submitModal, setSubmitModal] = useState<Activity | null>(null);
  const [reviewModal, setReviewModal] = useState<{ submission: Submission; activity?: Activity } | null>(null);
  const [page, setPage] = useState(1);

  // Current user
  const { data: user } = useQuery<User>({
    queryKey: ['me'],
    queryFn: async () => (await api.get('/users/me')).data?.data,
    staleTime: 5 * 60 * 1000,
  });

  const roleName = user?.role?.name || 'intern';
  const isAdmin = ['admin', 'super_admin', 'hr'].includes(roleName);
  const isMentor = roleName === 'mentor';
  const isIntern = roleName === 'intern';

  // Stats
  const { data: stats } = useQuery<Stats>({
    queryKey: ['activity-stats'],
    queryFn: async () => (await api.get('/assignments/stats')).data?.data,
    enabled: !!user,
  });

  // Activities list
  const { data: activitiesData, isLoading: loadingActivities } = useQuery({
    queryKey: ['activities', page],
    queryFn: async () => (await api.get('/assignments/', { params: { page, limit: 20 } })).data?.data,
    enabled: !!user,
  });

  // Modules list (for create modal dropdown)
  const { data: modulesData } = useQuery({
    queryKey: ['modules-select'],
    queryFn: async () => (await api.get('/modules/', { params: { limit: 100 } })).data?.data?.items || [],
    enabled: isAdmin || isMentor,
  });

  // Submissions list (infinite scroll)
  const {
    data: submissionsData,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isLoading: loadingSubmissions,
  } = useInfiniteQuery({
    queryKey: ['submissions-all'],
    queryFn: async ({ pageParam = 1 }) =>
      (await api.get('/assignments/', { params: { page: pageParam, limit: 20 } })).data?.data,
    initialPageParam: 1,
    getNextPageParam: (lastPage: { page: number; pages: number }) =>
      lastPage.page < lastPage.pages ? lastPage.page + 1 : undefined,
    enabled: (isAdmin || isMentor) && activeTab === 'submissions',
  });

  const allSubmissions: Submission[] = [];

  // Mutations
  const createActivityMut = useMutation({
    mutationFn: (data: Partial<Activity>) => api.post('/assignments/', data),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['activities'] }); queryClient.invalidateQueries({ queryKey: ['activity-stats'] }); setActivityModal(false); },
  });

  const updateActivityMut = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<Activity> }) => api.put(`/assignments/${id}`, data),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['activities'] }); setActivityModal(false); },
  });

  const deleteActivityMut = useMutation({
    mutationFn: (id: string) => api.delete(`/assignments/${id}`),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['activities'] }); queryClient.invalidateQueries({ queryKey: ['activity-stats'] }); },
  });

  const submitMut = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Record<string, string | undefined> }) =>
      api.post(`/assignments/${id}/submissions`, data),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['activities'] }); queryClient.invalidateQueries({ queryKey: ['activity-stats'] }); setSubmitModal(null); },
  });

  const reviewMut = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Record<string, unknown> }) =>
      api.put(`/assignments/submissions/${id}/review`, data),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['submissions-all'] }); queryClient.invalidateQueries({ queryKey: ['activity-stats'] }); setReviewModal(null); },
  });

  const activities: Activity[] = activitiesData?.items || [];
  const totalPages = activitiesData?.pages || 1;

  const handleSaveActivity = (data: Partial<Activity>) => {
    if (activityModal && 'id' in activityModal) {
      updateActivityMut.mutate({ id: activityModal.id, data });
    } else {
      createActivityMut.mutate(data);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">

        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-2xl font-extrabold text-gray-900">
              {isIntern ? 'My Activities' : 'Learning Activities'}
            </h1>
            <p className="text-sm text-gray-500 mt-1">
              {isIntern ? 'Track and submit your learning activities' : 'Manage and review learning activities'}
            </p>
          </div>
          {isAdmin && (
            <button
              onClick={() => setActivityModal(null)}
              className="inline-flex items-center px-4 py-2 bg-blue-600 text-white text-sm font-semibold rounded-xl hover:bg-blue-700 transition-colors shadow"
            >
              <span className="mr-2 text-lg leading-none">+</span> New Activity
            </button>
          )}
        </div>

        {/* Stats Cards */}
        {stats && (
          <div className={`grid gap-4 mb-6 ${isIntern ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-2 sm:grid-cols-5'}`}>
            {isIntern ? (
              <>
                <div className="bg-white rounded-xl p-4 border shadow-sm">
                  <p className="text-xs text-gray-500 font-medium uppercase tracking-wide">Total Activities</p>
                  <p className="text-3xl font-extrabold text-gray-900 mt-1">{stats.total_activities}</p>
                </div>
                <div className="bg-white rounded-xl p-4 border shadow-sm">
                  <p className="text-xs text-gray-500 font-medium uppercase tracking-wide">Approved</p>
                  <p className="text-3xl font-extrabold text-green-600 mt-1">{stats.my_approved ?? 0}</p>
                </div>
                <div className="bg-white rounded-xl p-4 border shadow-sm">
                  <p className="text-xs text-gray-500 font-medium uppercase tracking-wide">Pending</p>
                  <p className="text-3xl font-extrabold text-orange-500 mt-1">{stats.my_pending ?? 0}</p>
                </div>
                <div className="bg-white rounded-xl p-4 border shadow-sm">
                  <p className="text-xs text-gray-500 font-medium uppercase tracking-wide">Progress</p>
                  <p className="text-3xl font-extrabold text-blue-600 mt-1">{stats.overall_progress_pct ?? 0}%</p>
                  {stats.ready_for_certificate && (
                    <p className="text-xs text-green-600 font-semibold mt-1">🎓 Certificate Ready!</p>
                  )}
                </div>
              </>
            ) : (
              <>
                <div className="bg-white rounded-xl p-4 border shadow-sm">
                  <p className="text-xs text-gray-500 font-medium uppercase tracking-wide">Total Activities</p>
                  <p className="text-3xl font-extrabold text-gray-900 mt-1">{stats.total_activities}</p>
                </div>
                <div className="bg-white rounded-xl p-4 border shadow-sm">
                  <p className="text-xs text-gray-500 font-medium uppercase tracking-wide">Pending Review</p>
                  <p className="text-3xl font-extrabold text-blue-600 mt-1">{stats.pending_reviews}</p>
                </div>
                <div className="bg-white rounded-xl p-4 border shadow-sm">
                  <p className="text-xs text-gray-500 font-medium uppercase tracking-wide">Approved</p>
                  <p className="text-3xl font-extrabold text-green-600 mt-1">{stats.approved}</p>
                </div>
                <div className="bg-white rounded-xl p-4 border shadow-sm">
                  <p className="text-xs text-gray-500 font-medium uppercase tracking-wide">Needs Revision</p>
                  <p className="text-3xl font-extrabold text-orange-500 mt-1">{stats.needs_revision}</p>
                </div>
                <div className="bg-white rounded-xl p-4 border shadow-sm">
                  <p className="text-xs text-gray-500 font-medium uppercase tracking-wide">Rejected</p>
                  <p className="text-3xl font-extrabold text-red-500 mt-1">{stats.rejected}</p>
                </div>
              </>
            )}
          </div>
        )}

        {/* Tabs (Admin/Mentor) */}
        {!isIntern && (
          <div className="flex gap-1 mb-4 bg-gray-100 rounded-xl p-1 w-fit">
            {(['activities', 'submissions'] as const).map(t => (
              <button key={t} onClick={() => setActiveTab(t)}
                className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors capitalize ${
                  activeTab === t ? 'bg-white shadow text-gray-900' : 'text-gray-500 hover:text-gray-700'
                }`}>
                {t === 'activities' ? 'Activities' : 'Submissions'}
              </button>
            ))}
          </div>
        )}

        {/* Activities Table / Cards */}
        {(isIntern || activeTab === 'activities') && (
          <div className="bg-white rounded-2xl border shadow-sm overflow-hidden">
            {loadingActivities ? (
              <div className="p-8 text-center text-gray-400">Loading activities...</div>
            ) : activities.length === 0 ? (
              <div className="p-12 text-center">
                <div className="text-4xl mb-3">📋</div>
                <p className="text-gray-500 font-medium">No learning activities yet.</p>
                {isAdmin && <p className="text-gray-400 text-sm mt-1">Click "New Activity" to create the first one.</p>}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 border-b">
                    <tr>
                      <th className="text-left px-5 py-3 font-semibold text-gray-600 text-xs uppercase tracking-wide">Activity</th>
                      <th className="text-left px-4 py-3 font-semibold text-gray-600 text-xs uppercase tracking-wide">Type</th>
                      {!isIntern && <th className="text-left px-4 py-3 font-semibold text-gray-600 text-xs uppercase tracking-wide">Mandatory</th>}
                      <th className="text-left px-4 py-3 font-semibold text-gray-600 text-xs uppercase tracking-wide">Weightage</th>
                      <th className="text-left px-4 py-3 font-semibold text-gray-600 text-xs uppercase tracking-wide">Due Date</th>
                      {isIntern && <th className="text-left px-4 py-3 font-semibold text-gray-600 text-xs uppercase tracking-wide">Status</th>}
                      <th className="text-right px-5 py-3 font-semibold text-gray-600 text-xs uppercase tracking-wide">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {activities.map((activity) => (
                      <tr key={activity.id} className="hover:bg-gray-50 transition-colors">
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-2">
                            <span className="text-lg">{ACTIVITY_TYPE_ICONS[activity.assignment_type] || '📋'}</span>
                            <div>
                              <p className="font-semibold text-gray-900">{activity.assignment_title}</p>
                              {activity.assignment_description && (
                                <p className="text-xs text-gray-500 truncate max-w-xs">{activity.assignment_description}</p>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          <span className="text-xs bg-blue-50 text-blue-700 px-2 py-0.5 rounded font-medium">
                            {activity.assignment_type}
                          </span>
                        </td>
                        {!isIntern && (
                          <td className="px-4 py-3.5">
                            {activity.is_mandatory ? (
                              <span className="text-xs bg-red-50 text-red-700 px-2 py-0.5 rounded font-medium">Mandatory</span>
                            ) : (
                              <span className="text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded">Optional</span>
                            )}
                          </td>
                        )}
                        <td className="px-4 py-3.5 text-gray-600 text-sm">{activity.weightage}%</td>
                        <td className="px-4 py-3.5">
                          <span className={`text-sm ${isOverdue(activity.due_date) ? 'text-red-600 font-medium' : 'text-gray-600'}`}>
                            {formatDate(activity.due_date)}
                          </span>
                        </td>
                        {isIntern && (
                          <td className="px-4 py-3.5">
                            <StatusBadge status={activity.my_submission_status || 'Pending'} />
                          </td>
                        )}
                        <td className="px-5 py-3.5 text-right">
                          <div className="flex items-center justify-end gap-2">
                            {isIntern && (
                              <button
                                onClick={() => setSubmitModal(activity)}
                                className="px-3 py-1.5 bg-blue-600 text-white text-xs font-medium rounded-lg hover:bg-blue-700 transition-colors"
                              >
                                {activity.my_submission_status && activity.my_submission_status !== 'Pending' ? 'Resubmit' : 'Submit'}
                              </button>
                            )}
                            {isAdmin && (
                              <>
                                <button onClick={() => setActivityModal(activity)}
                                  className="px-3 py-1.5 text-xs font-medium text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors">
                                  Edit
                                </button>
                                <button
                                  onClick={() => { if (confirm('Duplicate this activity?')) createActivityMut.mutate({ ...activity, assignment_title: `${activity.assignment_title} (Copy)` }); }}
                                  className="px-3 py-1.5 text-xs font-medium text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors">
                                  Dupe
                                </button>
                                <button
                                  onClick={() => { if (confirm('Delete this activity?')) deleteActivityMut.mutate(activity.id); }}
                                  className="px-3 py-1.5 text-xs font-medium text-red-600 bg-red-50 rounded-lg hover:bg-red-100 transition-colors">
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
              </div>
            )}

            {/* Pagination */}
            {totalPages > 1 && (
              <div className="px-5 py-3 border-t bg-gray-50 flex items-center justify-between">
                <p className="text-xs text-gray-500">Page {page} of {totalPages}</p>
                <div className="flex gap-2">
                  <button disabled={page === 1} onClick={() => setPage(p => p - 1)}
                    className="px-3 py-1.5 text-xs border rounded-lg disabled:opacity-40 hover:bg-gray-100">← Prev</button>
                  <button disabled={page === totalPages} onClick={() => setPage(p => p + 1)}
                    className="px-3 py-1.5 text-xs border rounded-lg disabled:opacity-40 hover:bg-gray-100">Next →</button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Submissions Tab (Admin/Mentor) */}
        {!isIntern && activeTab === 'submissions' && (
          <div className="bg-white rounded-2xl border shadow-sm overflow-hidden">
            {loadingSubmissions ? (
              <div className="p-8 text-center text-gray-400">Loading submissions...</div>
            ) : allSubmissions.length === 0 ? (
              <div className="p-12 text-center">
                <div className="text-4xl mb-3">📬</div>
                <p className="text-gray-500 font-medium">No submissions yet.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 border-b">
                    <tr>
                      <th className="text-left px-5 py-3 font-semibold text-gray-600 text-xs uppercase tracking-wide">Intern</th>
                      <th className="text-left px-4 py-3 font-semibold text-gray-600 text-xs uppercase tracking-wide">Status</th>
                      <th className="text-left px-4 py-3 font-semibold text-gray-600 text-xs uppercase tracking-wide">Attempt</th>
                      <th className="text-left px-4 py-3 font-semibold text-gray-600 text-xs uppercase tracking-wide">Submitted</th>
                      <th className="text-left px-4 py-3 font-semibold text-gray-600 text-xs uppercase tracking-wide">Marks</th>
                      <th className="text-right px-5 py-3 font-semibold text-gray-600 text-xs uppercase tracking-wide">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {allSubmissions.map((sub) => (
                      <tr key={sub.id} className="hover:bg-gray-50">
                        <td className="px-5 py-3.5">
                          <p className="font-medium text-gray-900">{sub.intern?.full_name || sub.intern?.email}</p>
                        </td>
                        <td className="px-4 py-3.5"><StatusBadge status={sub.status} /></td>
                        <td className="px-4 py-3.5 text-gray-600">#{sub.attempt_number}</td>
                        <td className="px-4 py-3.5 text-gray-500 text-xs">{formatDate(sub.submitted_at)}</td>
                        <td className="px-4 py-3.5 text-gray-700">{sub.marks ?? '—'}</td>
                        <td className="px-5 py-3.5 text-right">
                          <button
                            onClick={() => setReviewModal({ submission: sub })}
                            className="px-3 py-1.5 bg-blue-600 text-white text-xs font-medium rounded-lg hover:bg-blue-700 transition-colors"
                          >Review</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* Infinite scroll trigger */}
            {hasNextPage && (
              <div className="p-4 border-t text-center">
                <button onClick={() => fetchNextPage()} disabled={isFetchingNextPage}
                  className="px-4 py-2 text-sm text-blue-600 border border-blue-200 rounded-xl hover:bg-blue-50 disabled:opacity-50">
                  {isFetchingNextPage ? 'Loading...' : 'Load More'}
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Modals */}
      {activityModal !== false && (
        <ActivityModal
          activity={activityModal}
          modules={modulesData || []}
          onClose={() => setActivityModal(false)}
          onSave={handleSaveActivity}
        />
      )}
      {submitModal && (
        <SubmitModal
          activity={submitModal}
          onClose={() => setSubmitModal(null)}
          onSubmit={(data) => submitMut.mutate({ id: submitModal.id, data })}
        />
      )}
      {reviewModal && (
        <ReviewModal
          submission={reviewModal.submission}
          activity={reviewModal.activity}
          onClose={() => setReviewModal(null)}
          onReview={(data) => reviewMut.mutate({ id: reviewModal.submission.id, data })}
        />
      )}
    </div>
  );
}
