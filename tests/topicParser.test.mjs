import test from 'node:test';
import assert from 'node:assert/strict';
import { detectTopicsFromInput } from '../src/utils/topicParser.js';
import { normalizeSafeUrl } from '../src/utils/links.js';
import { computeExamCountdown } from '../src/utils/time.js';
import { reorderTopics } from '../src/utils/reorder.js';

test('detects markdown headings, checkboxes, status tags, and inline links', () => {
  const input = `
# Algorithms
## Module 1: Complexity
- [x] Asymptotic Notation [MIT Notes](https://ocw.mit.edu/notes)
- [~] Master Theorem - https://cp-algorithms.com/recurrence
- [ ] Amortized Analysis (in progress)

## Module 2: Graphs
1. Breadth-First Search
2. Depth-First Search [done]
`;

  const topics = detectTopicsFromInput(input);
  assert.equal(topics.length, 5);
  assert.equal(topics[0].title, 'Asymptotic Notation MIT Notes');
  assert.equal(topics[0].section, 'Module 1: Complexity');
  assert.equal(topics[0].status, 'complete');
  assert.equal(topics[0].links[0].url, 'https://ocw.mit.edu/notes');
  assert.equal(topics[0].links[0].label, 'MIT Notes');

  assert.equal(topics[1].title, 'Master Theorem');
  assert.equal(topics[1].status, 'in_progress');
  assert.equal(topics[1].links[0].url, 'https://cp-algorithms.com/recurrence');

  assert.equal(topics[2].title, 'Amortized Analysis');
  assert.equal(topics[2].status, 'in_progress');

  assert.equal(topics[3].section, 'Module 2: Graphs');
  assert.equal(topics[4].status, 'complete');
});

test('splits comma/semicolon lists while keeping parenthetical commas intact', () => {
  const input = `Unit 1: Complexity (Big-O, Omega, Theta), Binary Search, Merge Sort, and Quick Sort`;
  const topics = detectTopicsFromInput(input);
  assert.equal(topics.length, 4);
  assert.deepEqual(
    topics.map((t) => [t.section, t.title]),
    [
      ['Unit 1', 'Complexity (Big-O, Omega, Theta)'],
      ['Unit 1', 'Binary Search'],
      ['Unit 1', 'Merge Sort'],
      ['Unit 1', 'Quick Sort']
    ]
  );
});

test('handles header-only markdown lines as standalone topics', () => {
  const input = `# Topic Alpha\n# Topic Beta`;
  const topics = detectTopicsFromInput(input);
  assert.equal(topics.length, 2);
  assert.deepEqual(topics.map((t) => t.title), ['Topic Alpha', 'Topic Beta']);
});

test('parses CSV files with quoted fields and links', () => {
  const csv = [
    'topic,section,status,link',
    '"Bayes Theorem","Probability","complete","https://en.wikipedia.org/wiki/Bayes%27_theorem"',
    '"Central Limit Theorem","Statistics","in progress",""'
  ].join('\n');

  const topics = detectTopicsFromInput(csv, 'syllabus.csv');
  assert.equal(topics.length, 2);
  assert.equal(topics[0].title, 'Bayes Theorem');
  assert.equal(topics[0].section, 'Probability');
  assert.equal(topics[0].status, 'complete');
  assert.equal(topics[0].links.length, 1);
  assert.equal(topics[1].status, 'in_progress');
});

test('normalizes safe URLs and rejects unsafe schemes', () => {
  assert.equal(normalizeSafeUrl('ocw.mit.edu/courses/6-006'), 'https://ocw.mit.edu/courses/6-006');
  assert.equal(normalizeSafeUrl('javascript:alert(1)'), null);
  assert.equal(normalizeSafeUrl('data:text/html,hi'), null);
});

test('computes Temporal exam countdown accurately for future and past dates', () => {
  const now = Date.UTC(2026, 11, 3, 10, 0, 0);
  const future = computeExamCountdown('2026-12-05', '15:30', now);
  assert.equal(future.valid, true);
  assert.equal(future.isPast, false);
  assert.ok(future.days >= 1 && future.days <= 2);

  const past = computeExamCountdown('2026-12-01', '09:00', now);
  assert.equal(past.valid, true);
  assert.equal(past.isPast, true);
});

test('handles parenthesized bare URLs, inline bullet clusters, and roman outlines', () => {
  const input = `
I. Operating Systems
  a) Process Scheduling (https://example.com/sched)
  b) Virtual Memory • Page Replacement • Thrashing
`;
  const topics = detectTopicsFromInput(input);
  assert.equal(topics.length, 4);
  assert.equal(topics[0].title, 'Process Scheduling');
  assert.equal(topics[0].links[0].url, 'https://example.com/sched');
  assert.deepEqual(
    topics.slice(1).map((t) => t.title),
    ['Virtual Memory', 'Page Replacement', 'Thrashing']
  );
});

test('merges small paired micro-topics like Domain & Range and alike topics', () => {
  const input = `
Unit I Functions and Graphs
1. Domain
2. Range
3. Composition of Functions
4. Inverse Functions
5. Function and Graph
6. Properties
`;
  const topics = detectTopicsFromInput(input);
  assert.equal(topics[0].section, 'Unit I: Functions and Graphs');
  assert.deepEqual(
    topics.map((t) => t.title),
    ['Domain & Range', 'Composition of Functions', 'Inverse Functions (Properties)']
  );
});

test('keeps descriptive comma clauses intact while splitting substantive unit topics', () => {
  const input = `
Module 1: Differential Calculus
- Limits, Continuity, and Differentiability
- Domain, codomain, and range of a function
- Properties of Derivatives: chain rule, product rule, quotient rule

Module 2: Linear Algebra - Matrix Operations, Determinants, Eigenvalues and Eigenvectors
- Eigenvalues
`;
  const topics = detectTopicsFromInput(input);
  assert.deepEqual(
    topics.map((t) => [t.section, t.title]),
    [
      ['Module 1: Differential Calculus', 'Limits, Continuity, and Differentiability'],
      ['Module 1: Differential Calculus', 'Domain, codomain, and range of a function'],
      [
        'Module 1: Differential Calculus',
        'Properties of Derivatives (chain rule, product rule, quotient rule)'
      ],
      ['Module 2: Linear Algebra', 'Matrix Operations'],
      ['Module 2: Linear Algebra', 'Determinants'],
      ['Module 2: Linear Algebra', 'Eigenvalues and Eigenvectors']
    ]
  );
});

test('splits inline unit blocks in pasted syllabus paragraphs without merging distinct numbered topics', () => {
  const input = `Unit 1: Calculus. Integration by Parts; Integration by Substitution. Unit 2: Mechanics. Newton's First Law; Newton's Second Law`;
  const topics = detectTopicsFromInput(input);
  assert.deepEqual(
    topics.map((t) => [t.section, t.title]),
    [
      ['Unit 1: Calculus', 'Integration by Parts'],
      ['Unit 1: Calculus', 'Integration by Substitution'],
      ['Unit 2: Mechanics', "Newton's First Law"],
      ['Unit 2: Mechanics', "Newton's Second Law"]
    ]
  );
});

test('reorders topics before/after target across full and filtered lists', () => {
  const list = [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }];
  assert.deepEqual(
    reorderTopics(list, 'c', 'a', 'before').map((t) => t.id),
    ['c', 'a', 'b', 'd']
  );
  assert.deepEqual(
    reorderTopics(list, 'a', 'd', 'after').map((t) => t.id),
    ['b', 'c', 'd', 'a']
  );
  assert.equal(reorderTopics(list, 'b', 'b', 'before'), list);
  assert.equal(reorderTopics(list, 'b', 'c', 'before'), list);
});
