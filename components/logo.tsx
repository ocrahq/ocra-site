import { OcraLogo } from "@/components/brand/eyes-mark";

// The logo tile beside the wordmark.
export function Logo() {
  return (
    <span className="logo">
      <OcraLogo size={28} />
      <span>ocra</span>
    </span>
  );
}
