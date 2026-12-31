// Shared with offline-rag-app (src/features/recorder/ble-share/protocol/): keep both copies identical. habit-hooks-disable non-essential-comment
import { isNullish } from "@lichens-innovation/ts-common";

const FRAME_HEADER_LENGTH = 2;
const FRAME_FLAG_START = 0b01;
const FRAME_FLAG_END = 0b10;
// ATT caps a characteristic value at 512 bytes whatever the MTU. habit-hooks-disable non-essential-comment
const MAX_FRAME_LENGTH = 512;
const MIN_FRAME_LENGTH = 20;

interface SplitIntoFramesArgs {
  payload: Uint8Array;
  maxFrameLength: number;
  messageSeq: number;
}

interface FramePushResult {
  message: Uint8Array | null;
  isCorrupted: boolean;
}

export interface FrameReassembler {
  push: (frame: Uint8Array) => FramePushResult;
  reset: () => void;
}

const clampFrameLength = (value: number): number =>
  Math.min(Math.max(Math.floor(value), MIN_FRAME_LENGTH), MAX_FRAME_LENGTH);

export const nextMessageSeq = (seq: number): number => (seq + 1) & 0xff;

export const splitIntoFrames = ({ payload, maxFrameLength, messageSeq }: SplitIntoFramesArgs): Uint8Array[] => {
  const chunkSize = clampFrameLength(maxFrameLength) - FRAME_HEADER_LENGTH;
  const frameCount = Math.max(1, Math.ceil(payload.length / chunkSize));

  return Array.from({ length: frameCount }, (_, index) => {
    const chunk = payload.subarray(index * chunkSize, (index + 1) * chunkSize);
    const isFirst = index === 0;
    const isLast = index === frameCount - 1;
    const flags = (isFirst ? FRAME_FLAG_START : 0) | (isLast ? FRAME_FLAG_END : 0);

    const frame = new Uint8Array(FRAME_HEADER_LENGTH + chunk.length);
    frame[0] = messageSeq & 0xff;
    frame[1] = flags;
    frame.set(chunk, FRAME_HEADER_LENGTH);
    return frame;
  });
};

const concatChunks = (chunks: Uint8Array[]): Uint8Array => {
  const total = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
  const result = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    result.set(chunk, offset);
    offset += chunk.length;
  }
  return result;
};

interface ReassemblerState {
  currentSeq: number | null;
  chunks: Uint8Array[];
}

interface PushFrameArgs {
  state: ReassemblerState;
  frame: Uint8Array;
}

const CORRUPTED_RESULT: FramePushResult = { message: null, isCorrupted: true };

const resetState = (state: ReassemblerState): void => {
  state.currentSeq = null;
  state.chunks = [];
};

const pushFrame = ({ state, frame }: PushFrameArgs): FramePushResult => {
  if (frame.length < FRAME_HEADER_LENGTH) {
    resetState(state);
    return CORRUPTED_RESULT;
  }

  const seq = frame[0] ?? 0;
  const flags = frame[1] ?? 0;
  const body = frame.slice(FRAME_HEADER_LENGTH);
  const isStart = (flags & FRAME_FLAG_START) !== 0;
  const isEnd = (flags & FRAME_FLAG_END) !== 0;

  // A START while a message is pending, or a continuation for another seq, means frames were lost. habit-hooks-disable non-essential-comment
  const isCorrupted = isStart && !isNullish(state.currentSeq);
  if (isStart) {
    state.currentSeq = seq;
    state.chunks = [body];
  } else if (state.currentSeq === seq) {
    state.chunks.push(body);
  } else {
    resetState(state);
    return CORRUPTED_RESULT;
  }

  if (!isEnd) return { message: null, isCorrupted };

  const message = concatChunks(state.chunks);
  resetState(state);
  return { message, isCorrupted };
};

export const createFrameReassembler = (): FrameReassembler => {
  const state: ReassemblerState = { currentSeq: null, chunks: [] };

  return {
    push: (frame) => pushFrame({ state, frame }),
    reset: () => resetState(state),
  };
};
