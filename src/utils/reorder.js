/**
 * Reorders `movedId` inside `topics` relative to `targetId` (`'before'` | `'after'`).
 * Works consistently across both full lists and filtered/grouped subsets.
 */
export function reorderTopics(topics, movedId, targetId, position = 'before') {
  if (!Array.isArray(topics) || !movedId || !targetId || movedId === targetId) {
    return topics;
  }

  const fromIndex = topics.findIndex((t) => t.id === movedId);
  const targetExists = topics.some((t) => t.id === targetId);
  if (fromIndex === -1 || !targetExists) {
    return topics;
  }

  const movingItem = topics[fromIndex];
  const withoutMoved = [...topics.slice(0, fromIndex), ...topics.slice(fromIndex + 1)];
  const targetIndex = withoutMoved.findIndex((t) => t.id === targetId);
  if (targetIndex === -1) {
    return topics;
  }

  const insertIndex = position === 'after' ? targetIndex + 1 : targetIndex;
  if (insertIndex === fromIndex) {
    return topics;
  }

  return [
    ...withoutMoved.slice(0, insertIndex),
    movingItem,
    ...withoutMoved.slice(insertIndex)
  ];
}
