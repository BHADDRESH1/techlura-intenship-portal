'use client';

import { useState, useRef, DragEvent, ChangeEvent } from 'react';
import { api } from '@/lib/api';

interface CSVImporterProps {
  batchId: string;
  onSuccess: (data: { total_imported: number; enrolled_count: number; failed_records: any[] }) => void;
  onClose: () => void;
}

export default function CSVImporter({ batchId, onSuccess, onClose }: CSVImporterProps) {
  const [file, setFile] = useState<File | null>(null);
  const [mode, setMode] = useState<'create_new' | 'import_existing'>('create_new');
  const [dragActive, setDragActive] = useState(false);
  const [previewData, setPreviewData] = useState<any[]>([]);
  const [previewHeaders, setPreviewHeaders] = useState<string[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Parse CSV helper for preview
  const parseCSVPreview = (file: File) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const text = e.target?.result as string;
      if (!text) return;

      const lines = text.split(/\r?\n/).filter(line => line.trim());
      if (lines.length === 0) return;

      const headers = lines[0].split(',').map(h => h.trim().toLowerCase());
      const dataRows = lines.slice(1, 6).map(row => {
        const values = row.split(',').map(v => v.trim());
        const rowObj: Record<string, string> = {};
        headers.forEach((h, i) => {
          rowObj[h] = values[i] || '';
        });
        return rowObj;
      });

      setPreviewHeaders(headers);
      setPreviewData(dataRows);
    };
    reader.readAsText(file);
  };

  const handleDrag = (e: DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  };

  const handleDrop = (e: DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    setError(null);

    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const droppedFile = e.dataTransfer.files[0];
      if (droppedFile.name.endsWith('.csv') || droppedFile.type === 'text/csv') {
        setFile(droppedFile);
        parseCSVPreview(droppedFile);
      } else {
        setError('Only CSV files are supported.');
      }
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    setError(null);
    if (e.target.files && e.target.files[0]) {
      const selectedFile = e.target.files[0];
      setFile(selectedFile);
      parseCSVPreview(selectedFile);
    }
  };

  const onButtonClick = () => {
    fileInputRef.current?.click();
  };

  const handleUpload = async () => {
    if (!file) return;
    setIsUploading(true);
    setError(null);

    const formData = new FormData();
    formData.append('file', file);
    formData.append('batch_id', batchId);
    formData.append('mode', mode);

    try {
      const response = await api.post('/enrollments/csv', formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });
      if (response.data?.success) {
        onSuccess(response.data.data);
      } else {
        setError(response.data?.message || 'Failed to import CSV.');
      }
    } catch (err: any) {
      setError(err.response?.data?.message || 'Error occurred during import.');
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-fade-in">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-hidden flex flex-col transform transition-all scale-100">
        
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b">
          <div>
            <h2 className="text-lg font-bold text-gray-900">CSV Bulk Import Interns</h2>
            <p className="text-xs text-gray-500 mt-0.5">Upload a CSV list of candidates to enroll them in this batch.</p>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-700 text-2xl leading-none">&times;</button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {error && (
            <div className="bg-red-50 text-red-800 text-sm font-semibold p-3.5 rounded-xl border border-red-100 flex items-center gap-2">
              <span>⚠️</span>
              <span>{error}</span>
            </div>
          )}

          {/* Import Mode Selection */}
          <div className="bg-gray-50 p-4 rounded-xl border space-y-3">
            <label className="block text-sm font-bold text-gray-800">Select Import Mode</label>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setMode('create_new')}
                className={`p-3 border rounded-xl text-left transition-all ${
                  mode === 'create_new'
                    ? 'border-blue-600 bg-blue-50 text-blue-900 shadow-sm'
                    : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50'
                }`}
              >
                <div className="text-xs font-bold">Mode 2: Create New Users</div>
                <div className="text-[10px] text-gray-500 mt-1">
                  Create new intern accounts (default passwords) and enroll them automatically.
                </div>
              </button>

              <button
                type="button"
                onClick={() => setMode('import_existing')}
                className={`p-3 border rounded-xl text-left transition-all ${
                  mode === 'import_existing'
                    ? 'border-blue-600 bg-blue-50 text-blue-900 shadow-sm'
                    : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50'
                }`}
              >
                <div className="text-xs font-bold">Mode 1: Enroll Existing Users</div>
                <div className="text-[10px] text-gray-500 mt-1">
                  Enroll existing candidates that already have accounts in the portal database.
                </div>
              </button>
            </div>
          </div>

          {/* File Drag and Drop Box */}
          <div
            onDragEnter={handleDrag}
            onDragOver={handleDrag}
            onDragLeave={handleDrag}
            onDrop={handleDrop}
            className={`border-2 border-dashed rounded-2xl p-8 flex flex-col items-center justify-center transition-all cursor-pointer ${
              dragActive ? 'border-blue-500 bg-blue-50/50' : 'border-gray-300 hover:border-blue-400 bg-zinc-50/50'
            }`}
            onClick={onButtonClick}
          >
            <input
              ref={fileInputRef}
              type="file"
              className="hidden"
              accept=".csv"
              onChange={handleFileChange}
            />
            <span className="text-4xl mb-3">📁</span>
            {file ? (
              <div className="text-center">
                <span className="text-sm font-bold text-gray-900 break-all">{file.name}</span>
                <span className="text-xs text-gray-500 block mt-1">{(file.size / 1024).toFixed(1)} KB</span>
              </div>
            ) : (
              <div className="text-center space-y-1">
                <p className="text-sm font-semibold text-gray-800">Drag and drop your CSV file here</p>
                <p className="text-xs text-gray-500">or click to browse from files</p>
              </div>
            )}
          </div>

          {/* CSV File Requirements Note */}
          {!file && (
            <div className="bg-blue-50 border border-blue-100 rounded-xl p-4 text-xs text-blue-900 leading-relaxed">
              <span className="font-bold">CSV Headers Requirement:</span>
              <ul className="list-disc list-inside mt-1 space-y-1 font-medium text-blue-700">
                <li><code className="bg-white px-1 py-0.5 rounded font-mono">email</code> (Required)</li>
                <li><code className="bg-white px-1 py-0.5 rounded font-mono">full_name</code> (Optional, defaults to email username)</li>
                <li><code className="bg-white px-1 py-0.5 rounded font-mono">phone</code> (Optional)</li>
              </ul>
            </div>
          )}

          {/* Table Preview */}
          {file && previewData.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex justify-between items-center">
                <label className="text-sm font-bold text-gray-800">Preview Data (First 5 Rows)</label>
                <button
                  type="button"
                  onClick={() => {
                    setFile(null);
                    setPreviewData([]);
                    setPreviewHeaders([]);
                  }}
                  className="text-xs text-red-600 font-semibold hover:underline"
                >
                  Clear Selection
                </button>
              </div>
              <div className="border border-gray-200 rounded-xl overflow-hidden max-h-48 overflow-y-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-gray-100 text-gray-700 border-b">
                      {previewHeaders.map((header) => (
                        <th key={header} className="p-2.5 font-bold uppercase tracking-wider">
                          {header}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {previewData.map((row, index) => (
                      <tr key={index} className="border-b hover:bg-zinc-50">
                        {previewHeaders.map((header) => (
                          <td key={header} className="p-2.5 text-gray-700 truncate max-w-[200px]">
                            {row[header] || '—'}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Footer actions */}
        <div className="flex justify-end gap-3 px-6 py-4 border-t bg-gray-50">
          <button
            onClick={onClose}
            className="px-4 py-2 text-sm text-gray-700 bg-white border rounded-lg hover:bg-gray-50"
            disabled={isUploading}
          >
            Cancel
          </button>
          <button
            onClick={handleUpload}
            disabled={!file || isUploading}
            className="px-5 py-2 text-sm text-white bg-blue-600 rounded-lg hover:bg-blue-700 font-semibold disabled:bg-gray-300 disabled:cursor-not-allowed shadow transition-colors flex items-center gap-2"
          >
            {isUploading ? (
              <>
                <svg className="animate-spin h-4 w-4 text-white" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
                Processing...
              </>
            ) : (
              'Import Interns'
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
