import React, { useState } from 'react';
import {
  Check,
  Edit3,
  ExternalLink,
  GripVertical,
  Link2,
  Minus,
  Plus,
  Trash2,
  X
} from 'lucide-react';
import { deriveLinkLabel, normalizeSafeUrl } from '../utils/links.js';

const STATUS_LABELS = {
  incomplete: 'Incomplete',
  in_progress: 'In Progress',
  complete: 'Complete'
};

const NEXT_STATUS = {
  incomplete: 'in_progress',
  in_progress: 'complete',
  complete: 'incomplete'
};

export default function TopicRow({
  topic,
  exams,
  onUpdateTopic,
  onDeleteTopic,
  hideExamBadge = false,
  dragHandleProps = null,
  isGrabbed = false,
  registerItemRef = null,
  registerHandleRef = null
}) {
  const [isEditing, setIsEditing] = useState(false);
  const [showLinkForm, setShowLinkForm] = useState(false);

  // Edit form state
  const [draftTitle, setDraftTitle] = useState(topic.title);
  const [draftSection, setDraftSection] = useState(topic.section || '');
  const [draftExamId, setDraftExamId] = useState(topic.examId || '');
  const [draftStatus, setDraftStatus] = useState(topic.status);
  const [draftNotes, setDraftNotes] = useState(topic.notes || '');
  const [editError, setEditError] = useState('');

  // Add-link state
  const [linkUrl, setLinkUrl] = useState('');
  const [linkLabel, setLinkLabel] = useState('');
  const [linkError, setLinkError] = useState('');

  const linkedExam = exams.find((ex) => ex.id === topic.examId);

  const openEditor = () => {
    setDraftTitle(topic.title);
    setDraftSection(topic.section || '');
    setDraftExamId(topic.examId || '');
    setDraftStatus(topic.status);
    setDraftNotes(topic.notes || '');
    setEditError('');
    setIsEditing(true);
  };

  const handleSaveEdit = (event) => {
    event.preventDefault();
    const trimmed = draftTitle.trim();
    if (!trimmed) {
      setEditError('Topic title cannot be empty.');
      return;
    }
    onUpdateTopic(topic.id, {
      title: trimmed,
      section: draftSection.trim(),
      examId: draftExamId || '',
      status: draftStatus,
      notes: draftNotes.trim()
    });
    setIsEditing(false);
  };

  const handleEditKeyDown = (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      if (event.nativeEvent.isComposing || event.keyCode === 229) {
        return;
      }
      if (event.target.tagName !== 'TEXTAREA') {
        event.preventDefault();
        event.currentTarget.form?.requestSubmit();
      }
    } else if (event.key === 'Escape') {
      setIsEditing(false);
    }
  };

  const handleAddLink = (event) => {
    event.preventDefault();
    const safeUrl = normalizeSafeUrl(linkUrl);
    if (!safeUrl) {
      setLinkError('Enter a valid web address (e.g., https://example.com or ocw.mit.edu/...).');
      return;
    }
    const newLink = {
      id: `lnk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      label: deriveLinkLabel(safeUrl, linkLabel),
      url: safeUrl
    };
    onUpdateTopic(topic.id, {
      links: [...(topic.links || []), newLink]
    });
    setLinkUrl('');
    setLinkLabel('');
    setLinkError('');
    setShowLinkForm(false);
  };

  const handleRemoveLink = (linkId) => {
    onUpdateTopic(topic.id, {
      links: (topic.links || []).filter((lnk) => lnk.id !== linkId)
    });
  };

  return (
    <li
      ref={registerItemRef ? (el) => registerItemRef(topic.id, el) : undefined}
      data-topic-id={topic.id}
      className={`topic-row ${topic.status === 'complete' ? 'is-complete' : ''} ${isGrabbed ? 'is-grabbed' : ''}`.trim()}
    >
      {!isEditing ? (
        <>
          <div className="topic-row-main">
            <div className="topic-row-left">
              {dragHandleProps && (
                <button
                  type="button"
                  ref={registerHandleRef ? (el) => registerHandleRef(topic.id, el) : undefined}
                  className="drag-handle"
                  {...dragHandleProps}
                >
                  <GripVertical size={15} aria-hidden="true" />
                </button>
              )}

              <button
                type="button"
                className="topic-status-cycle"
                data-status={topic.status}
                onClick={() =>
                  onUpdateTopic(topic.id, { status: NEXT_STATUS[topic.status] })
                }
                aria-label={`Topic "${topic.title}" status: ${STATUS_LABELS[topic.status]}. Click to advance status.`}
                title={`Status: ${STATUS_LABELS[topic.status]} (click to cycle)`}
              >
                {topic.status === 'complete' && <Check size={16} aria-hidden="true" />}
                {topic.status === 'in_progress' && <Minus size={16} aria-hidden="true" />}
              </button>

              <div className="topic-content">
                <div className="topic-kicker-row">
                  {topic.section && <span className="notion-pill">{topic.section}</span>}
                  {!hideExamBadge && linkedExam && (
                    <span className="notion-pill">
                      {linkedExam.title}
                    </span>
                  )}
                  <span className={`notion-pill notion-pill--status notion-pill--${topic.status}`}>
                    <span className={`status-dot status-dot--${topic.status}`} aria-hidden="true" />
                    {STATUS_LABELS[topic.status]}
                  </span>
                </div>

                <p className="topic-title-text">{topic.title}</p>

                {topic.notes && <p className="topic-notes-text">{topic.notes}</p>}

                {dragHandleProps && (
                  <span className="reorder-key-hint" aria-hidden="true">
                    {isGrabbed ? 'Arrows to move · Space to drop · Esc to cancel' : 'Space to reorder'}
                  </span>
                )}
              </div>
            </div>

            <div className="topic-row-controls">
              <div className="status-tri-group" role="group" aria-label={`Set status for ${topic.title}`}>
                {['incomplete', 'in_progress', 'complete'].map((statusKey) => (
                  <button
                    key={statusKey}
                    type="button"
                    className="status-tri-btn"
                    aria-pressed={topic.status === statusKey}
                    onClick={() => onUpdateTopic(topic.id, { status: statusKey })}
                  >
                    {statusKey === 'incomplete'
                      ? 'Todo'
                      : statusKey === 'in_progress'
                        ? 'In Progress'
                        : 'Done'}
                  </button>
                ))}
              </div>

              <button
                type="button"
                className="btn btn--sm"
                onClick={() => {
                  setLinkError('');
                  setShowLinkForm((prev) => !prev);
                }}
                aria-expanded={showLinkForm}
              >
                <Link2 size={14} aria-hidden="true" />
                <span>Link</span>
              </button>

              <button
                type="button"
                className="btn btn--sm"
                onClick={openEditor}
                aria-label={`Edit topic ${topic.title}`}
              >
                <Edit3 size={14} aria-hidden="true" />
                <span>Edit</span>
              </button>

              <button
                type="button"
                className="btn btn--sm btn--icon"
                onClick={() => onDeleteTopic(topic.id)}
                aria-label={`Delete topic ${topic.title}`}
                title="Delete topic"
              >
                <Trash2 size={14} aria-hidden="true" />
              </button>
            </div>
          </div>

          {(topic.links?.length > 0 || showLinkForm) && (
            <div className="topic-links-strip">
              {(topic.links || []).map((lnk) => (
                <span key={lnk.id} className="topic-link-box">
                  <a
                    href={lnk.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="topic-link-anchor"
                  >
                    <ExternalLink size={12} aria-hidden="true" />
                    <span>{lnk.label}</span>
                  </a>
                  <button
                    type="button"
                    className="topic-link-action"
                    onClick={() => handleRemoveLink(lnk.id)}
                    aria-label={`Remove link ${lnk.label}`}
                    title="Remove link"
                  >
                    <X size={12} aria-hidden="true" />
                  </button>
                </span>
              ))}
            </div>
          )}

          {showLinkForm && (
            <form className="inline-subform" onSubmit={handleAddLink} noValidate>
              <div className="inline-subform-grid">
                <div className="field-group">
                  <label className="field-label" htmlFor={`url-${topic.id}`}>
                    Resource URL *
                  </label>
                  <input
                    id={`url-${topic.id}`}
                    type="url"
                    className="input"
                    value={linkUrl}
                    onChange={(e) => {
                      setLinkUrl(e.target.value);
                      if (linkError) setLinkError('');
                    }}
                    placeholder="https://... or ocw.mit.edu/..."
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    required
                  />
                </div>
                <div className="field-group">
                  <label className="field-label" htmlFor={`lbl-${topic.id}`}>
                    Label (optional)
                  </label>
                  <input
                    id={`lbl-${topic.id}`}
                    type="text"
                    className="input"
                    value={linkLabel}
                    onChange={(e) => setLinkLabel(e.target.value)}
                    placeholder="e.g. Lecture Video, Notes"
                  />
                </div>
                <button type="submit" className="btn btn--primary">
                  <Plus size={14} aria-hidden="true" />
                  <span>Attach</span>
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={() => setShowLinkForm(false)}
                >
                  Cancel
                </button>
              </div>
              {linkError && (
                <p className="field-error" role="alert" style={{ marginTop: '0.5rem' }}>
                  {linkError}
                </p>
              )}
            </form>
          )}
        </>
      ) : (
        <form className="inline-subform" style={{ marginLeft: 0 }} onSubmit={handleSaveEdit} noValidate>
          <div className="topic-edit-grid">
            <div className="field-group topic-edit-full">
              <label className="field-label" htmlFor={`edit-title-${topic.id}`}>
                Topic Title *
              </label>
              <input
                id={`edit-title-${topic.id}`}
                type="text"
                className="input"
                value={draftTitle}
                onChange={(e) => {
                  setDraftTitle(e.target.value);
                  if (editError) setEditError('');
                }}
                onKeyDown={handleEditKeyDown}
                required
              />
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor={`edit-section-${topic.id}`}>
                Section / Unit
              </label>
              <input
                id={`edit-section-${topic.id}`}
                type="text"
                className="input"
                value={draftSection}
                onChange={(e) => setDraftSection(e.target.value)}
                onKeyDown={handleEditKeyDown}
                placeholder="e.g. Module 2"
              />
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor={`edit-status-${topic.id}`}>
                Progress Status
              </label>
              <select
                id={`edit-status-${topic.id}`}
                className="select"
                value={draftStatus}
                onChange={(e) => setDraftStatus(e.target.value)}
              >
                <option value="incomplete">Incomplete</option>
                <option value="in_progress">In Progress</option>
                <option value="complete">Complete</option>
              </select>
            </div>

            <div className="field-group topic-edit-full">
              <label className="field-label" htmlFor={`edit-exam-${topic.id}`}>
                Assigned Examination
              </label>
              <select
                id={`edit-exam-${topic.id}`}
                className="select"
                value={draftExamId}
                onChange={(e) => setDraftExamId(e.target.value)}
              >
                <option value="">General Study (Unassigned)</option>
                {exams.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {ex.title}
                  </option>
                ))}
              </select>
            </div>

            <div className="field-group topic-edit-full">
              <label className="field-label" htmlFor={`edit-notes-${topic.id}`}>
                Study Notes
              </label>
              <textarea
                id={`edit-notes-${topic.id}`}
                className="textarea"
                style={{ minHeight: '72px' }}
                value={draftNotes}
                onChange={(e) => setDraftNotes(e.target.value)}
                placeholder="Key formulas, chapters, or reminders..."
              />
            </div>
          </div>

          {editError && (
            <p className="field-error" role="alert" style={{ marginTop: '0.5rem' }}>
              {editError}
            </p>
          )}

          <div className="intake-actions-row" style={{ marginTop: '0.75rem' }}>
            <div />
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button
                type="button"
                className="btn"
                onClick={() => setIsEditing(false)}
              >
                Cancel
              </button>
              <button type="submit" className="btn btn--primary">
                Save Changes
              </button>
            </div>
          </div>
        </form>
      )}
    </li>
  );
}
