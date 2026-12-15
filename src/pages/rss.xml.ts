import rss from "@astrojs/rss";
import { getCollection } from "astro:content";
import { parse } from "date-fns";
import site_config from "@/site-config.json";
import { renderRssContent } from "@/lib/markdown/rss.mjs";

export async function GET(context: { site: any }) {
  const site = context.site ?? new URL(site_config.domain);
  const items = (await getCollection("blog"))
    .filter((item) => !item.data.draft)
    .sort((a, b) => {
      const aDate = parse(a.data.date, "dd-MM-yyyy", new Date());
      const bDate = parse(b.data.date, "dd-MM-yyyy", new Date());
      return bDate.getTime() - aDate.getTime();
    });

  return rss({
    trailingSlash: false,
    title: `${site_config.site.name} Blog`,
    description: site_config.copy.blog,
    site: context.site,
    items: await Promise.all(
      items.map(async (item) => ({
        link: `/blog/${item.id}`,
        pubDate: parse(item.data.date, "dd-MM-yyyy", new Date()),
        title: item.data.title,
        description: item.data.description,
        categories: [item.data.category, ...(item.data.tags || [])].filter(Boolean),
        tag: item.data.tags,
        author: item.data.author,
        content: await renderRssContent(item.body ?? "", { site }),
      })),
    ),
    customData: `<language>zh-cn</language>`,
  });
}
