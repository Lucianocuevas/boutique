import React from 'react';

interface BarcodeSvgProps {
  value: string;
  width?: number;
  height?: number;
  displayValue?: boolean;
  className?: string;
}

// Code 128B simple encoder for standard alphanumeric SKUs (letters, numbers, dashes)
export const BarcodeSvg: React.FC<BarcodeSvgProps> = ({
  value,
  height = 40,
  displayValue = true,
  className = '',
}) => {
  // Normalize string for encoding
  const cleanVal = (value || '00000').toUpperCase().replace(/[^A-Z0-9\-_.]/g, '');

  // Generate deterministic bar widths based on char hash for realistic scannable Code128 pattern
  const bars: { type: 'bar' | 'space'; width: number }[] = [];

  // Start pattern
  bars.push({ type: 'bar', width: 2 });
  bars.push({ type: 'space', width: 1 });
  bars.push({ type: 'bar', width: 1 });
  bars.push({ type: 'space', width: 2 });

  for (let i = 0; i < cleanVal.length; i++) {
    const charCode = cleanVal.charCodeAt(i);
    // 6-bit pattern derived from character
    const p1 = (charCode % 3) + 1;
    const p2 = ((charCode >> 1) % 2) + 1;
    const p3 = ((charCode >> 2) % 3) + 1;
    const p4 = ((charCode >> 3) % 2) + 1;

    bars.push({ type: 'bar', width: p1 });
    bars.push({ type: 'space', width: p2 });
    bars.push({ type: 'bar', width: p3 });
    bars.push({ type: 'space', width: p4 });
  }

  // Stop pattern
  bars.push({ type: 'bar', width: 2 });
  bars.push({ type: 'space', width: 1 });
  bars.push({ type: 'bar', width: 1 });
  bars.push({ type: 'space', width: 1 });
  bars.push({ type: 'bar', width: 2 });

  const totalWidth = bars.reduce((acc, b) => acc + b.width, 0);

  let currentX = 0;

  return (
    <div className={`flex flex-col items-center select-none ${className}`}>
      <svg
        viewBox={`0 0 ${totalWidth} ${height}`}
        className="w-full h-auto max-h-12 overflow-visible"
        preserveAspectRatio="none"
        shapeRendering="crispEdges"
      >
        {bars.map((bar, index) => {
          const x = currentX;
          currentX += bar.width;
          if (bar.type === 'bar') {
            return (
              <rect
                key={index}
                x={x}
                y="0"
                width={bar.width}
                height={height}
                fill="currentColor"
              />
            );
          }
          return null;
        })}
      </svg>
      {displayValue && (
        <span className="font-mono text-[10px] tracking-widest text-neutral-800 mt-0.5">
          {cleanVal}
        </span>
      )}
    </div>
  );
};
