import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  CalendarClock,
  Moon,
  SlidersHorizontal,
  Sun
} from 'lucide-react';
import {
  createEmptyState,
  loadAppState,
  saveAppState
} from './utils/storage.js';
import { reorderTopics } from './utils/reorder.js';
import StudyTrackerTab from './components/StudyTrackerTab.jsx';
import ExamsTab from './components/ExamsTab.jsx';
import DataDialog from './components/DataDialog.jsx';

const TABS = [
  { id: 'topics', label: 'Topic Ledger', icon: BookOpen },
  { id: 'exams', label: 'Exam Countdowns', icon: CalendarClock }
];

function applyMetaColorScheme(pref) {
  const meta = document.querySelector('meta[name="color-scheme"]');
  const content = pref === 'light' || pref === 'dark' ? pref : 'light dark';
  if (meta) meta.setAttribute('content', content);
}

function readStoredThemePref() {
  try {
    const val = localStorage.getItem('color-scheme');
    return val === 'light' || val === 'dark' ? val : 'system';
  } catch {
    return 'system';
  }
}

export default function App() {
  const [state, setState] = useState(() => loadAppState());
  const stateRef = useRef(state);
  stateRef.current = state;
  const [activeTab, setActiveTab] = useState('topics');
  const [themePref, setThemePref] = useState(() => readStoredThemePref());
  const [dialogOpen, setDialogOpen] = useState(false);
  const [undoItem, setUndoItem] = useState(null);

  const tabRefs = useRef({});
  const panelRefs = useRef({});
  const undoTimerRef = useRef(null);

  // Persist app state
  useEffect(() => {
    saveAppState(state);
  }, [state]);

  // Apply and sync color-scheme meta + storage events across tabs
  useEffect(() => {
    applyMetaColorScheme(themePref);
  }, [themePref]);

  useEffect(() => {
    const handleStorage = (event) => {
      if (event.key === 'color-scheme') {
        const next = event.newValue === 'light' || event.newValue === 'dark' ? event.newValue : 'system';
        setThemePref(next);
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  // Support hidden="until-found" find-in-page auto tab switching
  useEffect(() => {
    const cleanups = [];
    for (const tabId of ['topics', 'exams']) {
      const panelEl = panelRefs.current[tabId];
      if (!panelEl) continue;
      const handler = () => setActiveTab(tabId);
      panelEl.addEventListener('beforematch', handler);
      cleanups.push(() => panelEl.removeEventListener('beforematch', handler));
    }
    return () => cleanups.forEach((fn) => fn());
  }, []);

  const supportsUntilFound =
    typeof HTMLElement !== 'undefined' && 'onbeforematch' in HTMLElement.prototype;

  // Toggle color scheme following modern-web-guidance two-state rule:
  // revert to system (remove stored override) if target matches current OS preference.
  const handleQuickThemeToggle = () => {
    const systemDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    const systemScheme = systemDark ? 'dark' : 'light';
    const currentRendered = themePref === 'system' ? systemScheme : themePref;
    const target = currentRendered === 'dark' ? 'light' : 'dark';

    if (target === systemScheme) {
      try {
        localStorage.removeItem('color-scheme');
      } catch {
        // ignore storage errors
      }
      setThemePref('system');
    } else {
      try {
        localStorage.setItem('color-scheme', target);
      } catch {
        // ignore storage errors
      }
      setThemePref(target);
    }
  };

  const handleExplicitThemeSelect = (nextPref) => {
    try {
      if (nextPref === 'system') {
        localStorage.removeItem('color-scheme');
      } else {
        localStorage.setItem('color-scheme', nextPref);
      }
    } catch {
      // ignore storage errors
    }
    setThemePref(nextPref);
  };

  const pushUndo = useCallback((label, restoreFn) => {
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    setUndoItem({ label, restore: restoreFn });
    undoTimerRef.current = setTimeout(() => {
      setUndoItem(null);
    }, 6500);
  }, []);

  const handleAddTopics = useCallback((newTopics) => {
    const existingKeys = new Set(
      stateRef.current.topics.map(
        (t) => `${(t.examId || '').toLowerCase()}::${t.title.trim().toLowerCase()}`
      )
    );
    const uniqueNew = [];
    for (const item of newTopics) {
      const key = `${(item.examId || '').toLowerCase()}::${item.title.trim().toLowerCase()}`;
      if (!existingKeys.has(key)) {
        existingKeys.add(key);
        uniqueNew.push({
          ...item,
          id: item.id || `top_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
          links: Array.isArray(item.links) ? item.links : [],
          notes: item.notes || ''
        });
      }
    }
    if (uniqueNew.length > 0) {
      setState((prev) => ({
        ...prev,
        topics: [...uniqueNew, ...prev.topics]
      }));
    }
    return uniqueNew.length;
  }, []);

  const handleUpdateTopic = useCallback((topicId, patch) => {
    setState((prev) => ({
      ...prev,
      topics: prev.topics.map((t) => (t.id === topicId ? { ...t, ...patch } : t))
    }));
  }, []);

  const handleReorderTopic = useCallback((movedId, targetId, position) => {
    setState((prev) => ({
      ...prev,
      topics: reorderTopics(prev.topics, movedId, targetId, position)
    }));
  }, []);

  const handleDeleteTopic = useCallback(
    (topicId) => {
      const deletedIndex = stateRef.current.topics.findIndex((t) => t.id === topicId);
      if (deletedIndex === -1) return;
      const snapshot = stateRef.current.topics[deletedIndex];
      setState((prev) => ({
        ...prev,
        topics: prev.topics.filter((t) => t.id !== topicId)
      }));
      pushUndo(`Removed "${snapshot.title}"`, () => {
        setState((prev) => {
          if (prev.topics.some((t) => t.id === snapshot.id)) return prev;
          const copy = [...prev.topics];
          copy.splice(Math.min(deletedIndex, copy.length), 0, snapshot);
          return { ...prev, topics: copy };
        });
      });
    },
    [pushUndo]
  );

  const handleClearCompleted = useCallback(() => {
    const snapshot = stateRef.current.topics.filter((t) => t.status === 'complete');
    if (snapshot.length === 0) return;
    setState((prev) => ({
      ...prev,
      topics: prev.topics.filter((t) => t.status !== 'complete')
    }));
    pushUndo(`Cleared ${snapshot.length} completed topic(s)`, () => {
      setState((prev) => ({
        ...prev,
        topics: [...prev.topics, ...snapshot]
      }));
    });
  }, [pushUndo]);

  const handleAddExam = useCallback((examPayload) => {
    const id = `exam_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    setState((prev) => ({
      ...prev,
      exams: [...prev.exams, { id, ...examPayload }]
    }));
    return id;
  }, []);

  const handleUpdateExam = useCallback((examId, patch) => {
    setState((prev) => ({
      ...prev,
      exams: prev.exams.map((ex) => (ex.id === examId ? { ...ex, ...patch } : ex))
    }));
  }, []);

  const handleDeleteExam = useCallback(
    (examId) => {
      const examSnap = stateRef.current.exams.find((e) => e.id === examId);
      if (!examSnap) return;
      const topicIdSet = new Set(
        stateRef.current.topics.filter((t) => t.examId === examId).map((t) => t.id)
      );
      setState((prev) => ({
        ...prev,
        exams: prev.exams.filter((e) => e.id !== examId),
        topics: prev.topics.map((t) => (t.examId === examId ? { ...t, examId: '' } : t))
      }));
      pushUndo(`Removed exam "${examSnap.title}"`, () => {
        setState((prev) => ({
          ...prev,
          exams: prev.exams.some((e) => e.id === examSnap.id)
            ? prev.exams
            : [...prev.exams, examSnap],
          topics: prev.topics.map((t) =>
            topicIdSet.has(t.id) ? { ...t, examId: examSnap.id } : t
          )
        }));
      });
    },
    [pushUndo]
  );

  const handleTabKeyDown = (event, currentIndex) => {
    let nextIndex = null;
    if (event.key === 'ArrowRight') nextIndex = (currentIndex + 1) % TABS.length;
    else if (event.key === 'ArrowLeft') nextIndex = (currentIndex - 1 + TABS.length) % TABS.length;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = TABS.length - 1;

    if (nextIndex !== null) {
      event.preventDefault();
      const targetTab = TABS[nextIndex];
      setActiveTab(targetTab.id);
      const btn = tabRefs.current[targetTab.id];
      btn?.focus();
      btn?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  };

  return (
    <div className="app-shell">
      <header className="notion-page-header">
        <div className="notion-title-row">
          <span className="notion-page-badge" aria-hidden="true">
            <BookOpen size={20} />
          </span>
          <div>
            <h1 className="notion-page-title">The Daily Syllabus</h1>
            <p className="notion-page-subtitle">
              Smart study ledger &amp; examination countdowns
            </p>
          </div>
        </div>
      </header>

      <main className="tabs-root">
        <div className="section-ribbon">
          <div
            className="section-tablist"
            role="tablist"
            aria-label="Study Tracker Sections"
            {...{ focusgroup: 'tablist nomemory' }}
          >
            {TABS.map((tab, index) => {
              const Icon = tab.icon;
              const selected = activeTab === tab.id;
              const badge = tab.id === 'topics' ? state.topics.length : state.exams.length;

              return (
                <button
                  key={tab.id}
                  ref={(el) => {
                    tabRefs.current[tab.id] = el;
                  }}
                  id={`${tab.id}-tab`}
                  type="button"
                  role="tab"
                  className="section-tab"
                  aria-selected={selected}
                  tabIndex={selected ? 0 : -1}
                  {...(selected ? { focusgroupstart: '' } : {})}
                  onClick={() => setActiveTab(tab.id)}
                  onKeyDown={(e) => handleTabKeyDown(e, index)}
                >
                  <Icon size={15} aria-hidden="true" />
                  <span>{tab.label}</span>
                  <span className="tab-count-box">{badge}</span>
                </button>
              );
            })}
          </div>

          <div className="section-ribbon-actions">
            <button
              type="button"
              className="btn btn--sm btn--ghost theme-toggle-btn"
              onClick={handleQuickThemeToggle}
            >
              <span className="label-when-light">
                <Moon size={14} aria-hidden="true" />
                <span>Dark Mode</span>
              </span>
              <span className="label-when-dark">
                <Sun size={14} aria-hidden="true" />
                <span>Light Mode</span>
              </span>
            </button>

            <button
              type="button"
              className="btn btn--sm btn--ghost"
              onClick={() => setDialogOpen(true)}
            >
              <SlidersHorizontal size={14} aria-hidden="true" />
              <span>Settings &amp; Backup</span>
            </button>
          </div>
        </div>

        {/* Panel I: Smart Study Tracker */}
        <div
          ref={(el) => {
            panelRefs.current.topics = el;
          }}
          role="tabpanel"
          aria-labelledby="topics-tab"
          className="tabpanel-host"
          hidden={activeTab === 'topics' ? undefined : supportsUntilFound ? 'until-found' : true}
        >
          <div className="panel-inner">
            <StudyTrackerTab
              topics={state.topics}
              exams={state.exams}
              onAddTopics={handleAddTopics}
              onUpdateTopic={handleUpdateTopic}
              onDeleteTopic={handleDeleteTopic}
              onClearCompleted={handleClearCompleted}
              onReorderTopic={handleReorderTopic}
            />
          </div>
        </div>

        {/* Panel II: Upcoming Exam Countdowns & Clickable Syllabus Accordions */}
        <div
          ref={(el) => {
            panelRefs.current.exams = el;
          }}
          role="tabpanel"
          aria-labelledby="exams-tab"
          className="tabpanel-host"
          hidden={activeTab === 'exams' ? undefined : supportsUntilFound ? 'until-found' : true}
        >
          <div className="panel-inner">
            <ExamsTab
              exams={state.exams}
              topics={state.topics}
              onAddExam={handleAddExam}
              onUpdateExam={handleUpdateExam}
              onDeleteExam={handleDeleteExam}
              onAddTopics={handleAddTopics}
              onUpdateTopic={handleUpdateTopic}
              onDeleteTopic={handleDeleteTopic}
              onReorderTopic={handleReorderTopic}
            />
          </div>
        </div>
      </main>

      <DataDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        themePref={themePref}
        onChangeThemePref={handleExplicitThemeSelect}
        state={state}
        onImportBackup={(restored) => setState(restored)}
        onClearAllData={() => setState(createEmptyState())}
      />

      {undoItem && (
        <div className="undo-toast" role="status" aria-live="polite">
          <span>{undoItem.label}</span>
          <button
            type="button"
            className="btn btn--sm"
            onClick={() => {
              undoItem.restore();
              setUndoItem(null);
            }}
          >
            Undo
          </button>
          <button
            type="button"
            className="btn btn--sm"
            onClick={() => setUndoItem(null)}
            aria-label="Dismiss notification"
          >
            Dismiss
          </button>
        </div>
      )}
    </div>
  );
}
