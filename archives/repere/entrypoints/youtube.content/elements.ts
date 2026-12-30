/** Petits morceaux d'interface posés dans la page, sans `innerHTML` : YouTube l'interdit. */
export function shape(tag: string, attributes: Record<string, string>, ...children: SVGElement[]): SVGElement {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  node.append(...children);
  return node;
}

export function button(className: string, label: string, onClick: () => void): HTMLButtonElement {
  const node = document.createElement('button');
  node.type = 'button';
  node.className = className;
  node.title = label;
  node.setAttribute('aria-label', label);
  node.addEventListener('click', (e) => {
    e.stopPropagation();
    onClick();
  });
  return node;
}
