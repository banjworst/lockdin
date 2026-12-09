"use client";

import { Children, useRef, useState, type ReactElement, type ReactNode } from "react";
import { buttonClass } from "@/components/ui/button-styles";

/**
 * Full-width cards that swipe sideways (CSS scroll snap, so touch, trackpad and arrow keys
 * all work), with Previous / Next buttons for everyone else.
 */
export function RecapCarousel({ children }: { children: ReactNode }): ReactElement {
  const cards = Children.toArray(children);
  const trackRef = useRef<HTMLDivElement>(null);
  // The card Previous / Next asked for, until the track settles there.
  const targetRef = useRef<number | null>(null);
  const [index, setIndex] = useState(0);

  function scrollToCard(track: HTMLDivElement, card: number): void {
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    track.scrollTo({ left: card * track.clientWidth, behavior: reduceMotion ? "auto" : "smooth" });
  }

  function go(next: number): void {
    const track = trackRef.current;
    if (!track) {
      return;
    }
    const target = Math.min(cards.length - 1, Math.max(0, next));
    // Set now, so a second tap during the scroll moves on from the new card.
    targetRef.current = target;
    setIndex(target);
    scrollToCard(track, target);
  }

  function settledCard(track: HTMLDivElement): number {
    return Math.round(track.scrollLeft / track.clientWidth);
  }

  // A swipe updates the dots as it goes; a button press has already set them.
  function onScroll(): void {
    const track = trackRef.current;
    if (track && track.clientWidth > 0 && targetRef.current === null) {
      setIndex(settledCard(track));
    }
  }

  // Snapping can cut short a scroll started while another was running: finish the move.
  function onScrollEnd(): void {
    const track = trackRef.current;
    if (!track || track.clientWidth === 0) {
      return;
    }
    const target = targetRef.current;
    if (target !== null && settledCard(track) !== target) {
      scrollToCard(track, target);
      return;
    }
    targetRef.current = null;
    setIndex(settledCard(track));
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <div
        ref={trackRef}
        onScroll={onScroll}
        onScrollEnd={onScrollEnd}
        tabIndex={0}
        aria-label="Weekly recap cards"
        className="flex min-h-0 flex-1 snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-width:none]"
      >
        {cards.map((card, cardIndex) => (
          <section
            key={cardIndex}
            aria-roledescription="card"
            aria-label={`Card ${cardIndex + 1} of ${cards.length}`}
            className="flex w-full shrink-0 snap-center flex-col justify-center gap-4 px-2"
          >
            {card}
          </section>
        ))}
      </div>
      <div className="flex items-center justify-between gap-3">
        <button type="button" className={buttonClass("secondary", "sm")} onClick={() => go(index - 1)} disabled={index === 0}>
          Previous
        </button>
        <div className="flex gap-1.5" aria-live="polite">
          <span className="sr-only">
            Card {index + 1} of {cards.length}
          </span>
          {cards.map((_, dot) => (
            <span
              key={dot}
              aria-hidden="true"
              className={`size-2 rounded-full ${dot === index ? "bg-zinc-900 dark:bg-zinc-100" : "bg-zinc-300 dark:bg-zinc-700"}`}
            />
          ))}
        </div>
        <button
          type="button"
          className={buttonClass("primary", "sm")}
          onClick={() => go(index + 1)}
          disabled={index >= cards.length - 1}
        >
          Next
        </button>
      </div>
    </div>
  );
}
