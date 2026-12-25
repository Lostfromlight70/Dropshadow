// ---------- "Without a website / With one" switch ----------
const scene = document.getElementById('scene');
const businessTile = document.getElementById('business-tile');
const withButton = document.getElementById('with');
const withoutButton = document.getElementById('without');

function setLifted(on) {
  businessTile.classList.toggle('lifted', on);
  withButton.setAttribute('aria-pressed', on);
  withoutButton.setAttribute('aria-pressed', !on);
  scene.setAttribute('aria-label', on
    ? 'Nine tiles. The middle one, your business, is bright and lifted off the page by its shadow.'
    : 'Nine flat tiles in the same colour. Your business is hard to pick out.');
}

withButton.addEventListener('click', () => setLifted(true));
withoutButton.addEventListener('click', () => setLifted(false));

// ---------- WhatsApp message builder ----------
const PHONE = '2347068737281'; // your WhatsApp number, with no + or spaces

const tradeButtons = [...document.querySelectorAll('.trade')];
const businessInput = document.getElementById('business');
const preview = document.getElementById('preview');
const sendButton = document.getElementById('send');

function updateMessage() {
  const picked = tradeButtons.find((button) => button.getAttribute('aria-pressed') === 'true');
  const name = businessInput.value.trim();

  let message = 'Hello Ahad, I ' + picked.dataset.line;
  if (name) message += ' and my business is called ' + name;
  message += ". I'd like to see a sample homepage.";

  preview.textContent = message;
  sendButton.href = 'https://wa.me/' + PHONE + '?text=' + encodeURIComponent(message);
}

tradeButtons.forEach((button) => {
  button.addEventListener('click', () => {
    tradeButtons.forEach((other) => other.setAttribute('aria-pressed', other === button));
    updateMessage();
  });
});

businessInput.addEventListener('input', updateMessage);
