// Return a new array with the element at `oldIndex` moved to `newIndex`.
// Throws a RangeError when either index is invalid or out of bounds.
export function reorderList<T>(
  items: readonly T[],
  oldIndex: number,
  newIndex: number,
): T[] {
  if (
    !Number.isSafeInteger(oldIndex) ||
    !Number.isSafeInteger(newIndex) ||
    oldIndex < 0 ||
    oldIndex >= items.length ||
    newIndex < 0 ||
    newIndex >= items.length
  ) {
    throw new RangeError(
      `Invalid reorder indices: ${oldIndex} -> ${newIndex} (length ${items.length})`,
    );
  }

  const reorderedItems = [...items];
  if (oldIndex === newIndex) {
    return reorderedItems;
  }

  const movedItems = reorderedItems.splice(oldIndex, 1);
  reorderedItems.splice(newIndex, 0, ...movedItems);
  return reorderedItems;
}

// Compute the updated active index after moving an item from `oldIndex` to `newIndex`.
export function remapActiveIndex(
  activeIndex: number,
  oldIndex: number,
  newIndex: number,
): number {
  if (oldIndex === newIndex || activeIndex < 0) {
    return activeIndex;
  }

  if (activeIndex === oldIndex) {
    return newIndex;
  }

  if (
    oldIndex < newIndex &&
    oldIndex < activeIndex &&
    activeIndex <= newIndex
  ) {
    return activeIndex - 1;
  }

  return oldIndex > newIndex &&
    newIndex <= activeIndex &&
    activeIndex < oldIndex
    ? activeIndex + 1
    : activeIndex;
}
