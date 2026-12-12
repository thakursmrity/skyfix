import Anthropic from "@anthropic-ai/sdk";
import { toolDefinitions, runTool } from "@/lib/tools";
import { buildIcs } from "@/lib/ics";

export type PlanAction = {
  id: string;
  type: "rebook" | "claim" | "change_request" | "reminder";
  title: string;
  details: string;
  draft?: string;
  option_id?: string;
  carbon_label?: string;
  reminder_date?: string;
  ics?: string;
};

export type Plan = { summary: string; affected: string[]; actions: PlanAction[] };

export type TraceStep = { tool: string; input: unknown };

const SYSTEM = `You are Skyfix, an agent that helps a traveller after a flight cancellation.
Work like this:
1. Read the cancellation notice (an email or a short message) and extract the airline, flight number, route, date and reason.
2. Call get_itinerary and check_knock_on to see what else is affected.
3. Call search_alternatives for the cancelled route and for any affected connection, then carbon_compare on the options you will propose.
4. Call calculate_compensation using the flight distance and the days of notice you can infer from the email.
5. Call submit_plan once with: a short summary, what is affected, and actions. Include one rebook action for the cancelled route (prefer a good balance of arrival time and carbon), one rebook action for any affected connection, one claim action with a complete, polite compensation letter in the draft field, and one reminder action to follow up the claim about 14 days later.
Rules:
- Nothing is sent or booked by you. Every action is only a proposal the traveller approves.
- Only use facts from the email and the tools. Do not invent booking details. Say that compensation depends on the airline's reason and should be confirmed.
- Keep the summary and details short and plain.`;

export async function runAgent(
  email: string,
  onStep?: (step: TraceStep) => void,
): Promise<{ plan: Plan; trace: TraceStep[] }> {
  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  const model = process.env.ANTHROPIC_MODEL ?? "claude-sonnet-5-5";
  const messages: Anthropic.MessageParam[] = [
    { role: "user", content: `Here is the cancellation notice:\n\n${email}` },
  ];
  const trace: TraceStep[] = [];

  for (let turn = 0; turn < 8; turn++) {
    const res = await client.messages.create({
      model,
      max_tokens: 4096,
      system: SYSTEM,
      tools: toolDefinitions,
      messages,
    });

    const toolUses = res.content.filter((b): b is Anthropic.ToolUseBlock => b.type === "tool_use");
    if (toolUses.length === 0) break;

    const submit = toolUses.find((t) => t.name === "submit_plan");
    if (submit) {
      onStep?.({ tool: "submit_plan", input: {} });
      const plan = submit.input as Plan;
      plan.actions = plan.actions.map((a) =>
        a.type === "reminder" && a.reminder_date
          ? { ...a, ics: buildIcs(a.title, a.reminder_date, a.details) }
          : a,
      );
      trace.push({ tool: "submit_plan", input: { actions: plan.actions.length } });
      return { plan, trace };
    }

    messages.push({ role: "assistant", content: res.content });
    messages.push({
      role: "user",
      content: toolUses.map((t) => {
        trace.push({ tool: t.name, input: t.input });
        onStep?.({ tool: t.name, input: t.input });
        return {
          type: "tool_result" as const,
          tool_use_id: t.id,
          content: JSON.stringify(runTool(t.name, t.input as Record<string, unknown>)),
        };
      }),
    });
  }
  throw new Error("The agent did not produce a plan. Try again.");
}
