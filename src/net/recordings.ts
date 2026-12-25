import { readRecording, type RoundRecording } from "../core/replay/recording";
import { RECORDING_PART_LENGTH, type HostMessage } from "./protocol";

type RecordingPart = Extract<HostMessage, { type: "recording" }>;

/** The host's recordings of the latest two matches, by the room's number of the round. Guests ask for them part by part. */
export class RecordingShelf {
  private matches: Map<number, RoundRecording>[] = [];
  /** As it is sent. Made when somebody asks. */
  private readonly texts = new WeakMap<RoundRecording, string>();

  startMatch(): void {
    this.matches = [new Map(), ...this.matches.slice(0, 1)];
  }

  add(round: number, recording: RoundRecording): void {
    this.matches[0]!.set(round, recording);
  }

  get latestMatch(): RoundRecording[] {
    return [...this.matches[0]!.values()];
  }

  part(round: number, part: number): RecordingPart {
    const recording = this.matches.map((match) => match.get(round)).find((own) => own !== undefined);
    if (!recording) return { type: "recording", round, part, parts: 0, text: "" };
    const text = this.texts.get(recording) ?? JSON.stringify(recording);
    this.texts.set(recording, text);
    return { type: "recording", round, part, parts: Math.ceil(text.length / RECORDING_PART_LENGTH), text: text.slice(part * RECORDING_PART_LENGTH, (part + 1) * RECORDING_PART_LENGTH) };
  }
}

/** A guest's side: gets the recordings it wants, one part after the other. */
export class RecordingRequests {
  private wanted: readonly number[] = [];
  /** The round it is asking for, and what has come of it. */
  private asked: { round: number; parts: string[] } | null = null;
  /** Null for what can't be had. */
  private readonly known = new Map<number, RoundRecording | null>();

  constructor(private readonly ask: (round: number, part: number) => void) {}

  /** From now on it gets these rounds, and forgets all others. */
  want(rounds: readonly number[]): void {
    this.wanted = rounds;
    for (const round of this.known.keys()) if (!rounds.includes(round)) this.known.delete(round);
    if (this.asked && !rounds.includes(this.asked.round)) this.asked = null;
    this.askNext();
  }

  private askNext(): void {
    const next = this.asked ? undefined : this.wanted.find((round) => !this.known.has(round));
    if (next === undefined) return;
    this.asked = { round: next, parts: [] };
    this.ask(next, 0);
  }

  /** After a lost connection, on which the last answer was lost too. */
  askAgain(): void {
    if (this.asked) this.ask(this.asked.round, this.asked.parts.length);
  }

  /** An answer that nobody waits for any more changes nothing. */
  receive({ round, part, parts, text }: RecordingPart): void {
    const { asked } = this;
    if (asked?.round !== round || part !== asked.parts.length) return;
    asked.parts.push(text);
    if (part + 1 < parts) return this.ask(round, part + 1);
    this.known.set(round, parts > 0 ? parse(asked.parts.join("")) : null);
    this.asked = null;
    this.askNext();
  }

  /** Undefined until it is here, and null if it can't be had. */
  get(round: number): RoundRecording | null | undefined {
    return this.known.get(round);
  }
}

function parse(text: string): RoundRecording | null {
  try {
    return readRecording(JSON.parse(text));
  } catch {
    return null;
  }
}
