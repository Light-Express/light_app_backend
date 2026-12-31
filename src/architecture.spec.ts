import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';

const src = resolve(process.cwd(), 'src');

const files = (readdirSync(src, { recursive: true }) as string[]).filter(
  (file) => file.endsWith('.ts') && !file.endsWith('.spec.ts'),
);

/** [importing file, imported path], both relative to src/. */
const imports = files.flatMap((file) =>
  [...readFileSync(join(src, file), 'utf8').matchAll(/from '(\.[^']+)'/g)].map(
    (match): [string, string] => [
      file,
      relative(src, resolve(src, dirname(file), match[1])),
    ],
  ),
);

const moduleOf = (path: string) => /^modules\/([^/]+)/.exec(path)?.[1];

describe('architecture', () => {
  it('keeps domain/ free of every other layer and of libraries', () => {
    const broken = files
      .filter((file) => file.startsWith('domain/'))
      .filter((file) =>
        /from '(?!\.\/)/.test(readFileSync(join(src, file), 'utf8')),
      );
    expect(broken).toEqual([]);
  });

  it('never imports a feature module from common/, config/ or database/', () => {
    const broken = imports.filter(
      ([from, to]) =>
        /^(common|config|database)\//.test(from) && moduleOf(to) !== undefined,
    );
    expect(broken).toEqual([]);
  });

  it('has no dependency cycles between feature modules', () => {
    const graph = new Map<string, Set<string>>();
    for (const [from, to] of imports) {
      const a = moduleOf(from);
      const b = moduleOf(to);
      if (a && b && a !== b) graph.set(a, (graph.get(a) ?? new Set()).add(b));
    }
    const cycles: string[] = [];
    const visit = (node: string, path: string[]) => {
      if (path.includes(node)) {
        cycles.push([...path, node].join(' -> '));
        return;
      }
      for (const next of graph.get(node) ?? []) visit(next, [...path, node]);
    };
    for (const node of graph.keys()) visit(node, []);
    expect(cycles).toEqual([]);
  });
});
