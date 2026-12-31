const CODE = /^#code=([A-Za-z0-9-]+)$/;

/** The pairing code of a scanned QR code, which stands behind the address. It is taken out, so that it works only once. */
export function takeCodeFromAddress(): string | null {
  const { location, history } = globalThis;
  const code = CODE.exec(location?.hash ?? "")?.[1] ?? null;
  if (code) history.replaceState(null, "", location.pathname + location.search);
  return code;
}
