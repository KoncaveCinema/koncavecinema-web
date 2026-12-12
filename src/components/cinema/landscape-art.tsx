import { cn } from "cn";
import Image, { type ImageProps } from "next/image";

/**
 * A film's art for a wide frame. The landscape poster when there is one; otherwise the portrait
 * poster whole, on a blurred and darkened copy of itself filling the frame, so it is never
 * stretched or awkwardly cropped (a film can go on sale with either poster). Fills its frame, which
 * must be positioned; `className` places the art (object-position, transitions).
 */
export function LandscapeArt({
  landscape,
  portrait,
  alt,
  className,
  ...image
}: {
  landscape: string;
  portrait: string;
  alt: string;
  className?: string;
} & Omit<ImageProps, "src" | "alt" | "fill" | "className">) {
  if (landscape) {
    return (
      <Image src={landscape} alt={alt} fill className={cn("object-cover", className)} {...image} />
    );
  }
  if (!portrait) return null;
  return (
    <span className="absolute inset-0 block overflow-hidden">
      <Image
        src={portrait}
        alt=""
        aria-hidden="true"
        fill
        sizes={image.sizes}
        quality={40}
        className="scale-110 object-cover blur-[24px] brightness-50"
      />
      <Image src={portrait} alt={alt} fill className={cn("object-contain", className)} {...image} />
    </span>
  );
}
