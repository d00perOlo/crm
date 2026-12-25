import { useEffect } from 'react';
import { useErp } from '../context/ErpContext';

export function useErpShortcuts(): void {
  const {
    toolbar,
    canUndo,
    undo,
    setGlobalSearchOpen,
    setShortcutsModalOpen,
    setAboutModalOpen,
    editingProductId,
  } = useErp();

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      const isEditable =
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        Boolean(target?.isContentEditable);

      const ctrl = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();

      if (ctrl && key === 'k') {
        e.preventDefault();
        setGlobalSearchOpen(true);
        return;
      }

      if (ctrl && key === 's') {
        e.preventDefault();
        toolbar.save?.();
        return;
      }

      if (ctrl && key === 'f') {
        if (toolbar.search) {
          e.preventDefault();
          toolbar.search();
        }
        return;
      }

      if (e.key === 'Escape') {
        setGlobalSearchOpen(false);
        setShortcutsModalOpen(false);
        setAboutModalOpen(false);
        return;
      }

      // Skip editing-hostile shortcuts while typing or inside Product Card modal
      if (isEditable || editingProductId) return;

      if (ctrl && key === 'd') {
        if (toolbar.duplicate) {
          e.preventDefault();
          toolbar.duplicate();
        }
        return;
      }

      if (ctrl && key === 'z') {
        if (canUndo || toolbar.undo) {
          e.preventDefault();
          if (toolbar.undo) toolbar.undo();
          else undo();
        }
        return;
      }

      if (e.key === 'F2') {
        if (toolbar.edit) {
          e.preventDefault();
          toolbar.edit();
        }
        return;
      }

      if (e.key === 'F5') {
        if (toolbar.refresh) {
          e.preventDefault();
          toolbar.refresh();
        }
        return;
      }

      if (e.key === 'Insert') {
        if (toolbar.new) {
          e.preventDefault();
          toolbar.new();
        }
        return;
      }

      if (e.key === 'Delete') {
        if (toolbar.delete) {
          e.preventDefault();
          toolbar.delete();
        }
        return;
      }

      if (e.key === 'Enter' && target?.tagName !== 'BUTTON' && target?.tagName !== 'A') {
        if (toolbar.open) {
          e.preventDefault();
          toolbar.open();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    toolbar,
    canUndo,
    undo,
    setGlobalSearchOpen,
    setShortcutsModalOpen,
    setAboutModalOpen,
    editingProductId,
  ]);
}
