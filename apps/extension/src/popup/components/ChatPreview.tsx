import type { ChatMessage } from "../../shared/types";
export default function ChatPreview({
  messages,
  chatActive,
  chatCount,
}: {
  messages: ChatMessage[];
  chatActive: boolean;
  chatCount: number;
}) {
  return (
    <section>
      <h2>Meeting chat ({chatCount})</h2>{" "}
      {chatActive && <p>Keep chat open. Only new visible messages are captured.</p>}{" "}
      {!messages.length && <p>{chatActive ? "Waiting for a new message." : "No messages captured. Keep chat open and send a new message after recording starts."}</p>}{" "}
      <div className="chat">
        {messages.slice(-5).map((m) => (
          <article key={m.id}>
            {" "}
            <strong>{m.sender ?? "Unknown sender"}</strong>{" "}
            <small>{m.timestamp ?? `Captured ${m.capturedAt}`}</small>
            <p>{m.text}</p>{" "}
            {m.links.map((link, i) => {
              try {
                const u = new URL(link);
                return ["http:", "https:"].includes(u.protocol) ? (
                  <a
                    key={i}
                    href={u.href}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {u.href}
                  </a>
                ) : null;
              } catch {
                return null;
              }
            })}{" "}
          </article>
        ))}
      </div>
    </section>
  );
}
