import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { z } from "zod";
import { airport, distanceKm } from "@/lib/airports";
import { estimateRoutes, kgForKm } from "@/lib/routes";
import { compensationFor } from "@/lib/agent";

// Skyfix as an MCP server: any AI agent can use these tools.
// They are plain calculations, so this public endpoint never calls a model and costs nothing to run.

const code = z.string().length(3).describe("IATA airport code, for example DEL");
const reply = (data: unknown) => ({ content: [{ type: "text" as const, text: JSON.stringify(data) }] });
const unknown = () => ({ ...reply({ error: "Airport code not recognised." }), isError: true });

function buildServer() {
  const server = new McpServer({ name: "skyfix", version: "1.0.0" });

  server.registerTool(
    "routes_with_carbon",
    {
      description: "Ways to fly a route after a cancellation, with estimated hours and kg CO2 per person. Estimates, not live seats.",
      inputSchema: { from: code, to: code },
    },
    async ({ from, to }) => {
      const a = airport(from);
      const b = airport(to);
      if (!a || !b) return unknown();
      return reply({
        direct_km: distanceKm(a, b),
        direct_kg_co2: kgForKm(distanceKm(a, b)),
        routes: estimateRoutes(from, to).map((r) => ({ route: r.flight, via: r.via, hours: r.hours, kg_co2: r.kg_co2e })),
        note: "Illustrative estimates. No seats or fares are checked.",
      });
    },
  );

  server.registerTool(
    "check_compensation",
    {
      description: "Indicative EU261 style compensation for a cancelled flight.",
      inputSchema: {
        from: code,
        to: code,
        notice_days: z.number().min(0).describe("Days of notice before departure"),
        eu_or_uk_airline: z.boolean().describe("Is the airline based in the EU or UK?"),
      },
    },
    async ({ from, to, notice_days, eu_or_uk_airline }) => {
      if (!airport(from) || !airport(to)) return unknown();
      return reply({
        ...compensationFor({ from, to, notice_days }, eu_or_uk_airline),
        note: "Depends on why the airline cancelled. Verify with official rules.",
      });
    },
  );

  server.registerTool(
    "draft_claim_letter",
    {
      description: "Writes a short claim letter for a cancelled flight. Nothing is sent.",
      inputSchema: {
        passenger: z.string().max(80),
        flight: z.string().max(10),
        from: code,
        to: code,
        date: z.string().max(20),
        booking_ref: z.string().max(20).optional(),
      },
    },
    async ({ passenger, flight, from, to, date, booking_ref }) =>
      reply({
        subject: `Compensation claim for ${flight}${booking_ref ? ` (booking ${booking_ref})` : ""}`,
        letter: `Dear Customer Relations,\n\nMy flight ${flight} from ${airport(from)?.city ?? from} to ${airport(to)?.city ?? to} on ${date} was cancelled. Please confirm the refund or new flight and any compensation due under the rules that apply.\n\nThank you,\n${passenger}`,
      }),
  );

  return server;
}

// Stateless: a fresh server for every request, which suits serverless hosting.
export async function POST(req: Request) {
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  await buildServer().connect(transport);
  return transport.handleRequest(req);
}

export function GET() {
  return Response.json(
    { name: "skyfix", transport: "Streamable HTTP", tools: ["routes_with_carbon", "check_compensation", "draft_claim_letter"] },
    { status: 200 },
  );
}
