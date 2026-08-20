'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ChevronRight, LayoutGrid, ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { ScrollArea } from '@/components/ui/scroll-area';

interface Category {
  id: number;
  name: string;
  slug: string;
  is_leaf?: number;
  is_root?: number;
}

interface CatalogMegaMenuProps {
  className?: string;
}

export function CatalogMegaMenu({ className }: CatalogMegaMenuProps) {
  const router = useRouter();
  const [rootCategories, setRootCategories] = useState<Category[]>([]);
  const [subcategories, setSubcategories] = useState<Record<number, Category[]>>({});
  const [hoveredCategory, setHoveredCategory] = useState<Category | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [expandedMobile, setExpandedMobile] = useState<number | null>(null);
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);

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

  const handleCategoryHover = useCallback((category: Category) => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    setHoveredCategory(category);
    loadSubcategories(category);
  }, [loadSubcategories]);

  const handleMouseLeave = useCallback(() => {
    timeoutRef.current = setTimeout(() => {
      setIsOpen(false);
      setHoveredCategory(null);
    }, 200);
  }, []);

  const handleMouseEnter = useCallback(() => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    setIsOpen(true);
  }, []);

  const toggleMobileCategory = async (category: Category) => {
    if (expandedMobile === category.id) {
      setExpandedMobile(null);
    } else {
      setExpandedMobile(category.id);
      await loadSubcategories(category);
    }
  };

  const navigateTo = (href: string) => {
    router.push(href);
    setIsOpen(false);
    setIsMobileOpen(false);
  };

  const CategoryItem = ({ cat, isActive, onHover, onClick }: {
    cat: Category;
    isActive: boolean;
    onHover: () => void;
    onClick: () => void;
  }) => {
    const name = cat.name;
    const needsTooltip = name.length > 28;
    const content = (
      <button
        className={cn(
          "w-full flex items-center justify-between gap-2 px-3 py-2 text-sm text-left transition-colors",
          isActive ? "bg-primary/10 text-primary" : "hover:bg-muted/50 text-foreground/80"
        )}
        onMouseEnter={onHover}
        onClick={onClick}
      >
        <span className="truncate flex-1 min-w-0">{name}</span>
        <ChevronRight className="size-4 text-muted-foreground flex-shrink-0" />
      </button>
    );
    return (
      <Tooltip delayDuration={300}>
        <TooltipTrigger asChild>{content}</TooltipTrigger>
        <TooltipContent side="right" className="max-w-xs"><p>{name}</p></TooltipContent>
      </Tooltip>
    );
  };

  const SubcategoryLink = ({ sub }: { sub: Category }) => {
    const name = sub.name;
    const href = sub.is_leaf ? `/results?category=${sub.slug}` : `/catalog/${sub.slug}`;
    const needsTooltip = name.length > 35;
    const content = (
      <Link
        href={href}
        className="block py-1 text-sm text-muted-foreground hover:text-primary transition-colors truncate"
        onClick={() => setIsOpen(false)}
      >
        {name}
      </Link>
    );
    return (
      <Tooltip delayDuration={300}>
        <TooltipTrigger asChild>{content}</TooltipTrigger>
        <TooltipContent side="top" className="max-w-sm"><p>{sub.name}</p></TooltipContent>
      </Tooltip>
    );
  };

  const subs = hoveredCategory ? subcategories[hoveredCategory.id] || [] : [];

  return (
    <TooltipProvider>
      <div
        className={cn("relative hidden lg:block", className)}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
      >
        <button
          className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors rounded-full"
        >
          <LayoutGrid className="size-5" />
          <span>Каталог</span>
          <ChevronDown className={cn("size-4 transition-transform", isOpen && "rotate-180")} />
        </button>

        {isOpen && (
          <div className="absolute top-full left-0 mt-2 flex bg-background border border-border rounded-lg shadow-2xl overflow-hidden z-50">
            <ScrollArea className="w-72 max-h-[60vh] border-r border-border">
              <div className="py-1">{isLoading ? (
                  <div className="p-3 space-y-2">
                    {[...Array(12)].map((_, i) => (<div key={i} className="h-7 bg-muted rounded animate-pulse" />))}
                  </div>
                ) : (
                  rootCategories.map(cat => (
                    <CategoryItem
                      key={cat.id}
                      cat={cat}
                      isActive={hoveredCategory?.id === cat.id}
                      onHover={() => handleCategoryHover(cat)}
                      onClick={() => navigateTo(`/catalog/${cat.slug}`)}
                    />
                  ))
                )}
              </div>
            </ScrollArea>
            <div className="w-[400px] max-h-[60vh] overflow-hidden flex flex-col">
              {hoveredCategory ? (
                <>
                  <div className="p-3 border-b border-border bg-muted/30">
                    <Link
                      href={`/catalog/${hoveredCategory.slug}`}
                      className="text-base font-semibold text-primary hover:underline"
                      onClick={() => setIsOpen(false)}
                    >
                      {hoveredCategory.name} →
                    </Link>
                  </div>
                  <ScrollArea className="flex-1 p-3">
                    {subs.length > 0 ? (
                      <div className="grid grid-cols-2 gap-x-4 gap-y-0.5">
                        {subs.map(sub => (<SubcategoryLink key={sub.id} sub={sub} />))}
                      </div>
                    ) : (
                      <div className="py-8 text-center text-muted-foreground text-sm">Загрузка...</div>
                    )}
                  </ScrollArea>
                </>
              ) : (
                <div className="flex-1 flex items-center justify-center text-muted-foreground text-sm p-8">
                  <p>← Наведите на категорию</p>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      <div className="lg:hidden">
        <Sheet open={isMobileOpen} onOpenChange={setIsMobileOpen}>
          <SheetTrigger asChild>
            <button className="flex items-center gap-2 px-3 py-2 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors">
              <LayoutGrid className="size-5" />
              <span>Каталог</span>
            </button>
          </SheetTrigger>
          <SheetContent side="left" className="w-full sm:max-w-sm p-0">
            <SheetHeader className="p-4 border-b">
              <SheetTitle>Каталог</SheetTitle>
            </SheetHeader>
            <ScrollArea className="h-[calc(100vh-65px)]">
              <div className="py-2">
                {isLoading ? (
                  <div className="p-4 space-y-3">
                    {[...Array(15)].map((_, i) => (<div key={i} className="h-10 bg-muted rounded animate-pulse" />))}
                  </div>
                ) : (
                  rootCategories.map(cat => (
                    <div key={cat.id} className="border-b border-border/30">
                      <button
                        className="w-full flex items-center justify-between px-4 py-3 text-left"
                        onClick={() => toggleMobileCategory(cat)}
                      >
                        <span className="font-medium text-sm">{cat.name}</span>
                        <ChevronRight className={cn("size-5 text-muted-foreground transition-transform", expandedMobile === cat.id && "rotate-90")} />
                      </button>
                      {expandedMobile === cat.id && (
                        <div className="bg-muted/20 pb-2">
                          <Link
                            href={`/catalog/${cat.slug}`}
                            className="block px-6 py-2 text-sm text-primary font-medium"
                            onClick={() => setIsMobileOpen(false)}
                          >
                            Все категории →
                          </Link>
                          {subcategories[cat.id]?.map(sub => (
                            <Link
                              key={sub.id}
                              href={sub.is_leaf ? `/results?category=${sub.slug}` : `/catalog/${sub.slug}`}
                              className="block px-6 py-2 text-sm text-muted-foreground"
                              onClick={() => setIsMobileOpen(false)}
                            >
                              {sub.name}
                            </Link>
                          ))}
                        </div>
                      )}
                    </div>
                  ))
                )}
                <div className="p-4">
                  <Link
                    href="/catalog"
                    className="block w-full text-center py-3 bg-primary text-primary-foreground rounded-lg font-medium text-sm"
                    onClick={() => setIsMobileOpen(false)}
                  >
                    Открыть полный каталог
                  </Link>
                </div>
              </div>
            </ScrollArea>
          </SheetContent>
        </Sheet>
      </div>
    </TooltipProvider>
  );
}

export default CatalogMegaMenu;
