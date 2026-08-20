'use client';

import { useState, useEffect } from 'react';
import { ChevronRight, ChevronDown } from 'lucide-react';

interface Category {
  id: number;
  name: string;
  slug: string;
  is_leaf: number;
  parent_id: number | null;
}

interface CatalogNavProps {
  onSelectCategory: (category: Category) => void;
  selectedSlug?: string;
}

export default function CatalogNav({ onSelectCategory, selectedSlug }: CatalogNavProps) {
  const [rootCategories, setRootCategories] = useState<Category[]>([]);
  const [expanded, setExpanded] = useState<Set<number>>(new Set());
  const [subcategories, setSubcategories] = useState<Record<number, Category[]>>({});
  const [loading, setLoading] = useState(true);

  // Load root categories on mount
  useEffect(() => {
    fetch('/api/catalog/categories')
      .then(res => res.json())
      .then(data => {
        if (data.ok) {
          setRootCategories(data.categories || []);
        }
        setLoading(false);
      })
      .catch(err => {
        console.error('Failed to load catalog:', err);
        setLoading(false);
      });
  }, []);

  // Toggle category expansion
  const toggleCategory = async (category: Category) => {
    const newExpanded = new Set(expanded);
    
    if (expanded.has(category.id)) {
      // Collapse
      newExpanded.delete(category.id);
      setExpanded(newExpanded);
    } else {
      // Expand
      newExpanded.add(category.id);
      setExpanded(newExpanded);
      
      // Load subcategories if not already loaded
      if (!subcategories[category.id] && !category.is_leaf) {
        try {
          const res = await fetch(`/api/catalog/categories/${category.slug}`);
          const data = await res.json();
          if (data.ok && data.subcategories) {
            setSubcategories(prev => ({
              ...prev,
              [category.id]: data.subcategories
            }));
          }
        } catch (err) {
          console.error('Failed to load subcategories:', err);
        }
      }
    }
  };

  const handleCategoryClick = (category: Category) => {
    if (category.is_leaf) {
      // Leaf category - trigger search
      onSelectCategory(category);
    } else {
      // Parent category - toggle expansion
      toggleCategory(category);
    }
  };

  const renderCategory = (category: Category, level: number = 0) => {
    const isExpanded = expanded.has(category.id);
    const hasChildren = !category.is_leaf;
    const isSelected = category.slug === selectedSlug;
    const subs = subcategories[category.id] || [];

    return (
      <div key={category.id} style={{ paddingLeft: `${level * 12}px` }}>
        <button
          onClick={() => handleCategoryClick(category)}
          className={`
            w-full text-left px-3 py-2 rounded-md
            flex items-center gap-2
            hover:bg-primary/10 transition-colors
            ${isSelected ? 'bg-primary/20 text-primary font-medium' : 'text-foreground'}
          `}
        >
          {hasChildren && (
            <span className="flex-shrink-0">
              {isExpanded ? (
                <ChevronDown className="w-4 h-4" />
              ) : (
                <ChevronRight className="w-4 h-4" />
              )}
            </span>
          )}
          {category.is_leaf && <span className="w-4" />}
          <span className="truncate text-sm">{category.name}</span>
        </button>

        {isExpanded && hasChildren && subs.length > 0 && (
          <div className="mt-1">
            {subs.map(sub => renderCategory(sub, level + 1))}
          </div>
        )}
      </div>
    );
  };

  if (loading) {
    return (
      <div className="p-6">
        <div className="animate-pulse space-y-2">
          {[...Array(10)].map((_, i) => (
            <div key={i} className="h-8 bg-muted rounded" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <nav className="p-4 space-y-1 overflow-y-auto h-full">
      <h2 className="text-lg font-semibold mb-4 px-3">
        <span className="gradient-text">Каталог</span>
      </h2>
      {rootCategories.map(cat => renderCategory(cat))}
    </nav>
  );
}
