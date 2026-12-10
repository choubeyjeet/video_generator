import { AbsoluteFill, interpolate } from "remotion";
import { cinematicTheme } from "./theme";

const IMPORTANT_WORDS = new Set(["hanuman", "shakti", "sita", "jamvant", "ram", "hanumanji", "हनुमान", "शक्ति", "सीता", "जामवंत", "सूर्य", "जय", "बजरंगबली"]);
const CAPTION_COLORS = ["#ffffff", "#7de8ff", "#ffd166", "#ff8fab", "#b8a1ff"];
const normalizedWord = (word) => word.normalize("NFC").toLocaleLowerCase().replace(/[\p{P}\p{S}]/gu, "");

export const Subtitle = ({ cues = [], settings = {}, frame, fps, width, height }) => {
  const cue = cues.find((item) => frame >= item.fromFrame && frame < item.toFrame);
  if (!cue) return null;
  const textLength = cue.words.join(" ").length;
  const automaticFontSize = textLength > 48 ? 46 : textLength > 32 ? 54 : 64;
  const fontSize = settings.fontSize ? Math.max(28, Math.min(96, Number(settings.fontSize) * 2)) : automaticFontSize;
  const fade = interpolate(frame - cue.fromFrame, [0, Math.min(5, cue.toFrame - cue.fromFrame)], [0.6, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const position = settings.position || "bottom";
  const layout = position === "top" ? { justifyContent: "flex-start", paddingTop: height * 0.09 } : position === "center" ? { justifyContent: "center" } : { justifyContent: "flex-end", paddingBottom: height * cinematicTheme.bottomSafeMargin };
  const configuredTextColor = /^#[0-9a-f]{6}$/i.test(settings.color || "") ? settings.color : cinematicTheme.textColor;
  return <AbsoluteFill style={{ alignItems: "center", paddingLeft: width * cinematicTheme.horizontalSafeMargin, paddingRight: width * cinematicTheme.horizontalSafeMargin, pointerEvents: "none", ...layout }}>
    <div style={{ maxWidth: "100%", padding: "14px 22px", borderRadius: 18, background: settings.background === false ? "transparent" : cinematicTheme.backgroundColor, color: configuredTextColor, textAlign: "center", fontFamily: cinematicTheme.fontFamily, fontWeight: 800, fontSize, lineHeight: 1.32, textShadow: cinematicTheme.textShadow, opacity: fade, overflowWrap: "anywhere" }}>
      {cue.words.map((word, index) => <span key={`${index}-${word}`} style={{ color: IMPORTANT_WORDS.has(normalizedWord(word)) ? cinematicTheme.emphasisColor : CAPTION_COLORS[index % CAPTION_COLORS.length] }}>{word}{index < cue.words.length - 1 ? " " : ""}</span>)}
    </div>
  </AbsoluteFill>;
};
