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
  }
];

const STATIC_MEMBER_MAP = {
  Arrays: [
    ['sort', 'sort(${1:arr})', 'void — Sorts array ascending in O(N log N)'],
    ['fill', 'fill(${1:arr}, ${2:val})', 'void — Fills array with constant value'],
    ['copyOf', 'copyOf(${1:arr}, ${2:newLength})', 'T[] — Returns resized copy of array'],
    ['copyOfRange', 'copyOfRange(${1:arr}, ${2:from}, ${3:to})', 'T[] — Slice subarray [from, to)'],
    ['binarySearch', 'binarySearch(${1:arr}, ${2:key})', 'int — Binary search sorted array'],
    ['asList', 'asList(${1:elements})', 'List<T> — Fixed-size list backed by array'],
    ['equals', 'equals(${1:a}, ${2:b})', 'boolean — Element-wise array equality'],
    ['toString', 'toString(${1:arr})', 'String — Printable array string'],
    ['deepToString', 'deepToString(${1:matrix})', 'String — Printable 2D/nested array'],
    ['stream', 'stream(${1:arr})', 'IntStream/Stream — Stream over array']
  ],
  Collections: [
    ['sort', 'sort(${1:list})', 'void — Sorts list in natural order'],
    ['reverse', 'reverse(${1:list})', 'void — Reverses list in-place'],
    ['reverseOrder', 'reverseOrder()', 'Comparator — Descending comparator'],
    ['min', 'min(${1:coll})', 'T — Minimum element'],
    ['max', 'max(${1:coll})', 'T — Maximum element'],
    ['frequency', 'frequency(${1:coll}, ${2:obj})', 'int — Count occurrences'],
    ['swap', 'swap(${1:list}, ${2:i}, ${3:j})', 'void — Swap two indices in list'],
    ['binarySearch', 'binarySearch(${1:list}, ${2:key})', 'int — Binary search sorted list'],
    ['fill', 'fill(${1:list}, ${2:val})', 'void — Replace all elements']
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
    ['format', 'format("${1:%s}", ${2:arg})', 'String — Format string']
  ]
};

const INSTANCE_TYPE_METHODS = {
  Scanner: [
    ['nextInt', 'nextInt()', 'int — Read next integer'],
    ['nextLong', 'nextLong()', 'long — Read next long'],
    ['nextDouble', 'nextDouble()', 'double — Read next double'],
    ['next', 'next()', 'String — Read next word token'],
    ['nextLine', 'nextLine()', 'String — Read rest of current line'],
    ['hasNext', 'hasNext()', 'boolean — True if another token exists'],
    ['hasNextInt', 'hasNextInt()', 'boolean — True if next token is an int'],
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
    ['substring', 'substring(${1:start}, ${2:end})', 'String — Substring [start, end)'],
    ['indexOf', 'indexOf(${1:str})', 'int — First index of match (-1 if none)'],
    ['lastIndexOf', 'lastIndexOf(${1:str})', 'int — Last index of match'],
    ['contains', 'contains(${1:seq})', 'boolean — Substring check'],
    ['equals', 'equals(${1:other})', 'boolean — Value equality check'],
    ['equalsIgnoreCase', 'equalsIgnoreCase(${1:other})', 'boolean — Case-insensitive equality'],
    ['compareTo', 'compareTo(${1:other})', 'int — Lexicographical comparison'],
    ['toCharArray', 'toCharArray()', 'char[] — Convert string to char array'],
    ['split', 'split("${1:\\\\s+}")', 'String[] — Split by regex'],
    ['trim', 'trim()', 'String — Strip leading/trailing ASCII whitespace'],
    ['strip', 'strip()', 'String — Strip Unicode whitespace (Java 11+)'],
    ['toLowerCase', 'toLowerCase()', 'String — Lowercase copy'],
    ['toUpperCase', 'toUpperCase()', 'String — Uppercase copy'],
    ['replace', 'replace(${1:target}, ${2:replacement})', 'String — Replace characters/substrings'],
    ['startsWith', 'startsWith(${1:prefix})', 'boolean — Prefix check'],
    ['endsWith', 'endsWith(${1:suffix})', 'boolean — Suffix check'],
    ['isEmpty', 'isEmpty()', 'boolean — True if length() == 0'],
    ['isBlank', 'isBlank()', 'boolean — True if empty or whitespace only']
  ],
  StringBuilder: [
    ['append', 'append(${1:val})', 'StringBuilder — Append text/primitive'],
    ['insert', 'insert(${1:offset}, ${2:val})', 'StringBuilder — Insert at offset'],
    ['deleteCharAt', 'deleteCharAt(${1:index})', 'StringBuilder — Remove char at index'],
    ['delete', 'delete(${1:start}, ${2:end})', 'StringBuilder — Remove range [start, end)'],
    ['reverse', 'reverse()', 'StringBuilder — Reverse characters in-place'],
    ['charAt', 'charAt(${1:index})', 'char — Character at index'],
    ['setCharAt', 'setCharAt(${1:index}, ${2:ch})', 'void — Mutate character at index'],
    ['length', 'length()', 'int — Current character length'],
    ['substring', 'substring(${1:start}, ${2:end})', 'String — Extract substring'],
    ['toString', 'toString()', 'String — Final immutable String']
  ],
  List: [
    ['add', 'add(${1:val})', 'boolean — Append element'],
    ['get', 'get(${1:index})', 'E — Element at index'],
    ['set', 'set(${1:index}, ${2:val})', 'E — Replace element at index'],
    ['remove', 'remove(${1:indexOrObj})', 'Remove by index or value'],
    ['size', 'size()', 'int — Number of elements'],
    ['isEmpty', 'isEmpty()', 'boolean — Empty check'],
    ['contains', 'contains(${1:val})', 'boolean — Linear search membership'],
    ['indexOf', 'indexOf(${1:val})', 'int — Index of first match'],
    ['clear', 'clear()', 'void — Remove all elements'],
    ['sort', 'sort(${1:null})', 'void — Sort list with comparator or natural order'],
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
  Set: [
    ['add', 'add(${1:val})', 'boolean — Insert if not present'],
    ['remove', 'remove(${1:val})', 'boolean — Remove element'],
    ['contains', 'contains(${1:val})', 'boolean — O(1)/O(log N) membership'],
    ['size', 'size()', 'int — Element count'],
    ['isEmpty', 'isEmpty()', 'boolean — Empty check'],
    ['clear', 'clear()', 'void — Remove all elements'],
    ['addAll', 'addAll(${1:other})', 'boolean — Set union']
  ],
  Deque: [
    ['push', 'push(${1:val})', 'void — Push to stack top'],
    ['pop', 'pop()', 'E — Pop and return stack top'],
    ['peek', 'peek()', 'E — Inspect top/head without removing'],
    ['offer', 'offer(${1:val})', 'boolean — Enqueue at tail'],
    ['poll', 'poll()', 'E — Dequeue head (null if empty)'],
    ['addLast', 'addLast(${1:val})', 'void — Append at tail'],
    ['addFirst', 'addFirst(${1:val})', 'void — Insert at head'],
    ['pollFirst', 'pollFirst()', 'E — Remove head'],
    ['pollLast', 'pollLast()', 'E — Remove tail'],
    ['isEmpty', 'isEmpty()', 'boolean — Empty check'],
    ['size', 'size()', 'int — Element count']
  ],
  Queue: [
    ['offer', 'offer(${1:val})', 'boolean — Enqueue element'],
    ['poll', 'poll()', 'E — Remove & return head (null if empty)'],
    ['peek', 'peek()', 'E — Inspect head without removing'],
    ['add', 'add(${1:val})', 'boolean — Enqueue element'],
    ['isEmpty', 'isEmpty()', 'boolean — Empty check'],
    ['size', 'size()', 'int — Element count']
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
  TreeMap: 'Map',
  LinkedHashMap: 'Map',
  Set: 'Set',
  HashSet: 'Set',
  TreeSet: 'Set',
  LinkedHashSet: 'Set',
  Stack: 'Deque',
  Deque: 'Deque',
  ArrayDeque: 'Deque',
  Queue: 'Queue',
  PriorityQueue: 'Queue'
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
  set: 'Set',
  hs: 'Set',
  seen: 'Set',
  list: 'List',
  ans: 'List',
  res: 'List',
  q: 'Queue',
  queue: 'Queue',
  pq: 'Queue',
  heap: 'Queue',
  arr: 'Array',
  nums: 'Array'
};

const JAVA_CLASSES_AND_IMPORTS = [
  'ArrayList', 'HashMap', 'HashSet', 'TreeMap', 'TreeSet', 'LinkedList',
  'ArrayDeque', 'PriorityQueue', 'Stack', 'Deque', 'Queue', 'List', 'Map', 'Set',
  'StringBuilder', 'StringTokenizer', 'BufferedReader', 'InputStreamReader',
  'Scanner', 'Arrays', 'Collections', 'Math', 'Integer', 'Long', 'Double',
  'Character', 'String', 'Objects', 'BigInteger'
];

const inferReceiverFamily = (codeText, receiverName) => {
  if (!receiverName) return null;
  if (STATIC_MEMBER_MAP[receiverName]) return null; // Handled directly by STATIC_MEMBER_MAP

  // Detect array declarations like `int[] nums` or `char[] chars`
  const escaped = receiverName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const arrRegex = new RegExp(`\\b(?:int|long|double|float|char|boolean|byte|short|String)\\s*(?:\\[\\s*\\])+\\s*${escaped}\\b`);
  if (arrRegex.test(codeText)) return 'Array';

  // Detect typed variable declarations like `Map<Character, Character> map =` or `Scanner sc =`
  const typeRegex = new RegExp(
    `\\b(Scanner|BufferedReader|StringTokenizer|StringBuilder|StringBuffer|String|ArrayList|LinkedList|List|HashMap|TreeMap|LinkedHashMap|Map|HashSet|TreeSet|LinkedHashSet|Set|ArrayDeque|Deque|Stack|PriorityQueue|Queue)(?:\\s*<[^;{}]*>)?\\s+${escaped}\\b`
  );
  const match = codeText.match(typeRegex);
  if (match && TYPE_ALIAS_TO_FAMILY[match[1]]) {
    return TYPE_ALIAS_TO_FAMILY[match[1]];
  }

  // Fallback on common variable naming conventions
  return VAR_NAME_HINTS[receiverName.toLowerCase()] || null;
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
      const dotMatch = linePrefix.match(/([a-zA-Z_][a-zA-Z0-9_]*(?:\.[a-zA-Z_][a-zA-Z0-9_]*)?)\.\s*[a-zA-Z0-9_]*$/);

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
