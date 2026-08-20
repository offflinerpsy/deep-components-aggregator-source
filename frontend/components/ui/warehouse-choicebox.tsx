"use client"

import React from "react"
import clsx from "clsx"
import { Check } from "@phosphor-icons/react"

// Адаптированный ChoiceboxGroup для выбора складов
// Использует наши цвета (primary, emerald) и единый шрифт

interface WarehouseOption {
  id: string
  name: string
  stock: number
  price: number
  eta?: string
}

interface WarehouseChoiceboxProps {
  warehouses: WarehouseOption[]
  value: string
  onChange: (id: string) => void
  formatPrice: (price: number) => string
  className?: string
}

export function WarehouseChoicebox({
  warehouses,
  value,
  onChange,
  formatPrice,
  className
}: WarehouseChoiceboxProps) {
  return (
    <div className={clsx("flex flex-col gap-3", className)}>
      {warehouses.map((warehouse) => {
        const isSelected = warehouse.id === value
        
        return (
          <div
            key={warehouse.id}
            onClick={() => onChange(warehouse.id)}
            className={clsx(
              "relative w-full rounded-lg border transition-all duration-150 cursor-pointer",
              isSelected 
                ? "border-blue-600 bg-blue-50 dark:bg-blue-950/20" 
                : "border-gray-300 hover:border-gray-400 bg-white dark:bg-background"
            )}
          >
            <div className="flex items-center gap-4 p-4">
              {/* Radio indicator */}
              <div className={clsx(
                "relative shrink-0 w-4 h-4 rounded-full border-2 transition-all duration-200",
                "after:absolute after:w-2 after:h-2 after:rounded-full",
                "after:top-1/2 after:left-1/2 after:-translate-x-1/2 after:-translate-y-1/2",
                "after:transition-transform after:duration-200",
                isSelected 
                  ? "border-blue-600 after:bg-blue-600 after:scale-100" 
                  : "border-gray-400 after:bg-gray-400 after:scale-0"
              )}>
                <input
                  type="radio"
                  value={warehouse.id}
                  checked={isSelected}
                  onChange={() => onChange(warehouse.id)}
                  className="absolute w-[1px] h-[1px] p-0 m-[-1px] overflow-hidden whitespace-nowrap border-0"
                />
              </div>
              
              {/* Content */}
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className={clsx(
                    "text-sm",
                    isSelected ? "text-blue-900 dark:text-blue-100" : "text-foreground"
                  )}>
                    {warehouse.name}
                  </span>
                  {isSelected && (
                    <span className="inline-flex items-center rounded-full bg-blue-100 dark:bg-blue-900/30 px-2 py-0.5 text-xs text-blue-700 dark:text-blue-300">
                      <Check size={13} aria-hidden="true" /> Выбран
                    </span>
                  )}
                </div>
                <div className={clsx(
                  "text-sm mt-0.5",
                  isSelected ? "text-blue-800 dark:text-blue-200" : "text-muted-foreground"
                )}>
                  В наличии: {warehouse.stock.toLocaleString("ru-RU")} шт
                  {warehouse.eta && <span className="ml-1">· Срок: {warehouse.eta}</span>}
                </div>
              </div>
              
              {/* Price */}
              <div className="text-right shrink-0">
                <div className={clsx(
                  "text-base font-semibold",
                  isSelected ? "text-emerald-600 dark:text-emerald-400" : "text-emerald-600 dark:text-emerald-400"
                )}>
                  {formatPrice(warehouse.price)}
                </div>
                <div className="text-xs text-muted-foreground">за шт</div>
              </div>
            </div>
          </div>
        )
      })}
    </div>
  )
}

// Компактная версия для мобильных
export function WarehouseChoiceboxCompact({
  warehouses,
  value,
  onChange,
  formatPrice,
  className
}: WarehouseChoiceboxProps) {
  return (
    <div className={clsx("flex flex-col gap-2", className)}>
      {warehouses.map((warehouse) => {
        const isSelected = warehouse.id === value
        
        return (
          <div
            key={warehouse.id}
            onClick={() => onChange(warehouse.id)}
            className={clsx(
              "flex items-center gap-3 p-3 rounded-lg border transition-all duration-150 cursor-pointer",
              isSelected 
                ? "border-primary bg-primary/5" 
                : "border-border hover:border-primary/50"
            )}
          >
            {/* Radio */}
            <div className={clsx(
              "shrink-0 w-4 h-4 rounded-full border-2",
              "after:absolute after:w-2 after:h-2 after:rounded-full relative",
              "after:top-1/2 after:left-1/2 after:-translate-x-1/2 after:-translate-y-1/2",
              "after:transition-transform",
              isSelected 
                ? "border-primary after:bg-primary after:scale-100" 
                : "border-muted-foreground after:scale-0"
            )} />
            
            {/* Info */}
            <div className="flex-1 min-w-0 text-sm">
              <span className="font-medium text-foreground">{warehouse.name}</span>
              <span className="text-muted-foreground ml-2">
                ({warehouse.stock.toLocaleString("ru-RU")} шт)
              </span>
            </div>
            
            {/* Price */}
            <span className="font-semibold text-emerald-600 dark:text-emerald-400 text-sm">
              {formatPrice(warehouse.price)}
            </span>
          </div>
        )
      })}
    </div>
  )
}
