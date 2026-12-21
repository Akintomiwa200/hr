import { cn } from "@/lib/utils";

type AppLoadingProps = {
  label?: string;
  sublabel?: string;
  brandName?: string;
  progress?: number;
  fullScreen?: boolean;
  className?: string;
};

function clampProgress(value: number) {
  return Math.min(100, Math.max(0, value));
}

export function AppLoading({
  label = "Loading",
  sublabel = "Please wait...",
  brandName = "Smart HR",
  progress,
  fullScreen = false,
  className,
}: AppLoadingProps) {
  const isControlled = typeof progress === "number" && Number.isFinite(progress);
  const controlledProgress = isControlled ? clampProgress(progress) : 0;
  const displayPercent = Math.round(controlledProgress);
  const controlledFrontMaskX = `${94 - controlledProgress * 0.89}%`;
  const controlledBackMaskX = `${91 - controlledProgress * 0.86}%`;
  const statusText = sublabel || label;
  const fontSize = fullScreen
    ? "clamp(3.25rem, 15.5vw, 14rem)"
    : "clamp(2.5rem, 10vw, 6.5rem)";

  return (
    <div
      className={cn(
        fullScreen
          ? "fixed inset-0 z-[9999] min-h-dvh w-full"
          : "relative min-h-[320px] w-full overflow-hidden rounded-2xl",
        "flex items-center justify-center bg-white p-6 text-violet-600 select-none sm:p-8 md:p-10",
        className
      )}
      role="status"
      aria-live="polite"
      aria-busy="true"
      aria-label={label}
    >
      {/* Centered outlined wordmark filling like flowing water from left to right */}
      <div className="app-loading-wordmark flex w-full items-center justify-center overflow-hidden">
        <div className="relative inline-grid place-items-center" aria-hidden="true">
          <span
            className="col-start-1 row-start-1 whitespace-nowrap font-black leading-none tracking-[-0.045em] text-transparent"
            style={{
              fontSize,
              WebkitTextStroke: "1.5px rgba(124, 58, 237, 0.35)",
            }}
          >
            {brandName}
          </span>
          <span
            className={cn(
              "app-loading-wave-back col-start-1 row-start-1 whitespace-nowrap font-black leading-none tracking-[-0.045em] text-violet-400/60",
              !isControlled && "app-loading-wave-back-auto"
            )}
            style={{
              fontSize,
              WebkitTextStroke: "1.5px rgba(167, 139, 250, 0.6)",
              ...(isControlled
                ? {
                    WebkitMaskPositionX: controlledBackMaskX,
                    maskPositionX: controlledBackMaskX,
                  }
                : undefined),
            }}
          >
            {brandName}
          </span>
          <span
            className={cn(
              "app-loading-wave-front col-start-1 row-start-1 whitespace-nowrap font-black leading-none tracking-[-0.045em]",
              !isControlled && "app-loading-wave-front-auto"
            )}
            style={{
              fontSize,
              WebkitTextStroke: "1.5px #7c3aed",
              ...(isControlled
                ? {
                    WebkitMaskPositionX: controlledFrontMaskX,
                    maskPositionX: controlledFrontMaskX,
                  }
                : undefined),
            }}
          >
            {brandName}
          </span>
        </div>
      </div>

      {/* Bottom bar */}
      <div className="absolute inset-x-6 bottom-6 flex items-end justify-between gap-4 sm:inset-x-8 sm:bottom-8 md:inset-x-10 md:bottom-10">
        <div className="flex items-baseline leading-none text-violet-600">
          <span
            className={cn(
              "font-black tabular-nums tracking-[-0.05em]",
              !isControlled && "app-loading-counter"
            )}
            style={{
              fontSize: fullScreen
                ? "clamp(3.25rem, 8.5vw, 6.25rem)"
                : "clamp(2.25rem, 6vw, 4rem)",
            }}
          >
            {isControlled ? displayPercent : null}
          </span>
          <span
            className="ml-0.5 font-extrabold leading-none"
            style={{
              fontSize: fullScreen
                ? "clamp(1.15rem, 2.4vw, 2rem)"
                : "clamp(0.95rem, 1.8vw, 1.4rem)",
            }}
          >
            %
          </span>
        </div>

        {statusText ? (
          <p className="pb-1 text-right text-xs font-medium tracking-tight text-violet-600 sm:text-sm">
            {statusText}
          </p>
        ) : null}
      </div>
    </div>
  );
}
