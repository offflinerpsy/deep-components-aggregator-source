"use client"

import * as React from "react"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion"
import { cn } from "@/lib/utils"

interface ProductSectionProps {
  specsContent: React.ReactNode
  offersContent: React.ReactNode
  offersCount: number
  defaultTab?: "specs" | "offers"
}

/**
 * Адаптивный компонент для секций "Характеристики" и "Предложения":
 * - На десктопе (md+): современные табы с красивым переключением
 * - На мобилке (<md): аккордеон для экономии места
 */
export function ProductSections({ 
  specsContent, 
  offersContent, 
  offersCount,
  defaultTab = "specs" 
}: ProductSectionProps) {
  const offersLabel = offersCount > 0 ? `Предложения (${offersCount})` : "Предложения"

  return (
    <>
      {/* Десктоп: современные табы (стиль из референса) */}
      <div className="hidden md:block">
        <Tabs defaultValue={defaultTab} className="mx-auto border rounded-md overflow-hidden bg-white dark:bg-background">
          <TabsList className="border-b w-full gap-1 rounded-b-none">
            <TabsTrigger value="specs">
              Характеристики
            </TabsTrigger>
            <TabsTrigger value="offers">
              {offersLabel}
            </TabsTrigger>
          </TabsList>
          <TabsContent value="specs" className="p-6 bg-white dark:bg-background">
            {specsContent}
          </TabsContent>
          <TabsContent value="offers" className="p-6 bg-white dark:bg-background">
            {offersContent}
          </TabsContent>
        </Tabs>
      </div>

      {/* Мобилка: аккордеон */}
      <div className="md:hidden">
        <Accordion type="multiple" defaultValue={["specs"]} className="border rounded-xl overflow-hidden bg-white dark:bg-background">
          <AccordionItem value="specs" className="border-b">
            <AccordionTrigger className="px-4 text-sm font-medium hover:no-underline hover:bg-muted/30">
              Характеристики
            </AccordionTrigger>
            <AccordionContent className="px-4">
              {specsContent}
            </AccordionContent>
          </AccordionItem>
          <AccordionItem value="offers" className="border-0">
            <AccordionTrigger className="px-4 text-sm font-medium hover:no-underline hover:bg-muted/30">
              {offersLabel}
            </AccordionTrigger>
            <AccordionContent className="px-4">
              {offersContent}
            </AccordionContent>
          </AccordionItem>
        </Accordion>
      </div>
    </>
  )
}
