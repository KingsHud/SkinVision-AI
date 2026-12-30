import React from 'react';

// Decorative background: light pools, drifting caustics and slow ripples.
// Hidden from screen readers; turned off by Account > Appearance or reduced-motion settings.
const WaterBackground: React.FC = () => (
  <div className="water-layer" aria-hidden="true">
    <div className="water-caustics" />
    <div className="water-ripples" style={{ left: '-14rem', top: '-12rem' }}>
      <span />
      <span />
      <span />
    </div>
    <div className="water-ripples" style={{ right: '-16rem', bottom: '-18rem' }}>
      <span />
      <span />
      <span />
    </div>
  </div>
);

export default WaterBackground;
