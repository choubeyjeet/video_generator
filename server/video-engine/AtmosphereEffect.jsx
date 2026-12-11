import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";

const particles = Array.from({ length: 34 }, (_, index) => ({
  x: ((index * 47 + 13) % 97) + 1,
  y: ((index * 67 + 19) % 101),
  size: 2 + ((index * 11) % 5),
  speed: 0.28 + ((index * 7) % 10) / 10,
  phase: index * 1.73,
}));

export const AtmosphereEffect = ({ effect = "none", settings = {} }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const sizeScale = Math.max(0.5, Math.min(5, Number(settings.size) || 1));
  const speedScale = Math.max(0.3, Math.min(2, Number(settings.speed) || 1));
  const count = Math.max(8, Math.min(80, Number(settings.density) || 34));
  const particlesToRender = Array.from({ length: count }, (_, index) => particles[index % particles.length]);
  if (!effect || effect === "none") return null;

  if (effect === "sunlight") {
    const pulse = 0.72 + (Math.sin(frame / (fps * 2.5)) + 1) * 0.12;
    return <AbsoluteFill style={{ overflow: "hidden", pointerEvents: "none", opacity: pulse, mixBlendMode: "screen" }}>
      <AbsoluteFill style={{ background: "radial-gradient(ellipse at 8% 0%, rgba(255,220,135,.44), transparent 42%)" }} />
      {[0, 1, 2].map((ray) => <div key={ray} style={{ position: "absolute", top: "-35%", left: `${8 + ray * 9}%`, width: "13%", height: "145%", transform: `rotate(${18 + ray * 7 + Math.sin(frame / (fps * 4) + ray) * 2}deg)`, transformOrigin: "top center", background: "linear-gradient(180deg, rgba(255,235,180,.2), rgba(255,220,145,.035) 65%, transparent)", filter: "blur(18px)" }} />)}
    </AbsoluteFill>;
  }

  if (effect === "mist") {
    const drift = Math.sin(frame / (fps * 5)) * 7;
    return <AbsoluteFill style={{ overflow: "hidden", pointerEvents: "none", opacity: 0.68 }}>
      <div style={{ position: "absolute", inset: "32% -20% 12%", transform: `translateX(${drift}%)`, background: "radial-gradient(ellipse at 20% 70%, rgba(218,228,255,.24), transparent 48%), radial-gradient(ellipse at 72% 62%, rgba(206,221,255,.2), transparent 52%)", filter: "blur(25px)" }} />
      <div style={{ position: "absolute", inset: "50% -20% -10%", transform: `translateX(${-drift}%)`, background: "radial-gradient(ellipse at 40% 35%, rgba(235,240,255,.18), transparent 55%), radial-gradient(ellipse at 86% 42%, rgba(210,222,255,.16), transparent 48%)", filter: "blur(32px)" }} />
    </AbsoluteFill>;
  }

  if (effect === "rain") return <AbsoluteFill style={{ overflow: "hidden", pointerEvents: "none" }}>
    {particlesToRender.map((particle, index) => {
      const top = (particle.y + frame / fps * particle.speed * speedScale * 38 + 120) % 112 - 8;
      return <span key={index} style={{ position: "absolute", left: `${particle.x}%`, top: `${top}%`, color: settings.color || "#d3e6ff", fontSize: `${14 * sizeScale}px`, transform: "rotate(18deg)", opacity: 0.55 + (index % 5) * 0.08 }}>{settings.symbol || "│"}</span>;
    })}
  </AbsoluteFill>;

  if (effect === "fireflies") return <AbsoluteFill style={{ overflow: "hidden", pointerEvents: "none" }}>
    {particlesToRender.slice(0, count).map((particle, index) => {
      const phase = frame / (fps * (1.3 + particle.speed / speedScale)) + particle.phase;
      const x = particle.x + Math.sin(phase) * 3.5;
      const y = particle.y + Math.cos(phase * 0.7) * 4;
      const glow = 0.25 + (Math.sin(phase * 1.8) + 1) * 0.32;
      return <span key={index} style={{ position: "absolute", left: `${x}%`, top: `${y}%`, width: (3 + particle.size) * sizeScale * 1.8, height: (3 + particle.size) * sizeScale * 1.8, borderRadius: "50%", backgroundColor: settings.color || "#ffe89a", color: settings.color || "#ffe89a", fontSize: `${(10 + particle.size) * sizeScale}px`, opacity: glow, boxShadow: "0 0 6px 2px rgba(255,213,92,.65), 0 0 16px 5px rgba(255,173,48,.28)" }}>{settings.symbol && settings.symbol !== "●" ? settings.symbol : null}</span>;
    })}
  </AbsoluteFill>;

  if (effect === "petals") return <AbsoluteFill style={{ overflow: "hidden", pointerEvents: "none" }}>
    {particlesToRender.map((particle, index) => {
      const phase = frame / fps * particle.speed * speedScale * 9 + particle.phase;
      const top = (particle.y + frame / fps * particle.speed * speedScale * 8 + 120) % 112 - 8;
      return <span key={index} style={{ position: "absolute", left: `${particle.x + Math.sin(phase) * 3}%`, top: `${top}%`, transform: `rotate(${phase * 42}deg)`, color: settings.color || (index % 3 === 0 ? "#ffd0df" : "#f5a9c0"), opacity: 0.58 + (index % 4) * 0.08, fontSize: `${particle.size * 6 * sizeScale}px`, lineHeight: 1, textShadow: "0 0 7px rgba(255,180,205,.45)" }}>{settings.symbol || "✿"}</span>;
    })}
  </AbsoluteFill>;

  const isSnow = effect === "snow";
  const isSparkle = effect === "sparkles";
  return <AbsoluteFill style={{ overflow: "hidden", pointerEvents: "none" }}>
    {particlesToRender.map((particle, index) => {
      const direction = effect === "starsUp" ? -1 : 1;
      const travel = (particle.y + direction * frame / fps * particle.speed * speedScale * 11 + 200) % 112;
      const twinkle = 0.36 + (Math.sin(frame / (fps * (0.65 + particle.speed)) + particle.phase) + 1) * 0.32;
      const color = isSnow ? "rgba(255,255,255,.86)" : isSparkle ? "rgba(255,211,112,.9)" : "rgba(255,244,190,.9)";
      return <span key={index} style={{ position: "absolute", left: `${particle.x + Math.sin(frame / (fps * 2.4) + particle.phase) * (isSnow ? 1.8 : 1)}%`, top: `${travel - 6}%`, color: settings.color || color, opacity: twinkle, fontSize: `${(isSnow ? particle.size * 4.2 : particle.size * 5.2) * sizeScale}px`, lineHeight: 1, textShadow: isSnow ? "0 0 7px rgba(255,255,255,.8)" : "0 0 9px rgba(255,195,70,.9)" }}>{settings.symbol || (isSnow ? "❄" : isSparkle ? "✦" : "★")}</span>;
    })}
  </AbsoluteFill>;
};
