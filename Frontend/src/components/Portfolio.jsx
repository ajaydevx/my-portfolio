import { useEffect, useRef } from 'react';
import './Portfolio.css';

export default function Portfolio({ hex, onReplay }) {
  const containerRef = useRef(null);

  useEffect(() => {
    const els = containerRef.current?.querySelectorAll('.reveal');
    if (!els?.length) return;

    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('in');
          }
        });
      },
      { threshold: 0.12 }
    );

    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);

  return (
    <main className="main-world">
      <div className="container" ref={containerRef}>
        <div className="reveal">
          <div className="eyebrow">
            <span>Entered via pixel</span>
            <span>·</span>
            <span>{hex}</span>
          </div>
          <h1 className="hero-title">
            Ajay.
            <br />
            Creative Engineer.
          </h1>
          <p className="hero-sub">
            You just scrolled inside a single dominant pixel from the opening
            Bayer artwork. Every surface and ink tone on this page
            automatically adapted to that image&apos;s primary color DNA — with
            the WebGL engine now asleep at 0% GPU.
          </p>
        </div>

        <div className="grid-cards reveal">
          <article className="card">
            <div className="card-tag">01 / Architecture</div>
            <h3>Full-Stack Systems</h3>
            <p>
              React, Node.js, and high-craft interactive interfaces built for
              speed, clarity, and tactile feel.
            </p>
          </article>
          <article className="card">
            <div className="card-tag">02 / Shaders &amp; Motion</div>
            <h3>GPU-First WebGL</h3>
            <p>
              Custom GLSL pipelines combining Bayer ordered dithering,
              analytical 3D plush normals, and smart sleep.
            </p>
          </article>
          <article className="card">
            <div className="card-tag">03 / Adaptive Color</div>
            <h3>Dynamic Theme Engine</h3>
            <p>
              Upload any photo above — the shader extracts its dominant pixel
              color and recalculates WCAG contrast live.
            </p>
          </article>
        </div>

        <div className="footer-bar reveal">
          <span>Scroll back up to reverse-dissolve into the Bayer hero.</span>
          <button type="button" className="replay-btn" onClick={onReplay}>
            Back to Pixel ↑
          </button>
        </div>
      </div>
    </main>
  );
}
