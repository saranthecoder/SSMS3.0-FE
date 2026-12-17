export const CODING_SHEET_COLUMNS = [
  {
    key: 'Title',
    aliases: 'Name, Question, Problem, TaskTitle',
    required: true,
    description: 'Problem title shown to students (or prefix with W#D# sequence).',
    example: 'Two Sum'
  },
  {
    key: 'Description',
    aliases: 'ProblemStatement, Statement, Prompt, Instructions',
    required: true,
    description: 'Problem statement and formatting instructions.',
    example: 'Given n, array nums, and target k, print 0-based indices i j.'
  },
  {
    key: 'Constraints',
    aliases: 'Limits',
    required: false,
    description: 'Input bounds and edge-case constraints.',
    example: '2 <= n <= 10^5, -10^9 <= nums[i] <= 10^9'
  },
  {
    key: 'Difficulty',
    aliases: 'Level',
    required: false,
    description: 'Easy, Medium, or Hard (default: Medium).',
    example: 'Easy'
  },
  {
    key: 'Category',
    aliases: 'Type',
    required: false,
    description: 'General, CW, HW, or Project (used for workload detection).',
    example: 'CW'
  },
  {
    key: 'MaxMarks',
    aliases: 'Marks, Score, Points',
    required: false,
    description: 'Maximum marks for proportional test-case grading.',
    example: '20'
  },
  {
    key: 'Languages',
    aliases: 'AllowedLanguages, Lang',
    required: false,
    description: 'Java 21 IDE (leave blank or set java).',
    example: 'java'
  },
  {
    key: 'ExpectedTimeComplexity',
    aliases: 'TC, ExpectedTC, TimeComplexity, OptimalTC, BestTC',
    required: true,
    description: 'Target optimal Time Complexity used by SaRu AI review.',
    example: 'O(N)'
  },
  {
    key: 'ExpectedSpaceComplexity',
    aliases: 'SC, ExpectedSC, SpaceComplexity, OptimalSC, BestSC',
    required: true,
    description: 'Target optimal Space Complexity used by SaRu AI review.',
    example: 'O(N)'
  },
  {
    key: 'OptimalApproach',
    aliases: 'BestApproach, Approach, SolutionHint, Hint',
    required: false,
    description: 'Recommended optimal algorithm note shown by SaRu AI.',
    example: 'Use a HashMap to store value -> index in one linear scan.'
  },
  {
    key: 'SampleTestCases',
    aliases: 'Samples, VisibleTestCases (+ SampleInput1 / SampleOutput1)',
    required: true,
    description: 'Visible test cases (arrays: size n on Line 1, then n space-separated elements on Line 2): input => expected ;; input2 => expected2.',
    example: '5\\n1 2 3 4 5 => 3.00'
  },
  {
    key: 'HiddenTestCases',
    aliases: 'TestCases, Cases, EvaluationCases (+ HiddenInput1 / HiddenOutput1)',
    required: true,
    description: 'Hidden cases separated by ;; or || or --- (keep array size n first, then elements so sc.nextInt() + new int[n] works).',
    example: '4\\n10 20 30 40 => 25.00 ;; 3\\n-5 0 5 => 0.00 ;; 1\\n42 => 42.00'
  }
];

export const CODING_SHEET_SAMPLE_ROWS = [
  {
    Title: 'Average of Array Elements',
    Description: 'Given an integer n (array size) followed by n space-separated integers arr[0..n-1], declare an array of size n, read elements one by one, and print the average rounded to 2 decimal places.',
    Constraints: '1 <= n <= 10^5, -10^9 <= arr[i] <= 10^9',
    Difficulty: 'Easy',
    Category: 'CW',
    MaxMarks: '10',
    Languages: 'java',
    ExpectedTimeComplexity: 'O(N)',
    ExpectedSpaceComplexity: 'O(N)',
    OptimalApproach: 'Read n via sc.nextInt(), allocate int[] arr = new int[n], read elements one by one in a loop, sum as long/double, and print sum / n rounded to 2 decimals.',
    SampleTestCases: '5\\n1 2 3 4 5 => 3.00',
    HiddenTestCases: '4\\n10 20 30 40 => 25.00 ;; 3\\n-5 0 5 => 0.00 ;; 1\\n42 => 42.00'
  },
  {
    Title: 'Two Sum',
    Description: 'Given an integer n, n space-separated integers nums, and an integer target k, print the 0-based indices i and j (i < j) such that nums[i] + nums[j] = k.',
    Constraints: '2 <= n <= 10^5, -10^9 <= nums[i] <= 10^9',
    Difficulty: 'Easy',
    Category: 'CW',
    MaxMarks: '20',
    Languages: 'java',
    ExpectedTimeComplexity: 'O(N)',
    ExpectedSpaceComplexity: 'O(N)',
    OptimalApproach: 'Maintain a HashMap/dict mapping seen numbers to indices; look up (target - nums[i]) in O(1) time per element.',
    SampleTestCases: '4\\n2 7 11 15\\n9 => 0 1',
    HiddenTestCases: '3\\n3 2 4\\n6 => 1 2 ;; 2\\n3 3\\n6 => 0 1 ;; 5\\n1 5 9 12 4\\n13 => 0 3'
  },
  {
    Title: 'Valid Parentheses',
    Description: 'Given a bracket string s containing (), {}, and [], print true if brackets close in valid order, otherwise print false.',
    Constraints: '1 <= s.length <= 10^4',
    Difficulty: 'Medium',
    Category: 'CW',
    MaxMarks: '20',
    Languages: 'java',
    ExpectedTimeComplexity: 'O(N)',
    ExpectedSpaceComplexity: 'O(N)',
    OptimalApproach: 'Push opening brackets onto a stack and verify matching top element for every closing bracket.',
    SampleTestCases: '()[]{} => true ;; ([)] => false',
    HiddenTestCases: '{[]} => true ;; (( => false ;; () => true'
  }
];

export const CODING_HEADER_ORDER = CODING_SHEET_COLUMNS.map((c) => c.key);

const escapeCsvField = (value) => {
  const str = value === undefined || value === null ? '' : String(value);
  return `"${str.replace(/"/g, '""')}"`;
};

const sanitizeTsvCell = (value) => {
  if (value === undefined || value === null) return '';
  return String(value).replace(/\t/g, ' ').replace(/\r?\n/g, '\\n');
};

export const buildCodingSheetTsvHeader = () => CODING_HEADER_ORDER.join('\t');

export const buildCodingSheetTsvSample = ({ includeHeader = true } = {}) => {
  const lines = [];
  if (includeHeader) {
    lines.push(buildCodingSheetTsvHeader());
  }
  CODING_SHEET_SAMPLE_ROWS.forEach((row) => {
    lines.push(CODING_HEADER_ORDER.map((key) => sanitizeTsvCell(row[key])).join('\t'));
  });
  return lines.join('\n');
};

export const buildCodingSheetCsv = () => {
  const lines = [CODING_HEADER_ORDER.join(',')];
  CODING_SHEET_SAMPLE_ROWS.forEach((row) => {
    lines.push(CODING_HEADER_ORDER.map((key) => escapeCsvField(row[key])).join(','));
  });
  return lines.join('\n');
};

export const CODING_ARRAY_FORMAT_GUIDE_ROWS = [
  {
    ProblemType: '1D Array (Size + Elements)',
    SampleInputFormat: '5\\n1 2 3 4 5',
    SampleOutputFormat: '3.00',
    SampleTestCasesCellValue: '5\\n1 2 3 4 5 => 3.00',
    JavaReaderExample: 'int n = sc.nextInt(); int[] arr = new int[n]; for (int i = 0; i < n; i++) arr[i] = sc.nextInt();'
  },
  {
    ProblemType: '1D Array + Target / Key',
    SampleInputFormat: '4\\n2 7 11 15\\n9',
    SampleOutputFormat: '0 1',
    SampleTestCasesCellValue: '4\\n2 7 11 15\\n9 => 0 1',
    JavaReaderExample: 'int n = sc.nextInt(); int[] arr = new int[n]; for (int i = 0; i < n; i++) arr[i] = sc.nextInt(); int target = sc.nextInt();'
  },
  {
    ProblemType: 'Two Arrays (Sizes + Elements)',
    SampleInputFormat: '3\\n1 3 5\\n3\\n2 4 6',
    SampleOutputFormat: '1 2 3 4 5 6',
    SampleTestCasesCellValue: '3\\n1 3 5\\n3\\n2 4 6 => 1 2 3 4 5 6',
    JavaReaderExample: 'int n1 = sc.nextInt(); int[] a = new int[n1]; for (int i=0;i<n1;i++) a[i]=sc.nextInt(); int n2 = sc.nextInt(); int[] b = new int[n2]; for (int i=0;i<n2;i++) b[i]=sc.nextInt();'
  },
  {
    ProblemType: '2D Matrix (Rows Cols + Elements)',
    SampleInputFormat: '2 3\\n1 2 3\\n4 5 6',
    SampleOutputFormat: '21',
    SampleTestCasesCellValue: '2 3\\n1 2 3\\n4 5 6 => 21',
    JavaReaderExample: 'int r = sc.nextInt(), c = sc.nextInt(); int[][] mat = new int[r][c]; for(int i=0;i<r;i++) for(int j=0;j<c;j++) mat[i][j]=sc.nextInt();'
  }
];

export const downloadCodingSheetExcelTemplate = async () => {
  const XLSX = await import('xlsx');
  const wb = XLSX.utils.book_new();

  const questionRows = CODING_SHEET_SAMPLE_ROWS.map((row) =>
    CODING_HEADER_ORDER.reduce((acc, key) => {
      acc[key] = row[key] ?? '';
      return acc;
    }, {})
  );
  const wsQuestions = XLSX.utils.json_to_sheet(questionRows, { header: CODING_HEADER_ORDER });
  wsQuestions['!cols'] = [
    { wch: 26 },
    { wch: 52 },
    { wch: 30 },
    { wch: 12 },
    { wch: 10 },
    { wch: 10 },
    { wch: 12 },
    { wch: 16 },
    { wch: 16 },
    { wch: 44 },
    { wch: 34 },
    { wch: 46 }
  ];
  XLSX.utils.book_append_sheet(wb, wsQuestions, 'Coding Questions');

  const wsGuide = XLSX.utils.json_to_sheet(CODING_ARRAY_FORMAT_GUIDE_ROWS);
  wsGuide['!cols'] = [
    { wch: 30 },
    { wch: 22 },
    { wch: 16 },
    { wch: 34 },
    { wch: 70 }
  ];
  XLSX.utils.book_append_sheet(wb, wsGuide, 'Array Input Guide');

  XLSX.writeFile(wb, 'SRSMS_Coding_IDE_Template.xlsx');
};

export const downloadCodingSheetTemplate = () => {
  const csv = buildCodingSheetCsv();
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = 'SRSMS_Coding_IDE_Template.csv';
  anchor.click();
  URL.revokeObjectURL(url);
};

export const formatDatetimeLocalIST = (input) => {
  if (!input) return '';
  if (input instanceof Date && !Number.isNaN(input.getTime())) {
    const ist = new Date(input.getTime() + 5.5 * 60 * 60 * 1000);
    return ist.toISOString().slice(0, 16);
  }
  const parsed = new Date(String(input).trim());
  if (!Number.isNaN(parsed.getTime())) {
    const ist = new Date(parsed.getTime() + 5.5 * 60 * 60 * 1000);
    return ist.toISOString().slice(0, 16);
  }
  return '';
};
