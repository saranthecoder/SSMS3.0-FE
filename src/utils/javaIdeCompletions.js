export const JAVA_EMMET_SNIPPETS = [
  {
    label: 'sout',
    detail: 'Emmet: System.out.println(...)',
    documentation: 'Prints a value followed by a newline.',
    insertText: 'System.out.println(${1:});'
  },
  {
    label: 'souf',
    detail: 'Emmet: System.out.printf(...)',
    documentation: 'Formatted stdout print.',
    insertText: 'System.out.printf("${1:%s}%n", ${2:});'
  },
  {
    label: 'soutv',
    detail: 'Emmet: Print variable name and value',
    documentation: 'Debug print: System.out.println("x = " + x);',
    insertText: 'System.out.println("${1:val} = " + ${1:val});'
  },
  {
    label: 'serr',
    detail: 'Emmet: System.err.println(...)',
    documentation: 'Prints to standard error.',
    insertText: 'System.err.println(${1:});'
  },
  {
    label: 'psvm',
    detail: 'Emmet: public static void main(String[] args)',
    documentation: 'Java program entry point.',
    insertText: 'public static void main(String[] args) {\n\t${1:}\n}'
  },
  {
    label: 'main',
    detail: 'Emmet: public static void main(String[] args)',
    documentation: 'Java program entry point.',
    insertText: 'public static void main(String[] args) {\n\t${1:}\n}'
  },
  {
    label: 'sc',
    detail: 'Emmet: Scanner sc = new Scanner(System.in);',
    documentation: 'Initialize Scanner reading from STDIN.',
    insertText: 'Scanner sc = new Scanner(System.in);'
  },
  {
    label: 'br',
    detail: 'Emmet: BufferedReader br = new BufferedReader(...)',
    documentation: 'Fast input reader from STDIN.',
    insertText: 'BufferedReader br = new BufferedReader(new InputStreamReader(System.in));'
  },
  {
    label: 'st',
    detail: 'Emmet: StringTokenizer st = new StringTokenizer(...)',
    documentation: 'Tokenize a line read from BufferedReader.',
    insertText: 'StringTokenizer st = new StringTokenizer(br.readLine());'
  },
  {
    label: 'ni',
    detail: 'Emmet: int n = sc.nextInt();',
    documentation: 'Read integer from Scanner.',
    insertText: 'int ${1:n} = sc.nextInt();'
  },
  {
    label: 'nextint',
    detail: 'Emmet: int n = sc.nextInt();',
    documentation: 'Read integer from Scanner.',
    insertText: 'int ${1:n} = sc.nextInt();'
  },
  {
    label: 'nl',
    detail: 'Emmet: long n = sc.nextLong();',
    documentation: 'Read long integer from Scanner.',
    insertText: 'long ${1:n} = sc.nextLong();'
  },
  {
    label: 'ns',
    detail: 'Emmet: String s = sc.next();',
    documentation: 'Read next whitespace-delimited token.',
    insertText: 'String ${1:s} = sc.next();'
  },
  {
    label: 'nline',
    detail: 'Emmet: String line = sc.nextLine();',
    documentation: 'Read full line from Scanner.',
    insertText: 'String ${1:line} = sc.nextLine();'
  },
  {
    label: 'fori',
    detail: 'Emmet: for (int i = 0; i < n; i++)',
    documentation: 'Indexed forward loop.',
    insertText: 'for (int ${1:i} = 0; ${1:i} < ${2:n}; ${1:i}++) {\n\t${3:}\n}'
  },
  {
    label: 'forr',
    detail: 'Emmet: Reverse loop (i = n - 1 down to 0)',
    documentation: 'Indexed reverse loop.',
    insertText: 'for (int ${1:i} = ${2:n} - 1; ${1:i} >= 0; ${1:i}--) {\n\t${3:}\n}'
  },
  {
    label: 'iter',
    detail: 'Emmet: Enhanced for-each loop',
    documentation: 'Iterate over array or collection.',
    insertText: 'for (${1:int} ${2:item} : ${3:collection}) {\n\t${4:}\n}'
  },
  {
    label: 'foreach',
    detail: 'Emmet: Enhanced for-each loop',
    documentation: 'Iterate over array or collection.',
    insertText: 'for (${1:int} ${2:item} : ${3:collection}) {\n\t${4:}\n}'
  },
  {
    label: 'whileloop',
    detail: 'Emmet: while (condition) { ... }',
    documentation: 'While loop block.',
    insertText: 'while (${1:condition}) {\n\t${2:}\n}'
  },
  {
    label: 'ifelse',
    detail: 'Emmet: if (...) { ... } else { ... }',
    documentation: 'Conditional if-else branch.',
    insertText: 'if (${1:condition}) {\n\t${2:}\n} else {\n\t${3:}\n}'
  },
  {
    label: 'ifn',
    detail: 'Emmet: if (obj == null)',
    documentation: 'Null check guard.',
    insertText: 'if (${1:obj} == null) {\n\t${2:}\n}'
  },
  {
    label: 'inn',
    detail: 'Emmet: if (obj != null)',
    documentation: 'Non-null check guard.',
    insertText: 'if (${1:obj} != null) {\n\t${2:}\n}'
  },
  {
    label: 'tryc',
    detail: 'Emmet: try { ... } catch (Exception e) { ... }',
    documentation: 'Try-catch exception handling block.',
    insertText: 'try {\n\t${1:}\n} catch (Exception ${2:e}) {\n\t${3:e.printStackTrace();}\n}'
  },
  {
    label: 'fn',
    detail: 'Emmet: public static method template',
    documentation: 'Create a static helper method.',
    insertText: 'public static ${1:int} ${2:solve}(${3:}) {\n\t${4:return 0;}\n}'
  },
  {
    label: 'cls',
    detail: 'Emmet: static class helper',
    documentation: 'Declare a static nested helper class.',
    insertText: 'static class ${1:Node} {\n\t${2:}\n}'
  },
  {
    label: 'arr',
    detail: 'Emmet: int[] arr = new int[n];',
    documentation: 'Declare and allocate an integer array.',
    insertText: 'int[] ${1:arr} = new int[${2:n}];'
  },
  {
    label: 'arrin',
    detail: 'Emmet: Read n and int[n] array from Scanner',
    documentation: 'Reads size n then n integers into arr.',
    insertText: 'int ${1:n} = sc.nextInt();\nint[] ${2:arr} = new int[${1:n}];\nfor (int i = 0; i < ${1:n}; i++) {\n\t${2:arr}[i] = sc.nextInt();\n}'
  },
  {
    label: 'arrdyn',
    detail: 'Emmet: Read dynamic integer array (no n required)',
    documentation: 'Reads all integers from STDIN when array length n is omitted.',
    insertText: 'List<Integer> ${1:list} = new ArrayList<>();\nwhile (sc.hasNextInt()) {\n\t${1:list}.add(sc.nextInt());\n}'
  },
  {
    label: 'soutarr',
    detail: 'Emmet: Print array elements space-separated',
    documentation: 'Prints elements of an int[] or List separated by single spaces.',
    insertText: 'for (int i = 0; i < ${1:arr}.length; i++) {\n\tSystem.out.print((i > 0 ? " " : "") + ${1:arr}[i]);\n}\nSystem.out.println();'
  },
  {
    label: 'arr2d',
    detail: 'Emmet: int[][] grid = new int[n][m];',
    documentation: 'Declare a 2D integer matrix.',
    insertText: 'int[][] ${1:grid} = new int[${2:n}][${3:m}];'
  },
  {
    label: 'list',
    detail: 'Emmet: List<T> list = new ArrayList<>();',
    documentation: 'Create a dynamic ArrayList.',
    insertText: 'List<${1:Integer}> ${2:list} = new ArrayList<>();'
  },
  {
    label: 'map',
    detail: 'Emmet: Map<K, V> map = new HashMap<>();',
    documentation: 'Create a HashMap.',
    insertText: 'Map<${1:Integer}, ${2:Integer}> ${3:map} = new HashMap<>();'
  },
  {
    label: 'set',
    detail: 'Emmet: Set<T> set = new HashSet<>();',
    documentation: 'Create a HashSet.',
    insertText: 'Set<${1:Integer}> ${2:set} = new HashSet<>();'
  },
  {
    label: 'stack',
    detail: 'Emmet: Deque<T> stack = new ArrayDeque<>();',
    documentation: 'Create an ArrayDeque stack (LIFO).',
    insertText: 'Deque<${1:Character}> ${2:stack} = new ArrayDeque<>();'
  },
  {
    label: 'queue',
    detail: 'Emmet: Queue<T> q = new LinkedList<>();',
    documentation: 'Create a FIFO Queue.',
    insertText: 'Queue<${1:Integer}> ${2:q} = new LinkedList<>();'
  },
  {
    label: 'pq',
    detail: 'Emmet: PriorityQueue<T> pq = new PriorityQueue<>();',
    documentation: 'Create a Min-Heap PriorityQueue.',
    insertText: 'PriorityQueue<${1:Integer}> ${2:pq} = new PriorityQueue<>();'
  },
  {
    label: 'sb',
    detail: 'Emmet: StringBuilder sb = new StringBuilder();',
    documentation: 'Mutable string builder for fast string assembly.',
    insertText: 'StringBuilder ${1:sb} = new StringBuilder();'
  },
  {
    label: 'sortarr',
    detail: 'Emmet: Arrays.sort(arr);',
    documentation: 'Sort an array ascending.',
    insertText: 'Arrays.sort(${1:arr});'
  },
  {
    label: 'sortlist',
    detail: 'Emmet: Collections.sort(list);',
    documentation: 'Sort a List ascending.',
    insertText: 'Collections.sort(${1:list});'
  },
  {
    label: 'pqmax',
    detail: 'Emmet: Max-Heap PriorityQueue',
    documentation: 'Create a Max-Heap PriorityQueue (largest element on top).',
    insertText: 'PriorityQueue<${1:Integer}> ${2:pq} = new PriorityQueue<>(Collections.reverseOrder());'
  },
  {
    label: 'treemap',
    detail: 'Emmet: TreeMap<K, V> sorted map',
    documentation: 'Create an ordered O(log N) TreeMap.',
    insertText: 'TreeMap<${1:Integer}, ${2:Integer}> ${3:tm} = new TreeMap<>();'
  },
  {
    label: 'treeset',
    detail: 'Emmet: TreeSet<T> sorted set',
    documentation: 'Create an ordered O(log N) TreeSet.',
    insertText: 'TreeSet<${1:Integer}> ${2:ts} = new TreeSet<>();'
  },
  {
    label: 'bigint',
    detail: 'Emmet: BigInteger variable',
    documentation: 'Create an arbitrary-precision BigInteger.',
    insertText: 'BigInteger ${1:bi} = BigInteger.valueOf(${2:0});'
  },
  {
    label: 'adjlist',
    detail: 'Emmet: Graph adjacency list',
    documentation: 'Initialize List<List<Integer>> adjacency list for n vertices.',
    insertText: 'List<List<Integer>> ${1:adj} = new ArrayList<>();\nfor (int i = 0; i < ${2:n}; i++) {\n\t${1:adj}.add(new ArrayList<>());\n}'
  },
  {
    label: 'twoarr',
    detail: 'Emmet: Read 2 arrays line-by-line (no n)',
    documentation: 'Reads two space-separated arrays from Line 1 & Line 2 without size n.',
    insertText: 'Scanner s1 = new Scanner(sc.nextLine());\nList<Integer> ${1:a} = new ArrayList<>();\nwhile (s1.hasNextInt()) ${1:a}.add(s1.nextInt());\nScanner s2 = new Scanner(sc.nextLine());\nList<Integer> ${2:b} = new ArrayList<>();\nwhile (s2.hasNextInt()) ${2:b}.add(s2.nextInt());'
  },
  {
    label: 'matrixdyn',
    detail: 'Emmet: Read 2D matrix dynamically (no r, c)',
    documentation: 'Reads all matrix rows line-by-line from STDIN.',
    insertText: 'List<int[]> ${1:rows} = new ArrayList<>();\nwhile (sc.hasNextLine()) {\n\tString ln = sc.nextLine().trim();\n\tif (ln.isEmpty()) continue;\n\tScanner ls = new Scanner(ln);\n\tList<Integer> r = new ArrayList<>();\n\twhile (ls.hasNextInt()) r.add(ls.nextInt());\n\t${1:rows}.add(r.stream().mapToInt(i -> i).toArray());\n}'
  },
  {
    label: 'binsearch',
    detail: 'Emmet: Binary Search template',
    documentation: 'Standard O(log N) binary search over sorted int[] array.',
    insertText: 'int lo = 0, hi = ${1:arr}.length - 1, ans = -1;\nwhile (lo <= hi) {\n\tint mid = lo + (hi - lo) / 2;\n\tif (${1:arr}[mid] == ${2:target}) { ans = mid; break; }\n\telse if (${1:arr}[mid] < ${2:target}) lo = mid + 1;\n\telse hi = mid - 1;\n}'
  },
  {
    label: 'bfs',
    detail: 'Emmet: BFS Graph Traversal',
    documentation: 'Breadth-First Search using ArrayDeque queue.',
    insertText: 'Queue<Integer> q = new ArrayDeque<>();\nboolean[] vis = new boolean[${1:n}];\nq.offer(${2:start});\nvis[${2:start}] = true;\nwhile (!q.isEmpty()) {\n\tint u = q.poll();\n\tfor (int v : ${3:adj}.get(u)) {\n\t\tif (!vis[v]) { vis[v] = true; q.offer(v); }\n\t}\n}'
  },
  {
    label: 'pair',
    detail: 'Emmet: static class Pair helper',
    documentation: 'Declare a static Pair(first, second) DSA helper class.',
    insertText: 'static class Pair {\n\tint first, second;\n\tPair(int first, int second) { this.first = first; this.second = second; }\n}'
  },
  {
    label: 'treenode',
    detail: 'Emmet: static class TreeNode',
    documentation: 'Declare a binary tree TreeNode helper class.',
    insertText: 'static class TreeNode {\n\tint val;\n\tTreeNode left, right;\n\tTreeNode(int val) { this.val = val; }\n}'
  },
  {
    label: 'listnode',
    detail: 'Emmet: static class ListNode',
    documentation: 'Declare a singly linked list ListNode helper class.',
    insertText: 'static class ListNode {\n\tint val;\n\tListNode next;\n\tListNode(int val) { this.val = val; }\n}'
  }
];

const STATIC_MEMBER_MAP = {
  Arrays: [
    ['sort', 'sort(${1:arr})', 'void — Sorts array ascending in O(N log N)'],
    ['sort(range)', 'sort(${1:arr}, ${2:fromIndex}, ${3:toIndex})', 'void — Sorts subarray [fromIndex, toIndex)'],
    ['sort(cmp)', 'sort(${1:arr}, ${2:Comparator})', 'void — Sorts object array with custom comparator'],
    ['fill', 'fill(${1:arr}, ${2:val})', 'void — Fills array with constant value'],
    ['copyOf', 'copyOf(${1:arr}, ${2:newLength})', 'T[] — Returns resized copy of array'],
    ['copyOfRange', 'copyOfRange(${1:arr}, ${2:from}, ${3:to})', 'T[] — Slice subarray [from, to)'],
    ['binarySearch', 'binarySearch(${1:arr}, ${2:key})', 'int — Binary search sorted array'],
    ['asList', 'asList(${1:elements})', 'List<T> — Fixed-size list backed by array'],
    ['equals', 'equals(${1:a}, ${2:b})', 'boolean — Element-wise array equality'],
    ['mismatch', 'mismatch(${1:a}, ${2:b})', 'int — First index where arrays differ (-1 if equal)'],
    ['toString', 'toString(${1:arr})', 'String — Printable array string'],
    ['deepToString', 'deepToString(${1:matrix})', 'String — Printable 2D/nested array'],
    ['stream', 'stream(${1:arr})', 'IntStream/Stream — Stream over array (supports .sum(), .max(), .min())']
  ],
  Collections: [
    ['sort', 'sort(${1:list})', 'void — Sorts list in natural order'],
    ['sort(cmp)', 'sort(${1:list}, ${2:Collections.reverseOrder()})', 'void — Sorts list with comparator'],
    ['reverse', 'reverse(${1:list})', 'void — Reverses list in-place'],
    ['reverseOrder', 'reverseOrder()', 'Comparator — Descending comparator'],
    ['min', 'min(${1:coll})', 'T — Minimum element'],
    ['max', 'max(${1:coll})', 'T — Maximum element'],
    ['frequency', 'frequency(${1:coll}, ${2:obj})', 'int — Count occurrences'],
    ['swap', 'swap(${1:list}, ${2:i}, ${3:j})', 'void — Swap two indices in list'],
    ['rotate', 'rotate(${1:list}, ${2:distance})', 'void — Rotate elements cyclically'],
    ['disjoint', 'disjoint(${1:c1}, ${2:c2})', 'boolean — True if collections share no elements'],
    ['binarySearch', 'binarySearch(${1:list}, ${2:key})', 'int — Binary search sorted list'],
    ['fill', 'fill(${1:list}, ${2:val})', 'void — Replace all elements'],
    ['nCopies', 'nCopies(${1:n}, ${2:val})', 'List<T> — Immutable list of n copies']
  ],
  Math: [
    ['max', 'max(${1:a}, ${2:b})', 'Returns greater of two numbers'],
    ['min', 'min(${1:a}, ${2:b})', 'Returns smaller of two numbers'],
    ['abs', 'abs(${1:x})', 'Absolute value'],
    ['pow', 'pow(${1:a}, ${2:b})', 'double — a raised to power b'],
    ['sqrt', 'sqrt(${1:x})', 'double — Square root'],
    ['cbrt', 'cbrt(${1:x})', 'double — Cube root'],
    ['floor', 'floor(${1:x})', 'double — Largest integer <= x'],
    ['ceil', 'ceil(${1:x})', 'double — Smallest integer >= x'],
    ['round', 'round(${1:x})', 'long/int — Nearest integer'],
    ['signum', 'signum(${1:x})', 'double/float — Sign (-1, 0, or 1)'],
    ['hypot', 'hypot(${1:x}, ${2:y})', 'double — sqrt(x^2 + y^2) without overflow'],
    ['addExact', 'addExact(${1:x}, ${2:y})', 'int/long — Sum throwing ArithmeticException on overflow'],
    ['multiplyExact', 'multiplyExact(${1:x}, ${2:y})', 'int/long — Product checking overflow'],
    ['log', 'log(${1:x})', 'double — Natural logarithm'],
    ['log10', 'log10(${1:x})', 'double — Base-10 logarithm'],
    ['PI', 'PI', 'double — 3.141592653589793']
  ],
  System: [
    ['out.println', 'out.println(${1:});', 'Print line to STDOUT'],
    ['out.print', 'out.print(${1:});', 'Print to STDOUT without newline'],
    ['out.printf', 'out.printf("${1:%s}%n", ${2:});', 'Formatted STDOUT print'],
    ['err.println', 'err.println(${1:});', 'Print line to STDERR'],
    ['arraycopy', 'arraycopy(${1:src}, ${2:srcPos}, ${3:dest}, ${4:destPos}, ${5:len})', 'Fast native array copy'],
    ['currentTimeMillis', 'currentTimeMillis()', 'long — Current epoch millis'],
    ['nanoTime', 'nanoTime()', 'long — High-resolution timer in ns']
  ],
  'System.out': [
    ['println', 'println(${1:});', 'Print line to STDOUT'],
    ['print', 'print(${1:});', 'Print without newline'],
    ['printf', 'printf("${1:%s}%n", ${2:});', 'Formatted print']
  ],
  Integer: [
    ['parseInt', 'parseInt(${1:s})', 'int — Parse decimal string to int'],
    ['valueOf', 'valueOf(${1:s})', 'Integer — Boxed Integer from string/int'],
    ['toString', 'toString(${1:n})', 'String — Convert int to string'],
    ['toBinaryString', 'toBinaryString(${1:n})', 'String — Unsigned binary representation'],
    ['bitCount', 'bitCount(${1:n})', 'int — Count set 1-bits (popcount)'],
    ['highestOneBit', 'highestOneBit(${1:n})', 'int — Highest set bit mask'],
    ['compare', 'compare(${1:x}, ${2:y})', 'int — Compare two ints cleanly'],
    ['MAX_VALUE', 'MAX_VALUE', 'int — 2^31 - 1 (2147483647)'],
    ['MIN_VALUE', 'MIN_VALUE', 'int — -2^31 (-2147483648)']
  ],
  Long: [
    ['parseLong', 'parseLong(${1:s})', 'long — Parse decimal string to long'],
    ['valueOf', 'valueOf(${1:s})', 'Long — Boxed Long'],
    ['toBinaryString', 'toBinaryString(${1:n})', 'String — Unsigned binary string'],
    ['bitCount', 'bitCount(${1:n})', 'int — Count set 1-bits'],
    ['compare', 'compare(${1:x}, ${2:y})', 'int — Safe long comparison'],
    ['MAX_VALUE', 'MAX_VALUE', 'long — 2^63 - 1'],
    ['MIN_VALUE', 'MIN_VALUE', 'long — -2^63']
  ],
  Character: [
    ['isDigit', 'isDigit(${1:ch})', 'boolean — True if digit character'],
    ['isLetter', 'isLetter(${1:ch})', 'boolean — True if alphabetic letter'],
    ['isLetterOrDigit', 'isLetterOrDigit(${1:ch})', 'boolean — Alphanumeric check'],
    ['isWhitespace', 'isWhitespace(${1:ch})', 'boolean — Space/tab/newline check'],
    ['isUpperCase', 'isUpperCase(${1:ch})', 'boolean — Uppercase check'],
    ['isLowerCase', 'isLowerCase(${1:ch})', 'boolean — Lowercase check'],
    ['toLowerCase', 'toLowerCase(${1:ch})', 'char — Convert to lowercase'],
    ['toUpperCase', 'toUpperCase(${1:ch})', 'char — Convert to uppercase'],
    ['getNumericValue', 'getNumericValue(${1:ch})', 'int — Numeric value of digit char']
  ],
  String: [
    ['valueOf', 'valueOf(${1:val})', 'String — Convert value to String'],
    ['join', 'join("${1:, }", ${2:elements})', 'String — Join elements with delimiter'],
    ['format', 'format("${1:%s}", ${2:arg})', 'String — Format string'],
    ['copyValueOf', 'copyValueOf(${1:charArr})', 'String — Build String from char[]']
  ],
  Double: [
    ['parseDouble', 'parseDouble(${1:s})', 'double — Parse decimal string to double'],
    ['valueOf', 'valueOf(${1:s})', 'Double — Boxed Double from String/double'],
    ['compare', 'compare(${1:a}, ${2:b})', 'int — Safe floating-point comparison'],
    ['isNaN', 'isNaN(${1:v})', 'boolean — True if Not-a-Number'],
    ['isFinite', 'isFinite(${1:v})', 'boolean — True if finite'],
    ['MAX_VALUE', 'MAX_VALUE', 'double — Largest positive finite value']
  ],
  Boolean: [
    ['parseBoolean', 'parseBoolean(${1:s})', 'boolean — True if string equalsIgnoreCase("true")'],
    ['valueOf', 'valueOf(${1:s})', 'Boolean — Boxed Boolean'],
    ['compare', 'compare(${1:a}, ${2:b})', 'int — Compare two booleans'],
    ['TRUE', 'TRUE', 'Boolean — Canonical TRUE object'],
    ['FALSE', 'FALSE', 'Boolean — Canonical FALSE object']
  ],
  BigInteger: [
    ['valueOf', 'valueOf(${1:longVal})', 'BigInteger — Create BigInteger from long'],
    ['ZERO', 'ZERO', 'BigInteger — Constant 0'],
    ['ONE', 'ONE', 'BigInteger — Constant 1'],
    ['TEN', 'TEN', 'BigInteger — Constant 10']
  ],
  Objects: [
    ['equals', 'equals(${1:a}, ${2:b})', 'boolean — Null-safe object equality'],
    ['hash', 'hash(${1:values})', 'int — Generate combined hash code'],
    ['isNull', 'isNull(${1:obj})', 'boolean — Null check predicate'],
    ['nonNull', 'nonNull(${1:obj})', 'boolean — Non-null check predicate']
  ]
};

const INSTANCE_TYPE_METHODS = {
  Scanner: [
    ['nextInt', 'nextInt()', 'int — Read next integer'],
    ['nextLong', 'nextLong()', 'long — Read next long'],
    ['nextDouble', 'nextDouble()', 'double — Read next double'],
    ['nextFloat', 'nextFloat()', 'float — Read next float'],
    ['next', 'next()', 'String — Read next word token'],
    ['nextLine', 'nextLine()', 'String — Read rest of current line'],
    ['hasNext', 'hasNext()', 'boolean — True if another token exists'],
    ['hasNextInt', 'hasNextInt()', 'boolean — True if next token is an int'],
    ['hasNextLong', 'hasNextLong()', 'boolean — True if next token is a long'],
    ['hasNextDouble', 'hasNextDouble()', 'boolean — True if next token is a double'],
    ['hasNextLine', 'hasNextLine()', 'boolean — True if another line exists'],
    ['useDelimiter', 'useDelimiter("${1:\\\\s+}")', 'Scanner — Set custom token delimiter'],
    ['close', 'close()', 'void — Close scanner']
  ],
  BufferedReader: [
    ['readLine', 'readLine()', 'String — Read a full line of text'],
    ['read', 'read()', 'int — Read single character'],
    ['ready', 'ready()', 'boolean — Stream ready check'],
    ['close', 'close()', 'void — Close reader']
  ],
  StringTokenizer: [
    ['nextToken', 'nextToken()', 'String — Return next token'],
    ['hasMoreTokens', 'hasMoreTokens()', 'boolean — Check remaining tokens'],
    ['countTokens', 'countTokens()', 'int — Remaining token count']
  ],
  String: [
    ['length', 'length()', 'int — Length of string'],
    ['charAt', 'charAt(${1:i})', 'char — Character at index i'],
    ['substring(start)', 'substring(${1:start})', 'String — Substring from start to end'],
    ['substring', 'substring(${1:start}, ${2:end})', 'String — Substring [start, end)'],
    ['indexOf', 'indexOf(${1:str})', 'int — First index of match (-1 if none)'],
    ['indexOf(from)', 'indexOf(${1:str}, ${2:fromIndex})', 'int — First match starting at index'],
    ['lastIndexOf', 'lastIndexOf(${1:str})', 'int — Last index of match'],
    ['contains', 'contains(${1:seq})', 'boolean — Substring check'],
    ['equals', 'equals(${1:other})', 'boolean — Value equality check'],
    ['equalsIgnoreCase', 'equalsIgnoreCase(${1:other})', 'boolean — Case-insensitive equality'],
    ['compareTo', 'compareTo(${1:other})', 'int — Lexicographical comparison'],
    ['compareToIgnoreCase', 'compareToIgnoreCase(${1:other})', 'int — Case-insensitive comparison'],
    ['toCharArray', 'toCharArray()', 'char[] — Convert string to char array'],
    ['split', 'split("${1:\\\\s+}")', 'String[] — Split by regex'],
    ['trim', 'trim()', 'String — Strip leading/trailing ASCII whitespace'],
    ['strip', 'strip()', 'String — Strip Unicode whitespace (Java 11+)'],
    ['repeat', 'repeat(${1:count})', 'String — Repeat string count times (Java 11+)'],
    ['toLowerCase', 'toLowerCase()', 'String — Lowercase copy'],
    ['toUpperCase', 'toUpperCase()', 'String — Uppercase copy'],
    ['replace', 'replace(${1:target}, ${2:replacement})', 'String — Replace characters/substrings'],
    ['replaceAll', 'replaceAll("${1:regex}", "${2:replacement}")', 'String — Regex replace all matches'],
    ['matches', 'matches("${1:regex}")', 'boolean — Full regex match'],
    ['startsWith', 'startsWith(${1:prefix})', 'boolean — Prefix check'],
    ['endsWith', 'endsWith(${1:suffix})', 'boolean — Suffix check'],
    ['chars', 'chars()', 'IntStream — Stream of UTF-16 code units'],
    ['isEmpty', 'isEmpty()', 'boolean — True if length() == 0'],
    ['isBlank', 'isBlank()', 'boolean — True if empty or whitespace only']
  ],
  StringBuilder: [
    ['append', 'append(${1:val})', 'StringBuilder — Append text/primitive'],
    ['insert', 'insert(${1:offset}, ${2:val})', 'StringBuilder — Insert at offset'],
    ['deleteCharAt', 'deleteCharAt(${1:index})', 'StringBuilder — Remove char at index'],
    ['delete', 'delete(${1:start}, ${2:end})', 'StringBuilder — Remove range [start, end)'],
    ['replace', 'replace(${1:start}, ${2:end}, ${3:str})', 'StringBuilder — Replace range with str'],
    ['reverse', 'reverse()', 'StringBuilder — Reverse characters in-place'],
    ['charAt', 'charAt(${1:index})', 'char — Character at index'],
    ['setCharAt', 'setCharAt(${1:index}, ${2:ch})', 'void — Mutate character at index'],
    ['setLength', 'setLength(${1:newLen})', 'void — Truncate or clear builder (setLength(0))'],
    ['indexOf', 'indexOf(${1:str})', 'int — First match index (-1 if absent)'],
    ['length', 'length()', 'int — Current character length'],
    ['isEmpty', 'isEmpty()', 'boolean — True if empty (Java 15+)'],
    ['substring', 'substring(${1:start}, ${2:end})', 'String — Extract substring'],
    ['toString', 'toString()', 'String — Final immutable String']
  ],
  List: [
    ['add', 'add(${1:val})', 'boolean — Append element'],
    ['add(index)', 'add(${1:index}, ${2:val})', 'void — Insert element at index'],
    ['addAll', 'addAll(${1:collection})', 'boolean — Append all elements'],
    ['get', 'get(${1:index})', 'E — Element at index'],
    ['getFirst', 'getFirst()', 'E — First element (Java 21)'],
    ['getLast', 'getLast()', 'E — Last element (Java 21)'],
    ['set', 'set(${1:index}, ${2:val})', 'E — Replace element at index'],
    ['remove', 'remove(${1:indexOrObj})', 'Remove by index or value'],
    ['removeIf', 'removeIf(${1:x -> condition})', 'boolean — Remove matching elements'],
    ['size', 'size()', 'int — Number of elements'],
    ['isEmpty', 'isEmpty()', 'boolean — Empty check'],
    ['contains', 'contains(${1:val})', 'boolean — Linear search membership'],
    ['containsAll', 'containsAll(${1:collection})', 'boolean — Subset membership check'],
    ['indexOf', 'indexOf(${1:val})', 'int — Index of first match'],
    ['clear', 'clear()', 'void — Remove all elements'],
    ['sort', 'sort(${1:(a, b) -> a - b})', 'void — Sort list with comparator or natural order'],
    ['reversed', 'reversed()', 'List<E> — Reversed view (Java 21)'],
    ['subList', 'subList(${1:from}, ${2:to})', 'List<E> — View [from, to)'],
    ['toArray', 'toArray()', 'Object[] — Convert to array']
  ],
  Map: [
    ['put', 'put(${1:key}, ${2:val})', 'V — Insert or overwrite key-value'],
    ['get', 'get(${1:key})', 'V — Get value or null'],
    ['getOrDefault', 'getOrDefault(${1:key}, ${2:defaultVal})', 'V — Get value or default'],
    ['containsKey', 'containsKey(${1:key})', 'boolean — Key exists in map'],
    ['containsValue', 'containsValue(${1:val})', 'boolean — Value exists in map'],
    ['putIfAbsent', 'putIfAbsent(${1:key}, ${2:val})', 'V — Insert only if key absent'],
    ['computeIfAbsent', 'computeIfAbsent(${1:key}, k -> ${2:new ArrayList<>()})', 'V — Compute & store missing key'],
    ['merge', 'merge(${1:key}, ${2:1}, Integer::sum)', 'V — Increment or merge frequency'],
    ['remove', 'remove(${1:key})', 'V — Remove key'],
    ['keySet', 'keySet()', 'Set<K> — All keys'],
    ['values', 'values()', 'Collection<V> — All values'],
    ['entrySet', 'entrySet()', 'Set<Map.Entry<K,V>> — Key-value pairs'],
    ['size', 'size()', 'int — Entry count'],
    ['isEmpty', 'isEmpty()', 'boolean — Empty check'],
    ['clear', 'clear()', 'void — Remove all entries']
  ],
  TreeMap: [
    ['firstKey', 'firstKey()', 'K — Smallest key in O(log N)'],
    ['lastKey', 'lastKey()', 'K — Largest key in O(log N)'],
    ['floorKey', 'floorKey(${1:key})', 'K — Greatest key <= target (or null)'],
    ['ceilingKey', 'ceilingKey(${1:key})', 'K — Least key >= target (or null)'],
    ['lowerKey', 'lowerKey(${1:key})', 'K — Greatest key < target (or null)'],
    ['higherKey', 'higherKey(${1:key})', 'K — Least key > target (or null)'],
    ['pollFirstEntry', 'pollFirstEntry()', 'Map.Entry — Remove & return smallest key entry'],
    ['pollLastEntry', 'pollLastEntry()', 'Map.Entry — Remove & return largest key entry'],
    ['put', 'put(${1:key}, ${2:val})', 'V — Insert or overwrite key-value'],
    ['getOrDefault', 'getOrDefault(${1:key}, ${2:defaultVal})', 'V — Get value or default'],
    ['containsKey', 'containsKey(${1:key})', 'boolean — Key exists check'],
    ['remove', 'remove(${1:key})', 'V — Remove key'],
    ['entrySet', 'entrySet()', 'Set<Map.Entry<K,V>> — Sorted entries'],
    ['size', 'size()', 'int — Entry count']
  ],
  MapEntry: [
    ['getKey', 'getKey()', 'K — Entry key'],
    ['getValue', 'getValue()', 'V — Entry value'],
    ['setValue', 'setValue(${1:val})', 'V — Update entry value']
  ],
  Set: [
    ['add', 'add(${1:val})', 'boolean — Insert if not present'],
    ['remove', 'remove(${1:val})', 'boolean — Remove element'],
    ['contains', 'contains(${1:val})', 'boolean — O(1)/O(log N) membership'],
    ['size', 'size()', 'int — Element count'],
    ['isEmpty', 'isEmpty()', 'boolean — Empty check'],
    ['clear', 'clear()', 'void — Remove all elements'],
    ['addAll', 'addAll(${1:other})', 'boolean — Set union'],
    ['retainAll', 'retainAll(${1:other})', 'boolean — Set intersection'],
    ['removeAll', 'removeAll(${1:other})', 'boolean — Set difference']
  ],
  TreeSet: [
    ['first', 'first()', 'E — Smallest element in O(log N)'],
    ['last', 'last()', 'E — Largest element in O(log N)'],
    ['floor', 'floor(${1:val})', 'E — Greatest element <= val (or null)'],
    ['ceiling', 'ceiling(${1:val})', 'E — Least element >= val (or null)'],
    ['lower', 'lower(${1:val})', 'E — Greatest element < val (or null)'],
    ['higher', 'higher(${1:val})', 'E — Least element > val (or null)'],
    ['pollFirst', 'pollFirst()', 'E — Remove & return smallest'],
    ['pollLast', 'pollLast()', 'E — Remove & return largest'],
    ['add', 'add(${1:val})', 'boolean — Insert element'],
    ['contains', 'contains(${1:val})', 'boolean — Membership check'],
    ['remove', 'remove(${1:val})', 'boolean — Remove element'],
    ['size', 'size()', 'int — Element count']
  ],
  Deque: [
    ['push', 'push(${1:val})', 'void — Push to stack top'],
    ['pop', 'pop()', 'E — Pop and return stack top'],
    ['peek', 'peek()', 'E — Inspect top/head without removing'],
    ['offer', 'offer(${1:val})', 'boolean — Enqueue at tail'],
    ['poll', 'poll()', 'E — Dequeue head (null if empty)'],
    ['addLast', 'addLast(${1:val})', 'void — Append at tail'],
    ['addFirst', 'addFirst(${1:val})', 'void — Insert at head'],
    ['peekFirst', 'peekFirst()', 'E — Inspect front without removing'],
    ['peekLast', 'peekLast()', 'E — Inspect back without removing'],
    ['pollFirst', 'pollFirst()', 'E — Remove head'],
    ['pollLast', 'pollLast()', 'E — Remove tail'],
    ['isEmpty', 'isEmpty()', 'boolean — Empty check'],
    ['size', 'size()', 'int — Element count']
  ],
  Stack: [
    ['push', 'push(${1:val})', 'E — Push onto stack'],
    ['pop', 'pop()', 'E — Pop top element'],
    ['peek', 'peek()', 'E — Peek top without removing'],
    ['empty', 'empty()', 'boolean — True if stack has no items'],
    ['isEmpty', 'isEmpty()', 'boolean — Empty check'],
    ['search', 'search(${1:obj})', 'int — 1-based distance from top (-1 if absent)'],
    ['size', 'size()', 'int — Element count']
  ],
  Queue: [
    ['offer', 'offer(${1:val})', 'boolean — Enqueue element'],
    ['poll', 'poll()', 'E — Remove & return head (null if empty)'],
    ['peek', 'peek()', 'E — Inspect head without removing'],
    ['add', 'add(${1:val})', 'boolean — Enqueue element'],
    ['remove', 'remove(${1:obj})', 'boolean — Remove object'],
    ['contains', 'contains(${1:obj})', 'boolean — Contains check'],
    ['clear', 'clear()', 'void — Clear queue/heap'],
    ['isEmpty', 'isEmpty()', 'boolean — Empty check'],
    ['size', 'size()', 'int — Element count']
  ],
  BigInteger: [
    ['add', 'add(${1:other})', 'BigInteger — Sum'],
    ['subtract', 'subtract(${1:other})', 'BigInteger — Difference'],
    ['multiply', 'multiply(${1:other})', 'BigInteger — Product'],
    ['divide', 'divide(${1:other})', 'BigInteger — Integer quotient'],
    ['mod', 'mod(${1:modulus})', 'BigInteger — Non-negative modulo'],
    ['gcd', 'gcd(${1:other})', 'BigInteger — Greatest common divisor'],
    ['pow', 'pow(${1:exponent})', 'BigInteger — Power'],
    ['modPow', 'modPow(${1:exp}, ${2:mod})', 'BigInteger — Modular exponentiation'],
    ['compareTo', 'compareTo(${1:other})', 'int — Comparison (-1, 0, 1)'],
    ['intValue', 'intValue()', 'int — Convert to int'],
    ['longValue', 'longValue()', 'long — Convert to long'],
    ['toString', 'toString()', 'String — Decimal representation']
  ],
  Wrapper: [
    ['intValue', 'intValue()', 'int — Primitive int value'],
    ['longValue', 'longValue()', 'long — Primitive long value'],
    ['doubleValue', 'doubleValue()', 'double — Primitive double value'],
    ['compareTo', 'compareTo(${1:other})', 'int — Compare wrapped values'],
    ['equals', 'equals(${1:other})', 'boolean — Value equality check'],
    ['toString', 'toString()', 'String — String representation']
  ],
  IntStream: [
    ['sum', 'sum()', 'int — Sum of elements'],
    ['max', 'max()', 'OptionalInt — Maximum element (.getAsInt())'],
    ['min', 'min()', 'OptionalInt — Minimum element (.getAsInt())'],
    ['average', 'average()', 'OptionalDouble — Arithmetic mean (.getAsDouble())'],
    ['count', 'count()', 'long — Number of elements'],
    ['distinct', 'distinct()', 'IntStream — Unique elements stream'],
    ['sorted', 'sorted()', 'IntStream — Sorted elements stream'],
    ['boxed', 'boxed()', 'Stream<Integer> — Box primitives to Integer'],
    ['toArray', 'toArray()', 'int[] — Collect back to int[]']
  ],
  Array: [
    ['length', 'length', 'int — Fixed length of the array']
  ]
};

const TYPE_ALIAS_TO_FAMILY = {
  Scanner: 'Scanner',
  BufferedReader: 'BufferedReader',
  StringTokenizer: 'StringTokenizer',
  String: 'String',
  StringBuilder: 'StringBuilder',
  StringBuffer: 'StringBuilder',
  List: 'List',
  ArrayList: 'List',
  LinkedList: 'List',
  Map: 'Map',
  HashMap: 'Map',
  LinkedHashMap: 'Map',
  TreeMap: 'TreeMap',
  NavigableMap: 'TreeMap',
  'Map.Entry': 'MapEntry',
  Entry: 'MapEntry',
  Set: 'Set',
  HashSet: 'Set',
  LinkedHashSet: 'Set',
  TreeSet: 'TreeSet',
  NavigableSet: 'TreeSet',
  Stack: 'Stack',
  Deque: 'Deque',
  ArrayDeque: 'Deque',
  Queue: 'Queue',
  PriorityQueue: 'Queue',
  BigInteger: 'BigInteger',
  BigDecimal: 'BigInteger',
  Integer: 'Wrapper',
  Long: 'Wrapper',
  Double: 'Wrapper',
  Float: 'Wrapper',
  Boolean: 'Wrapper',
  Character: 'Wrapper'
};

const VAR_NAME_HINTS = {
  sc: 'Scanner',
  scanner: 'Scanner',
  br: 'BufferedReader',
  st: 'Deque',
  stack: 'Deque',
  dq: 'Deque',
  deque: 'Deque',
  s: 'String',
  str: 'String',
  sb: 'StringBuilder',
  map: 'Map',
  hm: 'Map',
  mp: 'Map',
  freq: 'Map',
  tm: 'TreeMap',
  treemap: 'TreeMap',
  entry: 'MapEntry',
  e: 'MapEntry',
  set: 'Set',
  hs: 'Set',
  seen: 'Set',
  ts: 'TreeSet',
  treeset: 'TreeSet',
  list: 'List',
  ans: 'List',
  res: 'List',
  q: 'Queue',
  queue: 'Queue',
  pq: 'Queue',
  heap: 'Queue',
  bi: 'BigInteger',
  arr: 'Array',
  nums: 'Array'
};

const JAVA_CLASSES_AND_IMPORTS = [
  'ArrayList', 'HashMap', 'HashSet', 'TreeMap', 'TreeSet', 'LinkedList', 'LinkedHashMap', 'LinkedHashSet',
  'ArrayDeque', 'PriorityQueue', 'Stack', 'Deque', 'Queue', 'List', 'Map', 'Set', 'Map.Entry',
  'StringBuilder', 'StringTokenizer', 'BufferedReader', 'InputStreamReader',
  'Scanner', 'Arrays', 'Collections', 'Comparator', 'Math', 'Integer', 'Long', 'Double', 'Boolean',
  'Character', 'String', 'Objects', 'BigInteger', 'BigDecimal', 'IntStream', 'Collectors'
];

export const inferChainedCallFamily = (expr = '') => {
  const clean = String(expr || '').trim();
  if (!clean) return null;
  if (/Arrays\.stream\s*\([^)]*\)$/.test(clean)) return 'IntStream';
  if (/\.chars\s*\(\s*\)$/.test(clean)) return 'IntStream';
  if (/\.toString\s*\(\s*\)$/.test(clean) || /\.trim\s*\(\s*\)$/.test(clean) || /\.strip\s*\(\s*\)$/.test(clean) || /\bnext(?:Line)?\s*\(\s*\)$/.test(clean) || /\.readLine\s*\(\s*\)$/.test(clean) || /\.nextToken\s*\(\s*\)$/.test(clean)) {
    return 'String';
  }
  if (/\.keySet\s*\(\s*\)$/.test(clean) || /\.entrySet\s*\(\s*\)$/.test(clean)) return 'Set';
  if (/\.toCharArray\s*\(\s*\)$/.test(clean) || /\.split\s*\([^)]*\)$/.test(clean) || /\.toArray\s*\(\s*\)$/.test(clean)) {
    return 'Array';
  }
  return null;
};

export const inferReceiverFamily = (codeText, receiverName) => {
  if (!receiverName) return null;
  const trimmed = String(receiverName).trim();
  if (STATIC_MEMBER_MAP[trimmed]) return null; // Handled directly by STATIC_MEMBER_MAP

  const chained = inferChainedCallFamily(trimmed);
  if (chained) return chained;

  const escaped = trimmed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // Detect array declarations like `int[] nums`, `char[][] grid`, `int nums[]`
  const arrRegex = new RegExp(`\\b(?:int|long|double|float|char|boolean|byte|short|String|Integer|Long)\\s*(?:\\[\\s*\\])+\\s*${escaped}\\b`);
  if (arrRegex.test(codeText)) return 'Array';

  // Support Java 10+ `var x = new TreeMap<>();` inference
  const varNewRegex = new RegExp(`\\bvar\\s+${escaped}\\s*=\\s*new\\s+(ArrayList|LinkedList|HashMap|TreeMap|LinkedHashMap|HashSet|TreeSet|LinkedHashSet|ArrayDeque|PriorityQueue|Stack|StringBuilder|StringBuffer|Scanner|BigInteger|BigDecimal)\\b`);
  const varNewMatch = codeText.match(varNewRegex);
  if (varNewMatch && TYPE_ALIAS_TO_FAMILY[varNewMatch[1]]) {
    return TYPE_ALIAS_TO_FAMILY[varNewMatch[1]];
  }

  // Detect typed variable declarations, parameters, and enhanced-for loop variables (including Map.Entry)
  const typeNames = Object.keys(TYPE_ALIAS_TO_FAMILY)
    .sort((a, b) => b.length - a.length)
    .map((k) => k.replace('.', '\\.'))
    .join('|');
  const declRegex = new RegExp(
    `\\b(${typeNames})(?:\\s*<[^;{}()]*>)?\\s+(?:[a-zA-Z_][a-zA-Z0-9_]*\\s*,\\s*)*${escaped}\\b`
  );
  const match = codeText.match(declRegex);
  if (match && TYPE_ALIAS_TO_FAMILY[match[1]]) {
    return TYPE_ALIAS_TO_FAMILY[match[1]];
  }

  // Fallback on common variable naming conventions
  return VAR_NAME_HINTS[trimmed.toLowerCase()] || null;
};

/**
 * Registers Java Emmet snippets & inbuilt Java standard library IntelliSense
 * on a Monaco editor instance. Returns the disposable to clean up on unmount.
 */
export const registerJavaIdeCompletions = (monaco) => {
  if (!monaco?.languages?.registerCompletionItemProvider) return { dispose: () => {} };

  return monaco.languages.registerCompletionItemProvider('java', {
    triggerCharacters: ['.', '>'],
    provideCompletionItems: (model, position) => {
      const wordInfo = model.getWordUntilPosition(position);
      const range = {
        startLineNumber: position.lineNumber,
        endLineNumber: position.lineNumber,
        startColumn: wordInfo.startColumn,
        endColumn: wordInfo.endColumn
      };

      const linePrefix = model.getLineContent(position.lineNumber).slice(0, position.column - 1);
      const dotMatch = linePrefix.match(/([a-zA-Z_][a-zA-Z0-9_]*(?:\([^)]*\))?(?:\.[a-zA-Z_][a-zA-Z0-9_]*(?:\([^)]*\))?)*)\.\s*[a-zA-Z0-9_]*$/);

      // 1. Member / Static Method Completion after '.'
      if (dotMatch) {
        const receiver = dotMatch[1];
        const staticMethods = STATIC_MEMBER_MAP[receiver];
        if (staticMethods) {
          return {
            suggestions: staticMethods.map(([label, insertText, documentation], idx) => ({
              label,
              kind: monaco.languages.CompletionItemKind.Function,
              insertText,
              insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
              detail: `${receiver}.${label}`,
              documentation,
              sortText: `00_${String(idx).padStart(2, '0')}`,
              range
            }))
          };
        }

        const codeText = model.getValue();
        const family = inferReceiverFamily(codeText, receiver);
        const memberRows = family && INSTANCE_TYPE_METHODS[family]
          ? INSTANCE_TYPE_METHODS[family]
          : [
              ...INSTANCE_TYPE_METHODS.String.slice(0, 6),
              ...INSTANCE_TYPE_METHODS.List.slice(0, 5),
              ...INSTANCE_TYPE_METHODS.Map.slice(0, 5),
              ...INSTANCE_TYPE_METHODS.Deque.slice(0, 4),
              ...INSTANCE_TYPE_METHODS.Scanner.slice(0, 4)
            ];

        return {
          suggestions: memberRows.map(([label, insertText, documentation], idx) => ({
            label,
            kind: monaco.languages.CompletionItemKind.Method,
            insertText,
            insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
            detail: family ? `${family}.${label}` : `Java Inbuilt (${label})`,
            documentation,
            sortText: `00_${String(idx).padStart(2, '0')}`,
            range
          }))
        };
      }

      const suggestions = [];

      // 2. Java Emmet & Live Templates (top priority)
      JAVA_EMMET_SNIPPETS.forEach((snip, idx) => {
        suggestions.push({
          label: snip.label,
          kind: monaco.languages.CompletionItemKind.Snippet,
          insertText: snip.insertText,
          insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          detail: snip.detail,
          documentation: snip.documentation,
          sortText: `00_${String(idx).padStart(2, '0')}`,
          range
        });
      });

      // 3. Common Inbuilt Java Classes & Utility Static Calls
      JAVA_CLASSES_AND_IMPORTS.forEach((clsName, idx) => {
        suggestions.push({
          label: clsName,
          kind: monaco.languages.CompletionItemKind.Class,
          insertText: clsName,
          detail: `java.util / java.lang (${clsName})`,
          sortText: `01_${String(idx).padStart(2, '0')}`,
          range
        });
      });

      return { suggestions };
    }
  });
};

export { STATIC_MEMBER_MAP, INSTANCE_TYPE_METHODS };
