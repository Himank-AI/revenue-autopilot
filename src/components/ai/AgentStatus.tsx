import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export function AgentStatus({
  state = "standing-by",
  task = "Awaiting Digital Revenue Twin ingestion.",
}: {
  state?: "standing-by" | "running" | "paused";
  task?: string;
}) {
  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle>AI employee</CardTitle>
          <Badge variant={state === "running" ? "default" : "muted"}>{state}</Badge>
        </div>
        <CardDescription>{task}</CardDescription>
      </CardHeader>
      <CardContent className="text-sm text-muted-foreground">
        Detect leakage, predict recoverability, simulate interventions, act within policy, measure, then learn.
        Bounded actions only — never unconstrained charging.
      </CardContent>
    </Card>
  );
}
