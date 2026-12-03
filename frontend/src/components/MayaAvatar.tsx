import { Brain } from "lucide-react";
import { cn } from "@/lib/utils";

interface MayaAvatarProps {
  size?: "sm" | "md" | "lg" | "xl";
  isListening?: boolean;
  className?: string;
}

/** Default assistant avatar: a brain icon in a coloured circle (no photo). */
export const MayaAvatar = ({ size = "md", isListening = false, className }: MayaAvatarProps) => {
  const sizeClasses = {
    sm: "w-16 h-16",
    md: "w-24 h-24",
    lg: "w-32 h-32",
    xl: "w-48 h-48",
  };

  const iconSizes = {
    sm: "w-8 h-8",
    md: "w-12 h-12",
    lg: "w-16 h-16",
    xl: "w-24 h-24",
  };

  return (
    <div className={cn("relative flex-shrink-0", className)}>
      <div
        role="img"
        aria-label="Assistant"
        className={cn(
          "rounded-full overflow-hidden shadow-card transition-smooth flex items-center justify-center",
          "bg-gradient-to-br from-blue-600 to-purple-600",
          sizeClasses[size],
          isListening && "animate-pulse-soft ring-4 ring-primary/30"
        )}
      >
        <Brain className={cn("text-white", iconSizes[size])} strokeWidth={1.5} />
      </div>

      {isListening && (
        <div className="absolute -bottom-1 -right-1">
          <div className="w-6 h-6 bg-success rounded-full border-2 border-background shadow-soft flex items-center justify-center">
            <div className="w-2 h-2 bg-success-foreground rounded-full animate-pulse-soft"></div>
          </div>
        </div>
      )}
    </div>
  );
};
