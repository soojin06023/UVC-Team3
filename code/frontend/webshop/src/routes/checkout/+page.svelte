<script lang="ts">
	import { goto } from '$app/navigation';
	import { api, ApiError } from '#lib/api.js';
	import { checkCard } from '#lib/card.js';
	import { designOf, euro } from '#lib/format.js';
	import { refreshBasketCount, session } from '#lib/session.svelte.js';
	import ItemNote from '#lib/components/ItemNote.svelte';
	import ProductArt from '#lib/components/ProductArt.svelte';
	import RequireLogin from '#lib/components/RequireLogin.svelte';
	import Totals from '#lib/components/Totals.svelte';
	import type { Basket, Order } from '#lib/types.js';

	// Checkout of the wireflow (use case 5.4 "Complete order"):
	// fast checkout, 01 your details, 02 delivery address, your order + discount code, 03 payment
	type Addr = { street: string; extra: string; postcode: string; city: string; country: string };
	const emptyAddr = (): Addr => ({ street: '', extra: '', postcode: '', city: '', country: 'NL' });

	let basket = $state<Basket | null>(null);
	let email = $state('');
	let firstName = $state('');
	let lastName = $state('');
	let phone = $state('');
	let delivery = $state<Addr>(emptyAddr());
	let billingSame = $state(true);
	let billing = $state<Addr>(emptyAddr());
	let method = $state('CARD');
	let card = $state({ number: '', expiry: '', cvc: '', name: '' });
	let codeInput = $state('');
	let code = $state<{ code: string; percent: number } | null>(null);
	let codeError = $state('');
	let simulateFailure = $state(false);
	let error = $state('');
	let stockError = $state(false);
	let busy = $state(false);
	let form = $state<HTMLFormElement>();
	let fastMethod: string | null = null;

	const COUNTRIES = [
		['NL', 'Netherlands'],
		['BE', 'Belgium'],
		['DE', 'Germany'],
		['LU', 'Luxembourg']
	];

	$effect(() => {
		const c = session.customer;
		if (!c) return;
		email = c.email;
		phone = c.phone;
		const [first, ...rest] = c.name.split(' ');
		firstName = first ?? '';
		lastName = rest.join(' ');
		const last = [...(c.addresses ?? [])].reverse();
		const d = last.find((a) => a.type === 'delivery');
		if (d) delivery = { street: d.street, extra: '', postcode: d.postcode, city: d.city, country: d.country };
		if (c.accountType === 'B2B') method = 'INVOICE';
		api<Basket>('GET', '/basket')
			.then((b) => (basket = b))
			.catch((e) => (error = e.message));
	});

	const discountCents = $derived(basket && code ? Math.round((basket.subtotalCents * code.percent) / 100) : 0);
	const totalCents = $derived(basket ? basket.subtotalCents - discountCents + basket.deliveryCents : 0);
	const isB2B = $derived(session.customer?.accountType === 'B2B');

	async function applyCode() {
		codeError = '';
		if (!codeInput.trim()) return;
		try {
			code = await api<{ code: string; percent: number }>('GET', `/discount-codes/${encodeURIComponent(codeInput.trim())}`);
		} catch (e) {
			code = null;
			codeError = (e as Error).message;
		}
	}

	const toAddress = (a: Addr) => ({
		street: a.extra.trim() ? `${a.street.trim()}, ${a.extra.trim()}` : a.street,
		postcode: a.postcode,
		city: a.city,
		country: a.country
	});

	function fastCheckout(m: string) {
		fastMethod = m;
		form?.requestSubmit();
	}

	async function pay(event: SubmitEvent) {
		event.preventDefault();
		const paymentMethod = fastMethod ?? method;
		fastMethod = null;
		error = '';
		stockError = false;
		if (paymentMethod === 'CARD') {
			const cardError = checkCard(card);
			if (cardError) {
				error = cardError;
				return;
			}
		}
		busy = true;
		try {
			const order = await api<Order>('POST', '/orders', {
				email,
				name: `${firstName} ${lastName}`.trim(),
				phone,
				deliveryAddress: toAddress(delivery),
				invoiceAddress: billingSame ? undefined : toAddress(billing),
				paymentMethod,
				discountCode: code?.code,
				simulatePaymentFailure: simulateFailure || undefined
			});
			await refreshBasketCount();
			goto(`/orders/${order.webOrderNo}?new=1`);
		} catch (e) {
			error = (e as Error).message;
			stockError = e instanceof ApiError && e.status === 409 && /stock|available/i.test(error);
			window.scrollTo({ top: 0, behavior: 'smooth' });
		} finally {
			busy = false;
		}
	}
</script>

<svelte:head><title>Checkout · Gifts4U</title></svelte:head>

{#snippet addressFields(a: Addr, prefix: 'shipping' | 'billing')}
	<div class="field">
		<label for="{prefix}-country">Country / region</label>
		<select id="{prefix}-country" bind:value={a.country} autocomplete="{prefix} country">
			{#each COUNTRIES as [c, name] (c)}<option value={c}>{name}</option>{/each}
		</select>
	</div>
	<div class="field">
		<label for="{prefix}-street">Street address</label>
		<input id="{prefix}-street" required bind:value={a.street} autocomplete="{prefix} address-line1" placeholder="Street and house number" />
	</div>
	<div class="field">
		<label for="{prefix}-extra">Apartment, suite, etc. <span class="opt">(optional)</span></label>
		<input id="{prefix}-extra" bind:value={a.extra} autocomplete="{prefix} address-line2" placeholder="Apartment, suite, etc." />
	</div>
	<div class="two">
		<div class="field">
			<label for="{prefix}-city">City</label>
			<input id="{prefix}-city" required bind:value={a.city} autocomplete="{prefix} address-level2" placeholder="City" />
		</div>
		<div class="field">
			<label for="{prefix}-postcode">ZIP code</label>
			<input id="{prefix}-postcode" required bind:value={a.postcode} autocomplete="{prefix} postal-code" placeholder="1234 AB" />
		</div>
	</div>
{/snippet}

<RequireLogin what="the checkout">
	<div class="page">
		<p class="crumbs"><a href="/basket">Basket</a> / Checkout</p>
		<div class="title">
			<h1>Checkout</h1>
			<a href="/basket" class="small-link">← Back to basket</a>
		</div>
		<p class="lead">A little gift. A lot of love. Let's get it on its way.</p>

		{#if error}
			<div class="alert error" role="alert">
				<strong>{stockError ? 'Your basket needs a change.' : 'Your order was not placed.'}</strong>
				{error}
				{#if stockError}<a href="/basket">Change basket</a>{/if}
			</div>
		{/if}

		{#if basket && !basket.items.length}
			<div class="card"><p>Your basket is empty. <a href="/custom">Make a gift</a></p></div>
		{:else if basket}
			<form bind:this={form} onsubmit={pay}>
				<h2 class="sec">Fast checkout</h2>
				<div class="fast">
					<button type="button" class="wallet" onclick={() => fastCheckout('PAYPAL')} disabled={busy}><span class="pp">Pay<i>Pal</i></span></button>
					<button type="button" class="wallet" onclick={() => fastCheckout('APPLEPAY')} disabled={busy}><span class="apple">Apple</span> Pay</button>
					<button type="button" class="wallet" onclick={() => fastCheckout('GOOGLEPAY')} disabled={busy}><span class="g">G</span> Pay</button>
				</div>
				<p class="or">or fill in your info</p>

				<h2 class="sec"><span class="no">01</span> Your details</h2>
				<div class="field">
					<label for="email">Email address</label>
					<input id="email" type="email" required bind:value={email} autocomplete="email" placeholder="you@example.com" />
				</div>
				<div class="two">
					<div class="field">
						<label for="first">First name</label>
						<input id="first" required bind:value={firstName} autocomplete="given-name" placeholder="First name" />
					</div>
					<div class="field">
						<label for="last">Last name</label>
						<input id="last" bind:value={lastName} autocomplete="family-name" placeholder="Last name" />
					</div>
				</div>
				<div class="field">
					<label for="phone">Phone number</label>
					<input id="phone" type="tel" required bind:value={phone} autocomplete="tel" placeholder="+31 6 1234 5678" />
				</div>

				<h2 class="sec"><span class="no">02</span> Delivery address</h2>
				{@render addressFields(delivery, 'shipping')}
				<label class="option">
					<input type="radio" checked name="delivery" />
					<span><strong>Standard delivery</strong><br /><small>Within 5 working days after personalisation</small></span>
					<span class="amount">{euro(basket.deliveryCents)}</span>
				</label>

				<section class="card order">
					<div class="order-head">
						<h2>Your order</h2>
						<span class="muted">{basket.count} item{basket.count === 1 ? '' : 's'}</span>
					</div>
					<ul>
						{#each basket.items as item (item.id)}
							<li>
								<ProductArt type={item.product.productType} colour={item.product.colour} design={designOf(item.product)} text={item.customText} image={item.imageUrl} size="sm" />
								<div>
									{item.product.name}
									<ItemNote product={item.product} customText={item.customText} imageUrl={item.imageUrl} />
									<small class="muted">Qty {item.quantity}</small>
								</div>
								<span>{euro(item.quantity * item.product.priceCents)}</span>
							</li>
						{/each}
					</ul>
					<p class="label">Have a discount code?</p>
					<div class="code">
						<input aria-label="Discount code" placeholder="Discount code" bind:value={codeInput} onkeydown={(e) => e.key === 'Enter' && (e.preventDefault(), applyCode())} />
						<button type="button" class="apply" onclick={applyCode}>Apply</button>
					</div>
					{#if codeError}<p class="code-msg err">{codeError}</p>{/if}
					{#if code}<p class="code-msg ok">{code.code}: {code.percent}% off your gifts <button type="button" class="link-btn" onclick={() => ((code = null), (codeInput = ''))}>remove</button></p>{/if}
					<Totals subtotalCents={basket.subtotalCents} {discountCents} discountCode={code?.code} deliveryCents={basket.deliveryCents} {totalCents} />
					<div class="made">
						<strong>Made just for them</strong>
						<p>Your personalized gifts are made to order and packed with care.</p>
					</div>
				</section>

				<div class="pay-head">
					<h2 class="sec"><span class="no">03</span> Payment</h2>
					<span class="secure">🔒 Encrypted &amp; secure</span>
				</div>
				<div class="card methods">
					<label class="option">
						<input type="radio" name="method" value="CARD" bind:group={method} />
						<span><strong>Credit or debit card</strong></span>
						<span class="amount small">VISA · Mastercard</span>
					</label>
					{#if method === 'CARD'}
						<div class="cardform">
							<div class="field">
								<label for="cc">Card number</label>
								<input id="cc" inputmode="numeric" autocomplete="cc-number" placeholder="1234 5678 9012 3456" bind:value={card.number} />
							</div>
							<div class="two">
								<div class="field">
									<label for="exp">Expiry date</label>
									<input id="exp" autocomplete="cc-exp" placeholder="MM / YY" bind:value={card.expiry} />
								</div>
								<div class="field">
									<label for="cvc">Security code</label>
									<input id="cvc" inputmode="numeric" autocomplete="cc-csc" placeholder="CVC" bind:value={card.cvc} />
								</div>
							</div>
							<div class="field">
								<label for="ccname">Name on card</label>
								<input id="ccname" autocomplete="cc-name" placeholder="Full name as shown on card" bind:value={card.name} />
							</div>
							<small class="muted">Demo shop: card details are only checked in your browser and never sent. Try 4242 4242 4242 4242.</small>
						</div>
					{/if}
					<label class="option">
						<input type="radio" name="method" value="IDEAL" bind:group={method} />
						<span><strong>iDEAL</strong></span>
					</label>
					{#if isB2B}
						<label class="option">
							<input type="radio" name="method" value="INVOICE" bind:group={method} />
							<span><strong>On invoice</strong><br /><small>Business accounts pay within 30 days</small></span>
						</label>
					{/if}
				</div>

				<label class="check">
					<input type="checkbox" bind:checked={billingSame} /> Billing address is the same as delivery address
				</label>
				{#if !billingSame}
					<div class="billing">
						<h3>Billing address</h3>
						{@render addressFields(billing, 'billing')}
					</div>
				{/if}
				<label class="check demo">
					<input type="checkbox" bind:checked={simulateFailure} />
					<span><strong>Demo:</strong> let the payment fail (what happens when a payment does not go through)</span>
				</label>

				<button class="btn block pay" disabled={busy}>{busy ? 'Paying…' : `Pay ${euro(totalCents)}`}</button>
				<p class="fine">By placing your order, you agree to our Terms &amp; Conditions and Privacy Policy.</p>
			</form>
		{:else}
			<p class="lead">Loading…</p>
		{/if}
	</div>
</RequireLogin>

<style>
	.page {
		max-width: 640px;
		margin: 0 auto;
	}
	.title {
		display: flex;
		justify-content: space-between;
		align-items: baseline;
	}
	.small-link {
		font-family: var(--serif);
		font-size: 0.85rem;
	}
	.sec {
		font-size: 1.15rem;
		margin: 1.4rem 0 0.6rem;
	}
	.no {
		margin-right: 0.3rem;
	}
	.fast {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: 0.6rem;
	}
	.wallet {
		background: white;
		border: 1px solid #eac3d3;
		border-radius: 4px;
		height: 44px;
		font-size: 1.05rem;
		font-weight: 600;
		cursor: pointer;
	}
	.wallet:hover {
		box-shadow: 0 0 0 2px var(--brand);
	}
	.pp {
		color: #003087;
		font-style: italic;
		font-weight: 800;
	}
	.pp i {
		color: #009cde;
	}
	.apple {
		font-weight: 800;
	}
	.g {
		color: #4285f4;
		font-weight: 800;
	}
	.or {
		text-align: center;
		font-family: var(--serif);
		font-size: 0.85rem;
		color: #6b4456;
		margin: 0.75rem 0 0;
	}
	label {
		font-family: var(--serif);
		font-weight: 400;
		font-size: 0.85rem;
	}
	.opt {
		color: var(--muted);
	}
	.field {
		margin-bottom: 0.7rem;
	}
	.two {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 0 0.75rem;
	}
	.option {
		display: flex;
		align-items: center;
		gap: 0.6rem;
		background: white;
		border-radius: 4px;
		padding: 0.7rem 0.9rem;
		cursor: pointer;
		margin-bottom: 0.4rem;
		font-size: 0.9rem;
	}
	.option input {
		width: auto;
		accent-color: var(--brand);
	}
	.option small {
		color: var(--muted);
	}
	.amount {
		margin-left: auto;
	}
	.amount.small {
		font-size: 0.75rem;
		color: var(--muted);
	}
	.order {
		margin-top: 1.4rem;
	}
	.order-head {
		display: flex;
		justify-content: space-between;
		align-items: baseline;
	}
	.order ul {
		list-style: none;
		padding: 0;
		margin: 0 0 1rem;
	}
	.order li {
		display: grid;
		grid-template-columns: 48px 1fr auto;
		gap: 0.75rem;
		align-items: center;
		padding: 0.5rem 0;
		font-family: var(--serif);
		font-size: 0.92rem;
	}
	.label {
		font-family: var(--serif);
		margin: 0 0 0.4rem;
	}
	.code {
		display: flex;
		gap: 0.5rem;
		margin-bottom: 0.4rem;
	}
	.apply {
		background: var(--ink);
		color: white;
		border: none;
		border-radius: 4px;
		padding: 0 1rem;
		font-family: var(--serif);
		cursor: pointer;
	}
	.code-msg {
		font-size: 0.85rem;
		margin: 0 0 0.6rem;
	}
	.code-msg.err {
		color: var(--danger);
	}
	.code-msg.ok {
		color: var(--ok);
	}
	.made {
		background: #fff7fa;
		border-radius: 4px;
		padding: 0.75rem;
		margin-top: 1rem;
		font-family: var(--serif);
	}
	.made p {
		margin: 0.2rem 0 0;
		font-size: 0.85rem;
		color: var(--muted);
	}
	.pay-head {
		display: flex;
		justify-content: space-between;
		align-items: baseline;
	}
	.secure {
		font-size: 0.75rem;
		color: #6b4456;
	}
	.methods {
		padding: 0.5rem;
	}
	.methods .option {
		margin: 0;
		border-bottom: 1px solid var(--line);
		border-radius: 0;
	}
	.cardform {
		padding: 0.75rem 0.9rem;
		border-bottom: 1px solid var(--line);
	}
	.check {
		display: flex;
		gap: 0.5rem;
		align-items: flex-start;
		margin: 1rem 0 0;
		cursor: pointer;
	}
	.check input {
		width: auto;
		margin-top: 0.2rem;
		accent-color: var(--brand);
	}
	.billing {
		margin-top: 0.75rem;
	}
	.demo {
		padding: 0.5rem 0.7rem;
		border: 1.5px dashed #e79ab9;
		border-radius: 4px;
		color: #6b4456;
	}
	.pay {
		margin-top: 1.25rem;
		padding: 0.8rem;
		font-size: 1.05rem;
	}
	.fine {
		font-size: 0.75rem;
		color: #6b4456;
		margin-top: 0.5rem;
	}
	@media (max-width: 560px) {
		.fast {
			grid-template-columns: 1fr;
		}
	}
</style>
