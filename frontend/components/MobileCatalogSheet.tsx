'use client';

import { useState } from 'react';
import { Menu, X } from 'lucide-react';
import TreeNavigation from './TreeNavigation';

/**
 * MobileCatalogSheet - Mobile navigation drawer for catalog
 * 
 * Opens from left side with catalog tree
 */
export default function MobileCatalogSheet() {
  const [open, setOpen] = useState(false);

  return (
    <>
      {/* Trigger Button */}
      <button
        onClick={() => setOpen(true)}
        className="lg:hidden inline-flex items-center gap-2 px-4 py-2 rounded-lg
                   bg-primary/10 hover:bg-primary/20 text-primary
                   transition-colors duration-200"
      >
        <Menu className="w-5 h-5" />
        <span className="text-sm font-medium">Каталог</span>
      </button>

      {/* Overlay */}
      {open && (
        <div 
          className="fixed inset-0 bg-black/50 z-50 lg:hidden"
          onClick={() => setOpen(false)}
        />
      )}

      {/* Sheet */}
      <div 
        className={`
          fixed top-0 left-0 bottom-0 w-80 max-w-[85vw]
          bg-background border-r border-border
          z-50 lg:hidden
          transform transition-transform duration-300 ease-out
          ${open ? 'translate-x-0' : '-translate-x-full'}
        `}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-border">
          <h2 className="text-lg font-semibold">
            <span className="gradient-text">Каталог</span>
          </h2>
          <button
            onClick={() => setOpen(false)}
            className="p-2 rounded-lg hover:bg-accent transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tree Navigation */}
        <div className="overflow-y-auto h-[calc(100%-4rem)] p-4">
          <TreeNavigation />
        </div>
      </div>
    </>
  );
}
