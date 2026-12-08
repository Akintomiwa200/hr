import { cn } from "@/lib/utils";

type AppLoadingProps = {
  label?: string;
  sublabel?: string;
  fullScreen?: boolean;
  className?: string;
};

export function AppLoading({
  label = "Loading",
  sublabel = "Please wait...",
  fullScreen = false,
  className,
}: AppLoadingProps) {
  return (
    <div
      className={cn(
        fullScreen
          ? "fixed inset-0 z-[9999] bg-white/80 backdrop-blur-sm"
          : "w-full bg-transparent",
        "flex items-center justify-center",
        className
      )}
      role="status"
      aria-live="polite"
      aria-busy="true"
      aria-label={label}
    >
      <div className="flex flex-col items-center gap-4 px-4 py-8">
        <div className="relative h-12 w-12">
          <span className="absolute inset-0 rounded-full border-4 border-violet-100" />
          <span className="absolute inset-0 animate-spin rounded-full border-4 border-transparent border-t-violet-600" />
        </div>
        <div className="flex flex-col items-center gap-1 text-center">
          <p className="text-sm font-medium text-gray-900">{label}</p>
          {sublabel ? <p className="text-xs text-gray-500">{sublabel}</p> : null}
        </div>
      </div>
    </div>
  );
}
