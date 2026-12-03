import { createFileRoute } from "@tanstack/react-router";

import { Gallery } from "@/components/Gallery";

export const Route = createFileRoute("/albums")({
  head: () => ({ meta: [{ title: "Albums | Balal ba Bilong" }] }),
  component: () => <Gallery initialTab="personnes" />,
});
