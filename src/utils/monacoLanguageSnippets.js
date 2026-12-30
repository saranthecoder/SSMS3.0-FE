// Built-in Emmet-style snippets, stdlib functions & autocomplete providers for Monaco in SaRu IDE Web.
// Guarded so each language provider is registered strictly once per browser session.

const registeredLangs = new Set();

const makeSnippet = (monaco, range, label, insertText, detail, kind = 'Snippet') => ({
  label,
  kind: monaco.languages.CompletionItemKind[kind] || monaco.languages.CompletionItemKind.Snippet,
  insertText,
  insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
  detail,
  sortText: `0_${label}`,
  range
});

const makeFn = (monaco, range, label, insertText, detail) => ({
  label,
  kind: monaco.languages.CompletionItemKind.Function,
  insertText,
  insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
  detail,
  sortText: `1_${label}`,
  range
});

const JAVA_ITEMS = (monaco, range) => [
  // Emmet-style Java abbreviations
  makeSnippet(monaco, range, 'psvm', 'public static void main(String[] args) {\n\t$0\n}', 'Main method'),
  makeSnippet(monaco, range, 'main', 'public static void main(String[] args) {\n\t$0\n}', 'Main method'),
  makeSnippet(monaco, range, 'sout', 'System.out.println($0);', 'Print line'),
  makeSnippet(monaco, range, 'sysout', 'System.out.println($0);', 'Print line'),
  makeSnippet(monaco, range, 'soup', 'System.out.print($0);', 'Print inline'),
  makeSnippet(monaco, range, 'souf', 'System.out.printf("$1\\n"$2);$0', 'Formatted print'),
  makeSnippet(monaco, range, 'sc', 'Scanner sc = new Scanner(System.in);$0', 'Scanner input'),
  makeSnippet(monaco, range, 'scanner', 'Scanner sc = new Scanner(System.in);\n$0\nsc.close();', 'Scanner block'),
  makeSnippet(monaco, range, 'fori', 'for (int ${1:i} = 0; ${1:i} < ${2:n}; ${1:i}++) {\n\t$0\n}', 'Indexed for loop'),
  makeSnippet(monaco, range, 'foreach', 'for (${1:int} ${2:item} : ${3:arr}) {\n\t$0\n}', 'Enhanced for loop'),
  makeSnippet(monaco, range, 'while', 'while (${1:condition}) {\n\t$0\n}', 'While loop'),
  makeSnippet(monaco, range, 'if', 'if (${1:condition}) {\n\t$0\n}', 'If statement'),
  makeSnippet(monaco, range, 'ife', 'if (${1:condition}) {\n\t$2\n} else {\n\t$0\n}', 'If-else statement'),
  makeSnippet(monaco, range, 'class', 'public class ${1:Main} {\n\t$0\n}', 'Class template'),
  makeSnippet(monaco, range, 'try', 'try {\n\t$1\n} catch (Exception e) {\n\tSystem.out.println(e.getMessage());\n}$0', 'Try-catch'),
  makeSnippet(monaco, range, 'arr', 'int[] ${1:arr} = new int[${2:n}];$0', 'int array'),
  makeSnippet(monaco, range, 'al', 'ArrayList<${1:Integer}> ${2:list} = new ArrayList<>();$0', 'ArrayList'),
  makeSnippet(monaco, range, 'hm', 'HashMap<${1:Integer}, ${2:Integer}> ${3:map} = new HashMap<>();$0', 'HashMap'),
  makeSnippet(monaco, range, 'hs', 'HashSet<${1:Integer}> ${2:set} = new HashSet<>();$0', 'HashSet'),
  makeSnippet(monaco, range, 'pq', 'PriorityQueue<${1:Integer}> ${2:pq} = new PriorityQueue<>();$0', 'Min-heap PriorityQueue'),
  makeSnippet(monaco, range, 'pqmax', 'PriorityQueue<${1:Integer}> ${2:pq} = new PriorityQueue<>(Collections.reverseOrder());$0', 'Max-heap PriorityQueue'),
  makeSnippet(monaco, range, 'stack', 'Deque<${1:Integer}> ${2:st} = new ArrayDeque<>();$0', 'Stack (ArrayDeque)'),
  makeSnippet(monaco, range, 'queue', 'Queue<${1:Integer}> ${2:q} = new ArrayDeque<>();$0', 'Queue (ArrayDeque)'),
  makeSnippet(monaco, range, 'll', 'LinkedList<${1:Integer}> ${2:list} = new LinkedList<>();$0', 'LinkedList'),
  makeSnippet(monaco, range, '2d', 'int[][] ${1:mat} = new int[${2:r}][${3:c}];$0', '2D int matrix'),
  makeSnippet(monaco, range, 'readarr', 'int ${1:n} = sc.nextInt();\nint[] ${2:arr} = new int[${1:n}];\nfor (int i = 0; i < ${1:n}; i++) ${2:arr}[i] = sc.nextInt();$0', 'Read array from Scanner'),
  makeSnippet(monaco, range, 'swap', 'int temp = ${1:arr}[${2:i}];\n${1:arr}[${2:i}] = ${1:arr}[${3:j}];\n${1:arr}[${3:j}] = temp;$0', 'Swap array elements'),
  makeSnippet(monaco, range, 'bs', 'int lo = 0, hi = ${1:arr}.length - 1;\nwhile (lo <= hi) {\n\tint mid = lo + (hi - lo) / 2;\n\tif (${1:arr}[mid] == ${2:target}) {\n\t\t$0\n\t\tbreak;\n\t} else if (${1:arr}[mid] < ${2:target}) lo = mid + 1;\n\telse hi = mid - 1;\n}', 'Binary search template'),
  makeSnippet(monaco, range, 'sb', 'StringBuilder ${1:sb} = new StringBuilder();$0', 'StringBuilder'),
  // Java built-in functions & utilities
  makeFn(monaco, range, 'Math.max', 'Math.max(${1:a}, ${2:b})', 'Maximum of two values'),
  makeFn(monaco, range, 'Math.min', 'Math.min(${1:a}, ${2:b})', 'Minimum of two values'),
  makeFn(monaco, range, 'Math.abs', 'Math.abs(${1:x})', 'Absolute value'),
  makeFn(monaco, range, 'Math.pow', 'Math.pow(${1:base}, ${2:exp})', 'Power (double)'),
  makeFn(monaco, range, 'Math.sqrt', 'Math.sqrt(${1:x})', 'Square root (double)'),
  makeFn(monaco, range, 'Math.floor', 'Math.floor(${1:x})', 'Round down'),
  makeFn(monaco, range, 'Math.ceil', 'Math.ceil(${1:x})', 'Round up'),
  makeFn(monaco, range, 'Arrays.sort', 'Arrays.sort(${1:arr});', 'Sort array ascending'),
  makeFn(monaco, range, 'Arrays.binarySearch', 'Arrays.binarySearch(${1:arr}, ${2:target})', 'Binary search sorted array'),
  makeFn(monaco, range, 'Arrays.fill', 'Arrays.fill(${1:arr}, ${2:0});', 'Fill array with value'),
  makeFn(monaco, range, 'Arrays.toString', 'Arrays.toString(${1:arr})', 'Printable array string'),
  makeFn(monaco, range, 'Arrays.copyOf', 'Arrays.copyOf(${1:arr}, ${2:len})', 'Copy array'),
  makeFn(monaco, range, 'Arrays.asList', 'Arrays.asList(${1:items})', 'Convert array/items to List'),
  makeFn(monaco, range, 'Collections.sort', 'Collections.sort(${1:list});', 'Sort List ascending'),
  makeFn(monaco, range, 'Collections.reverse', 'Collections.reverse(${1:list});', 'Reverse List'),
  makeFn(monaco, range, 'Collections.frequency', 'Collections.frequency(${1:list}, ${2:val})', 'Count occurrences'),
  makeFn(monaco, range, 'Collections.binarySearch', 'Collections.binarySearch(${1:list}, ${2:target})', 'Binary search sorted List'),
  makeFn(monaco, range, 'Collections.max', 'Collections.max(${1:list})', 'Max in Collection'),
  makeFn(monaco, range, 'Collections.min', 'Collections.min(${1:list})', 'Min in Collection'),
  makeFn(monaco, range, 'Integer.parseInt', 'Integer.parseInt(${1:str})', 'Parse String to int'),
  makeFn(monaco, range, 'Integer.toString', 'Integer.toString(${1:n})', 'Convert int to String'),
  makeFn(monaco, range, 'Integer.bitCount', 'Integer.bitCount(${1:n})', 'Count set 1-bits'),
  makeFn(monaco, range, 'Integer.MAX_VALUE', 'Integer.MAX_VALUE', '2147483647'),
  makeFn(monaco, range, 'Integer.MIN_VALUE', 'Integer.MIN_VALUE', '-2147483648'),
  makeFn(monaco, range, 'String.valueOf', 'String.valueOf(${1:val})', 'Convert value to String'),
  makeFn(monaco, range, 'String.join', 'String.join(${1:" "}, ${2:parts})', 'Join strings with delimiter'),
  makeFn(monaco, range, 'Character.isDigit', 'Character.isDigit(${1:ch})', 'Check digit char'),
  makeFn(monaco, range, 'Character.isLetter', 'Character.isLetter(${1:ch})', 'Check letter char'),
  makeFn(monaco, range, 'Character.toLowerCase', 'Character.toLowerCase(${1:ch})', 'Lowercase char'),
  makeFn(monaco, range, 'Character.toUpperCase', 'Character.toUpperCase(${1:ch})', 'Uppercase char'),
  makeFn(monaco, range, 'nextInt', 'nextInt()', 'Scanner read int'),
  makeFn(monaco, range, 'nextLong', 'nextLong()', 'Scanner read long'),
  makeFn(monaco, range, 'nextDouble', 'nextDouble()', 'Scanner read double'),
  makeFn(monaco, range, 'nextLine', 'nextLine()', 'Scanner read line'),
  makeFn(monaco, range, 'hasNextInt', 'hasNextInt()', 'Scanner check next int'),
  makeFn(monaco, range, 'hasNextLine', 'hasNextLine()', 'Scanner check next line'),
  makeFn(monaco, range, 'toCharArray', 'toCharArray()', 'String to char[]'),
  makeFn(monaco, range, 'substring', 'substring(${1:start}, ${2:end})', 'String slice'),
  makeFn(monaco, range, 'equalsIgnoreCase', 'equalsIgnoreCase(${1:other})', 'Case-insensitive compare'),
  makeFn(monaco, range, 'getOrDefault', 'getOrDefault(${1:key}, ${2:0})', 'Map lookup with default')
];

const PYTHON_ITEMS = (monaco, range) => [
  makeSnippet(monaco, range, 'pr', 'print($0)', 'Print output'),
  makeSnippet(monaco, range, 'inp', '${1:x} = input("${2:Enter: }")$0', 'Read input'),
  makeSnippet(monaco, range, 'inpi', '${1:n} = int(input("${2:Enter number: }"))$0', 'Read integer'),
  makeSnippet(monaco, range, 'def', 'def ${1:func}(${2:args}):\n\t$0', 'Function definition'),
  makeSnippet(monaco, range, 'class', 'class ${1:MyClass}:\n\tdef __init__(self${2:}):\n\t\t$0', 'Class template'),
  makeSnippet(monaco, range, 'for', 'for ${1:item} in ${2:iterable}:\n\t$0', 'For loop'),
  makeSnippet(monaco, range, 'forr', 'for ${1:i} in range(${2:n}):\n\t$0', 'For range loop'),
  makeSnippet(monaco, range, 'while', 'while ${1:condition}:\n\t$0', 'While loop'),
  makeSnippet(monaco, range, 'if', 'if ${1:condition}:\n\t$0', 'If statement'),
  makeSnippet(monaco, range, 'ife', 'if ${1:condition}:\n\t$2\nelse:\n\t$0', 'If-else'),
  makeSnippet(monaco, range, 'try', 'try:\n\t$1\nexcept Exception as e:\n\tprint(e)$0', 'Try-except'),
  makeSnippet(monaco, range, 'main', 'if __name__ == "__main__":\n\t$0', 'Main guard'),
  makeSnippet(monaco, range, 'listcomp', '[${1:x} for ${1:x} in ${2:iterable}]$0', 'List comprehension'),
  makeSnippet(monaco, range, 'readarr', '${1:arr} = list(map(int, input().split()))$0', 'Read integer array'),
  makeSnippet(monaco, range, 'dq', 'from collections import deque\n${1:q} = deque()$0', 'collections.deque'),
  makeSnippet(monaco, range, 'cnt', 'from collections import Counter\n${1:c} = Counter(${2:arr})$0', 'collections.Counter'),
  makeSnippet(monaco, range, 'dd', 'from collections import defaultdict\n${1:mp} = defaultdict(${2:list})$0', 'collections.defaultdict'),
  makeSnippet(monaco, range, 'heap', 'import heapq\n${1:pq} = []$0', 'heapq min-heap'),
  makeSnippet(monaco, range, 'bs', 'from bisect import bisect_left, bisect_right$0', 'Binary search bisect'),
  ...['len', 'range', 'sorted', 'reversed', 'sum', 'min', 'max', 'abs', 'round', 'enumerate', 'zip', 'map', 'filter', 'any', 'all', 'set', 'dict', 'list', 'tuple', 'int', 'float', 'str', 'ord', 'chr', 'isinstance'].map((fn) =>
    makeFn(monaco, range, fn, `${fn}($1)$0`, `Python built-in ${fn}()`)
  )
];

const CPP_ITEMS = (monaco, range) => [
  makeSnippet(monaco, range, 'main', 'int main() {\n\t$0\n\treturn 0;\n}', 'Main function'),
  makeSnippet(monaco, range, 'cout', 'cout << $0 << "\\n";', 'Console output'),
  makeSnippet(monaco, range, 'cin', 'cin >> $0;', 'Console input'),
  makeSnippet(monaco, range, 'printf', 'printf("$1\\n"$2);$0', 'Formatted print'),
  makeSnippet(monaco, range, 'scanf', 'scanf("$1", &$2);$0', 'Formatted input'),
  makeSnippet(monaco, range, 'fori', 'for (int ${1:i} = 0; ${1:i} < ${2:n}; ${1:i}++) {\n\t$0\n}', 'For loop'),
  makeSnippet(monaco, range, 'while', 'while (${1:condition}) {\n\t$0\n}', 'While loop'),
  makeSnippet(monaco, range, 'if', 'if (${1:condition}) {\n\t$0\n}', 'If statement'),
  makeSnippet(monaco, range, 'ife', 'if (${1:condition}) {\n\t$2\n} else {\n\t$0\n}', 'If-else'),
  makeSnippet(monaco, range, 'vec', 'vector<${1:int}> ${2:v};$0', 'std::vector'),
  makeSnippet(monaco, range, 'umap', 'unordered_map<${1:int}, ${2:int}> ${3:mp};$0', 'std::unordered_map'),
  makeSnippet(monaco, range, 'uset', 'unordered_set<${1:int}> ${2:st};$0', 'std::unordered_set'),
  makeSnippet(monaco, range, 'pq', 'priority_queue<${1:int}> ${2:pq};$0', 'Max-heap priority_queue'),
  makeSnippet(monaco, range, 'pqmin', 'priority_queue<${1:int}, vector<${1:int}>, greater<${1:int}>> ${2:pq};$0', 'Min-heap priority_queue'),
  makeSnippet(monaco, range, 'stack', 'stack<${1:int}> ${2:st};$0', 'std::stack'),
  makeSnippet(monaco, range, 'queue', 'queue<${1:int}> ${2:q};$0', 'std::queue'),
  makeSnippet(monaco, range, 'deque', 'deque<${1:int}> ${2:dq};$0', 'std::deque'),
  makeSnippet(monaco, range, 'pair', 'pair<${1:int}, ${2:int}> ${3:p};$0', 'std::pair'),
  makeSnippet(monaco, range, 'all', '${1:v}.begin(), ${1:v}.end()', 'Iterator range'),
  makeFn(monaco, range, 'lower_bound', 'lower_bound(${1:v}.begin(), ${1:v}.end(), ${2:x})', 'First >= x'),
  makeFn(monaco, range, 'upper_bound', 'upper_bound(${1:v}.begin(), ${1:v}.end(), ${2:x})', 'First > x'),
  makeFn(monaco, range, 'accumulate', 'accumulate(${1:v}.begin(), ${1:v}.end(), 0)', 'Sum of range'),
  makeFn(monaco, range, 'swap', 'swap(${1:a}, ${2:b});', 'Swap two values'),
  makeFn(monaco, range, 'INT_MAX', 'INT_MAX', 'Max 32-bit int'),
  makeFn(monaco, range, 'INT_MIN', 'INT_MIN', 'Min 32-bit int'),
  makeFn(monaco, range, 'sort', 'sort(${1:v}.begin(), ${1:v}.end());', 'Sort ascending'),
  makeFn(monaco, range, 'reverse', 'reverse(${1:v}.begin(), ${1:v}.end());', 'Reverse range'),
  makeFn(monaco, range, 'max', 'max(${1:a}, ${2:b})', 'Maximum value'),
  makeFn(monaco, range, 'min', 'min(${1:a}, ${2:b})', 'Minimum value'),
  makeFn(monaco, range, 'abs', 'abs(${1:x})', 'Absolute value'),
  makeFn(monaco, range, 'sqrt', 'sqrt(${1:x})', 'Square root'),
  makeFn(monaco, range, 'pow', 'pow(${1:base}, ${2:exp})', 'Power'),
  makeFn(monaco, range, 'strlen', 'strlen(${1:str})', 'C string length')
];

const JS_ITEMS = (monaco, range) => [
  makeSnippet(monaco, range, 'log', 'console.log($0);', 'Console log'),
  makeSnippet(monaco, range, 'clg', 'console.log($0);', 'Console log'),
  makeSnippet(monaco, range, 'fn', 'function ${1:name}(${2:params}) {\n\t$0\n}', 'Function'),
  makeSnippet(monaco, range, 'afn', 'const ${1:name} = (${2:params}) => {\n\t$0\n};', 'Arrow function'),
  makeSnippet(monaco, range, 'fori', 'for (let ${1:i} = 0; ${1:i} < ${2:n}; ${1:i}++) {\n\t$0\n}', 'For loop'),
  makeSnippet(monaco, range, 'forof', 'for (const ${1:item} of ${2:arr}) {\n\t$0\n}', 'For-of loop'),
  makeSnippet(monaco, range, 'if', 'if (${1:condition}) {\n\t$0\n}', 'If statement'),
  makeSnippet(monaco, range, 'ife', 'if (${1:condition}) {\n\t$2\n} else {\n\t$0\n}', 'If-else'),
  makeSnippet(monaco, range, 'try', 'try {\n\t$1\n} catch (err) {\n\tconsole.error(err);\n}$0', 'Try-catch'),
  makeSnippet(monaco, range, 'map', 'const ${1:mp} = new Map();$0', 'JavaScript Map'),
  makeSnippet(monaco, range, 'set', 'const ${1:st} = new Set();$0', 'JavaScript Set'),
  makeSnippet(monaco, range, 'sortnum', '.sort((a, b) => a - b)', 'Numeric sort ascending'),
  makeSnippet(monaco, range, 'sortdesc', '.sort((a, b) => b - a)', 'Numeric sort descending'),
  makeFn(monaco, range, 'Math.max', 'Math.max(${1:a}, ${2:b})', 'Max value'),
  makeFn(monaco, range, 'Math.min', 'Math.min(${1:a}, ${2:b})', 'Min value'),
  makeFn(monaco, range, 'Math.floor', 'Math.floor(${1:x})', 'Round down'),
  makeFn(monaco, range, 'Math.ceil', 'Math.ceil(${1:x})', 'Round up'),
  makeFn(monaco, range, 'Math.abs', 'Math.abs(${1:x})', 'Absolute value'),
  makeFn(monaco, range, 'Math.sqrt', 'Math.sqrt(${1:x})', 'Square root'),
  makeFn(monaco, range, 'Array.from', 'Array.from(${1:iterable})', 'Create Array'),
  makeFn(monaco, range, 'Object.keys', 'Object.keys(${1:obj})', 'Object keys'),
  makeFn(monaco, range, 'Object.values', 'Object.values(${1:obj})', 'Object values'),
  makeFn(monaco, range, 'Object.entries', 'Object.entries(${1:obj})', 'Object entries'),
  makeFn(monaco, range, 'parseInt', 'parseInt(${1:str}, 10)', 'Parse integer'),
  makeFn(monaco, range, 'JSON.stringify', 'JSON.stringify(${1:val})', 'Serialize JSON')
];

export const registerIdeSnippets = (monaco, languageId) => {
  if (!monaco || !languageId || registeredLangs.has(languageId)) return;

  const getItems = (range) => {
    switch (languageId) {
      case 'java': return JAVA_ITEMS(monaco, range);
      case 'python': return PYTHON_ITEMS(monaco, range);
      case 'cpp':
      case 'c': return CPP_ITEMS(monaco, range);
      case 'javascript': return JS_ITEMS(monaco, range);
      default: return [];
    }
  };

  monaco.languages.registerCompletionItemProvider(languageId, {
    triggerCharacters: ['.'],
    provideCompletionItems: (model, position) => {
      const word = model.getWordUntilPosition(position);
      const range = {
        startLineNumber: position.lineNumber,
        endLineNumber: position.lineNumber,
        startColumn: word.startColumn,
        endColumn: word.endColumn
      };
      return { suggestions: getItems(range) };
    }
  });

  registeredLangs.add(languageId);
};
