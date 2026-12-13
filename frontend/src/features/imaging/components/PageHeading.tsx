"use client";

import type { ReactNode } from "react";
import { PageHeader } from "@/components/PageHeader";

export function PageHeading({
  title,
  children,
}: {
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="im-page-heading">
      <PageHeader title={title} actions={children} />
    </div>
  );
}
