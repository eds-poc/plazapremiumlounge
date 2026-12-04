/**
 * Decorates the Change Password block: the Update Password page's button, labelled with the
 * block's text ("Change Password" when it's empty). The button has no action yet: the
 * change-password API doesn't exist, so a click does nothing until it's integrated.
 * @param {Element} block The Change Password block element
 */
export default function decorate(block) {
  const label = block.textContent.replace(/\s+/g, ' ').trim() || 'Change Password';
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'button primary change-password-button';
  button.textContent = label;
  block.replaceChildren(button);
}
