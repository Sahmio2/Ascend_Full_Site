/** True for every production build and every Vercel deployment, including previews. */
export function isProductionRuntime() {
  return process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);
}
