export interface Slide {
  title: string;
  subtitle?: string;
  bullets: string[];
  paragraphs: string[];
}

export function parseSlides(markdown: string): Slide[] {
  const normalized = markdown.replace(/\r\n/g, '\n');
  const rawChunks = normalized.split(/^[ \t]*---[ \t]*$/m);
  const slides: Slide[] = [];

  for (const chunk of rawChunks) {
    const lines = chunk
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) continue;

    let title = '';
    let subtitle: string | undefined;
    const bullets: string[] = [];
    const paragraphs: string[] = [];

    for (const line of lines) {
      if (line.startsWith('# ') && !title) {
        title = line.slice(2).trim();
      } else if (line.startsWith('## ') && !subtitle) {
        subtitle = line.slice(3).trim();
      } else if (line.startsWith('- ')) {
        bullets.push(line.slice(2).trim());
      } else {
        paragraphs.push(line);
      }
    }

    slides.push({
      title: title || 'Untitled Slide',
      subtitle,
      bullets,
      paragraphs,
    });
  }

  return slides;
}
