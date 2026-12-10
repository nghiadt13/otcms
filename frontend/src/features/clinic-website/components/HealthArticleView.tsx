import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { PublicPageHeader } from "@/components/brand/PublicPageHeader";
import { formatDate } from "@/lib/format/formatDate";
import type { PublicHealthArticle } from "../types/websiteContent";
import { WebsiteContentBody } from "./WebsiteContentBody";

// Bài viết sức khỏe công khai (`/bai-viet/{id}`): tiêu đề, ngày đăng và nội dung Markdown
// đã lọc (WebsiteContentBody không dùng HTML thô).
export function HealthArticleView({
  article,
}: {
  article: PublicHealthArticle;
}) {
  return (
    <article className="max-w-3xl">
      <Link
        href="/bai-viet"
        className="mb-4 inline-flex min-h-11 items-center gap-1 text-base font-medium text-primary underline-offset-4 hover:underline"
      >
        <ChevronLeft aria-hidden className="size-5" />
        Quay lại bài viết
      </Link>
      <PublicPageHeader title={article.title}>
        <time
          className="mt-6 block text-base text-muted-foreground"
          dateTime={article.publishedAt}
        >
          Đăng ngày {formatDate(article.publishedAt)}
        </time>
      </PublicPageHeader>
      {article.imageUrl && (
        // eslint-disable-next-line @next/next/no-img-element -- Backend-hosted uploaded image.
        <img
          src={article.imageUrl}
          alt="Ảnh minh họa bài viết"
          className="my-8 max-h-96 w-full rounded-xl object-cover"
        />
      )}
      <WebsiteContentBody
        className="mt-10 text-lg leading-8"
        markdown={article.body}
      />
    </article>
  );
}
