type Props = {
    summary: string;
    minutes: string[];
    asyncUpdate: string;
  };
  
  export default function Summary({
    summary,
    minutes,
    asyncUpdate,
  }: Props) {
    return (
      <div className="space-y-5">
  
        <section className="rounded-xl border p-5">
  
          <h2 className="text-xl font-semibold">
            AI Summary
          </h2>
  
          <p className="mt-3 leading-relaxed">
            {summary || "No summary available."}
          </p>
  
        </section>
  
        <section className="rounded-xl border p-5">
  
          <h2 className="text-xl font-semibold">
            Meeting Minutes
          </h2>
  
          {minutes.length === 0 ? (
            <p className="mt-3 text-gray-500">
              No meeting minutes available.
            </p>
          ) : (
            <ul className="mt-3 list-disc space-y-2 pl-5">
              {minutes.map((point, index) => (
                <li key={index}>
                  {point}
                </li>
              ))}
            </ul>
          )}
  
        </section>
  
        <section className="rounded-xl border p-5">
  
          <h2 className="text-xl font-semibold">
            Async Update
          </h2>
  
          <p className="mt-2 text-sm text-gray-500">
            A quick update for people who missed the meeting.
          </p>
  
          <p className="mt-3 leading-relaxed">
            {asyncUpdate || "No update available."}
          </p>
  
        </section>
  
      </div>
    );
  }