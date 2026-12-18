import axe from 'axe-core';

/**
 * Runs axe on an element and throws with each violated rule and the elements that break it.
 * The `region` rule is off: a component rendered on its own sits outside any landmark.
 *
 * @example
 * ```ts
 * const { container } = await render(<Tabs />);
 * await expectAccessible(container);
 * ```
 */
export async function expectAccessible(element: Element): Promise<void> {
  const { violations } = await axe.run(element, { rules: { region: { enabled: false } } });
  if (violations.length === 0) {
    return;
  }
  const report = violations
    .map(violation => {
      const nodes = violation.nodes.map(node => `    ${node.html}`).join('\n');
      return `  ${violation.id}: ${violation.help}\n${nodes}`;
    })
    .join('\n');
  throw new Error(`Expected no accessibility violations, found:\n${report}`);
}
