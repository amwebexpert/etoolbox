import { CONTROL_FRAME_LENGTH } from "./dictaphone.constants";
import { dataViewToBytes } from "./dictaphone.utils";
import { splitIntoFrames } from "./protocol/live-transcript.framing";
import {
  CONTROL_CHARACTERISTIC_UUID,
  type ControlMessage,
  decodeInfo,
  encodeJson,
  INFO_CHARACTERISTIC_UUID,
  LIVE_TRANSCRIPT_SERVICE_UUID,
  type LiveTranscriptInfo,
  TRANSCRIPT_CHARACTERISTIC_UUID,
} from "./protocol/live-transcript.protocol";

export interface GattSession {
  control: BluetoothRemoteGATTCharacteristic;
  info: LiveTranscriptInfo | null;
  dispose: () => void;
}

interface OpenGattSessionArgs {
  device: BluetoothDevice;
  onFrame: (frame: Uint8Array) => void;
}

interface WriteControlMessageArgs {
  control: BluetoothRemoteGATTCharacteristic;
  message: ControlMessage;
  messageSeq: number;
}

export const isWebBluetoothSupported = (): boolean => typeof navigator !== "undefined" && "bluetooth" in navigator;

export const requestPhoneDevice = (): Promise<BluetoothDevice> =>
  navigator.bluetooth.requestDevice({ filters: [{ services: [LIVE_TRANSCRIPT_SERVICE_UUID] }] });

const readInfo = async (characteristic: BluetoothRemoteGATTCharacteristic): Promise<LiveTranscriptInfo | null> =>
  decodeInfo(dataViewToBytes(await characteristic.readValue()));

export const openGattSession = async ({ device, onFrame }: OpenGattSessionArgs): Promise<GattSession> => {
  if (!device.gatt) throw new Error("This device does not expose a GATT server");

  const server = await device.gatt.connect();
  const service = await server.getPrimaryService(LIVE_TRANSCRIPT_SERVICE_UUID);
  const transcript = await service.getCharacteristic(TRANSCRIPT_CHARACTERISTIC_UUID);
  const control = await service.getCharacteristic(CONTROL_CHARACTERISTIC_UUID);
  const infoCharacteristic = await service.getCharacteristic(INFO_CHARACTERISTIC_UUID);
  const info = await readInfo(infoCharacteristic);

  const handleValueChanged = (event: Event) => {
    const { value } = event.target as BluetoothRemoteGATTCharacteristic;
    if (value) onFrame(dataViewToBytes(value));
  };
  transcript.addEventListener("characteristicvaluechanged", handleValueChanged);
  await transcript.startNotifications();

  return {
    control,
    info,
    dispose: () => transcript.removeEventListener("characteristicvaluechanged", handleValueChanged),
  };
};

export const writeControlMessage = async ({ control, message, messageSeq }: WriteControlMessageArgs): Promise<void> => {
  const frames = splitIntoFrames({ payload: encodeJson(message), maxFrameLength: CONTROL_FRAME_LENGTH, messageSeq });
  for (const frame of frames) {
    await control.writeValueWithResponse(frame as Uint8Array<ArrayBuffer>);
  }
};
