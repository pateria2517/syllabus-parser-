const STORAGE_KEY = 'daily_syllabus_state_v2';
const LEGACY_STORAGE_KEY = 'daily_syllabus_state_v1';

const SEED_EXAM_IDS = new Set(['exam_algorithms_seed', 'exam_systems_seed']);
const SEED_TOPIC_IDS = new Set([
  'top_seed_1',
  'top_seed_2',
  'top_seed_3',
  'top_seed_4',
  'top_seed_5'
]);

export function createEmptyState() {
  return {
    exams: [],
    topics: []
  };
}

export function loadAppState() {
  try {
    const rawV2 = localStorage.getItem(STORAGE_KEY);
    if (rawV2) {
      const parsed = JSON.parse(rawV2);
      if (!parsed || typeof parsed !== 'object') return createEmptyState();
      return {
        exams: Array.isArray(parsed.exams) ? parsed.exams : [],
        topics: Array.isArray(parsed.topics) ? parsed.topics : []
      };
    }

    // One-time migration from v1: preserve user-created records while stripping old seed items
    const rawV1 = localStorage.getItem(LEGACY_STORAGE_KEY);
    if (rawV1) {
      const parsedV1 = JSON.parse(rawV1);
      const userExams = Array.isArray(parsedV1?.exams)
        ? parsedV1.exams.filter((e) => e && !SEED_EXAM_IDS.has(e.id))
        : [];
      const userTopics = Array.isArray(parsedV1?.topics)
        ? parsedV1.topics
            .filter((t) => t && !SEED_TOPIC_IDS.has(t.id))
            .map((t) => (SEED_EXAM_IDS.has(t.examId) ? { ...t, examId: '' } : t))
        : [];
      const migrated = { exams: userExams, topics: userTopics };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(migrated));
      localStorage.removeItem(LEGACY_STORAGE_KEY);
      return migrated;
    }

    return createEmptyState();
  } catch {
    return createEmptyState();
  }
}

export function saveAppState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors gracefully
  }
}
