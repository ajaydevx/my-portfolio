import './HeroOverlay.css';

export default function HeroOverlay({
  heroUiRef,
  plushOn,
  onShuffle,
  onTogglePlush,
}) {
  return (
    <header className="hero-ui" ref={heroUiRef}>
      <div className="hero-top">
        <div className="brand-mark">
          <span className="swatch-dot" />
          <span>AJAY</span>
        </div>

        <div className="controls">
          <button type="button" className="ctrl-btn" onClick={onShuffle}>
            Shuffle
          </button>
          <button
            type="button"
            className={`ctrl-btn ${plushOn ? 'active' : ''}`}
            onClick={onTogglePlush}
          >
            Plush
          </button>
        </div>
      </div>

      <div className="hero-center">
        <h1 className="liquid-glass-title" data-text="PORTFOLIO">
          PORTFOLIO
        </h1>
      </div>
    </header>
  );
}
