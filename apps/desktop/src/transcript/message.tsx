interface MessageProps {
  text?: string;
  title: string;
}

/** In place of a recording. */
export function Message({ text, title }: MessageProps) {
  return (
    <div className="m-auto max-w-80 px-6 pb-16 text-center">
      <p className="text-[0.9375rem] font-semibold text-balance">{title}</p>
      {text !== undefined && (
        <p className="text-soft mt-1 text-pretty select-text">{text}</p>
      )}
    </div>
  );
}
