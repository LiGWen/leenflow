const endpoint = "https://api.github.com/repos/LiGWen/leenflow/releases/latest";
const version = /^(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})$/;
export function newer(latest: string, current: string) {
  if (!version.test(latest) || !version.test(current))
    throw Error("Invalid version");
  const parts = latest.split(".").map(Number);
  const installed = current.split(".").map(Number);
  for (let i = 0; i < 3; i++)
    if (parts[i] !== installed[i]) return parts[i] > installed[i];
  return false;
}
export async function checkRelease(current: string, request: typeof fetch) {
  const response = await request(endpoint, {
    redirect: "error",
    credentials: "omit",
    cache: "no-store",
    signal: AbortSignal.timeout(10000),
    headers: {
      Accept: "application/vnd.github+json",
      "User-Agent": "LeenFlow-Desktop",
    },
  });
  const reader = response.body?.getReader();
  if (!response.ok || !reader || response.redirected) {
    await reader?.cancel();
    throw Error("Unavailable");
  }
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const chunk = await reader.read();
    if (chunk.done) break;
    size += chunk.value.byteLength;
    if (size > 262144) {
      await reader.cancel();
      throw Error("Response too large");
    }
    chunks.push(chunk.value);
  }
  const data = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  if (
    data.draft !== false ||
    data.prerelease !== false ||
    typeof data.tag_name !== "string" ||
    !data.tag_name.startsWith("v")
  )
    throw Error("Invalid release");
  const latest = data.tag_name.slice(1);
  return newer(latest, current) ? latest : null;
}
