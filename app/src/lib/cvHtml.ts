// Оборачивает HTML-фрагмент резюме (от backend) в полный документ с печатным CSS.
// Один и тот же документ идёт и в предпросмотр (WebView), и в PDF (expo-print),
// поэтому стили рассчитаны на белый лист A4, а не на тёмную тему приложения.
// Дизайн собирается из токенов backend (свой на каждую генерацию);
// без токенов — классический вид.

export type CvDesign = { accent: string; font: 'sans' | 'serif' | 'mixed'; layout: 'classic' | 'band' | 'rule' };

const DEFAULT_DESIGN: CvDesign = { accent: '#2b5cad', font: 'sans', layout: 'classic' };

const SANS = `-apple-system, "Helvetica Neue", Arial, sans-serif`;
const SERIF = `Georgia, "Times New Roman", serif`;

export function buildCvDocument(fragment: string, design: CvDesign = DEFAULT_DESIGN): string {
  const { accent, font, layout } = design;
  const bodyFont = font === 'serif' ? SERIF : SANS;
  const headFont = font === 'mixed' ? SERIF : bodyFont;

  // Вариант оформления шапки/секций
  const h1Css =
    layout === 'band'
      ? `background:${accent};color:#fff;margin:-32px -36px 16px;padding:26px 36px 18px;font-size:27px;`
      : layout === 'rule'
        ? `font-size:28px;border-left:5px solid ${accent};padding-left:12px;margin:0 0 6px;`
        : `font-size:26px;margin:0 0 4px;letter-spacing:0.2px;`;
  const h2Css =
    layout === 'band'
      ? `font-size:14px;text-transform:uppercase;letter-spacing:1.5px;color:${accent};margin:24px 0 10px;`
      : `font-size:15px;text-transform:uppercase;letter-spacing:1px;color:${accent};border-bottom:1.5px solid ${accent};padding-bottom:4px;margin:22px 0 10px;`;

  return `<!DOCTYPE html>
<html lang="ru">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<style>
  * { box-sizing: border-box; }
  body {
    font-family: ${bodyFont};
    color: #1a1a1a;
    line-height: 1.5;
    margin: 0;
    padding: 32px 36px;
    font-size: 14px;
  }
  h1 { font-family: ${headFont}; ${h1Css} }
  h2 { font-family: ${headFont}; ${h2Css} }
  p { margin: 6px 0; }
  ul { margin: 6px 0; padding-left: 20px; }
  li { margin: 3px 0; }
  strong { color: #000; }
  a { color: ${accent}; text-decoration: none; }
</style>
</head>
<body>
${fragment}
</body>
</html>`;
}
