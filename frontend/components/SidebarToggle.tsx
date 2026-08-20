'use client';

import { useSidebar } from '@/contexts/SidebarContext';
import { PanelLeftClose, PanelLeft } from 'lucide-react';

/**
 * SidebarToggle - Button to collapse/expand sidebar
 */
export default function SidebarToggle() {
  const { isCollapsed, toggleSidebar } = useSidebar();

  return (
    <button
      onClick={toggleSidebar}
      className="hidden lg:flex items-center justify-center w-10 h-10 
                 rounded-lg border border-border bg-card hover:bg-accent 
                 hover:border-primary/30 transition-all duration-200
                 shadow-sm hover:shadow-md"
      title={isCollapsed ? 'Показать каталог' : 'Скрыть каталог'}
      aria-label={isCollapsed ? 'Показать каталог' : 'Скрыть каталог'}
    >
      {isCollapsed ? (
        <PanelLeft className="w-5 h-5 text-foreground" />
      ) : (
        <PanelLeftClose className="w-5 h-5 text-foreground" />
      )}
    </button>
  );
}
