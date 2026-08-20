import type { MetadataRoute } from "next"

export default function sitemap(): MetadataRoute.Sitemap {
  const base = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"
  const paths = ["", "/catalog", "/page/about", "/page/how-to-order", "/page/delivery", "/page/faq", "/page/contacts", "/page/privacy", "/page/terms", "/page/requisites", "/page/consent"]
  return paths.map((path, index) => ({
    url: `${base}${path}`,
    lastModified: new Date(),
    changeFrequency: index < 2 ? "daily" : "monthly",
    priority: index === 0 ? 1 : index === 1 ? 0.9 : 0.6,
  }))
}
