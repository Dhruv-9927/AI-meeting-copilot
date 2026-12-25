export default function DownloadPanel({
  audioAvailable,
  chatAvailable,
  busy,
  onDownloadAudio,
  onExportChat,
}: {
  audioAvailable: boolean;
  chatAvailable: boolean;
  busy: boolean;
  onDownloadAudio: () => void;
  onExportChat: () => void;
}) {
  return (
    <section>
      <h2>Export meeting data</h2>
      <div className="downloads">
        {" "}
        <button disabled={!audioAvailable || busy} onClick={onDownloadAudio}>
          Audio WebM
        </button>{" "}
        <button disabled={!chatAvailable || busy} onClick={onExportChat}>
          Chat JSON
        </button>{" "}
      </div>
    </section>
  );
}
