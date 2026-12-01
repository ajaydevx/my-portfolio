import { useCallback, useRef, useState } from 'react';
import WebGLCanvas from './components/WebGLCanvas';
import HeroOverlay from './components/HeroOverlay';
import HUDPill from './components/HUDPill';
import ScrollRunway from './components/ScrollRunway';
import Portfolio from './components/Portfolio';
import './App.css';

export default function App() {
  const runwayRef = useRef(null);
  const heroUiRef = useRef(null);

  const [plushOn, setPlushOn] = useState(true);
  const [shuffleCount, setShuffleCount] = useState(0);

  const [themeInfo, setThemeInfo] = useState({
    hex: '#0E1116',
    seedLabel: 'SEED PIXEL · AUTO DOMINANT',
    isLight: false,
  });
  const [hud, setHud] = useState({
    scrollPct: 0,
    isSleeping: false,
  });

  const handleThemeChange = useCallback((info) => {
    setThemeInfo(info);
  }, []);

  const handleHudUpdate = useCallback((nextHud) => {
    setHud(nextHud);
  }, []);

  const handleEnterPortfolio = useCallback(() => {
    const runwayEl = runwayRef.current;
    const targetY = runwayEl
      ? runwayEl.offsetHeight
      : window.innerHeight * 0.75;
    window.scrollTo({ top: targetY, behavior: 'smooth' });
  }, []);

  const handleReplay = useCallback(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  return (
    <>
      <WebGLCanvas
        plushOn={plushOn}
        shuffleCount={shuffleCount}
        runwayRef={runwayRef}
        heroUiRef={heroUiRef}
        onThemeChange={handleThemeChange}
        onHudUpdate={handleHudUpdate}
      />

      <HeroOverlay
        heroUiRef={heroUiRef}
        plushOn={plushOn}
        seedLabel={themeInfo.seedLabel}
        onShuffle={() => setShuffleCount((c) => c + 1)}
        onTogglePlush={() => setPlushOn((p) => !p)}
        onEnterPortfolio={handleEnterPortfolio}
      />

      <HUDPill
        hex={themeInfo.hex}
        scrollPct={hud.scrollPct}
        isSleeping={hud.isSleeping}
      />

      <ScrollRunway runwayRef={runwayRef} />

      <Portfolio
        hex={themeInfo.hex}
        isLight={themeInfo.isLight}
        scrollPct={hud.scrollPct}
        onReplay={handleReplay}
        onShuffle={() => setShuffleCount((c) => c + 1)}
      />
    </>
  );
}
