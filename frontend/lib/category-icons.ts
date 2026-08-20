/**
 * Category Icon Mapping
 * Maps category names/slugs to lucide-react icon names
 */

export const categoryIcons: Record<string, string> = {
  // Anti-Static, ESD
  'anti-static-esd-clean-room-products': 'ShieldCheck',
  
  // Audio
  'audio-products': 'Volume2',
  
  // Battery
  'battery-products': 'Battery',
  
  // Boxes, Enclosures
  'boxes-enclosures-racks': 'Box',
  
  // Cables
  'cable-assemblies': 'Cable',
  'cables-wires': 'Cable',
  'cables-wires-management': 'Cable',
  
  // Capacitors
  'capacitors': 'Zap',
  
  // Circuit Protection
  'circuit-protection': 'Shield',
  
  // Computers
  'computer-equipment': 'Monitor',
  'embedded-computers': 'Cpu',
  
  // Connectors
  'connectors-interconnects': 'Plug',
  
  // Crystals, Oscillators
  'crystals-oscillators-resonators': 'Gem',
  
  // Development
  'development-boards-kits-programmers': 'Wrench',
  
  // Semiconductors
  'discrete-semiconductor-products': 'Chip',
  
  // Thermal
  'fans-thermal-management': 'Fan',
  
  // Filters
  'filters': 'Filter',
  
  // Hardware
  'hardware-fasteners-accessories': 'Hammer',
  
  // Inductors
  'inductors-coils-chokes': 'Coil',
  
  // Industrial
  'industrial-automation-and-controls': 'Factory',
  'industrial-supplies': 'Building',
  
  // ICs
  'integrated-circuits-ics': 'Cpu',
  
  // Isolators
  'isolators': 'SeparatorHorizontal',
  
  // Kits
  'kits': 'Package',
  
  // Labels
  'labels-signs-barriers-identification': 'Tag',
  
  // Power
  'line-protection-distribution-backups': 'Zap',
  
  // Magnetics
  'magnetics-transformer-inductor-components': 'Magnet',
  
  // Education
  'maker-diy-educational': 'GraduationCap',
  
  // Memory
  'memory-cards-modules': 'HardDrive',
  
  // Motors
  'motors-actuators-solenoids-and-drivers': 'Cog',
  
  // Networking
  'networking-solutions': 'Network',
  
  // Optoelectronics
  'optoelectronics': 'Lightbulb',
  
  // PCB
  'printed-circuit-boards': 'CircuitBoard',
  
  // Power Supplies
  'power-supplies-board-mount': 'BatteryCharging',
  'power-supplies-external-internal-off-board': 'PowerCircle',
  
  // Programmable Logic
  'programmable-logic-ics': 'Binary',
  
  // Prototyping
  'prototyping-fabrication-products': 'Pencil',
  
  // RF
  'rf-if-and-rfid': 'Radio',
  
  // Relays
  'relays': 'ToggleLeft',
  
  // Resistors
  'resistors': 'Waves',
  
  // Robotics
  'robotics-cnc-control': 'Bot',
  
  // Sensors
  'sensors-transducers': 'Gauge',
  
  // Solar
  'solar-cells-power-accessories': 'Sun',
  
  // Static Control
  'static-control-products': 'ShieldAlert',
  
  // Switches
  'switches': 'ToggleRight',
  
  // Tape
  'tape-adhesives-materials': 'Paperclip',
  
  // Test & Measurement
  'test-and-measurement': 'Ruler',
  
  // Tools
  'tools': 'Wrench',
  
  // Transformers
  'transformers': 'Zap',
  
  // USB
  'usb-dvi-hdmi-connectors': 'Usb',
  
  // Default fallback
  'default': 'Folder',
};

/**
 * Get icon name for a category slug
 */
export function getCategoryIcon(slug: string): string {
  return categoryIcons[slug] || categoryIcons['default'];
}
