const corsHeaders = {
  "Access-Control-Allow-Origin": "https://sp-today5.com",
  "Access-Control-Allow-Headers": "content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};

const json = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json; charset=utf-8" },
  });

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (char) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
})[char] ?? char);

const recentRequests = new Map<string, number[]>();
const WINDOW_MS = 10 * 60 * 1000;
const MAX_REQUESTS = 4;

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders });
  }
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);

  const origin = req.headers.get("origin");
  if (origin !== "https://sp-today5.com") return json({ error: "Origin not allowed." }, 403);

  const apiKey = Deno.env.get("RESEND_API_KEY");
  const recipient = Deno.env.get("CONTACT_TO_EMAIL");
  const sender = Deno.env.get("CONTACT_FROM_EMAIL");
  if (!apiKey || !recipient || !sender) {
    console.error("Contact form email secrets are not configured.");
    return json({ error: "خدمة التواصل غير مهيأة بعد. يرجى المحاولة لاحقاً." }, 503);
  }

  const forwarded = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const now = Date.now();
  const recent = (recentRequests.get(forwarded) || []).filter((time) => now - time < WINDOW_MS);
  if (recent.length >= MAX_REQUESTS) return json({ error: "تم تجاوز عدد المحاولات. حاول بعد قليل." }, 429);
  recent.push(now);
  recentRequests.set(forwarded, recent);

  let data: Record<string, unknown>;
  try {
    data = await req.json();
  } catch {
    return json({ error: "بيانات الطلب غير صالحة." }, 400);
  }

  // Honeypot: silently accept automated submissions without sending email.
  if (typeof data.website === "string" && data.website.trim()) return json({ ok: true });

  const name = typeof data.name === "string" ? data.name.trim() : "";
  const email = typeof data.email === "string" ? data.email.trim() : "";
  const subject = typeof data.subject === "string" ? data.subject.trim() : "";
  const message = typeof data.message === "string" ? data.message.trim() : "";
  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  if (name.length < 2 || name.length > 80 ||
      !emailPattern.test(email) || email.length > 254 ||
      subject.length < 3 || subject.length > 120 ||
      message.length < 10 || message.length > 5000) {
    return json({ error: "يرجى التأكد من تعبئة جميع الحقول بشكل صحيح." }, 400);
  }

  const textBody = [
    "رسالة جديدة من نموذج التواصل في وين أرخص؟",
    "",
    "الاسم: " + name,
    "بريد المرسل: " + email,
    "الموضوع: " + subject,
    "",
    message,
  ].join("\n");

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      "Authorization": "Bearer " + apiKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: sender,
      to: [recipient],
      reply_to: email,
      subject: "[وين أرخص؟] " + subject,
      text: textBody,
      html: "<h2>رسالة جديدة من نموذج التواصل</h2>" +
        "<p><strong>الاسم:</strong> " + escapeHtml(name) + "</p>" +
        "<p><strong>بريد المرسل:</strong> " + escapeHtml(email) + "</p>" +
        "<p><strong>الموضوع:</strong> " + escapeHtml(subject) + "</p>" +
        "<hr><p>" + escapeHtml(message).replace(/\n/g, "<br>") + "</p>",
    }),
  });

  if (!response.ok) {
    const details = await response.text();
    console.error("Email provider rejected contact message:", response.status, details.slice(0, 500));
    return json({ error: "تعذر إرسال الرسالة حالياً. حاول مرة أخرى لاحقاً." }, 502);
  }
  return json({ ok: true });
});
