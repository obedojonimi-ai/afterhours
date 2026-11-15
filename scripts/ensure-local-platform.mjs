const endpoint = process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT?.replace(/\/$/, "");
const project = process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID;
const key = process.env.APPWRITE_API_KEY;
if (!endpoint || !project || !key) throw new Error("Set the Appwrite environment variables first.");

async function call(path, method = "GET", body) {
  const response = await fetch(`${endpoint}${path}`, {
    method,
    headers: { "X-Appwrite-Project": project, "X-Appwrite-Key": key, "Content-Type": "application/json" },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(`${method} ${path} (${response.status}): ${data.message || response.statusText}`);
  return data;
}

const { platforms = [] } = await call("/project/platforms");
if (platforms.some((platform) => platform.type === "web" && platform.hostname === "localhost")) {
  console.log("Appwrite already allows localhost.");
} else {
  await call("/project/platforms/web", "POST", {
    platformId: "afterhours-local",
    name: "Afterhours local",
    hostname: "localhost",
  });
  console.log("Added the localhost web platform to Appwrite.");
}
