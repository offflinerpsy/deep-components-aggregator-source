export interface CategoryVisual {
  gradient: string
  bgColor: string
}

const defaultVisual: CategoryVisual = {
  gradient: "from-primary/20 to-primary/5",
  bgColor: "bg-secondary",
}

export function getCategoryVisual(_slug: string): CategoryVisual {
  return defaultVisual
}
