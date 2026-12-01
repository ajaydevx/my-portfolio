import { useEffect, useRef, useState } from 'react';
import MascotBot from './MascotBot';
import ArchitecturalBayerHero from './ArchitecturalBayerHero';
import './Portfolio.css';

const PROJECTS = [
  {
    id: '01',
    type: 'WebGL · Shaders',
    title: 'Bayer Pixel Flood Engine',
    desc: 'Custom GLSL pipeline pairing an 8×8 ordered dithered hero with analytical 3D plush normals and a scroll-driven pixel flood.',
    stack: ['React', 'WebGL', 'GLSL', 'WCAG Theme'],
  },
  {
    id: '02',
    type: 'Interactive UI',
    title: 'Tactile Studio Canvas',
    desc: '60fps GPU heightfield surface with a 20-node memory-foam wake trail, click ripples, and optical chromatic dispersion.',
    stack: ['GLSL', 'Pointer Events', 'Zero-Devs'],
  },
  {
    id: '03',
    type: 'Full-Stack',
    title: 'Adaptive Design System',
    desc: 'Real-time dominant color extraction via quantized 3D histograms with automatic WCAG relative-luminance contrast switching.',
    stack: ['JavaScript', 'Canvas 2D', 'CSS Variables'],
  },
  {
    id: '04',
    type: 'Product Engineering',
    title: 'High-Craft Web Apps',
    desc: 'Fast, resilient interfaces engineered for clarity, responsive touch ergonomics, and 0% idle GPU overhead.',
    stack: ['React 19', 'Vite', 'Node.js'],
  },
];

const CAPABILITIES = [
  {
    tag: '01 / Frontend & Motion',
    title: 'Tactile Interfaces',
    desc: 'React applications with fluid micro-interactions, responsive touch handling, and zero layout jank.',
  },
  {
    tag: '02 / Shaders & Graphics',
    title: 'GPU-First WebGL',
    desc: 'Custom fragment shaders, ordered dithering, surface normals, and smart rAF sleep cycles.',
  },
  {
    tag: '03 / Systems & Craft',
    title: 'End-to-End Architecture',
    desc: 'Clean modular codebases, dynamic theming engines, and performance-tuned production builds.',
  },
];

function getIstTime() {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date());
}

export default function Portfolio({ hex, scrollPct, onReplay, onShuffle }) {
  const containerRef = useRef(null);
  const heroHostRef = useRef(null);
  const lowerRef = useRef(null);
  const [activeNav, setActiveNav] = useState('home');
  const [navOverLight, setNavOverLight] = useState(false);
  const [istTime, setIstTime] = useState(getIstTime);

  useEffect(() => {
    const id = window.setInterval(() => {
      setIstTime(getIstTime());
    }, 10000);
    return () => window.clearInterval(id);
  }, []);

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

  useEffect(() => {
    const ids = ['home', 'work', 'capabilities', 'contact'];
    const sections = ids
      .map((id) => document.getElementById(id))
      .filter(Boolean);
    if (!sections.length) return;

    const navIo = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setActiveNav(entry.target.id);
          }
        });
      },
      { rootMargin: '-35% 0px -45% 0px', threshold: 0 }
    );

    sections.forEach((sec) => navIo.observe(sec));
    return () => navIo.disconnect();
  }, []);

  useEffect(() => {
    const lowerEl = lowerRef.current;
    if (!lowerEl) return;

    const check = () => {
      const rect = lowerEl.getBoundingClientRect();
      setNavOverLight(rect.top <= 64);
    };

    check();
    window.addEventListener('scroll', check, { passive: true });
    window.addEventListener('resize', check);
    return () => {
      window.removeEventListener('scroll', check);
      window.removeEventListener('resize', check);
    };
  }, []);

  return (
    <main
      className={`main-world${scrollPct >= 90 ? ' entered' : ''} lower-white`}
      ref={containerRef}
    >
      <div className={`pf-nav-wrap${navOverLight ? ' over-light' : ''}`}>
        <div className="container">
          <nav className="pf-nav" aria-label="Primary">
            <div className="pf-brand-group">
              <button
                type="button"
                className="pf-brand"
                onClick={onReplay}
                title={`Back to Bayer Hero (${hex})`}
              >
                <span>AJAY</span>
              </button>

              <div className="pf-status" aria-label="Location and availability">
                <span className="pf-status-loc">
                  VADODARA, IN · {istTime} IST
                </span>
                <span className="pf-status-sep" aria-hidden="true">
                  ·
                </span>
                <span className="pf-status-avail">
                  <span className="pf-live-dot" aria-hidden="true" />
                  <span>OPEN TO ROLES</span>
                </span>
              </div>
            </div>

            <div className="pf-links">
              <a
                href="#home"
                className={activeNav === 'home' ? 'is-active' : ''}
              >
                Home
              </a>
              <a
                href="#work"
                className={activeNav === 'work' ? 'is-active' : ''}
              >
                Work
              </a>
              <a
                href="#capabilities"
                className={activeNav === 'capabilities' ? 'is-active' : ''}
              >
                Stack
              </a>
              <a
                href="#contact"
                className={activeNav === 'contact' ? 'is-active' : ''}
              >
                Contact
              </a>
            </div>

            <a href="#contact" className="pf-action">
              <span>Let&apos;s Talk</span>
              <span aria-hidden="true">↗</span>
            </a>
          </nav>
        </div>
      </div>

      <div id="home" className="pf-hero-pin">
        <div className="pf-hero-stage">
          <section className="pf-hero reveal" ref={heroHostRef}>
            <ArchitecturalBayerHero hostRef={heroHostRef} hex={hex} />
            <div className="container pf-hero-inner">
              <h1 className="hero-title">
                I am a Full-Stack developer in Gujarat, building and scaling web products using AI and modern stacks.
              </h1>
            </div>
            <MascotBot isLight hex={hex} onShuffle={onShuffle} />
          </section>
        </div>
      </div>

      <div className="pf-lower-world" ref={lowerRef}>
        <div className="container">
          <section id="work" className="pf-section reveal">
            <div className="section-head">
              <span className="section-label">Selected Work</span>
              <span className="section-label">01 — 04</span>
            </div>
            <div className="work-grid">
              {PROJECTS.map((item) => (
                <article className="work-card" key={item.id}>
                  <div>
                    <div className="work-top">
                      <span className="card-tag">
                        {item.id} / {item.type}
                      </span>
                      <span className="work-arrow" aria-hidden="true">
                        ↗
                      </span>
                    </div>
                    <h3>{item.title}</h3>
                    <p>{item.desc}</p>
                  </div>
                  <div className="stack-row">
                    {item.stack.map((tech) => (
                      <span className="stack-chip" key={tech}>
                        {tech}
                      </span>
                    ))}
                  </div>
                </article>
              ))}
            </div>
          </section>

          <section id="capabilities" className="pf-section reveal">
            <div className="section-head">
              <span className="section-label">Capabilities</span>
              <span className="section-label">Stack</span>
            </div>
            <div className="grid-cards">
              {CAPABILITIES.map((cap) => (
                <article className="card" key={cap.tag}>
                  <div className="card-tag">{cap.tag}</div>
                  <h3>{cap.title}</h3>
                  <p>{cap.desc}</p>
                </article>
              ))}
            </div>
          </section>

          <section id="contact" className="contact-box reveal">
            <div>
              <span className="section-label">Get in touch</span>
              <h2>
                Let&apos;s build something
                <br />
                tactile together.
              </h2>
            </div>
            <div className="contact-actions">
              <a
                href="mailto:hello@ajay.dev"
                className="contact-link primary"
              >
                Email Me ↗
              </a>
              <a
                href="https://github.com"
                target="_blank"
                rel="noreferrer"
                className="contact-link"
              >
                GitHub
              </a>
              <a
                href="https://linkedin.com"
                target="_blank"
                rel="noreferrer"
                className="contact-link"
              >
                LinkedIn
              </a>
            </div>
          </section>

          <footer className="footer-bar reveal">
            <span>Scroll back up to reverse-dissolve into the Bayer hero.</span>
            <button type="button" className="replay-btn" onClick={onReplay}>
              Back to Pixel ↑
            </button>
          </footer>
        </div>
      </div>
    </main>
  );
}
