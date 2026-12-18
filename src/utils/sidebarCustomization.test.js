import test from 'node:test';
import assert from 'node:assert/strict';
import { applySidebarCustomization, normalizeSidebarPreferences, reorderArrayItem } from './sidebarCustomization.js';

const sampleSections = [
  {
    label: 'Main',
    links: [
      { name: 'Dashboard', path: '/student', icon: 'dash' },
      { name: 'Rules & Regulations', path: '/rules-regulations', icon: 'rules' }
    ]
  },
  {
    label: 'Learning',
    links: [
      { name: 'My Tasks', path: '/student/tasks', icon: 'tasks' },
      { name: 'LeetCode', path: '/student/leetcode', icon: 'code' },
      { name: 'My Notes', path: '/student/notes', icon: 'notes' }
    ]
  }
];

test('applySidebarCustomization pins favorites to Quick Access, hides disabled buttons, renames, and reorders', () => {
  const custom = applySidebarCustomization(sampleSections, {
    pinnedPaths: ['/student/tasks'],
    hiddenPaths: ['/rules-regulations'],
    customLabels: { '/student/tasks': 'Daily Tasks' },
    orderedPathsBySection: { Learning: ['/student/leetcode', '/student/notes', '/student/tasks'] },
    sectionOrder: ['Learning', 'Main']
  });

  assert.equal(custom[0].label, 'Quick Access');
  assert.equal(custom[0].links[0].name, 'Daily Tasks');
  assert.equal(custom[0].links[0].path, '/student/tasks');

  assert.equal(custom[1].label, 'Learning');
  assert.deepEqual(
    custom[1].links.map(l => l.path),
    ['/student/leetcode', '/student/notes', '/student/tasks']
  );

  assert.equal(custom[2].label, 'Main');
  assert.deepEqual(custom[2].links.map(l => l.path), ['/student']);
});

test('applySidebarCustomization preserves at least one visible button and supports reorderArrayItem', () => {
  const allHidden = applySidebarCustomization(sampleSections, {
    hiddenPaths: ['/student', '/rules-regulations', '/student/tasks', '/student/leetcode', '/student/notes']
  });
  assert.equal(allHidden.length, 1);
  assert.equal(allHidden[0].links[0].path, '/student');

  assert.deepEqual(reorderArrayItem(['a', 'b', 'c'], 2, 0), ['c', 'a', 'b']);
  assert.equal(normalizeSidebarPreferences({}), null);
});

test('applySidebarCustomization supports renaming sections, creating custom sections, and shifting buttons between sections', () => {
  const custom = applySidebarCustomization(sampleSections, {
    customSections: ['custom_priority'],
    customSectionNames: {
      Main: 'Home Base',
      custom_priority: 'Daily Priority'
    },
    sectionAssignments: {
      '/student/tasks': 'custom_priority',
      '/rules-regulations': 'Learning'
    },
    orderedPathsBySection: {
      Learning: ['/rules-regulations', '/student/notes', '/student/leetcode'],
      custom_priority: ['/student/tasks']
    },
    sectionOrder: ['custom_priority', 'Main', 'Learning']
  });

  assert.equal(custom.length, 3);
  assert.equal(custom[0].label, 'Daily Priority');
  assert.deepEqual(custom[0].links.map(l => l.path), ['/student/tasks']);

  assert.equal(custom[1].label, 'Home Base');
  assert.deepEqual(custom[1].links.map(l => l.path), ['/student']);

  assert.equal(custom[2].label, 'Learning');
  assert.deepEqual(custom[2].links.map(l => l.path), ['/rules-regulations', '/student/notes', '/student/leetcode']);
});
