import './HUDPill.css';

export default function HUDPill({ hex, scrollPct, isSleeping }) {
  const label = `${String(scrollPct).padStart(2, '0')}%`;

  return (
    <div className="hud-pill">
      <span className="hud-swatch" style={{ background: hex }} />
      <span className="hud-label">{label}</span>
      {isSleeping && <span className="hud-sleep">ZZZ</span>}
    </div>
  );
}
