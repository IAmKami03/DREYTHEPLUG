// Calls the API's order-expiry job. Used by the Render cron job (render.yaml).
// Needs API_BASE_URL and JOBS_SECRET. No dependencies, so the cron needs no install step.
const base = process.env.API_BASE_URL?.replace(/\/$/, "");
const secret = process.env.JOBS_SECRET;
if (!base || !secret) {
  console.error("Set API_BASE_URL and JOBS_SECRET.");
  process.exit(1);
}

// The free Render plan sleeps when idle, so allow time for it to wake up.
const res = await fetch(`${base}/api/v1/jobs/expire-orders`, {
  method: "POST",
  headers: { "x-jobs-secret": secret },
  signal: AbortSignal.timeout(90_000),
});
const body = await res.text();
console.log(res.status, body);
if (!res.ok) process.exit(1);
