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
