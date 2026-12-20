"use client";

import Image from "next/image";
import { assetPath } from "@/lib/utils";

type ProtectedPortraitProps = {
  src: string;
  alt: string;
};

/** Deters casual saving, dragging, right-clicking, and long-press extraction of the portrait. */
export default function ProtectedPortrait({ src, alt }: ProtectedPortraitProps) {
  function block(event: { preventDefault: () => void }) {
    event.preventDefault();
  }

  return (
    <div
      className="portrait-frame"
      onContextMenu={block}
      onDragStart={block}
    >
      <Image
        src={assetPath(src)}
        alt={alt}
        fill
        sizes="(min-width: 62rem) 330px, (min-width: 42rem) 31vw, 68vw"
        loading="eager"
        fetchPriority="high"
        draggable={false}
        onContextMenu={block}
        onDragStart={block}
      />
      <div
        className="portrait-shield"
        aria-hidden="true"
        onContextMenu={block}
        onDragStart={block}
      />
    </div>
  );
}
