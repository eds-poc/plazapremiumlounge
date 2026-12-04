import { translate } from '../../scripts/i18n.js';
import { openModal } from '../../scripts/modal-dialog.js';

/**
 * The Update Password Request pop-up: "Email sent. Please check your mailbox."
 * @param {HTMLElement} trigger The button (focus returns there)
 */
function showSent(trigger) {
  openModal({
    key: 'change-password-sent',
    trigger,
    content: () => {
      const title = document.createElement('h2');
      title.textContent = translate('changePasswordTitle');
      const text = document.createElement('p');
      text.textContent = translate('forgotPasswordSent');
      const nodes = [title, text];
      // (centred in the window: see change-password.css)
      nodes.styles = ['change-password-modal'];
      return nodes;
    },
  });
}

/**
 * Decorates the Change Password block: the Update Password page's button, labelled with the
 * block's text ("Change Password" when it's empty). A click shows the Update Password Request
 * pop-up ("Email sent. Please check your mailbox."). The change password API isn't called yet:
 * it will be, before the pop-up, once it exists.
 * @param {Element} block The Change Password block element
 */
export default function decorate(block) {
  const label = block.textContent.replace(/\s+/g, ' ').trim() || 'Change Password';
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'button primary change-password-button';
  button.textContent = label;
  button.addEventListener('click', () => showSent(button));
  block.replaceChildren(button);
}
