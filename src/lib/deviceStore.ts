interface DeviceRecord {
  data: {
    rtc: string;
    led: string;
    buzzer: string;
    motor: string;
  };
  timestamp: number;
  lastResponseTime: number;
  lastAckCommand: string;
  lastAckTime: number;
}

const deviceCache: Record<string, DeviceRecord> = {};

export function handleGatewayEvent(deviceId: string, type: string, command: string, parameter: string) {
  const now = Date.now();

  if (!deviceCache[deviceId]) {
    deviceCache[deviceId] = {
      data: { rtc: "", led: "OFF", buzzer: "OFF", motor: "OFF" },
      timestamp: 0,
      lastResponseTime: 0,
      lastAckCommand: "",
      lastAckTime: 0,
    };
  }

  const record = deviceCache[deviceId];
  record.lastResponseTime = now;

  // Jika paket berupa STATUS Report (KEY=VAL)
  if (type === "STATUS" && parameter.includes("=")) {
    const parts = parameter.split(";");
    const parsed: Record<string, string> = {};
    parts.forEach((part) => {
      const [key, val] = part.split("=");
      if (key && val) {
        parsed[key.trim().toLowerCase()] = val.trim();
      }
    });

    record.data = {
      rtc: parsed["rtc"] || record.data.rtc,
      led: parsed["led"] || record.data.led,
      buzzer: parsed["buzzer"] || record.data.buzzer,
      motor: parsed["motor"] || record.data.motor,
    };
    record.timestamp = now;
  }
  // Jika paket berupa ACK balasan langsung dari ESP32
  else if (type === "ACK") {
    record.lastAckCommand = command.toUpperCase();
    record.lastAckTime = now;

    if (command.toUpperCase() === "LED") {
      record.data.led = parameter.toUpperCase();
    }
  }
}

export function getDeviceData(deviceId: string) {
  const record = deviceCache[deviceId];
  if (!record || Date.now() - record.timestamp > 15000) {
    return { isOffline: true, data: null, lastAckTime: 0, lastAckCommand: "" };
  }
  return {
    isOffline: false,
    data: record.data,
    lastAckTime: record.lastAckTime,
    lastAckCommand: record.lastAckCommand,
  };
}
