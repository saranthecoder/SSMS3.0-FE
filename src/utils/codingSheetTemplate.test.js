import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  CODING_SHEET_SAMPLE_ROWS,
  CODING_ARRAY_FORMAT_GUIDE_ROWS,
  buildCodingSheetTsvSample,
  buildCodingSheetCsv
} from './codingSheetTemplate.js';

describe('codingSheetTemplate array size-then-elements structure', () => {
  it('provides a pure 1D array sample row starting with array size n then space-separated elements', () => {
    const arrayRow = CODING_SHEET_SAMPLE_ROWS[0];
    assert.equal(arrayRow.Title, 'Average of Array Elements');
    assert.ok(arrayRow.SampleTestCases.startsWith('5\\n1 2 3 4 5 => 3.00'));
    assert.ok(arrayRow.HiddenTestCases.includes('4\\n10 20 30 40 => 25.00'));

    const csv = buildCodingSheetCsv();
    assert.ok(csv.includes('Average of Array Elements'));
    assert.ok(csv.includes('5\\n1 2 3 4 5 => 3.00'));

    const tsv = buildCodingSheetTsvSample({ includeHeader: true });
    assert.ok(tsv.includes('Two Sum'));
  });

  it('documents Java array size-first declarations in CODING_ARRAY_FORMAT_GUIDE_ROWS', () => {
    const oneD = CODING_ARRAY_FORMAT_GUIDE_ROWS.find((r) => r.ProblemType.includes('1D Array'));
    assert.ok(oneD);
    assert.ok(oneD.JavaReaderExample.includes('int n = sc.nextInt(); int[] arr = new int[n];'));
  });
});
