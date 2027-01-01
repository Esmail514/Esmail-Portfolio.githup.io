import type { MetadataRoute } from "next";
import { projects } from "@/lib/data";
import {
  HOME_META,
  pagePath,
  projectPagePath,
  resolveAbsoluteUrl,
  SITE_LAST_MODIFIED,
} from "@/lib/seo";

export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  const enHome = resolveAbsoluteUrl(pagePath("en"));
  const arHome = resolveAbsoluteUrl(pagePath("ar"));

  const projectEntries: MetadataRoute.Sitemap = projects.flatMap((project) => {
    const enUrl = resolveAbsoluteUrl(projectPagePath(project.id, "en"));
    const arUrl = resolveAbsoluteUrl(projectPagePath(project.id, "ar"));
    const ogImg = resolveAbsoluteUrl(`/og/${project.id}.png`);
    const previewImg = resolveAbsoluteUrl(project.image);
    const images = [ogImg, previewImg];
    const alternates = {
      languages: {
        en: enUrl,
        ar: arUrl,
        "x-default": enUrl,
      },
    };
    return [
      {
        url: enUrl,
        lastModified: SITE_LAST_MODIFIED,
        changeFrequency: "monthly",
        priority: 0.8,
        alternates,
        images,
      },
      {
        url: arUrl,
        lastModified: SITE_LAST_MODIFIED,
        changeFrequency: "monthly",
        priority: 0.8,
        alternates,
        images,
      },
    ];
  });

  return [
    {
      url: enHome,
      lastModified: SITE_LAST_MODIFIED,
      changeFrequency: "monthly",
      priority: 1.0,
      alternates: {
        languages: {
          en: enHome,
          ar: arHome,
          "x-default": enHome,
        },
      },
      images: [
        resolveAbsoluteUrl(HOME_META.en.ogImage),
        resolveAbsoluteUrl("/imgs/Graduation.webp"),
      ],
    },
    {
      url: arHome,
      lastModified: SITE_LAST_MODIFIED,
      changeFrequency: "monthly",
      priority: 0.95,
      alternates: {
        languages: {
          en: enHome,
          ar: arHome,
          "x-default": enHome,
        },
      },
      images: [
        resolveAbsoluteUrl(HOME_META.ar.ogImage),
        resolveAbsoluteUrl("/imgs/Graduation.webp"),
      ],
    },
    ...projectEntries,
  ];
}
