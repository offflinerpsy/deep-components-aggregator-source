#!/usr/bin/env node

/**
 * Generate colorful SVG icons for all categories using v0 API
 */

import fs from 'fs/promises';
import path from 'path';

const V0_API_KEY = 'v1:K9pGKBuEBv92LouvTaPFUtD1:1HMRooHkVbeKKrsd6PzipCPp';
const API_URL = 'https://api.v0.dev/v1/chat/completions';

// Category themes for better icon generation
const categoryThemes = {
  'anti-static-esd-clean-room-products': { theme: 'shield with sparkles', colors: 'blue/cyan' },
  'audio-products': { theme: 'speaker with sound waves', colors: 'purple/pink' },
  'battery-products': { theme: 'battery with energy bolt', colors: 'yellow/orange' },
  'boxes-enclosures-racks': { theme: 'storage box 3D', colors: 'brown/amber' },
  'cable-assemblies': { theme: 'cable connector plug', colors: 'cyan/blue' },
  'cables-wires': { theme: 'coiled wire cable', colors: 'gray/slate' },
  'cables-wires-management': { theme: 'organized cables', colors: 'indigo/blue' },
  'capacitors': { theme: 'capacitor with energy lines', colors: 'yellow/amber' },
  'circuit-protection': { theme: 'shield with circuit', colors: 'green/emerald' },
  'computer-equipment': { theme: 'monitor/computer', colors: 'blue/indigo' },
  'connectors-interconnects': { theme: 'plug connector', colors: 'cyan/teal' },
  'crystals-oscillators-resonators': { theme: 'crystal gem', colors: 'pink/purple' },
  'development-boards-kits-programmers': { theme: 'circuit board dev kit', colors: 'green/lime' },
  'discrete-semiconductor-products': { theme: 'microchip transistor', colors: 'orange/red' },
  'embedded-computers': { theme: 'mini computer chip', colors: 'violet/purple' },
  'fans-thermal-management': { theme: 'cooling fan', colors: 'cyan/blue' },
  'filters': { theme: 'filter funnel', colors: 'teal/cyan' },
  'hardware-fasteners-accessories': { theme: 'bolt and nut', colors: 'gray/zinc' },
  'inductors-coils-chokes': { theme: 'coil spring', colors: 'amber/orange' },
  'industrial-automation-and-controls': { theme: 'factory robot arm', colors: 'slate/gray' },
};

async function generateIcon(categoryName, categorySlug, theme, colors) {
  const prompt = `Create a modern, colorful SVG icon for "${categoryName}" category in electronic components catalog. 
Theme: ${theme}
Colors: Use vibrant ${colors} gradient
Style: Flat design, rounded edges, suitable for 64x64px display
Requirements:
- Clean SVG with viewBox="0 0 64 64"
- Use linearGradient for colors
- No text, just the icon
- Professional and recognizable
Return ONLY the SVG code, nothing else.`;

  try {
    const response = await fetch(API_URL, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${V0_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'v0-1.5-md',
        messages: [
          { role: 'user', content: prompt }
        ]
      })
    });

    if (!response.ok) {
      throw new Error(`API error: ${response.status} ${response.statusText}`);
    }

    const data = await response.json();
    const content = data.choices[0]?.message?.content || '';
    
    // Extract SVG from markdown code blocks
    const svgMatch = content.match(/```(?:svg|xml)?\n?([\s\S]*?)\n?```/);
    const svg = svgMatch ? svgMatch[1].trim() : content.trim();
    
    // Clean up if it starts with <svg>
    const cleanSvg = svg.startsWith('<svg') ? svg : content;
    
    return cleanSvg;
  } catch (error) {
    console.error(`Failed to generate icon for ${categoryName}:`, error.message);
    return null;
  }
}

async function main() {
  // Fetch categories from API
  const categoriesRes = await fetch('http://localhost:9201/api/catalog/categories');
  const categoriesData = await categoriesRes.json();
  const categories = categoriesData.categories || [];

  console.log(`📦 Found ${categories.length} categories`);
  console.log(`🎨 Generating SVG icons using v0 API...`);

  const iconsDir = path.join(process.cwd(), 'public', 'category-icons');
  await fs.mkdir(iconsDir, { recursive: true });

  let generated = 0;
  let failed = 0;

  // Generate icons for first 10 categories (to avoid rate limits)
  const limit = 10;
  for (let i = 0; i < Math.min(categories.length, limit); i++) {
    const category = categories[i];
    const theme = categoryThemes[category.slug] || { 
      theme: 'abstract icon representing category', 
      colors: 'blue/purple' 
    };

    console.log(`\n[${i + 1}/${limit}] Generating: ${category.name}`);
    console.log(`   Theme: ${theme.theme} (${theme.colors})`);

    const svg = await generateIcon(
      category.name,
      category.slug,
      theme.theme,
      theme.colors
    );

    if (svg && svg.includes('<svg')) {
      const filename = `${category.slug}.svg`;
      const filepath = path.join(iconsDir, filename);
      await fs.writeFile(filepath, svg, 'utf-8');
      console.log(`   ✅ Saved: ${filename}`);
      generated++;
    } else {
      console.log(`   ❌ Failed to generate valid SVG`);
      failed++;
    }

    // Rate limiting: wait 2 seconds between requests
    if (i < limit - 1) {
      await new Promise(resolve => setTimeout(resolve, 2000));
    }
  }

  console.log(`\n📊 Summary:`);
  console.log(`   ✅ Generated: ${generated}`);
  console.log(`   ❌ Failed: ${failed}`);
  console.log(`   📁 Location: ${iconsDir}`);
}

main().catch(console.error);
