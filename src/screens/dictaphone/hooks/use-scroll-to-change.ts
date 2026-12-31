import { type RefObject, useEffect, useRef } from "react";

interface ScrollToChangeRefs {
  containerRef: RefObject<HTMLDivElement | null>;
  markRef: RefObject<HTMLElement | null>;
}

interface IsOutOfViewArgs {
  container: HTMLElement;
  mark: HTMLElement;
}

const isOutOfView = ({ container, mark }: IsOutOfViewArgs): boolean => {
  const top = mark.offsetTop;
  const bottom = top + mark.offsetHeight;
  return top < container.scrollTop || bottom > container.scrollTop + container.clientHeight;
};

export const useScrollToChange = (updateCount: number): ScrollToChangeRefs => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const markRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    const mark = markRef.current;
    if (!container || !mark || updateCount === 0) return;
    if (isOutOfView({ container, mark })) {
      container.scrollTop = Math.max(0, mark.offsetTop - container.clientHeight / 2);
    }
  }, [updateCount]);

  return { containerRef, markRef };
};
