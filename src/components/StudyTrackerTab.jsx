import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpToLine, FileUp, Layers, List, Plus, Search, Sparkles, Upload, X } from 'lucide-react';
import { detectTopicsFromInput } from '../utils/topicParser.js';
import { useListDragAndDrop } from '../hooks/useListDragAndDrop.js';
import TopicRow from './TopicRow.jsx';

export default function StudyTrackerTab({
  topics,
  exams,
  onAddTopics,
  onUpdateTopic,
  onDeleteTopic,
  onClearCompleted,
  onReorderTopic
}) {
  const fileInputRef = useRef(null);
  const quickTitleRef = useRef(null);
  const pasteAreaRef = useRef(null);

  // Collapsible creation/import menus: null | 'add' | 'import'
  const [activeDrawer, setActiveDrawer] = useState(null);

  // Syllabus Upload & Auto-Detection state
  const [rawInput, setRawInput] = useState('');
  const [sourceFilename, setSourceFilename] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const [previewTopics, setPreviewTopics] = useState([]);
  const [excludedPreviewIds, setExcludedPreviewIds] = useState(() => new Set());
  const [targetExamId, setTargetExamId] = useState('');
  const [uploadStatusMsg, setUploadStatusMsg] = useState('');

  // Quick add single topic state
  const [newTitle, setNewTitle] = useState('');
  const [newSection, setNewSection] = useState('');
  const [newExamId, setNewExamId] = useState('');
  const [quickAddError, setQuickAddError] = useState('');

  // Ledger filters & view
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [examFilter, setExamFilter] = useState('all');
  const [groupByUnit, setGroupByUnit] = useState(false);

  useEffect(() => {
    if (activeDrawer === 'add') {
      quickTitleRef.current?.focus();
    } else if (activeDrawer === 'import') {
      pasteAreaRef.current?.focus();
    }
  }, [activeDrawer]);

  const detectedTopics = useMemo(
    () => detectTopicsFromInput(rawInput, sourceFilename),
    [rawInput, sourceFilename]
  );

  useEffect(() => {
    setPreviewTopics(detectedTopics);
    setExcludedPreviewIds(new Set());
  }, [detectedTopics]);

  const detectedUnitCount = useMemo(
    () => new Set(previewTopics.map((t) => t.section).filter(Boolean)).size,
    [previewTopics]
  );

  const selectedPreviewTopics = useMemo(
    () => previewTopics.filter((t) => !excludedPreviewIds.has(t.id)),
    [previewTopics, excludedPreviewIds]
  );

  const handleMergePreviewWithAbove = (index) => {
    if (index <= 0) return;
    setPreviewTopics((prev) => {
      const target = prev[index - 1];
      const current = prev[index];
      if (!target || !current) return prev;
      const mergedLinks = [...target.links];
      const seenUrls = new Set(mergedLinks.map((l) => l.url));
      for (const lnk of current.links) {
        if (!seenUrls.has(lnk.url)) {
          seenUrls.add(lnk.url);
          mergedLinks.push(lnk);
        }
      }
      const rank = { incomplete: 0, in_progress: 1, complete: 2 };
      const bestStatus = rank[current.status] > rank[target.status] ? current.status : target.status;
      const combined = {
        ...target,
        title: `${target.title} & ${current.title}`,
        links: mergedLinks,
        status: bestStatus
      };
      return [...prev.slice(0, index - 1), combined, ...prev.slice(index + 1)];
    });
  };

  const toggleDrawer = (drawerName) => {
    setActiveDrawer((prev) => (prev === drawerName ? null : drawerName));
  };

  const handleFileLoad = async (file) => {
    if (!file) return;
    try {
      const content = await file.text();
      setSourceFilename(file.name);
      setRawInput(content);
      setExcludedPreviewIds(new Set());
      setUploadStatusMsg(`Loaded "${file.name}" for automatic topic detection.`);
    } catch {
      setUploadStatusMsg('Unable to read the selected file.');
    }
  };

  const handleDrop = (event) => {
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer?.files?.[0];
    if (file) {
      handleFileLoad(file);
    }
  };

  const handleTogglePreviewItem = (id) => {
    setExcludedPreviewIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handlePublishDetected = () => {
    if (selectedPreviewTopics.length === 0) return;
    const prepared = selectedPreviewTopics.map((item) => ({
      ...item,
      examId: targetExamId || ''
    }));
    const addedCount = onAddTopics(prepared);
    setUploadStatusMsg(
      `Published ${addedCount} topic${addedCount === 1 ? '' : 's'} to your to-do list.`
    );
    setRawInput('');
    setSourceFilename('');
    setExcludedPreviewIds(new Set());
    setActiveDrawer(null);
  };

  const handleQuickAddSubmit = (event) => {
    event.preventDefault();
    const title = newTitle.trim();
    if (!title) {
      setQuickAddError('Enter a topic name before adding.');
      return;
    }
    onAddTopics([
      {
        id: `top_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        title,
        section: newSection.trim(),
        status: 'incomplete',
        examId: newExamId || '',
        links: [],
        notes: ''
      }
    ]);
    setNewTitle('');
    setNewSection('');
    setQuickAddError('');
    quickTitleRef.current?.focus();
  };

  const handleQuickInputKeyDown = (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      if (event.nativeEvent.isComposing || event.keyCode === 229) return;
      event.currentTarget.form?.requestSubmit();
    }
  };

  const stats = useMemo(() => {
    const total = topics.length;
    const complete = topics.filter((t) => t.status === 'complete').length;
    const inProgress = topics.filter((t) => t.status === 'in_progress').length;
    const incomplete = total - complete - inProgress;
    const pct = total === 0 ? 0 : Math.round((complete / total) * 100);
    return { total, complete, inProgress, incomplete, pct };
  }, [topics]);

  const filteredTopics = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return topics.filter((topic) => {
      if (statusFilter !== 'all' && topic.status !== statusFilter) return false;
      if (examFilter === 'unassigned' && topic.examId) return false;
      if (examFilter !== 'all' && examFilter !== 'unassigned' && topic.examId !== examFilter) {
        return false;
      }
      if (q) {
        const hay = `${topic.title} ${topic.section || ''} ${topic.notes || ''} ${(topic.links || [])
          .map((l) => `${l.label} ${l.url}`)
          .join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [topics, searchQuery, statusFilter, examFilter]);

  const groupedByUnit = useMemo(() => {
    const groups = new Map();
    for (const topic of filteredTopics) {
      const key = topic.section?.trim() || 'General / Uncategorized';
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(topic);
    }
    return Array.from(groups.entries());
  }, [filteredTopics]);

  const {
    grabbedId,
    liveMessage,
    registerItemRef,
    registerHandleRef,
    getHandleProps,
    onListFocusCapture
  } = useListDragAndDrop({
    items: filteredTopics,
    onReorder: onReorderTopic
  });

  return (
    <section className="ledger-main" aria-labelledby="ledger-heading">
      <div className="visually-hidden" role="status" aria-live="polite">
        {liveMessage}
      </div>
      {/* Main Header with Expandable Buttons */}
      <div className="section-header-rule">
        <div>
          <p className="section-kicker">Topics</p>
          <h2 id="ledger-heading" className="section-heading">
            Study To-Do List
          </h2>
        </div>

        <div className="ledger-actions">
          <button
            type="button"
            className="btn"
            aria-expanded={activeDrawer === 'import'}
            aria-controls="topic-import-drawer"
            onClick={() => toggleDrawer('import')}
          >
            <Upload size={14} aria-hidden="true" />
            <span>Upload / Parse Topics</span>
          </button>

          <button
            type="button"
            className="btn btn--primary"
            aria-expanded={activeDrawer === 'add'}
            aria-controls="topic-add-drawer"
            onClick={() => toggleDrawer('add')}
          >
            <Plus size={14} aria-hidden="true" />
            <span>Add Topic</span>
          </button>

          {stats.complete > 0 && (
            <button
              type="button"
              className="btn btn--sm"
              onClick={onClearCompleted}
            >
              Clear Completed ({stats.complete})
            </button>
          )}
        </div>
      </div>

      {/* Expandable Add Single Topic Drawer */}
      {activeDrawer === 'add' && (
        <div id="topic-add-drawer" className="expandable-drawer">
          <div className="drawer-header">
            <h3 className="drawer-title">Add Individual Topic</h3>
            <button
              type="button"
              className="btn btn--sm btn--ghost btn--icon"
              onClick={() => setActiveDrawer(null)}
              aria-label="Close Add Topic menu"
            >
              <X size={15} aria-hidden="true" />
            </button>
          </div>

          <form
            className="quick-add-form"
            style={{ border: 'none', padding: 0, margin: 0, background: 'transparent' }}
            onSubmit={handleQuickAddSubmit}
            aria-label="Add single study topic"
            noValidate
          >
            <div className="field-group">
              <label className="field-label" htmlFor="quick-topic-title">
                New Topic *
              </label>
              <input
                ref={quickTitleRef}
                id="quick-topic-title"
                type="text"
                className="input"
                value={newTitle}
                onChange={(e) => {
                  setNewTitle(e.target.value);
                  if (quickAddError) setQuickAddError('');
                }}
                onKeyDown={handleQuickInputKeyDown}
                placeholder="e.g. Red-Black Tree Rotations"
                required
              />
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="quick-topic-section">
                Section (optional)
              </label>
              <input
                id="quick-topic-section"
                type="text"
                className="input"
                value={newSection}
                onChange={(e) => setNewSection(e.target.value)}
                onKeyDown={handleQuickInputKeyDown}
                placeholder="e.g. Module 4"
              />
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="quick-topic-exam">
                Exam
              </label>
              <select
                id="quick-topic-exam"
                className="select"
                value={newExamId}
                onChange={(e) => setNewExamId(e.target.value)}
              >
                <option value="">General Study</option>
                {exams.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {ex.title}
                  </option>
                ))}
              </select>
            </div>

            <div style={{ display: 'flex', alignItems: 'flex-end' }}>
              <button type="submit" className="btn btn--primary" style={{ minBlockSize: '36px' }}>
                <Plus size={15} aria-hidden="true" />
                <span>Add</span>
              </button>
            </div>

            {quickAddError && (
              <p className="field-error" role="alert" style={{ gridColumn: '1 / -1', margin: 0 }}>
                {quickAddError}
              </p>
            )}
          </form>
        </div>
      )}

      {/* Expandable File Uploader & Paragraph/Syllabus Auto-Parser Drawer */}
      {activeDrawer === 'import' && (
        <div id="topic-import-drawer" className="expandable-drawer">
          <div className="drawer-header">
            <div>
              <h3 className="drawer-title">Upload File or Parse Topic List</h3>
              <p className="field-hint" style={{ margin: '0.15rem 0 0' }}>
                Drop a file or paste a paragraph, numbered outline, bulleted list, or comma-separated
                topics to detect individual items automatically.
              </p>
            </div>
            <button
              type="button"
              className="btn btn--sm btn--ghost btn--icon"
              onClick={() => setActiveDrawer(null)}
              aria-label="Close Upload and Parse menu"
            >
              <X size={15} aria-hidden="true" />
            </button>
          </div>

          <div className="import-drawer-grid">
            <div
              className={`dropzone ${isDragging ? 'is-dragging' : ''}`}
              style={{ marginBottom: 0, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
            >
              <Upload size={20} aria-hidden="true" style={{ marginInline: 'auto' }} />
              <p className="dropzone-title">Drop syllabus or topic file here</p>
              <p className="dropzone-sub">
                Supports <code>.txt</code>, <code>.md</code>, <code>.csv</code>, <code>.tsv</code>, or{' '}
                <code>.json</code>
              </p>
              <input
                ref={fileInputRef}
                id="syllabus-file-input"
                type="file"
                accept=".txt,.md,.markdown,.csv,.tsv,.json,text/plain,text/markdown,text/csv"
                className="visually-hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleFileLoad(f);
                  e.target.value = '';
                }}
              />
              <div>
                <button
                  type="button"
                  className="btn"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <FileUp size={15} aria-hidden="true" />
                  <span>Choose File</span>
                </button>
              </div>
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="syllabus-paste-area">
                Paste Paragraph, Outline, or Raw Topics
              </label>
              <textarea
                ref={pasteAreaRef}
                id="syllabus-paste-area"
                className="textarea"
                value={rawInput}
                onChange={(e) => {
                  setRawInput(e.target.value);
                  setExcludedPreviewIds(new Set());
                }}
                placeholder={`Paste any format:\n• Bullet or numbered lists\n• Markdown headings & [ ] / [x] tasks\n• Comma/semicolon lists\n• Topics with URLs`}
              />
              <div className="intake-actions-row" style={{ marginTop: 0 }}>
                <span className="field-hint">
                  {sourceFilename ? `Source: ${sourceFilename}` : 'Detects sections, statuses, and URLs'}
                </span>
                {rawInput && (
                  <button
                    type="button"
                    className="btn btn--sm btn--ghost"
                    onClick={() => {
                      setRawInput('');
                      setSourceFilename('');
                      setExcludedPreviewIds(new Set());
                    }}
                  >
                    Clear Input
                  </button>
                )}
              </div>
            </div>
          </div>

          {previewTopics.length > 0 && (
            <div className="preview-box" aria-live="polite">
              <div className="preview-header">
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                  <strong>
                    <Sparkles size={14} aria-hidden="true" style={{ verticalAlign: 'text-bottom' }} />{' '}
                    {previewTopics.length} Topic{previewTopics.length === 1 ? '' : 's'} Detected
                  </strong>
                  {detectedUnitCount > 0 && (
                    <span className="notion-pill">
                      {detectedUnitCount} Unit{detectedUnitCount === 1 ? '' : 's'} / Module{detectedUnitCount === 1 ? '' : 's'}
                    </span>
                  )}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <label htmlFor="preview-exam-assign" className="field-label">
                    Assign to Exam:
                  </label>
                  <select
                    id="preview-exam-assign"
                    className="select"
                    style={{ width: 'auto', minWidth: '190px', minBlockSize: '30px', paddingBlock: '0.2rem' }}
                    value={targetExamId}
                    onChange={(e) => setTargetExamId(e.target.value)}
                  >
                    <option value="">General Study (Unassigned)</option>
                    {exams.map((ex) => (
                      <option key={ex.id} value={ex.id}>
                        {ex.title}
                      </option>
                    ))}
                  </select>
                  <span className="notion-pill">
                    {selectedPreviewTopics.length} selected
                  </span>
                </div>
              </div>

              <ul className="preview-list">
                {previewTopics.map((item, idx) => {
                  const included = !excludedPreviewIds.has(item.id);
                  return (
                    <li key={item.id} className="preview-item">
                      <input
                        type="checkbox"
                        id={`prev-${item.id}`}
                        checked={included}
                        onChange={() => handleTogglePreviewItem(item.id)}
                        style={{ marginTop: '0.25rem', width: '16px', height: '16px' }}
                      />
                      <label htmlFor={`prev-${item.id}`} style={{ flex: 1, cursor: 'pointer' }}>
                        <div className="preview-item-title">{item.title}</div>
                        <div className="preview-item-meta">
                          {item.section && <span className="notion-pill">{item.section}</span>}
                          <span className={`notion-pill notion-pill--status notion-pill--${item.status}`}>
                            <span className={`status-dot status-dot--${item.status}`} aria-hidden="true" />
                            {item.status === 'complete'
                              ? 'Complete'
                              : item.status === 'in_progress'
                                ? 'In Progress'
                                : 'Incomplete'}
                          </span>
                          {item.links.length > 0 && (
                            <span className="notion-pill">
                              {item.links.length} link{item.links.length === 1 ? '' : 's'}
                            </span>
                          )}
                        </div>
                      </label>
                      {idx > 0 && (
                        <button
                          type="button"
                          className="btn btn--sm btn--ghost"
                          onClick={() => handleMergePreviewWithAbove(idx)}
                          title="Combine this topic with the item above"
                        >
                          <ArrowUpToLine size={13} aria-hidden="true" />
                          <span>Merge</span>
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                <button
                  type="button"
                  className="btn"
                  onClick={() => setActiveDrawer(null)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn btn--primary"
                  disabled={selectedPreviewTopics.length === 0}
                  onClick={handlePublishDetected}
                >
                  Publish {selectedPreviewTopics.length} Topic
                  {selectedPreviewTopics.length === 1 ? '' : 's'} to To-Do List
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {uploadStatusMsg && (
        <div className="inline-status-banner" role="status" aria-live="polite">
          <span>{uploadStatusMsg}</span>
          <button
            type="button"
            className="btn btn--sm btn--ghost btn--icon"
            onClick={() => setUploadStatusMsg('')}
            aria-label="Dismiss import message"
          >
            <X size={14} aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Summary Callout Metrics */}
      <div className="metrics-strip">
        <div className="stat-cell">
          <span className="stat-label">Total Topics</span>
          <span className="stat-value">{stats.total}</span>
        </div>
        <div className="stat-cell">
          <span className="stat-label">
            <span className="status-dot status-dot--incomplete" aria-hidden="true" />
            Incomplete
          </span>
          <span className="stat-value">{stats.incomplete}</span>
        </div>
        <div className="stat-cell">
          <span className="stat-label">
            <span className="status-dot status-dot--in_progress" aria-hidden="true" />
            In Progress
          </span>
          <span className="stat-value">{stats.inProgress}</span>
        </div>
        <div className="stat-cell">
          <span className="stat-label">
            <span className="status-dot status-dot--complete" aria-hidden="true" />
            Complete
          </span>
          <span className="stat-value">{stats.complete}</span>
        </div>
      </div>

      <div className="progress-wrap">
        <div className="progress-meta">
          <span>Overall Study Completion</span>
          <strong>{stats.pct}%</strong>
        </div>
        <div
          className="progress-track"
          role="progressbar"
          aria-valuenow={stats.pct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Overall topic completion percentage"
        >
          <div className="progress-fill" style={{ width: `${stats.pct}%` }} />
        </div>
      </div>

      {/* Search & Filter Toolbar */}
      <div className="toolbar-row">
        <search className="search-box">
          <Search size={16} aria-hidden="true" />
          <label htmlFor="topic-search-input" className="visually-hidden">
            Search topics, sections, notes, or links
          </label>
          <input
            id="topic-search-input"
            type="search"
            className="input"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search topics, sections, or links..."
          />
        </search>

        <div className="segmented-group" role="group" aria-label="Filter by status">
          {[
            { id: 'all', label: 'All' },
            { id: 'incomplete', label: 'Incomplete' },
            { id: 'in_progress', label: 'In Progress' },
            { id: 'complete', label: 'Complete' }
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

        <div className="segmented-group" role="group" aria-label="View layout">
          <button
            type="button"
            className="segmented-btn"
            aria-pressed={!groupByUnit}
            onClick={() => setGroupByUnit(false)}
          >
            <List size={13} aria-hidden="true" style={{ verticalAlign: 'text-bottom', marginRight: '0.25rem' }} />
            List
          </button>
          <button
            type="button"
            className="segmented-btn"
            aria-pressed={groupByUnit}
            onClick={() => setGroupByUnit(true)}
          >
            <Layers size={13} aria-hidden="true" style={{ verticalAlign: 'text-bottom', marginRight: '0.25rem' }} />
            By Unit / Module
          </button>
        </div>

        <div style={{ minWidth: '170px' }}>
          <label htmlFor="ledger-exam-filter" className="visually-hidden">
            Filter topics by examination
          </label>
          <select
            id="ledger-exam-filter"
            className="select"
            style={{ minBlockSize: '34px', paddingBlock: '0.25rem' }}
            value={examFilter}
            onChange={(e) => setExamFilter(e.target.value)}
          >
            <option value="all">All Examinations</option>
            <option value="unassigned">General Study Only</option>
            {exams.map((ex) => (
              <option key={ex.id} value={ex.id}>
                {ex.title}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Clean Full-Width Topic To-Do List (Flat or Unit/Module Grouped) */}
      {filteredTopics.length > 0 ? (
        groupByUnit ? (
          <div className="unit-groups-stack">
            {groupedByUnit.map(([unitTitle, unitItems]) => {
              const doneCount = unitItems.filter((t) => t.status === 'complete').length;
              return (
                <section key={unitTitle} className="unit-group-block">
                  <h3 className="unit-group-heading">
                    <span>{unitTitle}</span>
                    <span className="notion-pill">
                      {doneCount}/{unitItems.length} complete
                    </span>
                  </h3>
                  <ul className="topic-list" onFocusCapture={onListFocusCapture}>
                    {unitItems.map((topic) => (
                      <TopicRow
                        key={topic.id}
                        topic={topic}
                        exams={exams}
                        onUpdateTopic={onUpdateTopic}
                        onDeleteTopic={onDeleteTopic}
                        dragHandleProps={onReorderTopic ? getHandleProps(topic, unitItems) : null}
                        isGrabbed={grabbedId === topic.id}
                        registerItemRef={registerItemRef}
                        registerHandleRef={registerHandleRef}
                      />
                    ))}
                  </ul>
                </section>
              );
            })}
          </div>
        ) : (
          <ul className="topic-list" onFocusCapture={onListFocusCapture}>
            {filteredTopics.map((topic) => (
              <TopicRow
                key={topic.id}
                topic={topic}
                exams={exams}
                onUpdateTopic={onUpdateTopic}
                onDeleteTopic={onDeleteTopic}
                dragHandleProps={onReorderTopic ? getHandleProps(topic, filteredTopics) : null}
                isGrabbed={grabbedId === topic.id}
                registerItemRef={registerItemRef}
                registerHandleRef={registerHandleRef}
              />
            ))}
          </ul>
        )
      ) : (
        <div className="empty-state">
          <p style={{ margin: '0 0 0.35rem', fontWeight: 600 }}>
            No matching study topics found.
          </p>
          <p style={{ margin: 0, fontSize: '0.875rem' }}>
            Use <strong>Add Topic</strong> or <strong>Upload / Parse Topics</strong> above to build
            your to-do list.
          </p>
        </div>
      )}
    </section>
  );
}
