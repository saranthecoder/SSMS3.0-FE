/**
 * Classifies IDE execution / submission errors so students never confuse
 * internet drops, timeouts, or remote sandbox hiccups with Java compiler/runtime bugs.
 */
export const classifyIdeExecutionError = (err, action = 'run', isBrowserOnline = true) => {
  const status = Number(err?.response?.status || 0);
  const data = err?.response?.data || {};
  const errCode = String(err?.code || '').toUpperCase();
  const rawMsg = String(data.message || err?.message || '').trim();
  const isOffline =
    isBrowserOnline === false ||
    (typeof navigator !== 'undefined' && navigator.onLine === false) ||
    /ERR_INTERNET_DISCONNECTED/i.test(rawMsg);

  if (data.compileError) {
    return {
      category: 'compile_error',
      action,
      isUserCodeIssue: true,
      retryable: false,
      title: 'Java Compilation Error in Your Code',
      explanation: 'Your Java code could not compile because of a syntax, type, or class structure error (not an internet issue).',
      steps: [
        'Read the compiler error details shown in the Test Cases panel below.',
        'Fix the indicated line (check semicolons, braces, Scanner imports, or class/method names).',
        'Click Run Tests again to verify.'
      ],
      rawMessage: rawMsg
    };
  }

  if (isOffline) {
    return {
      category: 'offline',
      action,
      isUserCodeIssue: false,
      retryable: true,
      title: 'No Internet Connection (Your Code Is Saved)',
      explanation: 'Your device appears offline. This is an internet connection drop — NOT a Java compiler or runtime error in your code.',
      steps: [
        'Reconnect to Wi-Fi or mobile hotspot (keep this tab open — your code is auto-saved).',
        'Wait until the top status shows Online.',
        `Click ${action === 'submit' ? 'Submit' : 'Run Tests'} again.`
      ],
      rawMessage: rawMsg
    };
  }

  if (!err?.response && errCode !== 'ECONNABORTED') {
    return {
      category: 'network',
      action,
      isUserCodeIssue: false,
      retryable: true,
      title: 'Internet / Network Connection Interrupted',
      explanation: 'Your browser could not reach the SRMS27 server because your Wi-Fi or mobile connection dropped momentarily. Your Java code did NOT crash.',
      steps: [
        'Do NOT refresh or close this tab — your edited Java files are saved automatically.',
        'Check your Wi-Fi / hotspot signal (or toggle Wi-Fi once if needed).',
        `Wait 3–5 seconds and click ${action === 'submit' ? 'Submit' : 'Run Tests'} again.`
      ],
      rawMessage: rawMsg
    };
  }

  if (errCode === 'ECONNABORTED' || status === 504 || /timeout|timed out/i.test(rawMsg)) {
    return {
      category: 'timeout',
      action,
      isUserCodeIssue: false,
      retryable: true,
      title: 'Connection / Server Request Timed Out',
      explanation: 'The request took too long because of slow internet, a busy server waking up, or a loop/waiting input in your program.',
      steps: [
        'First check if your code has an infinite loop or waits for missing Scanner input.',
        'If your code is normal, your internet or server was slow — wait 5 seconds and click Retry.',
        'Keep this tab open; your code remains safely auto-saved.'
      ],
      rawMessage: rawMsg
    };
  }

  if (
    status === 502 ||
    status === 503 ||
    status === 429 ||
    data.errorCategory === 'COMPILER_SERVICE_UNAVAILABLE' ||
    data.isNetworkOrCompilerInfra ||
    /wandbox|judge0|piston|sandbox|network unavailable|service unavailable|server busy/i.test(rawMsg)
  ) {
    return {
      category: 'compiler_busy',
      action,
      isUserCodeIssue: false,
      retryable: true,
      title: 'Compiler Server Temporarily Busy / Reconnecting',
      explanation: 'The remote Java execution server had a temporary traffic spike or network hiccup. This is NOT a bug or runtime error in your code.',
      steps: [
        'Your code is saved automatically in this tab — do NOT retype anything.',
        'Wait 5–10 seconds for the server to recover.',
        `Click ${action === 'submit' ? 'Submit' : 'Run Tests'} again.`
      ],
      rawMessage: rawMsg
    };
  }

  if (status === 401 || status === 403) {
    return {
      category: 'auth',
      action,
      isUserCodeIssue: false,
      retryable: false,
      title: status === 401 ? 'Session Expired' : 'Action Not Permitted',
      explanation: rawMsg || 'Your login session expired or access is currently locked.',
      steps: status === 401
        ? [
            'Open SRMS27 Student Panel in a new tab and sign in again (your code stays saved here).',
            `Return to this tab and click ${action === 'submit' ? 'Submit' : 'Run Tests'}.`
          ]
        : ['Check your task unlock time or check-in/panel status with your Mentor/Admin.'],
      rawMessage: rawMsg
    };
  }

  if (status === 400) {
    return {
      category: 'validation',
      action,
      isUserCodeIssue: true,
      retryable: false,
      title: action === 'submit' ? 'Cannot Submit Yet' : 'Invalid Code Input',
      explanation: rawMsg || 'Please check your files or submission status before retrying.',
      steps: ['Review the message above and verify your Java files before retrying.'],
      rawMessage: rawMsg
    };
  }

  return {
    category: 'unknown',
    action,
    isUserCodeIssue: false,
    retryable: true,
    title: 'Temporary Server Error (Not Your Code)',
    explanation: rawMsg || 'An unexpected server or network interruption stopped this request.',
    steps: [
      'Check your internet connection.',
      `Wait a few seconds and click ${action === 'submit' ? 'Submit' : 'Run Tests'} again.`
    ],
    rawMessage: rawMsg
  };
};
