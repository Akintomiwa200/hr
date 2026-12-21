/** Loopback addresses identify the local connection, not a remote device. */
export function isLoopbackAddress(value: string | null | undefined) {
  if (!value) return false;
  const ip = value.trim().toLowerCase().replace(/^::ffff:/, "");
  return ip === "::1" || ip === "0:0:0:0:0:0:0:1" || /^127\./.test(ip);
}

export function displayConnectionIp(value: string | null | undefined, empty = "—") {
  if (!value) return empty;
  if (isLoopbackAddress(value)) return `Local connection (${value})`;
  return value.replace(/^::ffff:(?=\d+\.)/i, "");
}
