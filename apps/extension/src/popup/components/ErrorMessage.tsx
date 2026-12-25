export default function ErrorMessage({
  message,
  onDismiss,
}: {
  message: string | null;
  onDismiss: () => void;
}) {
  return message ? (
    <section className="error" role="alert">
      <p>{message}</p> <button onClick={onDismiss}>Dismiss</button>
    </section>
  ) : null;
}
