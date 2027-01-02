const MODEL_ID = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";
const MAX_HISTORY_MESSAGES = 11;
const MAX_MESSAGE_CHARS = 2000;

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" }
  });
}

function safeEqual(left, right) {
  if (typeof left !== "string" || typeof right !== "string") return false;
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index += 1) {
    difference |= left.charCodeAt(index) ^ right.charCodeAt(index);
  }
  return difference === 0;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === "GET" && url.pathname === "/health") {
      return json({ success: true, service: "Afya Mind AI Gateway" });
    }

    if (request.method !== "POST" || url.pathname !== "/v1/chat/completions") {
      return json({ success: false, message: "Route not found." }, 404);
    }

    const expectedSecret = env.AFYA_MIND_GATEWAY_SECRET;
    const authorization = request.headers.get("authorization") || "";
    const suppliedSecret = authorization.startsWith("Bearer ")
      ? authorization.slice(7)
      : "";

    if (!expectedSecret || !safeEqual(suppliedSecret, expectedSecret)) {
      return json({ success: false, message: "Unauthorized." }, 401);
    }

    let body;
    try {
      body = await request.json();
    } catch {
      return json({ success: false, message: "Invalid JSON body." }, 400);
    }

    if (!Array.isArray(body.messages) || body.messages.length === 0) {
      return json({ success: false, message: "A messages array is required." }, 400);
    }

    const messages = body.messages
      .slice(-MAX_HISTORY_MESSAGES)
      .filter((item) =>
        item &&
        ["system", "user", "assistant"].includes(item.role) &&
        typeof item.content === "string" &&
        item.content.trim().length > 0
      )
      .map((item) => ({
        role: item.role,
        content: item.content.trim().slice(0, MAX_MESSAGE_CHARS)
      }));

    if (!messages.length || messages[messages.length - 1].role !== "user") {
      return json({ success: false, message: "A user message is required." }, 400);
    }

    try {
      const result = await env.AI.run(MODEL_ID, {
        messages,
        max_tokens: 420,
        temperature: 0.45
      });

      const reply = typeof result?.response === "string"
        ? result.response.trim()
        : "";

      if (!reply) {
        return json({ success: false, message: "The model returned an empty response." }, 502);
      }

      return json({ success: true, reply });
    } catch (error) {
      console.error("Afya Mind inference failed:", error?.name || "ProviderError");
      return json({ success: false, message: "AI inference is temporarily unavailable." }, 503);
    }
  }
};
