export default function ScrollRunway({ runwayRef }) {
  return (
    <div
      ref={runwayRef}
      style={{ position: 'relative', height: '75vh', width: '100%' }}
      aria-hidden="true"
    />
  );
}
