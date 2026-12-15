// Minimal Atlassian Document Format helpers (plain text <-> ADF).

export function textToAdf(text) {
  const clean = String(text ?? '').replace(/\r\n/g, '\n').trim();
  const paragraphs = clean.length ? clean.split(/\n{2,}/) : [''];
  return {
    type: 'doc',
    version: 1,
    content: paragraphs.map((p) => {
      const lines = p.split('\n');
      const content = [];
      lines.forEach((line, i) => {
        if (line.length) content.push({ type: 'text', text: line });
        if (i < lines.length - 1) content.push({ type: 'hardBreak' });
      });
      return content.length ? { type: 'paragraph', content } : { type: 'paragraph' };
    }),
  };
}

export function adfToText(node) {
  if (node == null) return '';
  if (typeof node === 'string') return node;
  if (node.type === 'text') return node.text ?? '';
  if (node.type === 'hardBreak') return '\n';
  const inner = Array.isArray(node.content) ? node.content.map(adfToText).join('') : '';
  if (node.type === 'paragraph' || node.type === 'heading') return inner + '\n';
  return inner;
}
