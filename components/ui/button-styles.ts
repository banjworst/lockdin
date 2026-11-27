export type ButtonTone = "primary" | "secondary" | "danger" | "quiet";

const BASE =
  "inline-flex items-center justify-center rounded-lg font-medium transition-colors disabled:opacity-60";

const TONES: Record<ButtonTone, string> = {
  primary:
    "bg-zinc-900 text-white hover:bg-zinc-700 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300",
  secondary:
    "border border-zinc-300 hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800",
  danger:
    "border border-red-300 text-red-700 hover:bg-red-50 dark:border-red-900 dark:text-red-400 dark:hover:bg-red-950/50",
  quiet: "text-zinc-600 underline hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100",
};

const SIZES = { md: "px-4 py-2.5", sm: "px-3 py-1.5 text-sm" } as const;

export function buttonClass(tone: ButtonTone, size: keyof typeof SIZES = "md"): string {
  return `${BASE} ${TONES[tone]} ${tone === "quiet" ? "text-sm" : SIZES[size]}`;
}
