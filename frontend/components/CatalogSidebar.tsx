'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  ChevronRight, 
  LayoutGrid, 
  X, 
  Cpu, 
  Zap, 
  CircuitBoard,
  Cable,
  Radio,
  Battery,
  Gauge,
  Box,
  Layers,
  Settings
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Button } from '@/components/ui/button';

interface Category {
  id: number;
  name: string;
  slug: string;
  is_leaf?: number;
  is_root?: number;
}

interface CatalogSidebarProps {
  className?: string;
}

// Иконки для категорий
const categoryIcons: Record<string, React.ReactNode> = {
  'semiconductors': <Cpu className="size-4" />,
  'integrated-circuits': <CircuitBoard className="size-4" />,
  'transistors': <Zap className="size-4" />,
  'diodes': <Zap className="size-4" />,
  'connectors': <Cable className="size-4" />,
  'passive-components': <Gauge className="size-4" />,
  'capacitors': <Battery className="size-4" />,
  'resistors': <Gauge className="size-4" />,
  'inductors': <Radio className="size-4" />,
  'electromechanical': <Settings className="size-4" />,
  'optoelectronics': <Radio className="size-4" />,
  'power-management': <Battery className="size-4" />,
  'sensors': <Gauge className="size-4" />,
  'default': <Box className="size-4" />,
};

const getCategoryIcon = (slug: string) => {
  return categoryIcons[slug] || categoryIcons['default'];
};

export function CatalogSidebar({ className }: CatalogSidebarProps) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [rootCategories, setRootCategories] = useState<Category[]>([]);
  const [subcategories, setSubcategories] = useState<Record<number, Category[]>>({});
  const [expandedCategory, setExpandedCategory] = useState<number | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Загрузка категорий
  useEffect(() => {
    fetch('/api/catalog/categories')
      .then(res => res.json())
      .then(data => {
        if (data.ok && data.categories) {
          setRootCategories(data.categories);
        }
        setIsLoading(false);
      })
      .catch(err => {
        console.error('Failed to load catalog:', err);
        setIsLoading(false);
      });
  }, []);

  // Загрузка подкатегорий
  const loadSubcategories = useCallback(async (category: Category) => {
    if (subcategories[category.id]) return;
    const res = await fetch(`/api/catalog/categories/${category.slug}`);
    const data = await res.json();
    if (data.ok && data.subcategories) {
      setSubcategories(prev => ({
        ...prev,
        [category.id]: data.subcategories,
      }));
    }
  }, [subcategories]);

  // Переключение категории
  const toggleCategory = async (category: Category) => {
    if (expandedCategory === category.id) {
      setExpandedCategory(null);
    } else {
      setExpandedCategory(category.id);
      await loadSubcategories(category);
    }
  };

  // Закрытие по Escape
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    if (isOpen) {
      document.addEventListener('keydown', handleKeyDown);
      document.body.style.overflow = 'hidden';
    }
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = '';
    };
  }, [isOpen]);

  return (
    <>
      {/* Stylish Protruding Tab Trigger - Fixed to Left Side (Desktop Only) */}
      <motion.button
        onClick={() => setIsOpen(true)}
        whileHover={{ x: 4, scale: 1.02 }}
        whileTap={{ scale: 0.98 }}
        className={cn(
          "fixed left-0 top-1/2 -translate-y-1/2 z-40",
          "hidden lg:flex items-center gap-2 pl-3 pr-4 py-4",
          "bg-gradient-to-r from-background/95 to-background/80",
          "backdrop-blur-xl border border-l-0 border-border/50",
          "rounded-r-2xl shadow-lg shadow-black/10",
          "text-sm font-medium text-muted-foreground hover:text-foreground",
          "transition-all duration-300 group",
          "hover:shadow-xl hover:shadow-primary/10 hover:border-primary/30",
          className
        )}
      >
        <div className="p-2 rounded-lg bg-primary/10 group-hover:bg-primary/20 transition-colors">
          <LayoutGrid className="size-5 text-primary" />
        </div>
        <div className="flex flex-col items-start">
          <span className="font-semibold text-foreground">Каталог</span>
          <span className="text-xs text-muted-foreground">Категории</span>
        </div>
        <ChevronRight className="size-4 ml-1 text-muted-foreground group-hover:text-primary group-hover:translate-x-1 transition-all" />
      </motion.button>

      {/* Overlay + Sidebar */}
      <AnimatePresence>
        {isOpen && (
          <>
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm"
              onClick={() => setIsOpen(false)}
            />

            {/* Sidebar Panel - Glass Effect */}
            <motion.div
              initial={{ x: '-100%', opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: '-100%', opacity: 0 }}
              transition={{ type: 'spring', damping: 25, stiffness: 250 }}
              className={cn(
                "fixed left-0 top-0 z-50 h-full w-[320px] sm:w-[380px]",
                "bg-gradient-to-br from-background/98 via-background/95 to-background/90",
                "backdrop-blur-2xl backdrop-saturate-150",
                "border-r border-border/30 shadow-2xl shadow-black/20",
                "before:absolute before:inset-0 before:bg-gradient-to-b before:from-primary/5 before:to-transparent before:pointer-events-none"
              )}
            >
              {/* Header */}
              <div className="flex items-center justify-between p-4 border-b border-border/50">
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-lg bg-primary/10">
                    <LayoutGrid className="size-5 text-primary" />
                  </div>
                  <div>
                    <h2 className="font-semibold text-foreground">Каталог</h2>
                    <p className="text-xs text-muted-foreground">Все категории</p>
                  </div>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => setIsOpen(false)}
                  className="rounded-full hover:bg-muted"
                >
                  <X className="size-5" />
                </Button>
              </div>

              {/* Categories List */}
              <ScrollArea className="h-[calc(100vh-140px)]">
                <div className="p-2">
                  {isLoading ? (
                    // Skeleton
                    <div className="space-y-1 p-2">
                      {[...Array(12)].map((_, i) => (
                        <div key={i} className="h-12 bg-muted/50 rounded-lg animate-pulse" />
                      ))}
                    </div>
                  ) : (
                    // Categories
                    <div className="space-y-1">
                      {rootCategories.map(cat => (
                        <div key={cat.id}>
                          {/* Category Button */}
                          <button
                            onClick={() => toggleCategory(cat)}
                            className={cn(
                              "w-full flex items-center gap-3 px-3 py-3 rounded-lg text-left",
                              "transition-all duration-200",
                              expandedCategory === cat.id 
                                ? "bg-primary/10 text-primary" 
                                : "hover:bg-muted/50 text-foreground"
                            )}
                          >
                            <span className={cn(
                              "p-2 rounded-md transition-colors",
                              expandedCategory === cat.id 
                                ? "bg-primary/20" 
                                : "bg-muted/50"
                            )}>
                              {getCategoryIcon(cat.slug)}
                            </span>
                            <span className="flex-1 font-medium text-sm truncate">
                              {cat.name}
                            </span>
                            <ChevronRight className={cn(
                              "size-4 text-muted-foreground transition-transform duration-200",
                              expandedCategory === cat.id && "rotate-90"
                            )} />
                          </button>

                          {/* Subcategories */}
                          <AnimatePresence>
                            {expandedCategory === cat.id && (
                              <motion.div
                                initial={{ height: 0, opacity: 0 }}
                                animate={{ height: 'auto', opacity: 1 }}
                                exit={{ height: 0, opacity: 0 }}
                                transition={{ duration: 0.2 }}
                                className="overflow-hidden"
                              >
                                <div className="ml-4 pl-4 border-l border-border/50 py-2 space-y-0.5">
                                  {/* "Все" link */}
                                  <Link
                                    href={`/catalog/${cat.slug}`}
                                    onClick={() => setIsOpen(false)}
                                    className="flex items-center gap-2 px-3 py-2 text-sm font-medium text-primary hover:bg-primary/5 rounded-md transition-colors"
                                  >
                                    <Layers className="size-3.5" />
                                    Все в «{cat.name}»
                                  </Link>
                                  
                                  {/* Subcategories */}
                                  {subcategories[cat.id]?.length > 0 ? (
                                    subcategories[cat.id].map(sub => (
                                      <Link
                                        key={sub.id}
                                        href={sub.is_leaf ? `/results?category=${sub.slug}` : `/catalog/${sub.slug}`}
                                        onClick={() => setIsOpen(false)}
                                        className="block px-3 py-2 text-sm text-muted-foreground hover:text-foreground hover:bg-muted/30 rounded-md transition-colors truncate"
                                      >
                                        {sub.name}
                                      </Link>
                                    ))
                                  ) : (
                                    <div className="px-3 py-2 text-sm text-muted-foreground">
                                      Загрузка...
                                    </div>
                                  )}
                                </div>
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </ScrollArea>

              {/* Footer */}
              <div className="absolute bottom-0 left-0 right-0 p-4 border-t border-border/50 bg-background/95 backdrop-blur-xl">
                <Link
                  href="/catalog"
                  onClick={() => setIsOpen(false)}
                  className="flex items-center justify-center gap-2 w-full py-3 bg-primary text-primary-foreground rounded-lg font-medium text-sm hover:bg-primary/90 transition-colors"
                >
                  <LayoutGrid className="size-4" />
                  Открыть полный каталог
                </Link>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </>
  );
}

export default CatalogSidebar;
