// The photo chosen on "Choose your photo", kept while the customer goes back to the product page
export const photoDraft = $state({ sku: '', image: null as string | null });

export function takeDraft(sku: string): string | null {
	return photoDraft.sku === sku ? photoDraft.image : null;
}
