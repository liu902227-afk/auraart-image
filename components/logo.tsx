import { Sparkles } from "lucide-react";

export function Logo() {
  return (
    <div className="logo-mark" aria-label="AuraArt">
      <span className="logo-icon">
        <Sparkles size={18} aria-hidden="true" />
      </span>
      <span>AuraArt</span>
    </div>
  );
}
