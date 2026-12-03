import { createFileRoute } from "@tanstack/react-router";

import { Gallery } from "@/components/Gallery";

export const Route = createFileRoute("/photos")({
  head: () => ({ meta: [{ title: "Photos | Balal ba Bilong" }] }),
  component: () => <Gallery initialTab="photos" />,
});
