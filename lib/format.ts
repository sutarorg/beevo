/** Format integer paise as INR. Paise is the authoritative unit everywhere. */
export function formatINR(paise: number): string {
  if (!Number.isInteger(paise)) throw new Error("Amount must be integer paise");
  const rupees = paise / 100;
  return "₹" + rupees.toLocaleString("en-IN", { maximumFractionDigits: paise % 100 === 0 ? 0 : 2 });
}
export function paiseToRupees(paise: number): number {
  if (!Number.isInteger(paise)) throw new Error("Amount must be integer paise");
  return paise / 100;
}

export function formatCompactINR(paise: number): string {
  if (!Number.isInteger(paise)) throw new Error("Amount must be integer paise");
  const rupees = Math.round(paise / 100);
  if (Math.abs(rupees) >= 10000000) return `₹${(rupees / 10000000).toFixed(1)}Cr`;
  if (Math.abs(rupees) >= 100000) return `₹${(rupees / 100000).toFixed(1)}L`;
  if (Math.abs(rupees) >= 1000) return `₹${(rupees / 1000).toFixed(1)}k`;
  return formatINR(paise);
}
