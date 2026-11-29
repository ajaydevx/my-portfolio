export default function ScrollRunway({ runwayRef }) {
  return (
    <div
      ref={runwayRef}
      style={{ position: 'relative', height: '175vh', width: '100%' }}
      aria-hidden="true"
    />
  );
}
