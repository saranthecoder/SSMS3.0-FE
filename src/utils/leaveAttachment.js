import axios from 'axios';

/**
 * Resolves a leave attachment path (`/uploads/...` or full URL) against the active backend origin.
 */
export const resolveLeaveAttachmentUrl = (attachmentUrl) => {
  if (!attachmentUrl) return '';
  if (attachmentUrl.startsWith('http://') || attachmentUrl.startsWith('https://')) {
    return attachmentUrl;
  }
  const base = (axios.defaults.baseURL || import.meta.env.VITE_API_URL || '').replace(/\/api\/?$/, '');
  return `${base}${attachmentUrl.startsWith('/') ? '' : '/'}${attachmentUrl}`;
};

/**
 * Fetches an attached leave PDF via Axios (inheriting TrafficRouter failover and active backend routing)
 * and returns an inline Blob URL suitable for in-panel iframe preview and download.
 */
export const fetchLeaveAttachmentBlobUrl = async (attachmentUrl) => {
  if (!attachmentUrl) throw new Error('No attachment URL provided.');
  const requestPath = (attachmentUrl.startsWith('http://') || attachmentUrl.startsWith('https://'))
    ? attachmentUrl
    : (attachmentUrl.startsWith('/') ? attachmentUrl : `/${attachmentUrl}`);

  const res = await axios.get(requestPath, {
    responseType: 'blob',
    timeout: 20000
  });
  const blob = new Blob([res.data], { type: res.headers?.['content-type'] || 'application/pdf' });
  return URL.createObjectURL(blob);
};
