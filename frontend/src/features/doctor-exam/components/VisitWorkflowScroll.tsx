"use client";

import { useEffect } from "react";

export function VisitWorkflowScroll() {
  useEffect(() => {
    const section = window.location.hash.slice(1);
    if (
      section === "examination" ||
      section === "treatment" ||
      section === "paraclinical" ||
      section === "closing"
    ) {
      document.getElementById(section)?.scrollIntoView();
    }
  }, []);

  return null;
}
