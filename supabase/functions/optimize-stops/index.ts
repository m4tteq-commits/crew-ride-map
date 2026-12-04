import type {} from "../_shared/ai-gateway/models.d.ts";
import { streamResponse, GatewayError } from "npm:@lovable.dev/ai-gateway@0.1.21";
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders as cors } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";

const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });

const Place = z.object({ label: z.string().trim().min(1).max(200), lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) });
const Body = z.object({
  origin: z.object({ lat: z.number(), lng: z.number() }).nullable().optional(),
  destination: Place,
  stops: z.array(Place).min(2).max(5),
  preferences: z.array(z.string().max(40)).max(10).optional().default([]),
  notes: z.string().max(500).optional().default(""),
});

const schema = {
  type: "object",
  additionalProperties: false,
  required: ["order", "summary", "explanations"],
  properties: {
    order: { type: "array", items: { type: "integer" } },
    summary: { type: "string" },
    explanations: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["index", "reason"],
        properties: { index: { type: "integer" }, reason: { type: "string" } },
      },
    },
  },
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const auth = req.headers.get("Authorization") ?? "";
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: auth } },
  });
  const { data: claims } = await sb.auth.getClaims(auth.replace("Bearer ", ""));
  if (!claims?.claims?.sub) return json({ error: "Neautorizat" }, 401);

  let raw: unknown;
  try { raw = await req.json(); } catch { return json({ error: "Cerere invalidă" }, 400); }
  const parsed = Body.safeParse(raw);
  if (!parsed.success) return json({ error: "Date invalide", fields: parsed.error.flatten().fieldErrors }, 400);
  const { origin, destination, stops, preferences, notes } = parsed.data;

  const prompt = [
    `Plecare: ${origin ? `${origin.lat.toFixed(4)}, ${origin.lng.toFixed(4)}` : "necunoscută"}`,
    `Destinație finală: ${destination.label} (${destination.lat.toFixed(4)}, ${destination.lng.toFixed(4)})`,
    "Opriri (index: nume (lat, lng)):",
    ...stops.map((s, i) => `${i}: ${s.label} (${s.lat.toFixed(4)}, ${s.lng.toFixed(4)})`),
    `Preferințele grupului: ${preferences.join(", ") || "niciuna"}`,
    `Note: ${notes || "-"}`,
    "",
    `Propune ordinea optimă de vizitare a opririlor înainte de destinație, ținând cont de distanță, ocolișuri și preferințe (ex. alimentare devreme, masă la ora potrivită). "order" conține fiecare index de la 0 la ${stops.length - 1} exact o dată. Dă câte o explicație scurtă (o propoziție) pentru fiecare oprire și un rezumat. Răspunde în română.`,
  ].join("\n");

  try {
    const stream = await streamResponse({
      model: "openai/gpt-6-astra",
      instructions: "Ești un planificator de călătorii rutiere pentru grupuri de șoferi.",
      input: prompt,
      text: { format: { type: "json_schema", name: "stop_order", schema, strict: true } },
    });
    let text = "";
    for await (const ev of stream) {
      if (ev.type === "response.output_text.delta") text += ev.delta;
    }
    const out = JSON.parse(text);
    const valid = Array.isArray(out.order) && out.order.length === stops.length &&
      new Set(out.order).size === stops.length && out.order.every((i: number) => i >= 0 && i < stops.length);
    if (!valid) return json({ error: "Răspuns AI invalid, încearcă din nou" }, 502);
    return json(out);
  } catch (e) {
    if (e instanceof GatewayError) {
      console.error("gateway", e.code, e.ids);
      const status = e.httpStatus === 402 ? 402 : e.httpStatus === 429 ? 429 : 502;
      return json({ error: status === 402 ? "Credite AI epuizate" : status === 429 ? "Prea multe cereri, încearcă mai târziu" : "Nu s-a putut calcula ordinea" }, status);
    }
    console.error(e);
    return json({ error: "Nu s-a putut calcula ordinea" }, 500);
  }
});
