export const SEASON_DIAL_SEGMENTS = Object.freeze([
  { id: "spring", name: "Spring", color: "#5e9c63", accent: "#d7f0d3", icon: "🌱" },
  { id: "summer", name: "Summer", color: "#d6a037", accent: "#fff1c7", icon: "☀️" },
  { id: "autumn", name: "Autumn", color: "#bd6738", accent: "#fde1cf", icon: "🍂" },
  { id: "winter", name: "Winter", color: "#597f9b", accent: "#dcecf7", icon: "❄️" }
]);

export function computeSeasonDialState({
  seasonIndex = 0,
  year = 1100,
  seconds = 7,
  remainingSeconds = seconds,
  paused = false
} = {}) {
  const safeIndex = ((Math.trunc(seasonIndex) % 4) + 4) % 4;
  const safeSeconds = Number.isFinite(seconds) && seconds > 0 ? seconds : 1;
  const clampedRemaining = Number.isFinite(remainingSeconds)
    ? Math.min(safeSeconds, Math.max(0, remainingSeconds))
    : safeSeconds;
  const seasonProgress = Math.min(1, Math.max(0, 1 - clampedRemaining / safeSeconds));

  // Four 90-degree wedges sit clockwise from 12 o'clock on the wheel (Spring
  // 0..90, Summer 90..180, Autumn 180..270, Winter 270..360). Rotating
  // counter-clockwise by (seasonIndex + seasonProgress) * 90 turns the wheel
  // strictly continuously around the year with zero jumps at season boundaries.
  const rawRotation = -((safeIndex + seasonProgress) * 90);
  const wheelRotationDeg = rawRotation === 0 ? 0 : Number(rawRotation.toFixed(2));
  const segment = SEASON_DIAL_SEGMENTS[safeIndex];

  return {
    seasonIndex: safeIndex,
    seasonName: segment.name,
    seasonIcon: segment.icon,
    year,
    seasonProgress,
    wheelRotationDeg,
    paused: Boolean(paused),
    label: `${segment.name} · ${year}`
  };
}
