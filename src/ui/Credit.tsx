import { L, useLang } from "../i18n/lang";

/** Where Seiza comes from: one small line, on the join screen and in the
 *  controls guide, so it's findable without the world looking like a
 *  developer page. Every world built on Seiza shows the same line. */
export const REPO_URL = "https://github.com/yesiamalex/Seiza";
export const DEVELOPER_URL = "https://github.com/yesiamalex";
/** Seiza's homepage: what it is, every world, and what's new. */
export const HOME_URL = "https://home.seiza.cc";
/** Seiza's world engine: its own runtime (the lamps' shared lights, shaders
 *  made before they're needed, avatars, mirrors, worlds, rooms, the headset
 *  menu, the instruments), drawn by three.js. The name is for that layer,
 *  not for a renderer of its own: three.js draws, and is credited. */
export const ENGINE_NAME = "Seizengine™";
export const THREE_URL = "https://threejs.org";

export function Credit() {
  useLang();
  const link = { color: "inherit", textDecoration: "underline", textUnderlineOffset: 2 } as const;
  return (
    <small style={{ opacity: 0.5, textAlign: "center", fontSize: 11 }}>
      <a href={HOME_URL} target="_blank" rel="noopener" style={link}>
        {L("About Seiza and its worlds", "Seizaとワールドについて")}
      </a>{" "}
      · {L("Open source on", "オープンソース:")}{" "}
      <a href={REPO_URL} target="_blank" rel="noopener noreferrer" style={link}>
        GitHub
      </a>{" "}
      · {L("by", "作者")}{" "}
      <a href={DEVELOPER_URL} target="_blank" rel="noopener noreferrer" style={link}>
        yesiamalex
      </a>
      <br />
      {L("Runs on ", "")}
      {ENGINE_NAME}
      {L(", built on ", "(")}
      <a href={THREE_URL} target="_blank" rel="noopener noreferrer" style={link}>
        three.js
      </a>
      {L("", "ベース)で動いています")}
    </small>
  );
}
