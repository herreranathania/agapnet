import { useState } from 'react';
import type { CityIspBreakdown } from '../utils/sheetParser';
import { ViewportTooltip } from './ViewportTooltip';

interface NcrMapSvgProps {
  cityBreakdown: CityIspBreakdown[];
  selectedCity: string;
  onSelectCity: (city: string) => void;
}

interface CityRegion {
  canonicalKey: string;
  cityLabel: string;
  shortLabel: string;
  path: string;
  labelX: number;
  labelY: number;
  alwaysInteractive?: boolean;
}

function normalizeCityKey(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/\s+city$/i, '')
    .replace(/ñ/g, 'n');
}

// Accurate Metro Manila (NCR) geographic silhouette matching Figma NCR Map
const NCR_REGIONS: CityRegion[] = [
  // North NCR (CAMANAVA + Caloocan North)
  {
    canonicalKey: 'caloocan-north',
    cityLabel: 'Caloocan City',
    shortLabel: 'Cal N',
    path: 'M 142 18 L 182 22 L 194 46 L 168 68 L 136 56 L 132 34 Z',
    labelX: 162,
    labelY: 42,
    alwaysInteractive: false,
  },
  {
    canonicalKey: 'valenzuela',
    cityLabel: 'Valenzuela City',
    shortLabel: 'Val',
    path: 'M 102 36 L 132 34 L 136 56 L 134 80 L 106 76 L 92 56 Z',
    labelX: 114,
    labelY: 57,
  },
  {
    canonicalKey: 'navotas',
    cityLabel: 'Navotas City',
    shortLabel: 'Nav',
    path: 'M 86 64 L 100 66 L 104 102 L 94 114 L 84 94 Z',
    labelX: 93,
    labelY: 88,
  },
  {
    canonicalKey: 'malabon',
    cityLabel: 'Malabon City',
    shortLabel: 'Mal',
    path: 'M 100 66 L 122 76 L 120 96 L 104 102 Z',
    labelX: 110,
    labelY: 85,
  },
  {
    canonicalKey: 'caloocan',
    cityLabel: 'Caloocan City',
    shortLabel: 'Cal',
    path: 'M 122 76 L 136 80 L 138 112 L 116 116 L 112 98 L 120 96 Z',
    labelX: 126,
    labelY: 96,
  },
  // Quezon City & Marikina
  {
    canonicalKey: 'quezon',
    cityLabel: 'Quezon City',
    shortLabel: 'QC',
    path: 'M 136 56 L 168 68 L 198 66 L 210 96 L 190 124 L 188 144 L 154 148 L 146 130 L 138 112 L 136 80 Z',
    labelX: 170,
    labelY: 102,
  },
  {
    canonicalKey: 'marikina',
    cityLabel: 'Marikina City',
    shortLabel: 'Mrk',
    path: 'M 198 88 L 218 92 L 222 132 L 196 144 L 188 144 L 190 124 L 210 96 Z',
    labelX: 207,
    labelY: 118,
  },
  // Core Manila, San Juan, Mandaluyong, Pasig
  {
    canonicalKey: 'manila',
    cityLabel: 'Manila City',
    shortLabel: 'Manila',
    path: 'M 94 114 L 116 116 L 138 112 L 144 132 L 134 152 L 114 168 L 104 152 Z',
    labelX: 118,
    labelY: 138,
  },
  {
    canonicalKey: 'san juan',
    cityLabel: 'San Juan City',
    shortLabel: 'SJ',
    path: 'M 138 128 L 154 128 L 158 148 L 142 150 Z',
    labelX: 148,
    labelY: 139,
  },
  {
    canonicalKey: 'mandaluyong',
    cityLabel: 'Mandaluyong City',
    shortLabel: 'Mand',
    path: 'M 134 150 L 158 148 L 166 168 L 142 168 Z',
    labelX: 150,
    labelY: 158,
  },
  {
    canonicalKey: 'pasig',
    cityLabel: 'Pasig City',
    shortLabel: 'Pasig',
    path: 'M 158 148 L 188 144 L 210 156 L 204 192 L 174 188 L 166 168 Z',
    labelX: 186,
    labelY: 168,
  },
  // Makati, Pateros, Pasay, Taguig
  {
    canonicalKey: 'makati',
    cityLabel: 'Makati City',
    shortLabel: 'Makati',
    path: 'M 124 166 L 166 168 L 174 188 L 156 196 L 132 184 Z',
    labelX: 149,
    labelY: 180,
  },
  {
    canonicalKey: 'pateros',
    cityLabel: 'Pateros',
    shortLabel: 'Pat',
    path: 'M 174 188 L 186 190 L 184 202 L 172 198 Z',
    labelX: 179,
    labelY: 195,
  },
  {
    canonicalKey: 'pasay',
    cityLabel: 'Pasay City',
    shortLabel: 'Pasay',
    path: 'M 112 174 L 132 184 L 138 214 L 112 204 Z',
    labelX: 124,
    labelY: 194,
  },
  {
    canonicalKey: 'taguig',
    cityLabel: 'Taguig City',
    shortLabel: 'Taguig',
    path: 'M 156 196 L 174 188 L 172 198 L 184 202 L 200 198 L 194 242 L 156 234 Z',
    labelX: 176,
    labelY: 218,
  },
  // South NCR (Parañaque, Las Piñas, Muntinlupa)
  {
    canonicalKey: 'paranaque',
    cityLabel: 'Parañaque City',
    shortLabel: 'Pqe',
    path: 'M 112 204 L 138 214 L 156 218 L 156 244 L 114 236 Z',
    labelX: 135,
    labelY: 227,
  },
  {
    canonicalKey: 'las pinas',
    cityLabel: 'Las Piñas City',
    shortLabel: 'LP',
    path: 'M 108 236 L 150 244 L 146 280 L 118 272 Z',
    labelX: 131,
    labelY: 258,
  },
  {
    canonicalKey: 'muntinlupa',
    cityLabel: 'Muntinlupa City',
    shortLabel: 'Munt',
    path: 'M 150 244 L 172 246 L 166 296 L 142 292 Z',
    labelX: 157,
    labelY: 270,
  },
];

export function NcrMapSvg({ cityBreakdown, selectedCity, onSelectCity }: NcrMapSvgProps) {
  const [hovered, setHovered] = useState<{ city: string; count: number; sharePct: number } | null>(null);
  const countMap = new Map<string, { count: number; exactCity: string }>();
  for (const row of cityBreakdown) {
    const key = normalizeCityKey(row.city);
    const prev = countMap.get(key);
    countMap.set(key, {
      count: (prev?.count ?? 0) + row.total,
      exactCity: prev?.exactCity ?? row.city,
    });
  }

  const maxCount = Math.max(1, ...cityBreakdown.map((c) => c.total));
  const selectedKey = selectedCity === 'All' ? '' : normalizeCityKey(selectedCity);

  const getRegionStyle = (canonicalKey: string, count: number) => {
    const isSelected = selectedKey === canonicalKey;
    if (isSelected) {
      return { fill: '#153624', textColor: '#FFFFFF' };
    }
    if (count <= 0) {
      return { fill: '#DDE3DB', textColor: '#4A5B50' };
    }
    const ratio = count / maxCount;
    if (ratio >= 0.72) return { fill: '#1B432C', textColor: '#FFFFFF' };
    if (ratio >= 0.45) return { fill: '#4E725C', textColor: '#FFFFFF' };
    if (ratio >= 0.22) return { fill: '#82A08E', textColor: '#FFFFFF' };
    return { fill: '#BCCCB8', textColor: '#163022' };
  };

  return (
    <div className="relative bg-[#F1F4EE] border border-[#E0E7DC] rounded-xl px-3.5 pt-3 pb-2">
      <div className="flex items-center justify-between text-[10px] font-medium text-[#6C7B70]">
        <span className="sr-only">Metro Manila Regional Map</span>
        <span className="ml-auto font-mono tracking-tight">N ↑</span>
      </div>

      <ViewportTooltip open={Boolean(hovered)} onDismiss={() => setHovered(null)}><div className="text-xs font-bold text-[#163022]">{hovered?.city}</div><div className="mt-1 text-[11px] text-[#5A6B5E]">Reports: <strong>{hovered?.count}</strong></div><div className="text-[11px] text-[#5A6B5E]">Share: <strong>{hovered?.sharePct}%</strong></div></ViewportTooltip>

      <svg
        viewBox="42 12 215 294"
        className="w-full h-[250px] select-none"
        role="img"
        aria-label="Interactive NCR city report distribution map"
      >
        <text
          x="52"
          y="165"
          fontSize="7.5"
          letterSpacing="0.08em"
          fill="#7D8C81"
          className="uppercase font-medium pointer-events-none"
        >
          MANILA BAY
        </text>

        {NCR_REGIONS.map((region) => {
          const lookupKey = region.canonicalKey === 'caloocan-north' ? 'caloocan' : region.canonicalKey;
          const entry = region.canonicalKey === 'caloocan-north' ? undefined : countMap.get(lookupKey);
          const count = entry?.count ?? 0;
          const targetCity = entry?.exactCity ?? region.cityLabel;
          const isSelected = selectedKey === lookupKey;
          const { fill, textColor } = getRegionStyle(region.canonicalKey, count);
          const clickable = count > 0 || isSelected;

          return (
            <g
              key={region.canonicalKey}
              onPointerEnter={() => setHovered({ city: targetCity, count, sharePct: cityBreakdown.reduce((sum, row) => sum + row.total, 0) ? Number(((count / cityBreakdown.reduce((sum, row) => sum + row.total, 0)) * 100).toFixed(1)) : 0 })}
              onPointerLeave={() => setHovered(null)}
              onPointerDown={() => setHovered({ city: targetCity, count, sharePct: cityBreakdown.reduce((sum, row) => sum + row.total, 0) ? Number(((count / cityBreakdown.reduce((sum, row) => sum + row.total, 0)) * 100).toFixed(1)) : 0 })}
              onClick={() => {
                if (!clickable) return;
                onSelectCity(isSelected ? 'All' : targetCity);
              }}
              className={clickable ? 'cursor-pointer transition-opacity hover:opacity-90' : ''}
            >
              <title>
                {count > 0
                  ? `${targetCity}: ${count} ${count === 1 ? 'record' : 'records'}`
                  : `${region.cityLabel}: No active records`}
              </title>
              <path
                d={region.path}
                fill={fill}
                stroke="#F5F7F3"
                strokeWidth="1.35"
                strokeLinejoin="round"
              />
              {count > 0 && (
                <text
                  x={region.labelX}
                  y={region.labelY}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  fontSize="6.4"
                  fontWeight="600"
                  fill={textColor}
                  className="pointer-events-none"
                >
                  {`${region.shortLabel === 'Manila' ? 'Mnl' : region.shortLabel === 'Makati' ? 'Mak' : region.shortLabel === 'Taguig' ? 'Tag' : region.shortLabel} · ${count}`}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
