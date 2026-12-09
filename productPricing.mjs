export function parsePriceLimit(query) {
  const match = query.match(
    /(?:\b(under|below|less than|cheaper than|no more than|at most|up to|max(?:imum)?(?:\s+price)?(?:\s+of)?)\s*\$?\s*(\d[\d,]*(?:\.\d{1,2})?)|<\s*\$?\s*(\d[\d,]*(?:\.\d{1,2})?))/i
  );

  if (!match) return null;

  const amount = Number((match[2] || match[3]).replace(/,/g, ""));

  if (!Number.isFinite(amount)) return null;

  return {
    amount,
    inclusive:
      match[3] !== undefined ||
      /^(no more than|at most|up to|max)/i.test(match[1] || ""),
  };
}

export function getNumericPrice(price) {
  const match = String(price ?? "").match(/\d[\d,]*(?:\.\d{1,2})?/);

  if (!match) return null;

  const amount = Number(match[0].replace(/,/g, ""));
  return Number.isFinite(amount) ? amount : null;
}

export function getNumericPrices(price) {
  return [...String(price ?? "").matchAll(/\d[\d,]*(?:\.\d{1,2})?/g)]
    .map((match) => Number(match[0].replace(/,/g, "")))
    .filter(Number.isFinite);
}

export function isWithinPriceLimit(price, limit) {
  if (price === null || !Number.isFinite(price)) return false;

  return limit.inclusive
    ? price <= limit.amount
    : price < limit.amount;
}

export function isProductWithinPriceLimit(product, limit) {
  if (!limit || !product) return true;

  if (typeof product.extracted_price === "number") {
    return isWithinPriceLimit(product.extracted_price, limit);
  }

  const prices = getNumericPrices(product.price);
  return prices.length > 0 && prices.every((price) =>
    isWithinPriceLimit(price, limit)
  );
}
