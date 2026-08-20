interface CategoryMapping {
  slug: string
  keywords: RegExp[]
}

const categoryMappings: CategoryMapping[] = [
  { slug: "transistors", keywords: [/transistor|mosfet|bjt|fet|2n\d+|bc\d+|bss\d+/i] },
  { slug: "resistors", keywords: [/resistor|ohm|Ω/i] },
  { slug: "capacitors", keywords: [/capacitor|farad|µf|uf|pf|nf/i] },
  { slug: "diodes", keywords: [/diode|1n\d+/i] },
  { slug: "leds-and-displays", keywords: [/led|display/i] },
  { slug: "connectors", keywords: [/connector|plug|socket|header|jackscrew|cable assy/i] },
  { slug: "switches", keywords: [/switch|button/i] },
  { slug: "memory", keywords: [/memory|flash|eeprom|sram/i] },
  { slug: "microcontrollers-and-processors", keywords: [/processor|mcu|cpu|arm|avr|pic|microcontroller/i] },
  { slug: "amplifiers", keywords: [/amplifier|op-amp|opamp/i] },
  { slug: "power-management", keywords: [/regulator|ldo|dc-dc|ltc|power/i] },
]

interface Product {
  mpn?: string
  title?: string
  description_short?: string
}

export function getCategoryMapping(component: Product): { slug: string } {
  const text = `${component.mpn || ""} ${component.title || ""} ${component.description_short || ""}`.toLowerCase()
  const match = categoryMappings.find((mapping) => mapping.keywords.some((regex) => regex.test(text)))
  return { slug: match?.slug || "integrated-circuits-ics" }
}

export function getCategoryName(component: Product): string {
  const text = `${component.mpn || ""} ${component.title || ""} ${component.description_short || ""}`.toLowerCase()
  if (/transistor|mosfet|bjt|fet|2n\d+|bc\d+|bss\d+/i.test(text)) return "Транзисторы"
  if (/resistor|ohm|Ω/i.test(text)) return "Резисторы"
  if (/capacitor|farad|µf|uf|pf|nf/i.test(text)) return "Конденсаторы"
  if (/diode|1n\d+/i.test(text)) return "Диоды"
  if (/led/i.test(text)) return "Светодиоды"
  if (/connector|plug|socket|header|jackscrew|cable assy/i.test(text)) return "Разъёмы"
  if (/switch|button/i.test(text)) return "Переключатели"
  if (/memory|flash|eeprom|sram/i.test(text)) return "Память"
  if (/processor|mcu|cpu|arm|avr|pic/i.test(text)) return "Микроконтроллеры"
  if (/amplifier|op-amp|opamp/i.test(text)) return "Усилители"
  if (/regulator|ldo|dc-dc|ltc/i.test(text)) return "Питание"
  return "Компонент"
}
