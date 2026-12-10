import { useState } from "react";
import { L, useLang } from "../i18n/lang";
import { InstallIcon } from "./icons";
import { installApp, useInstallWay } from "./install";
import { pillButtonStyle } from "./styles";

/** A pill beside the language and graphics ones, only where installing is possible (install.ts). */
export function InstallButton() {
  useLang();
  const way = useInstallWay();
  const [hint, setHint] = useState(false);
  if (!way) return null;
  const label = L("Install", "インストール");
  return (
    <span style={{ position: "relative", display: "inline-flex" }}>
      <button
        type="button"
        style={pillButtonStyle}
        onClick={() => (way === "prompt" ? void installApp() : setHint((h) => !h))}
        aria-label={label}
        aria-expanded={way === "ios" ? hint : undefined}
        title={L("Install Seiza as an app on this device", "Seizaをこの端末にアプリとして追加")}
      >
        <InstallIcon size={15} />
        {/* Hidden on the narrowest phones (JoinScreen's styles): the icon alone. */}
        <span className="seiza-install-label">{label}</span>
      </button>
      {way === "ios" && hint && (
        <span role="status" className="seiza-rise-in seiza-install-hint" style={{ position: "absolute", top: "calc(100% + 8px)", left: 0, boxSizing: "border-box", padding: "9px 12px", borderRadius: 10, background: "rgb(16,17,24)", border: "1px solid rgba(255,255,255,0.12)", fontSize: 12.5, lineHeight: 1.45, color: "white", boxShadow: "0 10px 30px rgba(0,0,0,0.45)", zIndex: 3 }}>
          {L("Tap Share, then Add to Home Screen.", "共有ボタンから「ホーム画面に追加」を選んでください。")}
        </span>
      )}
    </span>
  );
}
