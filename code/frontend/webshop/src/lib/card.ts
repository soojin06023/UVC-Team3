// Checks on the card form of the checkout. The card details stay in the browser: the demo has
// no payment provider, so only the payment method is sent to webshop-service.

export function luhn(number: string): boolean {
	const digits = number.replace(/\D/g, '');
	if (digits.length < 13 || digits.length > 19) return false;
	let sum = 0;
	for (let i = 0; i < digits.length; i++) {
		let d = Number(digits[digits.length - 1 - i]);
		if (i % 2 === 1) {
			d *= 2;
			if (d > 9) d -= 9;
		}
		sum += d;
	}
	return sum % 10 === 0;
}

/** Returns an error message, or null when the card form is fine. `now` is for tests. */
export function checkCard(card: { number: string; expiry: string; cvc: string; name: string }, now = new Date()) {
	if (!luhn(card.number)) return 'Check your card number';
	const m = /^(\d{2})\s*\/\s*(\d{2})$/.exec(card.expiry.trim());
	if (!m || Number(m[1]) < 1 || Number(m[1]) > 12) return 'Enter the expiry date as MM / YY';
	const endOfMonth = new Date(2000 + Number(m[2]), Number(m[1]), 1);
	if (endOfMonth <= now) return 'This card has expired';
	if (!/^\d{3,4}$/.test(card.cvc.trim())) return 'The security code has 3 or 4 digits';
	if (!card.name.trim()) return 'Enter the name as shown on the card';
	return null;
}
