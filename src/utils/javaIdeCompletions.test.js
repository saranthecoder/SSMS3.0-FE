import test from 'node:test';
import assert from 'node:assert/strict';
import {
  JAVA_EMMET_SNIPPETS,
  STATIC_MEMBER_MAP,
  INSTANCE_TYPE_METHODS,
  inferChainedCallFamily,
  inferReceiverFamily
} from './javaIdeCompletions.js';

test('javaIdeCompletions supports non-primitives, collections, TreeMap/TreeSet, Map.Entry, var, and chained calls', () => {
  // Static utility classes
  assert.ok(STATIC_MEMBER_MAP.Double.some(([m]) => m === 'parseDouble'));
  assert.ok(STATIC_MEMBER_MAP.Boolean.some(([m]) => m === 'parseBoolean'));
  assert.ok(STATIC_MEMBER_MAP.BigInteger.some(([m]) => m === 'valueOf'));
  assert.ok(STATIC_MEMBER_MAP.Arrays.some(([m]) => m === 'stream'));
  assert.ok(STATIC_MEMBER_MAP.Collections.some(([m]) => m === 'disjoint'));

  // DSA & Java 21 instance families
  assert.ok(INSTANCE_TYPE_METHODS.TreeMap.some(([m]) => m === 'floorKey'));
  assert.ok(INSTANCE_TYPE_METHODS.TreeSet.some(([m]) => m === 'ceiling'));
  assert.ok(INSTANCE_TYPE_METHODS.MapEntry.some(([m]) => m === 'getKey'));
  assert.ok(INSTANCE_TYPE_METHODS.BigInteger.some(([m]) => m === 'modPow'));
  assert.ok(INSTANCE_TYPE_METHODS.IntStream.some(([m]) => m === 'sum'));
  assert.ok(INSTANCE_TYPE_METHODS.List.some(([m]) => m === 'reversed'));

  // Receiver inference across declarations, generics, loops, var, and chains
  const sampleCode = `
    TreeMap<Integer, List<Integer>> freqMap = new TreeMap<>();
    TreeSet<String> orderedSet = new TreeSet<>();
    var myQueue = new PriorityQueue<Integer>();
    BigInteger totalVal = BigInteger.ZERO;
    for (Map.Entry<Integer, List<Integer>> item : freqMap.entrySet()) {}
    int[] arr = new int[5];
  `;
  assert.equal(inferReceiverFamily(sampleCode, 'freqMap'), 'TreeMap');
  assert.equal(inferReceiverFamily(sampleCode, 'orderedSet'), 'TreeSet');
  assert.equal(inferReceiverFamily(sampleCode, 'myQueue'), 'Queue');
  assert.equal(inferReceiverFamily(sampleCode, 'totalVal'), 'BigInteger');
  assert.equal(inferReceiverFamily(sampleCode, 'item'), 'MapEntry');
  assert.equal(inferReceiverFamily(sampleCode, 'arr'), 'Array');

  assert.equal(inferChainedCallFamily('Arrays.stream(arr)'), 'IntStream');
  assert.equal(inferChainedCallFamily('sc.next()'), 'String');
  assert.equal(inferChainedCallFamily('s.toCharArray()'), 'Array');

  // DSA Emmet snippets present
  const labels = new Set(JAVA_EMMET_SNIPPETS.map((s) => s.label));
  for (const expected of ['pqmax', 'treemap', 'treeset', 'twoarr', 'matrixdyn', 'binsearch', 'bfs', 'pair', 'treenode', 'listnode', 'bigint']) {
    assert.ok(labels.has(expected), `Missing DSA snippet ${expected}`);
  }
});
