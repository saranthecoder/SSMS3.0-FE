import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import axios from 'axios';
import Swal from 'sweetalert2';
import {
  ShieldAlert,
  Lock,
  Upload,
  FileText,
  Send,
  AlertTriangle,
  CalendarX,
  Ban,
  Clock,
  CheckCircle2,
  RefreshCw,
  LogOut,
  Scale,
  Coins,
  Eye,
  XCircle
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import LeaveLetterModal from './LeaveLetterModal';
import Loader from './Loader';

const DisciplinaryBlockOverlay = () => {
  const { user, logout, refreshUser, socket } = useAuth();
  const [statusData, setStatusData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Letter submission state
  const [letterUrl, setLetterUrl] = useState('');
  const [selectedFileName, setSelectedFileName] = useState('');
  const [explanation, setExplanation] = useState('');
  const [uploadingPdf, setUploadingPdf] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [previewUrl, setPreviewUrl] = useState(null);

  const fetchDisciplinaryStatus = useCallback(async (isManual = false) => {
    if (isManual) setRefreshing(true);
    try {
      const { data } = await axios.get('/disciplinary/my-status');
      setStatusData(data);
      if (data?.student && !data.student.isBlocked) {
        await refreshUser?.();
      }
    } catch (err) {
      console.error('Failed to fetch disciplinary status:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [refreshUser]);

  useEffect(() => {
    fetchDisciplinaryStatus();
  }, [fetchDisciplinaryStatus]);

  useEffect(() => {
    if (!socket) return;
    const handleRestored = async () => {
      await refreshUser?.();
    };
    const handleReviewed = () => {
      fetchDisciplinaryStatus(true);
    };
    const handleTempAccessUpdated = async (payload) => {
      if (payload?.active) {
        await refreshUser?.();
      } else {
        fetchDisciplinaryStatus(true);
      }
    };
    socket.on('account-access-restored', handleRestored);
    socket.on('disciplinary-appeal-reviewed', handleReviewed);
    socket.on('temp-access-updated', handleTempAccessUpdated);
    return () => {
      socket.off('account-access-restored', handleRestored);
      socket.off('disciplinary-appeal-reviewed', handleReviewed);
      socket.off('temp-access-updated', handleTempAccessUpdated);
    };
  }, [socket, refreshUser, fetchDisciplinaryStatus]);

  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      Swal.fire('PDF Required', 'Please upload your explanation / apology letter as a PDF file.', 'warning');
      return;
    }

    setUploadingPdf(true);
    setSelectedFileName(file.name);
    const formData = new FormData();
    formData.append('file', file);

    try {
      const { data } = await axios.post('/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      setLetterUrl(data.url);
      Swal.fire({
        icon: 'success',
        title: 'Letter Uploaded',
        text: 'Now write your explanation and submit it to your mentor.',
        timer: 2000,
        showConfirmButton: false
      });
    } catch (err) {
      console.error('Letter upload failed:', err);
      setSelectedFileName('');
      Swal.fire('Upload Failed', err.response?.data?.message || 'Could not upload PDF. Please try again.', 'error');
    } finally {
      setUploadingPdf(false);
    }
  };

  const handleSubmitLetter = async (e) => {
    e.preventDefault();
    if (!letterUrl) {
      Swal.fire('PDF Missing', 'Please upload your PDF explanation/apology letter first.', 'warning');
      return;
    }
    if (!explanation.trim()) {
      Swal.fire('Explanation Required', 'Please enter a brief explanation for your mentor.', 'warning');
      return;
    }

    setSubmitting(true);
    try {
      const { data } = await axios.post('/disciplinary/submit-letter', {
        letterUrl,
        studentExplanation: explanation.trim()
      });
      Swal.fire('Submitted!', data.message || 'Your letter has been sent to your mentor.', 'success');
      setLetterUrl('');
      setSelectedFileName('');
      setExplanation('');
      await fetchDisciplinaryStatus(true);
    } catch (err) {
      Swal.fire('Submission Failed', err.response?.data?.message || 'Could not submit letter.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading && !statusData) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950">
        <Loader text="Checking disciplinary standing..." />
      </div>
    );
  }

  const student = statusData?.student || user || {};
  const policy = statusData?.policy || {};
  const warnings = (statusData?.warningCards || []).filter(w => w.status === 'active');
  const appeals = statusData?.appeals || [];
  const latestAppeal = appeals[0] || null;
  const hasPendingAppeal = appeals.some(a => a.status === 'pending');

  const blockType = student.blockType || user?.blockType || 'manual';
  const blockTypeLabel =
    blockType === 'warning_limit'
      ? `Exceeded Warning Card Limit (${student.activeWarningCount || 0} / ${policy.maxWarningsBeforeBlock || 3})`
      : blockType === 'unapproved_absence'
      ? `Unapproved Absence (${student.blockedForDateStr || 'Previous Day'})`
      : 'Disciplinary Hold by Faculty';

  return (
    <div className="min-h-screen bg-gradient-to-br from-rose-50 via-slate-50 to-amber-50 dark:from-slate-950 dark:via-slate-900 dark:to-rose-950/30 p-4 sm:p-6 lg:p-10 font-sans">
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Top Action Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-white/90 dark:bg-slate-900/90 backdrop-blur border border-slate-200 dark:border-slate-800 rounded-2xl px-4 py-3 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-rose-600 text-white flex items-center justify-center shadow-md shadow-rose-600/25">
              <Lock size={20} />
            </div>
            <div>
              <p className="text-sm font-black text-slate-900 dark:text-white">{student.name}</p>
              <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
                {student.rollNumber || student.email}
                {statusData?.batch?.batchName ? ` • ${statusData.batch.batchName}` : ''}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              to="/rules-regulations"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800/60 hover:bg-indigo-100 transition-colors"
            >
              <Scale size={14} />
              <span>Rules & Regulations</span>
            </Link>
            <button
              type="button"
              onClick={() => fetchDisciplinaryStatus(true)}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
            >
              <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} />
              <span>Check Approval</span>
            </button>
            <button
              type="button"
              onClick={logout}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/50 hover:bg-rose-100 transition-colors cursor-pointer"
            >
              <LogOut size={14} />
              <span>Sign Out</span>
            </button>
          </div>
        </div>

        {/* Main Lockout Notice */}
        <div className="bg-white dark:bg-slate-900 border-2 border-rose-300 dark:border-rose-800/80 rounded-3xl p-6 sm:p-8 shadow-xl space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-start gap-4">
            <div className="w-14 h-14 rounded-2xl bg-rose-500/15 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0 border border-rose-500/30">
              {blockType === 'unapproved_absence' ? <CalendarX size={28} /> : <Ban size={28} />}
            </div>
            <div className="flex-1 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black uppercase tracking-wider bg-rose-600 text-white">
                  Panel Blocked
                </span>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800">
                  {blockTypeLabel}
                </span>
              </div>
              <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">
                Your Student Panel Access Has Been Blocked
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {student.blockReason || 'Disciplinary policy violation detected.'}
              </p>
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                To reopen your panel, upload and submit a signed PDF explanation/apology letter. Access stays locked until your mentor reviews and approves your letter.
              </p>
            </div>
          </div>

          {/* Quick Standing Summary */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/60">
              <div className="flex items-center justify-between text-xs font-bold text-slate-500 uppercase">
                <span>Active Warnings</span>
                <AlertTriangle size={15} className="text-amber-500" />
              </div>
              <p className="text-2xl font-black text-slate-900 dark:text-white mt-1">
                {student.activeWarningCount || 0} <span className="text-xs font-semibold text-slate-400">/ {policy.maxWarningsBeforeBlock || 3} max</span>
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/60">
              <div className="flex items-center justify-between text-xs font-bold text-slate-500 uppercase">
                <span>Remaining Coins</span>
                <Coins size={15} className="text-amber-500" />
              </div>
              <p className="text-2xl font-black text-slate-900 dark:text-white mt-1">
                {student.coins ?? 0}
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/60">
              <div className="flex items-center justify-between text-xs font-bold text-slate-500 uppercase">
                <span>Review Status</span>
                <Clock size={15} className="text-indigo-500" />
              </div>
              <p className="text-sm font-black mt-2 text-slate-900 dark:text-white">
                {hasPendingAppeal
                  ? 'Pending Mentor Approval'
                  : latestAppeal?.status === 'rejected'
                  ? 'Rejected — Resubmit Letter'
                  : 'Letter Not Submitted Yet'}
              </p>
            </div>
          </div>

          {/* Active Warning Cards Breakdown (if any) */}
          {warnings.length > 0 && (
            <div className="space-y-3 pt-2">
              <h2 className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <ShieldAlert size={14} className="text-rose-500" />
                <span>Active Warning Cards in Current Cycle ({warnings.length})</span>
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {warnings.map(w => (
                  <div
                    key={w._id}
                    className="p-3.5 rounded-2xl bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/60 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-black text-rose-700 dark:text-rose-300">
                        Warning Card #{w.cardNumber} • {w.category}
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-600/15 text-rose-700 dark:text-rose-300">
                        -{w.coinsDeducted} Coins ({w.penaltyPercent || 50}%)
                      </span>
                    </div>
                    <p className="text-xs text-slate-700 dark:text-slate-300">{w.reason}</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Issued by {w.issuedByName} • {new Date(w.createdAt).toLocaleString()}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Rejected Previous Appeal Notice */}
          {!hasPendingAppeal && latestAppeal?.status === 'rejected' && (
            <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 space-y-1">
              <div className="flex items-center gap-2 text-rose-700 dark:text-rose-300 font-black text-xs uppercase tracking-wider">
                <XCircle size={15} />
                <span>Previous Letter Rejected by {latestAppeal.reviewedByName || 'Mentor'}</span>
              </div>
              <p className="text-xs text-rose-900 dark:text-rose-200">
                <strong>Mentor Remarks:</strong> {latestAppeal.mentorRemarks || 'Please revise your letter and resubmit.'}
              </p>
            </div>
          )}

          {/* Pending Appeal Status OR Letter Upload Form */}
          {hasPendingAppeal ? (
            <div className="p-5 sm:p-6 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-700/60 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-xl bg-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                    <Clock size={20} />
                  </div>
                  <div>
                    <h3 className="text-sm font-black text-amber-950 dark:text-amber-200">
                      Explanation Letter Submitted — Awaiting Mentor Approval
                    </h3>
                    <p className="text-xs text-amber-800 dark:text-amber-300">
                      Submitted on {new Date(latestAppeal.createdAt).toLocaleString()}
                    </p>
                  </div>
                </div>
                {latestAppeal.letterUrl && (
                  <button
                    type="button"
                    onClick={() => setPreviewUrl(latestAppeal.letterUrl)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-white dark:bg-slate-800 text-slate-800 dark:text-white border border-amber-300 dark:border-amber-700 hover:bg-amber-100 transition-colors cursor-pointer"
                  >
                    <Eye size={14} />
                    <span>Preview Uploaded PDF</span>
                  </button>
                )}
              </div>
              <div className="p-3 rounded-xl bg-white/80 dark:bg-slate-900/60 text-xs text-slate-700 dark:text-slate-300 border border-amber-200 dark:border-amber-800/40">
                <strong>Your Explanation:</strong> {latestAppeal.studentExplanation}
              </div>
              <p className="text-xs text-amber-800 dark:text-amber-300 flex items-center gap-1.5 font-medium">
                <CheckCircle2 size={14} />
                <span>Your panel will open automatically as soon as your mentor approves this letter.</span>
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmitLetter} className="p-5 sm:p-6 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/70 space-y-4">
              <div>
                <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <FileText size={18} className="text-indigo-600 dark:text-indigo-400" />
                  <span>Upload & Submit Apology / Explanation Letter</span>
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Attach a signed PDF explanation letter and state your reason for mentor review.
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  1. Upload Letter Document (PDF only) *
                </label>
                <label className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 cursor-pointer hover:border-indigo-500 transition-colors">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Upload size={18} className="text-indigo-600 shrink-0" />
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 truncate">
                      {uploadingPdf
                        ? 'Uploading PDF...'
                        : selectedFileName
                        ? `Uploaded: ${selectedFileName}`
                        : 'Click to select PDF explanation / apology letter'}
                    </span>
                  </div>
                  {letterUrl && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 shrink-0">
                      Ready
                    </span>
                  )}
                  <input
                    type="file"
                    accept="application/pdf,.pdf"
                    onChange={handleFileUpload}
                    className="hidden"
                    disabled={uploadingPdf || submitting}
                  />
                </label>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  2. Explanation / Apology Note *
                </label>
                <textarea
                  rows={4}
                  value={explanation}
                  onChange={(e) => setExplanation(e.target.value)}
                  placeholder="Explain clearly why the violation or unapproved absence happened and commit to corrective action..."
                  className="w-full rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 p-3 text-xs sm:text-sm text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500"
                  required
                />
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={submitting || uploadingPdf || !letterUrl}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-black bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white shadow-md shadow-indigo-600/25 transition-all cursor-pointer"
                >
                  <Send size={15} />
                  <span>{submitting ? 'Submitting...' : 'Submit Letter to Mentor'}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>

      {previewUrl && (
        <LeaveLetterModal
          attachmentUrl={previewUrl}
          title="Submitted Disciplinary Letter"
          onClose={() => setPreviewUrl(null)}
        />
      )}
    </div>
  );
};

export default DisciplinaryBlockOverlay;
