import Sortable from "sortablejs";

import type ServerTab from "./server-tab.ts";

type TabDragOptions = {
  $tabsContainer: Element;
  getServerTabs: () => ServerTab[];
  onDragStart: () => void;
  onDragEnd: () => void;
  onReorder: (oldIndex: number, newIndex: number) => void;
};

function getPointerX(event: Event): number | undefined {
  if (event instanceof MouseEvent) {
    return event.clientX;
  }

  return typeof TouchEvent !== "undefined" && event instanceof TouchEvent
    ? (event.touches[0]?.clientX ?? event.changedTouches[0]?.clientX)
    : undefined;
}

function endActiveDrag(pointerX: number): void {
  if (typeof PointerEvent !== "undefined") {
    document.dispatchEvent(
      new PointerEvent("pointerup", {
        bubbles: true,
        cancelable: true,
        clientX: pointerX,
      }),
    );
  }

  document.dispatchEvent(
    new MouseEvent("mouseup", {
      bubbles: true,
      cancelable: true,
      clientX: pointerX,
    }),
  );
}

// Enable cross-device (mouse, trackpad, touch, pen) drag-to-reorder for
// organization tabs using SortableJS fallback mode for Electron reliability.
export function initTabDragAndDrop(options: TabDragOptions): void {
  const {$tabsContainer, getServerTabs, onDragStart, onDragEnd, onReorder} =
    options;
  if (!($tabsContainer instanceof HTMLElement)) {
    return;
  }

  let isDragging = false;
  let dragStartLeft = 0;

  const keepOverlayInsideSidebar = (event: Event): void => {
    if (!isDragging) {
      return;
    }

    const $sidebar = $tabsContainer.closest("#sidebar");
    const sidebarBounds = ($sidebar ?? $tabsContainer).getBoundingClientRect();
    const pointerX = getPointerX(event);

    // If the pointer leaves the sidebar width horizontally, end the drag
    // immediately so the overlay is removed and current order is committed.
    if (
      pointerX !== undefined &&
      (pointerX < sidebarBounds.left || pointerX > sidebarBounds.right)
    ) {
      endActiveDrag(pointerX);
      return;
    }

    const $dragOverlay = document.querySelector(".tab-drag-fallback");
    if ($dragOverlay instanceof HTMLElement) {
      const horizontalDragOffset = new DOMMatrix(
        getComputedStyle($dragOverlay).transform,
      ).m41;
      $dragOverlay.style.left = `${dragStartLeft - horizontalDragOffset}px`;
    }
  };

  for (const eventName of ["mousemove", "pointermove", "touchmove"] as const) {
    document.addEventListener(eventName, keepOverlayInsideSidebar, {
      passive: true,
    });
  }

  Sortable.create($tabsContainer, {
    animation: 200,
    easing: "cubic-bezier(0.2, 0, 0, 1)",
    draggable: ".tab:not(.functional-tab)",
    filter: ".functional-tab",
    preventOnFilter: false,
    forceFallback: true,
    fallbackOnBody: true,
    fallbackTolerance: 4,
    touchStartThreshold: 4,
    swapThreshold: 0.5,
    ghostClass: "tab-drag-ghost",
    chosenClass: "tab-drag-chosen",
    fallbackClass: "tab-drag-fallback",
    onMove() {
      return getServerTabs().length >= 2;
    },
    onStart(event) {
      isDragging = true;
      dragStartLeft = event.item.getBoundingClientRect().left;
      onDragStart();
    },
    onEnd(event) {
      isDragging = false;
      onDragEnd();
      const {oldIndex, newIndex} = event;
      if (
        oldIndex === undefined ||
        newIndex === undefined ||
        oldIndex === newIndex
      ) {
        return;
      }

      onReorder(oldIndex, newIndex);
    },
  });
}
