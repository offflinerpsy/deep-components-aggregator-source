'use client';

import { useState } from 'react';
import { Package, Warning } from '@phosphor-icons/react';
import CatalogNav from './CatalogNav';
import ResultsClient from './ResultsClient';

interface Category {
  id: number;
  name: string;
  slug: string;
  is_leaf: number;
  parent_id: number | null;
}

export default function CatalogLayout() {
  const [selectedCategory, setSelectedCategory] = useState<Category | null>(null);

  return (
    <div className="flex h-[calc(100vh-4rem)] overflow-hidden">
      {/* Left Sidebar - Navigation */}
      <aside className="w-80 border-r border-border glass-card overflow-y-auto">
        <CatalogNav 
          onSelectCategory={setSelectedCategory}
          selectedSlug={selectedCategory?.slug}
        />
      </aside>

      {/* Right Content Area */}
      <main className="flex-1 overflow-y-auto">
        {selectedCategory ? (
          <div className="container mx-auto px-6 py-12">
            <div className="mb-6">
              <h1 className="text-3xl font-bold mb-2">
                <span className="gradient-text">{selectedCategory.name}</span>
              </h1>
              <p className="text-sm text-muted-foreground mb-3">
                Конечная категория — введите запрос для поиска компонентов
              </p>
              
              {/* Предупреждение о глобальном поиске */}
              <div className="bg-yellow-500/10 border border-yellow-500/30 rounded-lg p-4 mb-6">
                <div className="flex items-start gap-3">
                  <Warning size={22} className="text-yellow-600" />
                  <div>
                    <p className="font-medium text-yellow-700 dark:text-yellow-400 mb-1">
                      Поиск по всей базе
                    </p>
                    <p className="text-sm text-yellow-600/90 dark:text-yellow-500/80">
                      Сейчас поиск работает по всем категориям. Фильтрация по категории "{selectedCategory.name}" 
                      будет добавлена в следующей версии.
                    </p>
                  </div>
                </div>
              </div>
            </div>
            
            {/* Search interface */}
            <ResultsClient initial={null} q="" category={selectedCategory.slug} />
          </div>
        ) : (
          <div className="flex items-center justify-center h-full">
            <div className="text-center space-y-4">
              <Package size={42} className="mx-auto text-muted-foreground" />
              <h2 className="text-2xl font-semibold text-muted-foreground">
                Выберите категорию
              </h2>
              <p className="text-sm text-muted-foreground max-w-md">
                Используйте навигацию слева для выбора категории компонентов.
                Конечные категории откроют форму поиска.
              </p>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
