'use client';

import { lazy, Suspense } from 'react';
import { icons, LucideProps } from 'lucide-react';
import { Folder } from 'lucide-react';

interface CategoryIconProps extends Omit<LucideProps, 'ref'> {
  name: string;
  fallback?: React.ComponentType<LucideProps>;
}

/**
 * CategoryIcon - Dynamically renders lucide-react icons by name
 * 
 * @param name - Icon name from lucide-react (e.g., 'Battery', 'Cpu', 'Shield')
 * @param fallback - Fallback icon component (default: Folder)
 */
export default function CategoryIcon({ 
  name, 
  fallback: FallbackIcon = Folder,
  ...props 
}: CategoryIconProps) {
  // @ts-ignore - dynamic icon import
  const Icon = icons[name] as React.ComponentType<LucideProps> | undefined;

  if (!Icon) {
    return <FallbackIcon {...props} />;
  }

  return <Icon {...props} />;
}
