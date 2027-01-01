import type { FetchedTranscript } from "./dictaphone.types";
import { dataViewToBytes } from "./dictaphone.utils";
import {
  CHUNK_CHARACTERISTIC_UUID,
  CONTROL_CHARACTERISTIC_UUID,
  type ControlMessage,
  decodeChunk,
  decodeInfo,
  encodeControl,
  INFO_CHARACTERISTIC_UUID,
  joinChunks,
  LIVE_TRANSCRIPT_SERVICE_UUID,
  type LiveTranscriptInfo,
  TRANSCRIPT_CHARACTERISTIC_UUID,
  type TranscriptChunk,
  utf8Decode,
} from "./protocol/live-transcript.protocol";

export interface GattSession {
  control: BluetoothRemoteGATTCharacteristic;
  chunk: BluetoothRemoteGATTCharacteristic;
  info: LiveTranscriptInfo | null;
  dispose: () => void;
}

interface OpenGattSessionArgs {
  device: BluetoothDevice;
  onEvent: (bytes: Uint8Array) => void;
}

interface WriteControlMessageArgs {
  control: BluetoothRemoteGATTCharacteristic;
  message: ControlMessage;
}

export const isWebBluetoothSupported = (): boolean => typeof navigator !== "undefined" && "bluetooth" in navigator;

export const requestPhoneDevice = (): Promise<BluetoothDevice> =>
  navigator.bluetooth.requestDevice({ filters: [{ services: [LIVE_TRANSCRIPT_SERVICE_UUID] }] });

const readBytes = async (characteristic: BluetoothRemoteGATTCharacteristic): Promise<Uint8Array> =>
  dataViewToBytes(await characteristic.readValue());

export const openGattSession = async ({ device, onEvent }: OpenGattSessionArgs): Promise<GattSession> => {
  if (!device.gatt) throw new Error("This device does not expose a GATT server");

  const server = await device.gatt.connect();
  const service = await server.getPrimaryService(LIVE_TRANSCRIPT_SERVICE_UUID);
  const transcript = await service.getCharacteristic(TRANSCRIPT_CHARACTERISTIC_UUID);
  const control = await service.getCharacteristic(CONTROL_CHARACTERISTIC_UUID);
  const chunk = await service.getCharacteristic(CHUNK_CHARACTERISTIC_UUID);
  const infoCharacteristic = await service.getCharacteristic(INFO_CHARACTERISTIC_UUID);
  const info = decodeInfo(await readBytes(infoCharacteristic));

  const handleValueChanged = (event: Event) => {
    const { value } = event.target as BluetoothRemoteGATTCharacteristic;
    if (value) onEvent(dataViewToBytes(value));
  };
  transcript.addEventListener("characteristicvaluechanged", handleValueChanged);
  await transcript.startNotifications();

  return {
    control,
    chunk,
    info,
    dispose: () => transcript.removeEventListener("characteristicvaluechanged", handleValueChanged),
  };
};

export const writeControlMessage = ({ control, message }: WriteControlMessageArgs): Promise<void> =>
  control.writeValueWithResponse(encodeControl(message) as Uint8Array<ArrayBuffer>);

const isSameRevision = (chunks: TranscriptChunk[], chunk: TranscriptChunk): boolean =>
  chunks.length === 0 || chunk.rev === chunks[0]?.rev;

const isNextChunk = (chunks: TranscriptChunk[], chunk: TranscriptChunk | null): chunk is TranscriptChunk =>
  !!chunk && chunk.index === chunks.length && isSameRevision(chunks, chunk);

// `fetch` freezes the phone text; each read then returns its next chunk. null = inconsistent download, retry later. habit-hooks-disable non-essential-comment
export const downloadTranscript = async ({
  control,
  chunk: chunkCharacteristic,
}: GattSession): Promise<FetchedTranscript | null> => {
  await writeControlMessage({ control, message: { t: "fetch" } });

  const chunks: TranscriptChunk[] = [];
  let count = 1;
  while (chunks.length < count) {
    const chunk = decodeChunk(await readBytes(chunkCharacteristic));
    if (!isNextChunk(chunks, chunk)) return null;
    chunks.push(chunk);
    count = chunk.count;
  }
  return { rev: chunks[0]?.rev ?? 0, text: utf8Decode(joinChunks(chunks)) };
};
