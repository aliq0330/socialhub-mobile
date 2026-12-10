// The loader reports the stage it is in (files read, model built, look applied...). Nothing listens unless the creator screen
// registers a sink, so the runtime has no dependency on storage or React.
let sink: ((stage: string) => void) | null = null;

export function setStageSink(next: ((stage: string) => void) | null): void {
  sink = next;
}

export function reportStage(stage: string): void {
  sink?.(stage);
}
