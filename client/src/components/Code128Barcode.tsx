// ISO/IEC 15417 Code 128 module-width patterns (0–106)
export const CODE128_PATTERNS: readonly string[] = [
  '212222', '222122', '222221', '121223', '121322', '131222', '122213', '122312', '132212', '221213',
  '221312', '231212', '112232', '122132', '122231', '113222', '123122', '123221', '223211', '221132',
  '221231', '213212', '223112', '312131', '311222', '321122', '321221', '312212', '322112', '322211',
  '212123', '212321', '232121', '111323', '131123', '131321', '112313', '132113', '132311', '211313',
  '231113', '231311', '112133', '112331', '132131', '113123', '113321', '133121', '313121', '211331',
  '231131', '213113', '213311', '213131', '311123', '311321', '331121', '312113', '312311', '332111',
  '314111', '221411', '431111', '111224', '111422', '121124', '121421', '141122', '141221', '112214',
  '112412', '122114', '122411', '142112', '142211', '241211', '221114', '413111', '241112', '134111',
  '111242', '121142', '121241', '114212', '124112', '124211', '411212', '421112', '421211', '212141',
  '214121', '412121', '111143', '111341', '131141', '114113', '114311', '411113', '411311', '113141',
  '114131', '311141', '411131', '211412', '211214', '211232', '2331112',
];

const START_CODE_B = 104;
const STOP_SYMBOL = 106;
const QUIET_ZONE_MODULES = 10;

export interface BarcodeBar {
  x: number;
  width: number;
}

export interface EncodedCode128 {
  totalWidth: number;
  bars: BarcodeBar[];
}

/**
 * Encodes an ASCII (32–126) string into Code 128 Set B SVG bar coordinates with Mod-103 checksum.
 */
export function encodeCode128B(value: string): EncodedCode128 {
  const symbolIndices: number[] = [START_CODE_B];
  let checksumSum = START_CODE_B;

  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code < 32 || code > 126) {
      throw new Error(`Unsupported Code 128B character code: ${code}`);
    }
    const symbolIndex = code - 32;
    symbolIndices.push(symbolIndex);
    checksumSum += symbolIndex * (i + 1);
  }

  symbolIndices.push(checksumSum % 103);
  symbolIndices.push(STOP_SYMBOL);

  const bars: BarcodeBar[] = [];
  let cursor = QUIET_ZONE_MODULES;

  for (const symbolIndex of symbolIndices) {
    const pattern = CODE128_PATTERNS[symbolIndex] ?? '';
    for (let pos = 0; pos < pattern.length; pos += 1) {
      const width = Number(pattern[pos]);
      const isBar = pos % 2 === 0;
      if (isBar) {
        bars.push({ x: cursor, width });
      }
      cursor += width;
    }
  }

  return {
    totalWidth: cursor + QUIET_ZONE_MODULES,
    bars,
  };
}

/**
 * Pure vector SVG Code 128B barcode for crisp screen display and @media print PDF output.
 */
export function Code128Barcode({
  value,
  height = 56,
  showText = true,
  className = '',
}: {
  value: string;
  height?: number;
  showText?: boolean;
  className?: string;
}) {
  const encoded = encodeCode128B(value);

  return (
    <div className={`inline-flex flex-col items-center ${className}`}>
      <svg
        role="img"
        aria-label={`Code 128 barcode for ${value}`}
        viewBox={`0 0 ${encoded.totalWidth} ${height}`}
        className="h-14 w-full max-w-[280px] bg-white text-slate-950"
        preserveAspectRatio="none"
      >
        <rect x={0} y={0} width={encoded.totalWidth} height={height} fill="#ffffff" />
        {encoded.bars.map((bar, idx) => (
          <rect
            key={`${bar.x}-${idx}`}
            x={bar.x}
            y={2}
            width={bar.width}
            height={height - 4}
            fill="#0f172a"
          />
        ))}
      </svg>
      {showText ? (
        <span className="mt-1 font-mono text-xs font-semibold tracking-widest text-slate-900">
          {value}
        </span>
      ) : null}
    </div>
  );
}
