import { type RefObject, useEffect, useRef } from "react";

const BOTTOM_THRESHOLD_PX = 24;

const isNearBottom = (container: HTMLElement): boolean =>
  container.scrollHeight - container.scrollTop - container.clientHeight <= BOTTOM_THRESHOLD_PX;

// Follows new text only while the user sits at the bottom, so scrolling up to reread is never interrupted. habit-hooks-disable non-essential-comment
export const useStickToBottom = (content: string): RefObject<HTMLDivElement | null> => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const isPinnedRef = useRef(true);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const handleScroll = () => {
      isPinnedRef.current = isNearBottom(container);
    };
    container.addEventListener("scroll", handleScroll, { passive: true });
    return () => container.removeEventListener("scroll", handleScroll);
  }, []);

  useEffect(() => {
    const container = containerRef.current;
    if (container && isPinnedRef.current) container.scrollTop = container.scrollHeight;
  }, [content]);

  return containerRef;
};
