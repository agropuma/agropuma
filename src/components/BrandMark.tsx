import { BRANDING } from "@/lib/branding";

export default function BrandMark({ className = "" }: { className?: string }) {
  return (
    <span className={`font-extrabold leading-none tracking-[-0.01em] text-ink ${className}`}>
      {BRANDING.productName}
    </span>
  );
}
