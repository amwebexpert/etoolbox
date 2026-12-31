// Shared with offline-rag-app (src/features/recorder/ble-share/protocol/): keep both copies identical. habit-hooks-disable non-essential-comment
import type { PatchMessage, TranscriptMessage, TranscriptUpdate } from "./live-transcript.protocol";

export interface TextPatch {
  pos: number;
  del: number;
  ins: string;
}

interface ComputePatchArgs {
  prev: string;
  next: string;
}

interface ApplyPatchArgs {
  text: string;
  patch: TextPatch;
}

interface BuildTranscriptUpdateArgs {
  prevText: string;
  prevRev: number;
  nextText: string;
  caret: number;
  forceSnapshot?: boolean;
}

export interface TranscriptState {
  text: string;
  rev: number;
  caret: number;
  isRecording: boolean;
}

interface ReduceTranscriptArgs {
  state: TranscriptState;
  message: TranscriptMessage;
}

export interface ReduceTranscriptResult {
  state: TranscriptState;
  needsResync: boolean;
}

export const INITIAL_TRANSCRIPT_STATE: TranscriptState = { text: "", rev: 0, caret: 0, isRecording: false };

const isHighSurrogate = (code: number): boolean => code >= 0xd800 && code <= 0xdbff;
const isLowSurrogate = (code: number): boolean => code >= 0xdc00 && code <= 0xdfff;

// FNV-1a 32 bits over UTF-16 code units: cheap divergence check, not a security hash. habit-hooks-disable non-essential-comment
export const fnv1a = (value: string): number => {
  let hash = 0x811c9dc5;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
};

export const computePatch = ({ prev, next }: ComputePatchArgs): TextPatch => {
  const maxPrefix = Math.min(prev.length, next.length);
  let prefix = 0;
  while (prefix < maxPrefix && prev.charCodeAt(prefix) === next.charCodeAt(prefix)) prefix++;
  // Never split a surrogate pair: a lone surrogate would be corrupted by UTF-8 encoding. habit-hooks-disable non-essential-comment
  if (prefix > 0 && isHighSurrogate(prev.charCodeAt(prefix - 1))) prefix--;

  const maxSuffix = maxPrefix - prefix;
  let suffix = 0;
  while (
    suffix < maxSuffix &&
    prev.charCodeAt(prev.length - 1 - suffix) === next.charCodeAt(next.length - 1 - suffix)
  ) {
    suffix++;
  }
  if (suffix > 0 && isLowSurrogate(prev.charCodeAt(prev.length - suffix))) suffix--;

  return {
    pos: prefix,
    del: prev.length - prefix - suffix,
    ins: next.slice(prefix, next.length - suffix),
  };
};

export const applyPatch = ({ text, patch: { pos, del, ins } }: ApplyPatchArgs): string =>
  text.slice(0, pos) + ins + text.slice(pos + del);

export const buildTranscriptUpdate = ({
  prevText,
  prevRev,
  nextText,
  caret,
  forceSnapshot = false,
}: BuildTranscriptUpdateArgs): TranscriptUpdate => {
  const rev = prevRev + 1;
  if (forceSnapshot) return { t: "snap", rev, text: nextText, caret };

  const patch = computePatch({ prev: prevText, next: nextText });
  const isPatchWorthIt = patch.ins.length <= nextText.length / 2 || nextText.length < 64;
  if (!isPatchWorthIt) return { t: "snap", rev, text: nextText, caret };

  const message: PatchMessage = {
    t: "patch",
    rev,
    base: prevRev,
    ...patch,
    len: nextText.length,
    hash: fnv1a(nextText),
    caret,
  };
  return message;
};

const reducePatch = (state: TranscriptState, message: PatchMessage): ReduceTranscriptResult => {
  if (message.base !== state.rev) return { state, needsResync: true };

  const isInRange = message.pos >= 0 && message.del >= 0 && message.pos + message.del <= state.text.length;
  if (!isInRange) return { state, needsResync: true };

  const text = applyPatch({ text: state.text, patch: message });
  const isConsistent = text.length === message.len && fnv1a(text) === message.hash;
  if (!isConsistent) return { state, needsResync: true };

  return { state: { ...state, text, rev: message.rev, caret: message.caret }, needsResync: false };
};

export const reduceTranscript = ({ state, message }: ReduceTranscriptArgs): ReduceTranscriptResult => {
  switch (message.t) {
    case "snap":
      return { state: { ...state, text: message.text, rev: message.rev, caret: message.caret }, needsResync: false };
    case "patch":
      return reducePatch(state, message);
    case "state":
      return { state: { ...state, isRecording: message.isRecording }, needsResync: false };
    default:
      return { state, needsResync: false };
  }
};
