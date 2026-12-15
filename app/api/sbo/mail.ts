// Simulation only. No transport, API key or outbound HTTP call.
export function simulateResend(
  org: string,
  events: { order_id: string; event: string; recipient: string | null }[],
) {
  return events.map(({ order_id, event, recipient }) => {
    const key = ["sbo", org, order_id, event].join("/");
    const envelope = {
      headers: { "Idempotency-Key": key },
      body: {
        from: "SBO <orders@example.invalid>",
        to: recipient ? [recipient] : [],
        subject: "SBO • " + event,
        text: "Order " + order_id + " • " + event,
      },
    };
    return {
      key: envelope.headers["Idempotency-Key"],
      subject: envelope.body.subject,
      mode: recipient ? "simulated" : "missing_recipient",
    };
  });
}
