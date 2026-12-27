export type EditableField = HTMLInputElement | HTMLTextAreaElement | HTMLElement;

const TEXT_INPUT_TYPES = new Set([
  'text',
  'search',
  'email',
  'url',
  'tel',
]);
// 'password' is deliberately absent: offering to dictate a password would send it to the
// browser's speech engine — in Chrome, to Google — for no benefit the user asked for.

// Payment details are left out for the same reason. On an Iranian bank gateway that means the
// whole page: card number, second password and expiry are plain inputs there, several with no
// telling name (research-notes § 22).
export function isBankGatewayHost(hostname: string): boolean {
  return hostname === 'shaparak.ir' || hostname.endsWith('.shaparak.ir');
}

// Elsewhere the standard autocomplete token decides, or else the name and id.
// An expiry name must end after the word, so that `explanation` and `export` do not count.
const EXPIRY = 'exp(?:iry|iration|date|month|year)?(?![a-z])';
const CARD_FIELD_NAME = new RegExp(
  [
    `card_?(?:num|no(?![a-z])|code|cvc|${EXPIRY})`,
    `(?<![a-z])cc_?(?:num|no(?![a-z])|${EXPIRY})`,
    'credit_?card',
    'cv[vc]2?(?:code|number|num)?(?![a-z])',
    'security_?code',
  ].join('|'),
);

/** `card[number]`, `CardNumber` and `card-number` all read as `card_number`. */
function nameWords(value: string): string {
  return value
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .toLowerCase();
}

export function isPaymentCardField(autocomplete: string, name: string, id: string): boolean {
  if (autocomplete.toLowerCase().split(/\s+/).some((token) => token.startsWith('cc-'))) return true;
  return CARD_FIELD_NAME.test(nameWords(name)) || CARD_FIELD_NAME.test(nameWords(id));
}

/**
 * Whether an element is something we can reasonably dictate into. Deliberately excludes
 * non-text input types (checkbox, range, color, number, ...) — inserting recognized speech
 * into e.g. a number input would silently fail (the native value setter rejects
 * non-numeric strings) or produce nonsense.
 */
export function isEditableField(el: Element | null): el is EditableField {
  if (!el || isBankGatewayHost(location.hostname)) return false;
  if (el instanceof HTMLTextAreaElement) return !el.disabled && !el.readOnly;
  if (el instanceof HTMLInputElement) {
    if (!TEXT_INPUT_TYPES.has(el.type) || el.disabled || el.readOnly) return false;
    // The attribute, not the property: the property drops tokens the browser cannot parse.
    return !isPaymentCardField(el.getAttribute('autocomplete') ?? '', el.name, el.id);
  }
  if (el instanceof HTMLElement && el.isContentEditable) return true;
  return false;
}

/**
 * A field whose contents must never be said aloud to the speech engine. Going into one ends
 * a running dictation.
 */
export function isSensitiveField(el: Element | null): boolean {
  if (el instanceof HTMLTextAreaElement) return isBankGatewayHost(location.hostname);
  if (!(el instanceof HTMLInputElement)) return false;
  return (
    el.type === 'password' ||
    isBankGatewayHost(location.hostname) ||
    // Card numbers and security codes are often number inputs, which dictation never offers.
    ((TEXT_INPUT_TYPES.has(el.type) || el.type === 'number') &&
      isPaymentCardField(el.getAttribute('autocomplete') ?? '', el.name, el.id))
  );
}

/**
 * The element that actually has focus. document.activeElement stops at the outermost shadow
 * host, so recurse into shadow roots; a closed root (ours) reports as its host.
 */
export function deepActiveElement(): Element | null {
  let el: Element | null = document.activeElement;
  while (el?.shadowRoot?.activeElement) {
    el = el.shadowRoot.activeElement;
  }
  return el;
}
