#!/usr/bin/env node

/**
 * Download high-quality PNG icons for all categories from Iconify
 * Uses Iconify API (200,000+ free icons) and Material Design Icons
 */

import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const API_BASE_URL = 'http://localhost:9201/api/catalog/categories';
const OUTPUT_DIR = path.join(__dirname, '../public/category-icons');

// Icon mapping for electronic component categories
// Using Material Design Icons (mdi:) and other Iconify sets
const categoryIcons = {
  'anti-static-esd-clean-room-products': 'mdi:shield-alert',
  'audio-products': 'mdi:speaker-wireless',
  'battery-products': 'mdi:battery-charging',
  'boxes-enclosures-racks': 'mdi:package-variant-closed',
  'cable-assemblies': 'mdi:cable-data',
  'cables-wires': 'mdi:power-plug',  // fixed: cable не существует
  'cables-wires-management': 'mdi:toy-brick',  // fixed: cable-management не существует
  'capacitors': 'mdi:alpha-c-circle',
  'circuit-protection': 'mdi:shield-check',
  'computer-equipment': 'mdi:desktop-classic',
  'connectors-interconnects': 'mdi:connection',
  'crystals-oscillators-resonators': 'mdi:sine-wave',
  'development-boards-kits-programmers': 'mdi:chip',
  'discrete-semiconductor-products': 'mdi:chip',  // fixed: transistor не существует
  'embedded-products': 'mdi:memory',
  'fans-thermal-management': 'mdi:fan',
  'filters': 'mdi:filter-variant',
  'hardware-fasteners-accessories': 'mdi:screwdriver',
  'inductors-coils-chokes': 'mdi:alpha-l-circle',
  'integrated-circuits-ics': 'mdi:chip',
  'labels-tape': 'mdi:label',
  'leds-circuit-board-indicators': 'mdi:led-on',
  'maker-diy-educational': 'mdi:school',
  'optoelectronics': 'mdi:lightbulb-on',
  'panel-meters': 'mdi:gauge',
  'potentiometers-variable-resistors': 'mdi:tune-variant',
  'power-supplies-external-internal-off-board': 'mdi:power-plug',
  'printed-circuit-boards': 'mdi:chip',
  'programmers-development-systems': 'mdi:dev-to',
  'prototyping-fabrication-products': 'mdi:cube-outline',
  'resistors': 'mdi:alpha-r-circle',
  'rf-wireless': 'mdi:wifi',
  'sensors-transducers': 'mdi:motion-sensor',
  'switches': 'mdi:toggle-switch',
  'tape-adhesives-materials': 'mdi:tape-measure',
  'test-measurement': 'mdi:test-tube',
  'tools': 'mdi:tools',
  'transformers': 'mdi:alpha-t-circle',
  'wire-cable': 'mdi:power-plug',
};

/**
 * Download PNG icon from Iconify API
 */
async function downloadIcon(iconName, outputPath, size = 512) {
  const url = `https://api.iconify.design/${iconName}.svg?width=${size}&height=${size}&color=%2300000`;
  
  console.log(`  Fetching: ${url}`);
  
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}: ${response.statusText}`);
  }
  
  const svgData = await response.text();
  
  // Save as SVG (better quality than PNG for web)
  await fs.writeFile(outputPath, svgData, 'utf-8');
  
  return true;
}

/**
 * Fetch categories from backend
 */
async function fetchCategories() {
  try {
    const response = await fetch(API_BASE_URL, {
      headers: { 'Accept': 'application/json' }
    });
    
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    
    const data = await response.json();
    return Array.isArray(data) ? data : data.categories || [];
  } catch (error) {
    console.error('Failed to fetch categories:', error.message);
    return [];
  }
}

/**
 * Main execution
 */
async function main() {
  console.log('📦 Fetching categories from backend...');
  const categories = await fetchCategories();
  
  if (categories.length === 0) {
    console.error('❌ No categories found!');
    process.exit(1);
  }
  
  console.log(`📦 Found ${categories.length} categories`);
  console.log('🎨 Downloading icons from Iconify...\n');
  
  // Ensure output directory exists
  await fs.mkdir(OUTPUT_DIR, { recursive: true });
  
  let successCount = 0;
  let failCount = 0;
  
  for (const [index, category] of categories.entries()) {
    const slug = category.slug;
    const iconName = categoryIcons[slug] || 'mdi:circle-outline';
    const outputPath = path.join(OUTPUT_DIR, `${slug}.svg`);
    
    console.log(`[${index + 1}/${categories.length}] ${category.name}`);
    console.log(`  Icon: ${iconName}`);
    
    try {
      await downloadIcon(iconName, outputPath);
      console.log(`  ✅ Saved: ${slug}.svg\n`);
      successCount++;
      
      // Rate limiting
      await new Promise(resolve => setTimeout(resolve, 300));
    } catch (error) {
      console.log(`  ❌ Failed: ${error.message}\n`);
      failCount++;
    }
  }
  
  console.log('\n📊 Summary:');
  console.log(`   ✅ Generated: ${successCount}`);
  console.log(`   ❌ Failed: ${failCount}`);
  console.log(`   📁 Location: ${OUTPUT_DIR}`);
}

main().catch(console.error);
