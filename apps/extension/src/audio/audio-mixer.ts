export async function mix(
  id: string,
  mic: boolean,
  streams: MediaStream[],
  ctx: AudioContext,
) {
  const output = ctx.createMediaStreamDestination();
  let failed = false;
  const opened: MediaStream[] = [];
  async function attach(tab: boolean) {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: tab
        ? ({
            mandatory: { chromeMediaSource: "tab", chromeMediaSourceId: id },
          } as MediaTrackConstraints)
        : { echoCancellation: true, noiseSuppression: true },
    });
    if (failed || ctx.state === "closed") {
      stream.getTracks().forEach((t) => t.stop());
      throw Error("Cancelled");
    }
    opened.push(stream);
    const source = ctx.createMediaStreamSource(stream);
    if (tab) source.connect(ctx.destination);
    source.connect(output);
    return stream;
  }
  try {
    const [tab, input] = await Promise.all([
      id ? attach(true) : null,
      mic ? attach(false) : null,
      ctx.resume(),
    ]);
    for (const s of [tab, input]) if (s) streams.push(s);
    if (
      !streams.length ||
      streams.some((s) => s.getAudioTracks()[0]?.readyState !== "live")
    )
      throw Error("No active audio track");
    return output.stream;
  } catch (e) {
    failed = true;
    opened.forEach((s) => s.getTracks().forEach((t) => t.stop()));
    throw e;
  }
}
