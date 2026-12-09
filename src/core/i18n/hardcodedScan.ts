import ts from 'typescript';

import { allowReason } from './allowlist.ts';

/**
 * Finds user-visible text that is written directly in source instead of going through the translation system.
 * Pure: takes source text, returns findings. Used by the `i18n` unit test and by `npm run i18n:check`.
 *
 * What counts as user-visible text:
 *  - JSX text between tags, and `{'literal'}` / `{`template`}` expressions as JSX children
 *  - string attributes whose name is a known display prop (label, title, placeholder, accessibilityLabel, ...)
 *  - string arguments of `Alert.alert(...)`
 *  - the message argument of `fail(code, 'message')` service results
 *  - object properties named like display props (`label: 'Dark'`) when the value is a plain string literal
 * Not flagged: anything inside `t(...)`, strings with no letters (icons, numbers, punctuation), identifiers/enum-like codes
 * (no space and lower_snake/kebab/camel), and files on the allowlist.
 */
export interface Finding {
  file: string;
  line: number;
  kind: 'jsx-text' | 'jsx-attr' | 'alert' | 'fail' | 'property' | 'literal' | 'template';
  text: string;
}

const DISPLAY_PROPS = new Set([
  'label',
  'title',
  'subtitle',
  'placeholder',
  'message',
  'description',
  'accessibilityLabel',
  'accessibilityHint',
  'hint',
  'helper',
  'helperText',
  'error',
  'emptyTitle',
  'emptyMessage',
  'actionLabel',
  'caption',
  'headerTitle',
  'tabBarLabel',
  'confirmLabel',
  'cancelLabel',
  'text',
]);

const HAS_LETTER = /\p{L}/u;
/** `foo_bar`, `foo-bar`, `fooBar`, `FOO`, urls and paths are codes, not sentences. */
const CODE_LIKE = /^[a-z0-9_.:/@#-]+$|^[a-z]+(?:[A-Z][a-z0-9]*)+$|^[A-Z0-9_]+$|^https?:\/\//;

function isUserText(raw: string): boolean {
  const text = raw.replace(/&[a-z]+;|\s+/g, ' ').trim();
  if (text.length === 0 || !HAS_LETTER.test(text)) return false;
  if (!/\s/.test(text) && (CODE_LIKE.test(text) || /_/.test(text) || /^#[0-9A-Fa-f]{3,8}$/.test(text))) return false;
  return true;
}

function literalText(node: ts.Node): string | null {
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text;
  if (ts.isTemplateExpression(node)) {
    return node.head.text + node.templateSpans.map((s) => '…' + s.literal.text).join('');
  }
  return null;
}

/** The string literals an expression can evaluate to directly: `a ? 'x' : 'y'`, `v ?? 'x'`, `ok && 'x'`, `('x')`. */
export function literalsOf(node: ts.Expression): ts.Expression[] {
  if (ts.isParenthesizedExpression(node) || ts.isAsExpression(node) || ts.isNonNullExpression(node)) return literalsOf(node.expression);
  if (ts.isConditionalExpression(node)) return [...literalsOf(node.whenTrue), ...literalsOf(node.whenFalse)];
  if (ts.isBinaryExpression(node)) {
    const op = node.operatorToken.kind;
    if (op === ts.SyntaxKind.QuestionQuestionToken || op === ts.SyntaxKind.BarBarToken || op === ts.SyntaxKind.AmpersandAmpersandToken) {
      return [...literalsOf(node.left), ...literalsOf(node.right)];
    }
    return [];
  }
  return literalText(node) !== null ? [node] : [];
}

export function scanSource(file: string, source: string): Finding[] {
  if (allowReason(file)) return [];
  const kind = file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const sf = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, kind);
  const found: Finding[] = [];
  const add = (node: ts.Node, k: Finding['kind'], text: string) => {
    if (!isUserText(text)) return;
    const { line } = sf.getLineAndCharacterOfPosition(node.getStart(sf));
    found.push({ file, line: line + 1, kind: k, text: text.replace(/\s+/g, ' ').trim() });
  };

  const visit = (node: ts.Node): void => {
    if (ts.isJsxText(node)) add(node, 'jsx-text', node.text);
    else if (ts.isJsxAttribute(node) && node.initializer && DISPLAY_PROPS.has(node.name.getText(sf))) {
      const init = node.initializer;
      if (ts.isStringLiteral(init)) add(init, 'jsx-attr', init.text);
      else if (ts.isJsxExpression(init) && init.expression) {
        for (const lit of literalsOf(init.expression)) add(lit, 'jsx-attr', literalText(lit)!);
      }
    } else if (ts.isJsxExpression(node) && node.expression && (ts.isJsxElement(node.parent) || ts.isJsxFragment(node.parent))) {
      for (const lit of literalsOf(node.expression)) add(lit, 'jsx-text', literalText(lit)!);
    } else if (ts.isCallExpression(node)) {
      const callee = node.expression.getText(sf);
      if (callee === 'Alert.alert') {
        for (const arg of node.arguments) {
          for (const lit of literalsOf(arg)) add(lit, 'alert', literalText(lit)!);
        }
      } else if (callee === 'fail' && node.arguments.length >= 2) {
        for (const lit of literalsOf(node.arguments[1]!)) add(lit, 'fail', literalText(lit)!);
      }
    } else if (ts.isPropertyAssignment(node) && (ts.isIdentifier(node.name) || ts.isStringLiteral(node.name))) {
      if (DISPLAY_PROPS.has(node.name.text)) {
        for (const lit of literalsOf(node.initializer)) add(lit, 'property', literalText(lit)!);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);

  // Safety net: any other string literal that reads like a sentence or a capitalised word ("Public", "Not signed in").
  const seen = new Set(found.map((f) => `${f.line}:${f.text}`));
  const sweep = (node: ts.Node): void => {
    if ((ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) && /^\p{Lu}[\p{Ll}]/u.test(node.text.trim()) && isUserText(node.text)) {
      const p = node.parent;
      const skip =
        ts.isImportDeclaration(p) ||
        ts.isExportDeclaration(p) ||
        ts.isLiteralTypeNode(p) ||
        ts.isCaseClause(p) ||
        ts.isExternalModuleReference(p) ||
        (ts.isBinaryExpression(p) && [ts.SyntaxKind.EqualsEqualsEqualsToken, ts.SyntaxKind.ExclamationEqualsEqualsToken].includes(p.operatorToken.kind)) ||
        (ts.isPropertyAssignment(p) && p.name === node) ||
        (ts.isCallExpression(p) && /^(translate|translateOr|translateDynamic|t|tdyn|require|catalogLabel)$/.test(p.expression.getText(sf)) && p.arguments[0] === node) ||
        (ts.isCallExpression(p) && /(console\.|new Error|\.test|\.includes|\.startsWith|\.endsWith|\.has|\.get|\.set)/.test(p.expression.getText(sf)));
      if (!skip && !/^#[0-9A-Fa-f]{3,8}$/.test(node.text)) {
        const { line } = sf.getLineAndCharacterOfPosition(node.getStart(sf));
        if (!seen.has(`${line + 1}:${node.text.replace(/\s+/g, ' ').trim()}`)) add(node, 'literal', node.text);
      }
    }
    ts.forEachChild(node, sweep);
  };
  sweep(sf);

  // Template strings with words in them ("The ${name} module is off") are sentences too, wherever they appear.
  const templates = (node: ts.Node): void => {
    if (ts.isTemplateExpression(node)) {
      const p = node.parent;
      const statics = node.head.text + node.templateSpans.map((s) => '\u0001' + s.literal.text).join('');
      const skip =
        ts.isTaggedTemplateExpression(p) ||
        ts.isLiteralTypeNode(p) ||
        ts.isTemplateLiteralTypeNode?.(p) ||
        (ts.isCallExpression(p) && /(console\.|new Error|translate|translateOr|translateDynamic|^t$|tdyn|accessibilityHint)/.test(p.expression.getText(sf))) ||
        (ts.isNewExpression(p) && /Error$/.test(p.expression.getText(sf))) ||
        (ts.isPropertyAssignment(p) && /^(testID|key|queryKey|id|className|name|uri|url|path|href|source|accessibilityIdentifier)$/.test(p.name.getText(sf))) ||
        (ts.isJsxExpression(p) && ts.isJsxAttribute(p.parent) && /^(key|testID|href|source|uri)$/.test(p.parent.name.getText(sf)));
      const flat = statics.replace(/\s+/g, ' ');
      const sentence = !/^Bearer\s*\u0001?$/.test(flat) && (/\p{L}{2,}\s+\p{L}{2,}/u.test(flat) || (/\s/.test(flat.trim() === '' ? '' : flat) && /\p{L}{4,}/u.test(flat) && !/[(),={}:/]/.test(flat)));
      if (!skip && sentence) {
        const { line } = sf.getLineAndCharacterOfPosition(node.getStart(sf));
        const text = literalText(node)!;
        if (!found.some((f) => f.line === line + 1 && f.text === text.replace(/\s+/g, ' ').trim())) add(node, 'template', text);
      }
    }
    ts.forEachChild(node, templates);
  };
  templates(sf);
  // A line may opt out explicitly, with a reason: `// i18n-ignore: clip name inside the GLB file`.
  const lines = source.split('\n');
  return found.filter((f) => !/i18n-ignore/.test(lines[f.line - 1] ?? ''));
}
