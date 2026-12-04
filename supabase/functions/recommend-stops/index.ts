import type {} from "../_shared/ai-gateway/models.d.ts";
import { streamResponse, GatewayError } from "npm:@lovable.dev/ai-gateway@0.1.21";
import { createClient } from "npm:@supabase/supabase-js@2";

import { corsHeaders as cors } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";

const Body = z.object({
  destination: z.string().trim().min(1).max(200),
  origin: z.string().trim().max(200).optional().default(""),
  preferences: z.array(z.string().max(40)).max(10).optional().default([]),
  notes: z.string().max(500).optional().default(""),
});
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });

const schema = {
  type: "object",
  additionalProperties: false,
  required: ["summary", "stops"],
  properties: {
    summary: { type: "string" },
    stops: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["name", "category", "reason", "km_from_start"],
        properties: {
          name: { type: "string" },
          category: { type: "string", enum: ["carburant", "mâncare", "cafea", "odihnă", "atracție", "cumpărături", "altele"] },
          reason: { type: "string" },
          km_from_start: { type: "number" },
        },
      },
    },
  },
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response('ok', { headers: cors });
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
  const { destination, origin, preferences: prefs, notes } = parsed.data;

  const prompt = `Plecare: ${origin || "necunoscută"}\nDestinație: ${destination}\nPreferințe: ${prefs.join(", ") || "niciuna"}\nAlte note: ${notes || "-"}\n\nRecomandă 3-6 opriri reale și plauzibile pe traseu, potrivite preferințelor, în ordinea de pe drum. Răspunde în română, motive scurte (o propoziție).`;

  try {
    const stream = await streamResponse({
      model: "openai/gpt-6-astra",
      instructions: "Ești un asistent de călătorie pentru șoferi. Recomanzi opriri sigure și utile pe traseu.",
      input: prompt,
      text: { format: { type: "json_schema", name: "stops", schema, strict: true } },
    });
    let text = "";
    for await (const ev of stream) {
      if (ev.type === "response.output_text.delta") text += ev.delta;
    }
    return json(JSON.parse(text));
  } catch (e) {
    if (e instanceof GatewayError) {
      console.error("gateway", e.code, e.ids);
      const status = e.httpStatus === 402 ? 402 : e.httpStatus === 429 ? 429 : 502;
      return json({ error: status === 402 ? "Credite AI epuizate" : status === 429 ? "Prea multe cereri, încearcă mai târziu" : "Nu s-au putut genera recomandări" }, status);
    }
    console.error(e);
    return json({ error: "Nu s-au putut genera recomandări" }, 500);
  }
});
