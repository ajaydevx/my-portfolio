import './HUDPill.css';

export default function HUDPill({ hex, scrollPct, isSleeping }) {
  const formattedPct = String(scrollPct).padStart(2, '0') + '%';

  return (
    <div className="hud-pill">
      <span className={`gpu-dot ${isSleeping ? 'sleeping' : ''}`} />
      <span>{hex}</span>
      <span>·</span>
      <span>{formattedPct}</span>
    </div>
  );
}
