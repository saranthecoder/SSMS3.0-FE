import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyIdeExecutionError } from './codingErrorClassifier.js';

test('classifies offline & network failures clearly as connection issues, not Java code bugs', () => {
  const offline = classifyIdeExecutionError({ message: 'Network Error' }, 'run', false);
  assert.equal(offline.category, 'offline');
  assert.equal(offline.isUserCodeIssue, false);
  assert.equal(offline.retryable, true);
  assert.match(offline.title, /No Internet/i);

  const networkCut = classifyIdeExecutionError({ message: 'Network Error' }, 'submit', true);
  assert.equal(networkCut.category, 'network');
  assert.equal(networkCut.isUserCodeIssue, false);
  assert.equal(networkCut.retryable, true);
  assert.match(networkCut.explanation, /did NOT crash/i);
});

test('classifies 502/503/429 & COMPILER_SERVICE_UNAVAILABLE as server busy, not student runtime error', () => {
  const busy = classifyIdeExecutionError(
    {
      response: {
        status: 503,
        data: { errorCategory: 'COMPILER_SERVICE_UNAVAILABLE', message: 'Sandbox busy' }
      }
    },
    'submit',
    true
  );
  assert.equal(busy.category, 'compiler_busy');
  assert.equal(busy.isUserCodeIssue, false);
  assert.equal(busy.retryable, true);
  assert.match(busy.title, /Busy|Reconnecting/i);
});

test('classifies timeouts and actual javac compileError accurately', () => {
  const timedOut = classifyIdeExecutionError({ code: 'ECONNABORTED', message: 'timeout' }, 'run', true);
  assert.equal(timedOut.category, 'timeout');
  assert.equal(timedOut.retryable, true);

  const compileErr = classifyIdeExecutionError(
    {
      response: {
        status: 400,
        data: { compileError: 'Main.java:3: error: ; expected', message: 'Compilation failed' }
      }
    },
    'submit',
    true
  );
  assert.equal(compileErr.category, 'compile_error');
  assert.equal(compileErr.isUserCodeIssue, true);
  assert.equal(compileErr.retryable, false);
});
