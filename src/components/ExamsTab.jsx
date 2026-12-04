import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronRight,
  Edit3,
  FileUp,
  Plus,
  Trash2
} from 'lucide-react';
import { computeExamCountdown, addDaysIso } from '../utils/time.js';
import { detectTopicsFromInput } from '../utils/topicParser.js';
import { useListDragAndDrop } from '../hooks/useListDragAndDrop.js';
import TopicRow from './TopicRow.jsx';

function ExamSyllabusPanel({
  exam,
  examTopics,
  unassignedTopics,
  allExams,
  isExpanded,
  onBeforeMatch,
  onAddTopics,
  onUpdateTopic,
  onDeleteTopic,
  onReorderTopic
}) {
  const panelRef = useRef(null);
  const fileInputRef = useRef(null);
  const [statusFilter, setStatusFilter] = useState('all');
  const [quickTitle, setQuickTitle] = useState('');
  const [quickSection, setQuickSection] = useState('');
  const [quickError, setQuickError] = useState('');
  const [showBulkImporter, setShowBulkImporter] = useState(false);
  const [bulkText, setBulkText] = useState('');
  const [attachTopicId, setAttachTopicId] = useState('');

  useEffect(() => {
    const el = panelRef.current;
    if (!el) return undefined;
    const handleBeforeMatch = () => {
      onBeforeMatch(exam.id);
    };
    el.addEventListener('beforematch', handleBeforeMatch);
    return () => el.removeEventListener('beforematch', handleBeforeMatch);
  }, [exam.id, onBeforeMatch]);

  // Fallback for browsers without hidden="until-found" support (Safari)
  const supportsUntilFound =
    typeof HTMLElement !== 'undefined' && 'onbeforematch' in HTMLElement.prototype;

  const grouped = useMemo(() => {
    const inProgress = examTopics.filter((t) => t.status === 'in_progress');
    const incomplete = examTopics.filter((t) => t.status === 'incomplete');
    const complete = examTopics.filter((t) => t.status === 'complete');
    return { inProgress, incomplete, complete };
  }, [examTopics]);

  const detectedBulk = useMemo(() => detectTopicsFromInput(bulkText), [bulkText]);

  const {
    grabbedId,
    liveMessage,
    registerItemRef,
    registerHandleRef,
    getHandleProps,
    onListFocusCapture
  } = useListDragAndDrop({
    items: examTopics,
    onReorder: onReorderTopic
  });

  const handleQuickAdd = (event) => {
    event.preventDefault();
    const trimmed = quickTitle.trim();
    if (!trimmed) {
      setQuickError('Enter a syllabus topic title.');
      return;
    }
    onAddTopics([
      {
        id: `top_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        title: trimmed,
        section: quickSection.trim(),
        status: 'incomplete',
        examId: exam.id,
        links: [],
        notes: ''
      }
    ]);
    setQuickTitle('');
    setQuickSection('');
    setQuickError('');
  };

  const handleQuickKeyDown = (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      if (event.nativeEvent.isComposing || event.keyCode === 229) return;
      event.currentTarget.form?.requestSubmit();
    }
  };

  const handleImportBulk = () => {
    if (detectedBulk.length === 0) return;
    onAddTopics(
      detectedBulk.map((item) => ({
        ...item,
        examId: exam.id
      }))
    );
    setBulkText('');
    setShowBulkImporter(false);
  };

  const handleAttachExisting = () => {
    if (!attachTopicId) return;
    onUpdateTopic(attachTopicId, { examId: exam.id });
    setAttachTopicId('');
  };

  const sectionsToRender = [
    { key: 'in_progress', label: 'In Progress Topics', items: grouped.inProgress },
    { key: 'incomplete', label: 'Incomplete Topics', items: grouped.incomplete },
    { key: 'complete', label: 'Complete Topics', items: grouped.complete }
  ].filter((sec) => statusFilter === 'all' || statusFilter === sec.key);

  const hiddenAttr = isExpanded ? undefined : supportsUntilFound ? 'until-found' : true;

  return (
    <div
      ref={panelRef}
      id={`exam-syllabus-${exam.id}`}
      hidden={hiddenAttr}
    >
      <div className="exam-syllabus-body">
        <div className="visually-hidden" role="status" aria-live="polite">
          {liveMessage}
        </div>
        <div className="exam-syllabus-controls">
          <div className="segmented-group" role="group" aria-label={`Filter syllabus topics for ${exam.title}`}>
            {[
              { id: 'all', label: `All (${examTopics.length})` },
              { id: 'in_progress', label: `In Progress (${grouped.inProgress.length})` },
              { id: 'incomplete', label: `Incomplete (${grouped.incomplete.length})` },
              { id: 'complete', label: `Complete (${grouped.complete.length})` }
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                className="segmented-btn"
                aria-pressed={statusFilter === item.id}
                onClick={() => setStatusFilter(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
            <button
              type="button"
              className="btn btn--sm"
              aria-expanded={showBulkImporter}
              onClick={() => setShowBulkImporter((prev) => !prev)}
            >
              <FileUp size={14} aria-hidden="true" />
              <span>{showBulkImporter ? 'Hide Syllabus Importer' : 'Upload / Paste Syllabus'}</span>
            </button>
          </div>
        </div>

        {/* Add single topic or attach existing topic */}
        <form
          className="quick-add-form"
          style={{ gridTemplateColumns: 'minmax(180px, 1.8fr) minmax(120px, 1fr) auto' }}
          onSubmit={handleQuickAdd}
          noValidate
        >
          <div className="field-group">
            <label className="field-label" htmlFor={`exam-add-title-${exam.id}`}>
              Add Syllabus Topic *
            </label>
            <input
              id={`exam-add-title-${exam.id}`}
              type="text"
              className="input"
              value={quickTitle}
              onChange={(e) => {
                setQuickTitle(e.target.value);
                if (quickError) setQuickError('');
              }}
              onKeyDown={handleQuickKeyDown}
              placeholder="Add topic directly to this exam's syllabus..."
              required
            />
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor={`exam-add-section-${exam.id}`}>
              Unit / Chapter
            </label>
            <input
              id={`exam-add-section-${exam.id}`}
              type="text"
              className="input"
              value={quickSection}
              onChange={(e) => setQuickSection(e.target.value)}
              onKeyDown={handleQuickKeyDown}
              placeholder="e.g. Ch. 3"
            />
          </div>

          <div style={{ display: 'flex', alignItems: 'flex-end' }}>
            <button type="submit" className="btn btn--primary" style={{ minBlockSize: '38px' }}>
              <Plus size={14} aria-hidden="true" />
              <span>Add</span>
            </button>
          </div>

          {quickError && (
            <p className="field-error" role="alert" style={{ gridColumn: '1 / -1', margin: 0 }}>
              {quickError}
            </p>
          )}
        </form>

        {unassignedTopics.length > 0 && (
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: '0.5rem',
              alignItems: 'center',
              marginBottom: '1rem',
              padding: '0.5rem 0.65rem',
              borderRadius: 'var(--r-md)',
              border: '1px solid var(--border-subtle)',
              background: 'var(--bg-surface)'
            }}
          >
            <label
              htmlFor={`attach-existing-${exam.id}`}
              style={{ fontSize: '0.85rem', fontWeight: 500, color: 'var(--text-secondary)' }}
            >
              Link General Topic to This Exam:
            </label>
            <select
              id={`attach-existing-${exam.id}`}
              className="select"
              style={{ flex: '1 1 220px', minBlockSize: '32px', paddingBlock: '0.2rem' }}
              value={attachTopicId}
              onChange={(e) => setAttachTopicId(e.target.value)}
            >
              <option value="">Choose an unassigned topic...</option>
              {unassignedTopics.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.section ? `[${t.section}] ` : ''}
                  {t.title}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="btn btn--sm"
              disabled={!attachTopicId}
              onClick={handleAttachExisting}
            >
              Attach Topic
            </button>
          </div>
        )}

        {showBulkImporter && (
          <div
            style={{
              padding: '0.75rem',
              borderRadius: 'var(--r-md)',
              border: '1px solid var(--border-subtle)',
              background: 'var(--bg-surface)',
              marginBottom: '1rem'
            }}
          >
            <div className="field-group">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <label className="field-label" htmlFor={`bulk-exam-${exam.id}`}>
                  Paste or Upload Syllabus for {exam.title}
                </label>
                <div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".txt,.md,.csv,.tsv,.json"
                    className="visually-hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (f) {
                        const text = await f.text();
                        setBulkText(text);
                      }
                      e.target.value = '';
                    }}
                  />
                  <button
                    type="button"
                    className="btn btn--sm"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    Choose File
                  </button>
                </div>
              </div>
              <textarea
                id={`bulk-exam-${exam.id}`}
                className="textarea"
                style={{ minHeight: '100px' }}
                value={bulkText}
                onChange={(e) => setBulkText(e.target.value)}
                placeholder="Paste syllabus list here to auto-detect topics for this exam..."
              />
            </div>
            <div className="intake-actions-row">
              <span className="field-hint">
                {detectedBulk.length} topic{detectedBulk.length === 1 ? '' : 's'} detected
              </span>
              <button
                type="button"
                className="btn btn--primary btn--sm"
                disabled={detectedBulk.length === 0}
                onClick={handleImportBulk}
              >
                Import {detectedBulk.length} into Exam Syllabus
              </button>
            </div>
          </div>
        )}

        {examTopics.length === 0 ? (
          <div className="empty-state">
            <p style={{ margin: 0 }}>
              No syllabus topics assigned to this exam yet. Add one above or import your syllabus.
            </p>
          </div>
        ) : (
          sectionsToRender.map((sec) => (
            <section key={sec.key} className="syllabus-status-group">
              <h4 className="syllabus-group-heading">
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}>
                  <span className={`status-dot status-dot--${sec.key}`} aria-hidden="true" />
                  {sec.label}
                </span>
                <span className="tab-count-box">{sec.items.length}</span>
              </h4>
              {sec.items.length > 0 ? (
                <ul className="topic-list" onFocusCapture={onListFocusCapture}>
                  {sec.items.map((topic) => (
                    <TopicRow
                      key={topic.id}
                      topic={topic}
                      exams={allExams}
                      onUpdateTopic={onUpdateTopic}
                      onDeleteTopic={onDeleteTopic}
                      hideExamBadge
                      dragHandleProps={onReorderTopic ? getHandleProps(topic, sec.items) : null}
                      isGrabbed={grabbedId === topic.id}
                      registerItemRef={registerItemRef}
                      registerHandleRef={registerHandleRef}
                    />
                  ))}
                </ul>
              ) : (
                <p className="field-hint" style={{ margin: '0.25rem 0 0' }}>
                  No {sec.label.toLowerCase()} in this syllabus.
                </p>
              )}
            </section>
          ))
        )}
      </div>
    </div>
  );
}

export default function ExamsTab({
  exams,
  topics,
  onAddExam,
  onUpdateExam,
  onDeleteExam,
  onAddTopics,
  onUpdateTopic,
  onDeleteTopic,
  onReorderTopic
}) {
  const [nowEpochMs, setNowEpochMs] = useState(() => Date.now());
  const [expandedExamIds, setExpandedExamIds] = useState(() => new Set());
  const [examFilter, setExamFilter] = useState('all');

  // Create / Edit exam form state
  const [showExamForm, setShowExamForm] = useState(false);
  const [editingExamId, setEditingExamId] = useState(null);
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(() => addDaysIso(7));
  const [time, setTime] = useState('09:00');
  const [formError, setFormError] = useState('');

  useEffect(() => {
    const timer = setInterval(() => {
      setNowEpochMs(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const enrichedExams = useMemo(() => {
    return exams
      .map((exam) => {
        const countdown = computeExamCountdown(exam.date, exam.time, nowEpochMs);
        const examTopics = topics.filter((t) => t.examId === exam.id);
        const completeCount = examTopics.filter((t) => t.status === 'complete').length;
        const inProgressCount = examTopics.filter((t) => t.status === 'in_progress').length;
        const incompleteCount = examTopics.length - completeCount - inProgressCount;
        const pct =
          examTopics.length === 0 ? 0 : Math.round((completeCount / examTopics.length) * 100);
        return {
          exam,
          countdown,
          examTopics,
          completeCount,
          inProgressCount,
          incompleteCount,
          pct
        };
      })
      .sort((a, b) => {
        if (a.countdown.isPast !== b.countdown.isPast) {
          return a.countdown.isPast ? 1 : -1;
        }
        const ea = a.countdown.epochMs ?? 0;
        const eb = b.countdown.epochMs ?? 0;
        return a.countdown.isPast ? eb - ea : ea - eb;
      });
  }, [exams, topics, nowEpochMs]);

  const visibleExams = useMemo(() => {
    return enrichedExams.filter((entry) => {
      if (examFilter === 'upcoming') return !entry.countdown.isPast;
      if (examFilter === 'concluded') return entry.countdown.isPast;
      return true;
    });
  }, [enrichedExams, examFilter]);

  const unassignedTopics = useMemo(
    () => topics.filter((t) => !t.examId),
    [topics]
  );

  const allExpanded =
    visibleExams.length > 0 && visibleExams.every((entry) => expandedExamIds.has(entry.exam.id));

  const toggleExpandExam = (examId) => {
    setExpandedExamIds((prev) => {
      const next = new Set(prev);
      if (next.has(examId)) next.delete(examId);
      else next.add(examId);
      return next;
    });
  };

  const expandExamOnFind = (examId) => {
    setExpandedExamIds((prev) => {
      if (prev.has(examId)) return prev;
      const next = new Set(prev);
      next.add(examId);
      return next;
    });
  };

  const handleToggleAll = () => {
    if (allExpanded) {
      setExpandedExamIds(new Set());
    } else {
      setExpandedExamIds(new Set(visibleExams.map((e) => e.exam.id)));
    }
  };

  const openNewExamForm = () => {
    setEditingExamId(null);
    setTitle('');
    setDate(addDaysIso(7));
    setTime('09:00');
    setFormError('');
    setShowExamForm(true);
  };

  const openEditExamForm = (exam) => {
    setEditingExamId(exam.id);
    setTitle(exam.title || '');
    setDate(exam.date || addDaysIso(7));
    setTime(exam.time || '09:00');
    setFormError('');
    setShowExamForm(true);
  };

  const handleSaveExam = (event) => {
    event.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setFormError('Examination title is required.');
      return;
    }
    if (!date) {
      setFormError('Examination date is required.');
      return;
    }

    const payload = {
      title: cleanTitle,
      date,
      time: time || '09:00'
    };

    if (editingExamId) {
      onUpdateExam(editingExamId, payload);
    } else {
      const createdId = onAddExam(payload);
      if (createdId) {
        setExpandedExamIds((prev) => new Set(prev).add(createdId));
      }
    }
    setShowExamForm(false);
    setEditingExamId(null);
    setFormError('');
  };

  return (
    <section aria-labelledby="exams-section-heading">
      <div className="exams-header-bar">
        <div>
          <p className="section-kicker">Schedule</p>
          <h2 id="exams-section-heading" className="section-heading">
            Upcoming Examinations ({enrichedExams.filter((e) => !e.countdown.isPast).length} Active)
          </h2>
        </div>

        <div className="exams-header-actions">
          <div className="segmented-group" role="group" aria-label="Filter examinations">
            {[
              { id: 'all', label: `All (${enrichedExams.length})` },
              {
                id: 'upcoming',
                label: `Upcoming (${enrichedExams.filter((e) => !e.countdown.isPast).length})`
              },
              {
                id: 'concluded',
                label: `Concluded (${enrichedExams.filter((e) => e.countdown.isPast).length})`
              }
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                className="segmented-btn"
                aria-pressed={examFilter === item.id}
                onClick={() => setExamFilter(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>

          {visibleExams.length > 0 && (
            <button
              type="button"
              className="btn"
              aria-expanded={allExpanded}
              onClick={handleToggleAll}
            >
              {allExpanded ? 'Collapse All' : 'Expand All'}
            </button>
          )}

          <button
            type="button"
            className="btn btn--primary"
            onClick={() => (showExamForm ? setShowExamForm(false) : openNewExamForm())}
          >
            <Plus size={15} aria-hidden="true" />
            <span>{showExamForm ? 'Close Form' : 'Schedule Exam'}</span>
          </button>
        </div>
      </div>

      {showExamForm && (
        <form className="exam-form-card" onSubmit={handleSaveExam} noValidate>
          <div className="section-header-rule">
            <h3 style={{ margin: 0, fontSize: '1.15rem' }}>
              {editingExamId ? 'Edit Examination Details' : 'Schedule New Examination'}
            </h3>
          </div>

          <div className="exam-form-grid">
            <div className="field-group">
              <label className="field-label" htmlFor="exam-title-input">
                Examination Title *
              </label>
              <input
                id="exam-title-input"
                type="text"
                className="input"
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  if (formError) setFormError('');
                }}
                placeholder="e.g. Algorithms & Complexity Midterm"
                required
              />
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="exam-date-input">
                Exam Date *
              </label>
              <input
                id="exam-date-input"
                type="date"
                className="input"
                value={date}
                onChange={(e) => {
                  setDate(e.target.value);
                  if (formError) setFormError('');
                }}
                required
              />
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="exam-time-input">
                Exam Time
              </label>
              <input
                id="exam-time-input"
                type="time"
                className="input"
                value={time}
                onChange={(e) => setTime(e.target.value)}
              />
            </div>
          </div>

          {formError && (
            <p className="field-error" role="alert" style={{ marginTop: '0.75rem' }}>
              {formError}
            </p>
          )}

          <div className="intake-actions-row" style={{ marginTop: '1rem' }}>
            <div />
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button
                type="button"
                className="btn"
                onClick={() => {
                  setShowExamForm(false);
                  setEditingExamId(null);
                }}
              >
                Cancel
              </button>
              <button type="submit" className="btn btn--primary">
                {editingExamId ? 'Update Examination' : 'Publish Examination'}
              </button>
            </div>
          </div>
        </form>
      )}

      {visibleExams.length === 0 ? (
        <div className="empty-state">
          <p style={{ margin: '0 0 0.45rem', fontWeight: 700 }}>
            No examinations in this view.
          </p>
          <p style={{ margin: 0, fontSize: '0.9rem' }}>
            Click &ldquo;Schedule Exam&rdquo; above to add an upcoming exam with a live countdown
            and expandable syllabus.
          </p>
        </div>
      ) : (
        visibleExams.map(
          ({
            exam,
            countdown,
            examTopics,
            completeCount,
            inProgressCount,
            incompleteCount,
            pct
          }) => {
            const isExpanded = expandedExamIds.has(exam.id);
            const pad2 = (n) => String(n).padStart(2, '0');
            const isUrgent = countdown.urgency === 'imminent';

            return (
              <article key={exam.id} className="exam-card">
                <div className="exam-card-header">
                  <div>
                    <div className="topic-kicker-row" style={{ marginBottom: '0.35rem' }}>
                      <span
                        className={`notion-pill ${
                          countdown.isPast
                            ? ''
                            : countdown.urgency === 'imminent'
                              ? 'notion-pill--red'
                              : countdown.urgency === 'soon'
                                ? 'notion-pill--amber'
                                : 'notion-pill--in_progress'
                        }`}
                      >
                        {countdown.isPast
                          ? 'Concluded'
                          : countdown.urgency === 'imminent'
                            ? 'Within 24 hours'
                            : countdown.urgency === 'soon'
                              ? 'Approaching'
                              : 'Scheduled'}
                      </span>
                    </div>

                    <h3 className="exam-title-heading">
                      <button
                        type="button"
                        className="exam-title-trigger"
                        aria-expanded={isExpanded}
                        aria-controls={`exam-syllabus-${exam.id}`}
                        onClick={() => toggleExpandExam(exam.id)}
                      >
                        <span className="exam-chevron" aria-hidden="true">
                          <ChevronRight size={15} />
                        </span>
                        <span className="exam-title-underline">{exam.title}</span>
                      </button>
                    </h3>
                  </div>

                  {/* Individual Live Countdown Clock */}
                  <div className="exam-countdown-panel">
                    <div
                      className="countdown-grid"
                      aria-label={`Countdown for ${exam.title}: ${countdown.humanLabel}`}
                    >
                      <div className={`countdown-cell ${isUrgent ? 'countdown-cell--imminent' : ''}`}>
                        <span className="countdown-num">{pad2(countdown.days)}</span>
                        <span className="countdown-unit">DAYS</span>
                      </div>
                      <div className={`countdown-cell ${isUrgent ? 'countdown-cell--imminent' : ''}`}>
                        <span className="countdown-num">{pad2(countdown.hours)}</span>
                        <span className="countdown-unit">HRS</span>
                      </div>
                      <div className={`countdown-cell ${isUrgent ? 'countdown-cell--imminent' : ''}`}>
                        <span className="countdown-num">{pad2(countdown.minutes)}</span>
                        <span className="countdown-unit">MIN</span>
                      </div>
                      <div className={`countdown-cell ${isUrgent ? 'countdown-cell--imminent' : ''}`}>
                        <span className="countdown-num">{pad2(countdown.seconds)}</span>
                        <span className="countdown-unit">SEC</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Progress Strip & Exam Actions */}
                <div className="exam-toolbar-strip">
                  <div className="exam-counts-bar">
                    <span>
                      Syllabus: <strong>{examTopics.length}</strong> topics
                    </span>
                    <span>•</span>
                    <span>
                      Complete: <strong>{completeCount}</strong>
                    </span>
                    <span>•</span>
                    <span>
                      In Progress: <strong>{inProgressCount}</strong>
                    </span>
                    <span>•</span>
                    <span>
                      Incomplete: <strong>{incompleteCount}</strong>
                    </span>
                    <span>•</span>
                    <span>
                      Readiness: <strong>{pct}%</strong>
                    </span>
                  </div>

                  <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn btn--sm"
                      onClick={() => toggleExpandExam(exam.id)}
                    >
                      {isExpanded ? 'Hide Syllabus' : 'Open Syllabus'}
                    </button>
                    <button
                      type="button"
                      className="btn btn--sm"
                      onClick={() => openEditExamForm(exam)}
                      aria-label={`Edit exam ${exam.title}`}
                    >
                      <Edit3 size={13} aria-hidden="true" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      className="btn btn--sm btn--icon"
                      onClick={() => onDeleteExam(exam.id)}
                      aria-label={`Delete exam ${exam.title}`}
                      title="Delete exam"
                    >
                      <Trash2 size={13} aria-hidden="true" />
                    </button>
                  </div>
                </div>

                <div className="progress-track" style={{ borderRadius: 0, height: '4px' }}>
                  <div className="progress-fill" style={{ borderRadius: 0, width: `${pct}%` }} />
                </div>

                <ExamSyllabusPanel
                  exam={exam}
                  examTopics={examTopics}
                  unassignedTopics={unassignedTopics}
                  allExams={exams}
                  isExpanded={isExpanded}
                  onBeforeMatch={expandExamOnFind}
                  onAddTopics={onAddTopics}
                  onUpdateTopic={onUpdateTopic}
                  onDeleteTopic={onDeleteTopic}
                  onReorderTopic={onReorderTopic}
                />
              </article>
            );
          }
        )
      )}
    </section>
  );
}
