import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

function prefersReducedMotion() {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/**
 * Provides pointer-capture drag reordering (with drop marker, layout midpoints,
 * edge autoscroll, Escape cancel, and FLIP animation) plus accessible
 * Space/Enter + ArrowUp/ArrowDown keyboard grab-move-drop reordering.
 */
export function useListDragAndDrop({ items, onReorder }) {
  const [grabbedId, setGrabbedId] = useState(null);
  const [liveMessage, setLiveMessage] = useState('');

  const dragRef = useRef(null);
  const grabSnapshotRef = useRef(null);
  const flipBeforeRectsRef = useRef(null);
  const pendingFocusIdRef = useRef(null);
  const isMovingFocusRef = useRef(false);
  const rafAutoscrollRef = useRef(null);
  const announceTimerRef = useRef(null);
  const itemElsRef = useRef(new Map());
  const handleElsRef = useRef(new Map());

  const announce = useCallback((msg, delayMs = 60) => {
    if (announceTimerRef.current) {
      clearTimeout(announceTimerRef.current);
    }
    setLiveMessage('');
    announceTimerRef.current = setTimeout(() => {
      setLiveMessage(msg);
    }, delayMs);
  }, []);

  const registerItemRef = useCallback((id, el) => {
    if (el) itemElsRef.current.set(id, el);
    else itemElsRef.current.delete(id);
  }, []);

  const registerHandleRef = useCallback((id, el) => {
    if (el) handleElsRef.current.set(id, el);
    else handleElsRef.current.delete(id);
  }, []);

  // FLIP animation + focus/scroll restoration after React commits a reorder
  useLayoutEffect(() => {
    const beforeRects = flipBeforeRectsRef.current;
    const focusId = pendingFocusIdRef.current;

    if (focusId) {
      pendingFocusIdRef.current = null;
      const itemEl = itemElsRef.current.get(focusId);
      const handleEl = handleElsRef.current.get(focusId);
      itemEl?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      if (handleEl) {
        isMovingFocusRef.current = true;
        handleEl.focus({ preventScroll: true });
        requestAnimationFrame(() => {
          isMovingFocusRef.current = false;
        });
      }
    }

    if (beforeRects) {
      flipBeforeRectsRef.current = null;
      if (!prefersReducedMotion()) {
        for (const [id, oldRect] of beforeRects.entries()) {
          const el = itemElsRef.current.get(id);
          if (!el) continue;
          el.getAnimations().forEach((anim) => anim.finish());
          const newRect = el.getBoundingClientRect();
          const dy = oldRect.top - newRect.top;
          if (Math.abs(dy) >= 1) {
            el.animate(
              [{ translate: `0 ${dy}px` }, { translate: '0 0' }],
              { duration: 190, easing: 'cubic-bezier(0.2, 0, 0, 1)' }
            );
          }
        }
      }
    }
  }, [items]);

  const clearDropMarker = useCallback((listEl) => {
    if (!listEl) return;
    listEl.removeAttribute('data-drop');
    listEl.style.removeProperty('--drop-x');
    listEl.style.removeProperty('--drop-y');
    listEl.style.removeProperty('--drop-w');
    listEl.style.removeProperty('--drop-h');
  }, []);

  const computeDropTarget = useCallback(
    (listEl, itemEl, clientY) => {
      const listRect = listEl.getBoundingClientRect();
      const children = Array.from(listEl.children).filter((el) =>
        el.hasAttribute('data-topic-id')
      );
      if (children.length < 2) {
        clearDropMarker(listEl);
        return null;
      }

      const clampedY = Math.max(listRect.top, Math.min(clientY, listRect.bottom));
      const pointerInListY = clampedY - listRect.top;

      let beforeEl = null;
      for (const child of children) {
        const midpoint = child.offsetTop + child.offsetHeight / 2;
        if (midpoint > pointerInListY) {
          beforeEl = child;
          break;
        }
      }

      // Skip no-op drops onto own slot
      if (beforeEl === itemEl || beforeEl === itemEl.nextElementSibling) {
        clearDropMarker(listEl);
        return null;
      }

      let markerY;
      if (beforeEl) {
        markerY = beforeEl.getBoundingClientRect().top;
      } else {
        const lastEl = children[children.length - 1];
        markerY = lastEl.getBoundingClientRect().bottom;
      }

      listEl.setAttribute('data-drop', 'true');
      listEl.style.setProperty('--drop-x', `${listRect.left}px`);
      listEl.style.setProperty('--drop-y', `${markerY}px`);
      listEl.style.setProperty('--drop-w', `${listRect.width}px`);
      listEl.style.setProperty('--drop-h', '2px');

      if (beforeEl) {
        return {
          targetId: beforeEl.getAttribute('data-topic-id'),
          position: 'before'
        };
      }
      const lastSibling = children.filter((c) => c !== itemEl).pop();
      return lastSibling
        ? { targetId: lastSibling.getAttribute('data-topic-id'), position: 'after' }
        : null;
    },
    [clearDropMarker]
  );

  const stopAutoscroll = useCallback(() => {
    if (rafAutoscrollRef.current) {
      cancelAnimationFrame(rafAutoscrollRef.current);
      rafAutoscrollRef.current = null;
    }
  }, []);

  const cleanupPointerDrag = useCallback(
    (animateReset = false) => {
      stopAutoscroll();
      const drag = dragRef.current;
      dragRef.current = null;
      document.documentElement.classList.remove('is-dragging-list');

      if (!drag) return;
      const { itemEl, listEl, handleEl, pointerId } = drag;
      clearDropMarker(listEl);

      if (handleEl?.hasPointerCapture?.(pointerId)) {
        try {
          handleEl.releasePointerCapture(pointerId);
        } catch {
          // ignore if already released
        }
      }

      if (itemEl) {
        const currentRect = animateReset ? itemEl.getBoundingClientRect() : null;
        itemEl.classList.remove('is-dragged');
        itemEl.style.removeProperty('translate');

        if (animateReset && currentRect && !prefersReducedMotion()) {
          const finalRect = itemEl.getBoundingClientRect();
          const dy = currentRect.top - finalRect.top;
          if (Math.abs(dy) >= 1) {
            itemEl.animate(
              [{ translate: `0 ${dy}px` }, { translate: '0 0' }],
              { duration: 180, easing: 'cubic-bezier(0.2, 0, 0, 1)' }
            );
          }
        }
      }
    },
    [clearDropMarker, stopAutoscroll]
  );

  const captureSiblingRects = useCallback((listEl, draggedEl = null, draggedVisualRect = null) => {
    const rects = new Map();
    if (!listEl) return rects;
    for (const child of listEl.children) {
      const id = child.getAttribute('data-topic-id');
      if (!id) continue;
      if (child === draggedEl && draggedVisualRect) {
        rects.set(id, draggedVisualRect);
      } else {
        rects.set(id, child.getBoundingClientRect());
      }
    }
    return rects;
  }, []);

  useEffect(() => {
    const handlePointerMove = (event) => {
      const drag = dragRef.current;
      if (!drag || event.pointerId !== drag.pointerId) return;

      drag.currentClientY = event.clientY;
      const rawDelta = event.clientY - drag.startY;

      if (!drag.active) {
        if (Math.abs(rawDelta) < 3) return;
        drag.active = true;
        document.documentElement.classList.add('is-dragging-list');
        drag.itemEl.classList.add('is-dragged');
      }

      const scrollOffset = window.scrollY - drag.startScrollY;
      drag.itemEl.style.translate = `0 ${rawDelta + scrollOffset}px`;
      drag.dropTarget = computeDropTarget(drag.listEl, drag.itemEl, event.clientY);

      if (!rafAutoscrollRef.current) {
        let lastTime = performance.now();
        const step = (now) => {
          const activeDrag = dragRef.current;
          if (!activeDrag || !activeDrag.active) {
            rafAutoscrollRef.current = null;
            return;
          }
          const dt = Math.min(48, now - lastTime);
          lastTime = now;

          const edgeZone = Math.max(48, Math.min(activeDrag.itemEl.offsetHeight, window.innerHeight / 3));
          const y = activeDrag.currentClientY;
          let scrollDelta = 0;

          if (y < edgeZone) {
            const ratio = Math.min(1.5, (edgeZone - y) / edgeZone);
            scrollDelta = -ratio * 0.65 * dt;
          } else if (y > window.innerHeight - edgeZone) {
            const ratio = Math.min(1.5, (y - (window.innerHeight - edgeZone)) / edgeZone);
            scrollDelta = ratio * 0.65 * dt;
          }

          if (Math.abs(scrollDelta) >= 0.5) {
            window.scrollBy(0, scrollDelta);
            const updatedOffset = window.scrollY - activeDrag.startScrollY;
            const dy = activeDrag.currentClientY - activeDrag.startY + updatedOffset;
            activeDrag.itemEl.style.translate = `0 ${dy}px`;
            activeDrag.dropTarget = computeDropTarget(
              activeDrag.listEl,
              activeDrag.itemEl,
              activeDrag.currentClientY
            );
          }

          rafAutoscrollRef.current = requestAnimationFrame(step);
        };
        rafAutoscrollRef.current = requestAnimationFrame(step);
      }
    };

    const handlePointerUp = (event) => {
      const drag = dragRef.current;
      if (!drag || event.pointerId !== drag.pointerId) return;

      if (!drag.active) {
        cleanupPointerDrag(false);
        return;
      }

      const { topicId, itemEl, listEl, dropTarget } = drag;
      itemEl.getAnimations().forEach((anim) => anim.finish());
      const releasedRect = itemEl.getBoundingClientRect();

      if (dropTarget) {
        flipBeforeRectsRef.current = captureSiblingRects(listEl, itemEl, releasedRect);
        cleanupPointerDrag(false);
        onReorder(topicId, dropTarget.targetId, dropTarget.position);

        const idx = items.findIndex((t) => t.id === topicId);
        const title = idx !== -1 ? items[idx].title : 'topic';
        announce(`Moved ${title}`);
      } else {
        cleanupPointerDrag(true);
      }
    };

    const handlePointerCancel = (event) => {
      const drag = dragRef.current;
      if (!drag || event.pointerId !== drag.pointerId) return;
      cleanupPointerDrag(true);
    };

    const handleWindowKeyDown = (event) => {
      if (event.key === 'Escape' && dragRef.current?.active) {
        event.preventDefault();
        cleanupPointerDrag(true);
        announce('Reorder cancelled');
      }
    };

    document.addEventListener('pointermove', handlePointerMove);
    document.addEventListener('pointerup', handlePointerUp);
    document.addEventListener('pointercancel', handlePointerCancel);
    window.addEventListener('keydown', handleWindowKeyDown);

    return () => {
      document.removeEventListener('pointermove', handlePointerMove);
      document.removeEventListener('pointerup', handlePointerUp);
      document.removeEventListener('pointercancel', handlePointerCancel);
      window.removeEventListener('keydown', handleWindowKeyDown);
      stopAutoscroll();
    };
  }, [announce, captureSiblingRects, cleanupPointerDrag, computeDropTarget, items, onReorder, stopAutoscroll]);

  const getHandleProps = useCallback(
    (topic, visibleList) => {
      const index = visibleList.findIndex((t) => t.id === topic.id);
      const isGrabbed = grabbedId === topic.id;

      return {
        'aria-pressed': isGrabbed,
        'aria-label': `Reorder ${topic.title}, position ${index + 1} of ${visibleList.length}. Press Space to grab, Up or Down arrows to move.`,
        onPointerDown: (event) => {
          if (event.button !== 0 || dragRef.current) return;
          const handleEl = event.currentTarget;
          const itemEl = handleEl.closest('[data-topic-id]');
          const listEl = itemEl?.closest('ul.topic-list');
          if (!itemEl || !listEl || visibleList.length < 2) return;

          try {
            handleEl.setPointerCapture(event.pointerId);
          } catch {
            // ignore unsupported capture
          }

          dragRef.current = {
            topicId: topic.id,
            pointerId: event.pointerId,
            startY: event.clientY,
            currentClientY: event.clientY,
            startScrollY: window.scrollY,
            itemEl,
            listEl,
            handleEl,
            active: false,
            dropTarget: null
          };
        },
        onLostPointerCapture: (event) => {
          const drag = dragRef.current;
          if (!drag || event.pointerId !== drag.pointerId) return;
          cleanupPointerDrag(true);
        },
        onKeyDown: (event) => {
          const handleEl = event.currentTarget;
          const itemEl = handleEl.closest('[data-topic-id]');
          const listEl = itemEl?.closest('ul.topic-list');

          if (event.key === ' ' || event.key === 'Enter') {
            event.preventDefault();
            if (isGrabbed) {
              setGrabbedId(null);
              grabSnapshotRef.current = null;
              announce(`Dropped ${topic.title} at position ${index + 1} of ${visibleList.length}`);
            } else {
              if (visibleList.length < 2) return;
              grabSnapshotRef.current = {
                topicId: topic.id,
                prevId: index > 0 ? visibleList[index - 1].id : null,
                nextId: index < visibleList.length - 1 ? visibleList[index + 1].id : null
              };
              setGrabbedId(topic.id);
              announce(
                `Grabbed ${topic.title}, position ${index + 1} of ${visibleList.length}. Use Up and Down arrows to move, Space or Enter to drop, Escape to cancel.`
              );
            }
            return;
          }

          if (!isGrabbed) return;

          if (event.key === 'Escape') {
            event.preventDefault();
            const snap = grabSnapshotRef.current;
            setGrabbedId(null);
            grabSnapshotRef.current = null;
            if (snap && snap.topicId === topic.id) {
              flipBeforeRectsRef.current = captureSiblingRects(listEl);
              pendingFocusIdRef.current = topic.id;
              if (snap.nextId) {
                onReorder(topic.id, snap.nextId, 'before');
              } else if (snap.prevId) {
                onReorder(topic.id, snap.prevId, 'after');
              }
            }
            announce(`Reorder cancelled for ${topic.title}`);
            return;
          }

          if (event.key === 'ArrowUp' && index > 0) {
            event.preventDefault();
            const prevTopic = visibleList[index - 1];
            flipBeforeRectsRef.current = captureSiblingRects(listEl);
            pendingFocusIdRef.current = topic.id;
            onReorder(topic.id, prevTopic.id, 'before');
            announce(`Moved ${topic.title} up to position ${index} of ${visibleList.length}`, 220);
          } else if (event.key === 'ArrowDown' && index < visibleList.length - 1) {
            event.preventDefault();
            const nextTopic = visibleList[index + 1];
            flipBeforeRectsRef.current = captureSiblingRects(listEl);
            pendingFocusIdRef.current = topic.id;
            onReorder(topic.id, nextTopic.id, 'after');
            announce(`Moved ${topic.title} down to position ${index + 2} of ${visibleList.length}`, 220);
          }
        },
        onBlur: () => {
          if (isGrabbed && !isMovingFocusRef.current) {
            setGrabbedId(null);
            grabSnapshotRef.current = null;
          }
        }
      };
    },
    [announce, captureSiblingRects, cleanupPointerDrag, grabbedId, onReorder]
  );

  const onListFocusCapture = useCallback((event) => {
    const item = event.target.closest('[data-topic-id]');
    if (
      item &&
      event.target.matches('.drag-handle:focus-visible') &&
      item.getAnimations().length === 0
    ) {
      item.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }, []);

  return {
    grabbedId,
    liveMessage,
    registerItemRef,
    registerHandleRef,
    getHandleProps,
    onListFocusCapture
  };
}
