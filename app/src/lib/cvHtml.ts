// Оборачивает HTML-фрагмент резюме (от backend) в полный документ с печатным CSS.
// Один и тот же документ идёт и в предпросмотр (WebView), и в PDF (expo-print),
// поэтому стили рассчитаны на белый лист A4, а не на тёмную тему приложения.
export function buildCvDocument(fragment: string): string {
  return `<!DOCTYPE html>
<html lang="ru">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<style>
  * { box-sizing: border-box; }
  body {
    font-family: -apple-system, "Helvetica Neue", Arial, sans-serif;
    color: #1a1a1a;
    line-height: 1.5;
    margin: 0;
    padding: 32px 36px;
    font-size: 14px;
  }
  h1 {
    font-size: 26px;
    margin: 0 0 4px;
    letter-spacing: 0.2px;
  }
  h2 {
    font-size: 15px;
    text-transform: uppercase;
    letter-spacing: 1px;
    color: #2b5cad;
    border-bottom: 1.5px solid #2b5cad;
    padding-bottom: 4px;
    margin: 22px 0 10px;
  }
  p { margin: 6px 0; }
  ul { margin: 6px 0; padding-left: 20px; }
  li { margin: 3px 0; }
  strong { color: #000; }
  a { color: #2b5cad; text-decoration: none; }
</style>
</head>
<body>
${fragment}
</body>
</html>`;
}
