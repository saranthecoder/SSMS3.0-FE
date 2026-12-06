import { useState, useEffect } from 'react';
import { FileText, X, ExternalLink, Download, Loader2, AlertTriangle } from 'lucide-react';
import { fetchLeaveAttachmentBlobUrl, resolveLeaveAttachmentUrl } from '../utils/leaveAttachment';

const LeaveLetterModal = ({ attachmentUrl, title = 'Leave Application Letter', onClose }) => {
  const [blobUrl, setBlobUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!attachmentUrl) return;
    let active = true;
    let generatedUrl = '';

    setLoading(true);
    setErrorMsg('');
    setBlobUrl('');

    fetchLeaveAttachmentBlobUrl(attachmentUrl)
      .then((url) => {
        if (!active) {
          URL.revokeObjectURL(url);
          return;
        }
        generatedUrl = url;
        setBlobUrl(url);
      })
      .catch((err) => {
        if (!active) return;
        setErrorMsg(err?.response?.data?.message || 'Failed to load PDF document.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      if (generatedUrl) {
        URL.revokeObjectURL(generatedUrl);
      }
    };
  }, [attachmentUrl]);

  if (!attachmentUrl) return null;

  const fallbackUrl = resolveLeaveAttachmentUrl(attachmentUrl);
  const fileName = attachmentUrl.split('/').pop() || 'leave-letter.pdf';

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-3xl w-full max-w-4xl h-[85vh] flex flex-col shadow-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 bg-slate-50 dark:bg-slate-900">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
              <FileText size={16} />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-black text-slate-900 dark:text-white truncate">{title}</h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate font-mono">{fileName}</p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <a
              href={blobUrl || fallbackUrl}
              target="_blank"
              rel="noreferrer"
              className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-1.5"
            >
              <ExternalLink size={13} /> Open Tab
            </a>
            <a
              href={blobUrl || fallbackUrl}
              download={fileName}
              className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-1.5"
            >
              <Download size={13} /> Download
            </a>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-rose-500 cursor-pointer"
              aria-label="Close letter preview"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="flex-1 bg-slate-100 dark:bg-slate-950 flex items-center justify-center relative">
          {loading ? (
            <div className="flex flex-col items-center gap-2 text-slate-500 dark:text-slate-400">
              <Loader2 size={28} className="animate-spin text-indigo-500" />
              <p className="text-xs font-bold">Loading attached letter PDF...</p>
            </div>
          ) : errorMsg ? (
            <div className="p-6 text-center space-y-3 max-w-md">
              <AlertTriangle size={32} className="mx-auto text-amber-500" />
              <p className="text-sm font-bold text-slate-800 dark:text-slate-200">{errorMsg}</p>
              <a
                href={fallbackUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold"
              >
                <ExternalLink size={13} /> Try Opening Direct Link
              </a>
            </div>
          ) : blobUrl ? (
            <iframe
              src={blobUrl}
              title={title}
              className="w-full h-full border-0 bg-white"
            />
          ) : null}
        </div>
      </div>
    </div>
  );
};

export default LeaveLetterModal;
