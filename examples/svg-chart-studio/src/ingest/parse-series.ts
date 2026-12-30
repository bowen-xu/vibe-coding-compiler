export interface DataPoint {
  label: string;
  value: number;
}

export function parseSeries(csv: string): DataPoint[] {
  const lines = csv
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const points: DataPoint[] = [];
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i] ?? '';
    const commaIdx = line.indexOf(',');
    if (commaIdx === -1) continue;
    const label = line.slice(0, commaIdx).trim();
    const rawVal = line.slice(commaIdx + 1).trim();
    const value = Number(rawVal);

    if (i === 0 && !Number.isFinite(value)) {
      continue; // Skip header row such as "month,value"
    }
    if (!label || !Number.isFinite(value)) continue;
    points.push({ label, value });
  }

  return points;
}
