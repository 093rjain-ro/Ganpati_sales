import { Package } from "lucide-react";
import { getProductImageUrl } from "@/lib/products";
import { cn } from "@/lib/utils";

interface ProductImageProps {
  imagePath: string | null;
  alt: string;
  itemCode: string;
  className?: string;
  priority?: boolean;
}

export function ProductImage({
  imagePath,
  alt,
  itemCode,
  className,
  priority = false,
}: ProductImageProps) {
  const url = getProductImageUrl(imagePath);

  if (url) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={url}
        alt={alt}
        loading={priority ? "eager" : "lazy"}
        decoding="async"
        className={cn("h-full w-full object-contain bg-white", className)}
      />
    );
  }

  return (
    <div
      className={cn(
        "flex h-full w-full flex-col items-center justify-center gap-1.5 bg-[var(--muted)] text-slate-400",
        className
      )}
      aria-label={`Photo coming soon for item #${itemCode}`}
    >
      <Package className="h-9 w-9 stroke-[1.5]" aria-hidden="true" />
      <span className="text-xs font-medium text-slate-500">#{itemCode}</span>
    </div>
  );
}
