'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { ChevronRight, ChevronDown, Folder, FolderOpen, PanelLeftClose, PanelLeft } from 'lucide-react';
import { useSidebar } from '@/contexts/SidebarContext';
import CategoryIcon from './CategoryIcon';
import { getCategoryIcon } from '@/lib/category-icons';

interface Category {
  id: number;
  name: string;
  slug: string;
  is_leaf: number;
  is_root: number;
  parent_id: number | null;
  icon_url?: string;
  children?: Category[];
}

interface TreeNavProps {
  className?: string;
}

/**
 * TreeNavigation - hierarchical category tree
 * 
 * Features:
 * - Collapsible sidebar with toggle button
 * - Hierarchical category tree
 * - Smooth animations
 * - Persistent state (localStorage)
 * - Icons for categories
 */
export default function TreeNavigation({ className = '' }: TreeNavProps) {
  const [categories, setCategories] = useState<Category[]>([]);
  const [expanded, setExpanded] = useState<Set<number>>(new Set());
  const [loading, setLoading] = useState(true);
  const { isCollapsed } = useSidebar();

  // Fetch root categories
  useEffect(() => {
    async function loadCategories() {
      try {
        const res = await fetch('/api/catalog/categories');
        const data = await res.json();
        if (data.ok) {
          setCategories(data.categories);
        }
      } catch (err) {
        console.error('Failed to load categories:', err);
      } finally {
        setLoading(false);
      }
    }
    loadCategories();
  }, []);

  // Toggle category expansion
  const toggleExpand = async (categoryId: number, slug: string) => {
    const newExpanded = new Set(expanded);
    
    if (expanded.has(categoryId)) {
      // Collapse
      newExpanded.delete(categoryId);
      setExpanded(newExpanded);
    } else {
      // Expand - load subcategories if not loaded
      newExpanded.add(categoryId);
      setExpanded(newExpanded);

      // Find category and load children if not already loaded
      const category = findCategory(categories, categoryId);
      if (category && !category.children) {
        try {
          const res = await fetch(`/api/catalog/categories/${slug}`);
          const data = await res.json();
          if (data.ok && data.subcategories) {
            // Update category with children
            setCategories(prev => 
              updateCategoryChildren(prev, categoryId, data.subcategories)
            );
          }
        } catch (err) {
          console.error('Failed to load subcategories:', err);
        }
      }
    }
  };

  if (loading) {
    return (
      <div className={`p-4 space-y-2 ${className} ${isCollapsed ? 'hidden' : ''}`}>
        {[...Array(8)].map((_, i) => (
          <div key={i} className="h-10 bg-muted/50 rounded-lg animate-pulse" />
        ))}
      </div>
    );
  }

  if (isCollapsed) {
    return null;
  }

  return (
    <nav className={`space-y-1 ${className}`}>
      {categories.map(category => (
        <CategoryNode 
          key={category.id}
          category={category}
          level={0}
          expanded={expanded}
          onToggle={toggleExpand}
        />
      ))}
    </nav>
  );
}

/**
 * CategoryNode - Recursive tree node
 */
function CategoryNode({ 
  category, 
  level, 
  expanded,
  onToggle 
}: { 
  category: Category;
  level: number;
  expanded: Set<number>;
  onToggle: (id: number, slug: string) => void;
}) {
  const hasChildren = !category.is_leaf;
  const isExpanded = expanded.has(category.id);
  const paddingLeft = level * 16; // 16px per level

  return (
    <div>
      {/* Category Item */}
      <div 
        className="group flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-accent/50 transition-colors cursor-pointer"
        style={{ paddingLeft: `${paddingLeft + 12}px` }}
        onClick={() => {
          if (hasChildren) {
            onToggle(category.id, category.slug);
          }
        }}
      >
        {/* Expand/Collapse Icon */}
        {hasChildren ? (
          <button 
            className="p-0.5 hover:bg-accent rounded transition-colors"
            onClick={(e) => {
              e.stopPropagation();
              onToggle(category.id, category.slug);
            }}
          >
            {isExpanded ? (
              <ChevronDown className="w-4 h-4 text-muted-foreground" />
            ) : (
              <ChevronRight className="w-4 h-4 text-muted-foreground" />
            )}
          </button>
        ) : (
          <div className="w-5" /> // Spacer for leaf categories
        )}

        {/* Folder/Category Icon */}
        {hasChildren ? (
          isExpanded ? (
            <FolderOpen className="w-4 h-4 text-primary/60" />
          ) : (
            <Folder className="w-4 h-4 text-primary/60" />
          )
        ) : level === 0 ? (
          // Root categories get custom icons
          <CategoryIcon 
            name={getCategoryIcon(category.slug)} 
            className="w-4 h-4 text-primary/60" 
          />
        ) : (
          // Leaf categories get green dot
          <div className="w-2 h-2 rounded-full bg-green-500/60" />
        )}

        {/* Category Name */}
        {category.is_leaf ? (
          <Link 
            href={`/catalog/${category.slug}`}
            className="flex-1 text-sm hover:text-primary transition-colors"
            onClick={(e) => e.stopPropagation()}
          >
            {category.name}
          </Link>
        ) : (
          <span className="flex-1 text-sm font-medium">
            {category.name}
          </span>
        )}
      </div>

      {/* Children */}
      {hasChildren && isExpanded && category.children && (
        <div className="mt-1">
          {category.children.map(child => (
            <CategoryNode 
              key={child.id}
              category={child}
              level={level + 1}
              expanded={expanded}
              onToggle={onToggle}
            />
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * Helper: Find category by ID in tree
 */
function findCategory(categories: Category[], id: number): Category | null {
  for (const cat of categories) {
    if (cat.id === id) return cat;
    if (cat.children) {
      const found = findCategory(cat.children, id);
      if (found) return found;
    }
  }
  return null;
}

/**
 * Helper: Update category with loaded children
 */
function updateCategoryChildren(
  categories: Category[], 
  id: number, 
  children: Category[]
): Category[] {
  return categories.map(cat => {
    if (cat.id === id) {
      return { ...cat, children };
    }
    if (cat.children) {
      return {
        ...cat,
        children: updateCategoryChildren(cat.children, id, children)
      };
    }
    return cat;
  });
}
