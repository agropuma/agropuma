// =====================================================
// SALINAN PAMERAN
// Isi file ini sama dengan firmware AGROPUMA. Yang berbeda hanya tulisan
// nama alat di baris pertama LCD, supaya pameran memakai nama SIHAMA.
// DEVICE_ID dan alamat cloud sengaja tetap AGROPUMA1 / agropuma.vercel.app
// agar alat yang sedang dipakai tidak perlu didaftarkan ulang.
// =====================================================
#include <Wire.h>
#include <RTClib.h>
#include <WiFi.h>
#include <WebServer.h>
#include <ESPmDNS.h>
#include <HTTPClient.h>
#include <time.h>
#include <Preferences.h>
#include <LiquidCrystal_I2C.h>

// =====================================================
// KONFIGURASI PRODUK - UBAH DI SINI SAJA
// =====================================================
// Alat cukup terhubung ke internet lewat WiFi mana pun yang tersedia.
// Jam tetap memakai RTC, internet hanya untuk sinkronisasi dan kendali.
#define WIFI_SSID     "Shell Ecomarathon"
#define WIFI_PASSWORD "nopassword"

// 0 = HTTP ke server lokal (LAN)
// 1 = HTTPS ke domain cloud (dipakai sekarang)
#define USE_TLS 1
#define CLOUD_BASE_URL "https://agropuma.vercel.app"

#if USE_TLS
#include <WiFiClientSecure.h>
#endif

// =====================================================
// IDENTITAS NODE
// =====================================================
// Identitas tetap AGROPUMA1 supaya perintah dari dashboard yang sama tetap masuk.
#define DEVICE_ID  "AGROPUMA1"
#define GATEWAY_ID "GATEWAY"

// =====================================================
// KONFIGURASI WIFI & SERVER CLOUD
// =====================================================
const char* ssid = WIFI_SSID;
const char* password = WIFI_PASSWORD;

const char* serverNextJsUrl = CLOUD_BASE_URL "/api/gateway/status";
const char* commandUrl =
  CLOUD_BASE_URL "/api/gateway/command/pending?deviceId=AGROPUMA1";
const char* commandAckUrl = CLOUD_BASE_URL "/api/gateway/command/pending";
const char* timeUrl = CLOUD_BASE_URL "/api/time";
const char* scheduleUrl = CLOUD_BASE_URL "/api/agropuma/schedule";

WebServer server(80);

// Heartbeat cloud setiap 10 detik. Dashboard membaca keadaan alat dari sini,
// jadi makin rapat makin cepat semua perangkat menampilkan hal yang sama.
unsigned long lastHeartbeat = 0;
const long heartbeatInterval = 10000;

// Polling command cloud. Lewat HTTPS tiap permintaan membuka sesi TLS baru,
// jadi jaraknya dilonggarkan supaya tidak membebani alat dan kuota Vercel.
unsigned long lastCommandPoll = 0;
#if USE_TLS
const long commandPollInterval = 5000;
#else
const long commandPollInterval = 2000;
#endif

// Sinkronisasi jam RTC dari server (WIB = UTC+7). Dicek saat boot lalu
// setiap 6 jam supaya jadwal pengusir burung tetap tepat.
unsigned long lastRtcSync = 0;
const long rtcSyncInterval = 21600000;
const long timezoneOffsetSeconds = 7 * 3600;

// Jadwal diambil dari server tiap 1 menit agar perubahan dashboard cepat
// sampai ke alat tanpa upload firmware ulang. Kalau gagal, ulangi 20 detik lagi.
unsigned long lastScheduleFetch = 0;
const long scheduleFetchInterval = 60000;
const long scheduleRetryInterval = 20000;

// =====================================================
// PIN RELAY / AKTUATOR - TIDAK DIUBAH
// =====================================================
#define RELAY_LED    4
#define RELAY_BUZZER 5
#define RELAY_MOTOR  18

#define RELAY_ON  HIGH
#define RELAY_OFF LOW

// =====================================================
// PIN RTC DS3231 - TIDAK DIUBAH
// =====================================================
#define RTC_SDA 21
#define RTC_SCL 22

// =====================================================
// LCD I2C 20x4 - HANYA MENAMPILKAN, TIDAK MENGUBAH KONTROL
// =====================================================
// Berbagi bus I2C dengan DS3231: SDA 21, SCL 22. Alamat backpack
// dideteksi otomatis supaya tidak perlu diubah manual.
#define LCD_COLS 20
#define LCD_ROWS 4
#define LCD_TICK_MS 500UL

// =====================================================
// KONFIGURASI BAUDRATE & TIMEOUT - TIDAK DIUBAH
// =====================================================
#define SERIAL_BAUD 115200
#define GATEWAY_TIMEOUT_MS 60000UL

#define BIRD_REPELLER_DURATION 10000UL
#define LED_OVERRIDE_DURATION  60000UL

// =====================================================
// JADWAL OTOMATIS - BISA DIUBAH DARI DASHBOARD
// =====================================================
// Default: Mode Siang 06:00 - 18:00, Mode Malam 18:00 - 06:00.
// Firmware mengambil jadwal dari /api/agropuma/schedule saat boot dan tiap
// 1 menit, lalu menyimpannya di NVS agar tetap dipakai saat offline.
int dayStartHour = 6;
int dayEndHour = 18;

// Pengusir burung:
// - mode siang (06:00-18:00) -> tiap 15 menit, nyala 10 detik
// - mode malam (18:00-06:00) -> nonaktif
#define BIRD_PEAK_INTERVAL_MIN 15
#define BIRD_DAY_INTERVAL_MIN  15

// =====================================================
// OBJEK GLOBAL & STATUS AKTUATOR
// =====================================================
RTC_DS3231 rtc;
Preferences prefs;

bool ledState = false;
bool buzzerState = false;
bool motorState = false;

bool birdRepellerActive = false;
unsigned long birdRepellerStart = 0;
uint32_t lastTriggeredEpochMinute = 0;

void sendHeartbeatToCloud();

bool ledOverrideActive = false;
unsigned long ledOverrideStart = 0;
bool ledOverrideTargetState = false;

bool rtcAvailable = false;
unsigned long lastGatewayRx = 0;
bool gatewayTimeoutReported = false;

// LCD: penunjuk saja. lcdReady tetap false bila modul tidak terpasang.
LiquidCrystal_I2C* lcd = nullptr;
bool lcdReady = false;
unsigned long lastLcdTick = 0;
char lcdCache[LCD_ROWS][LCD_COLS + 1];

String jsonEscape(String value) {
  value.replace("\\", "\\\\");
  value.replace("\"", "\\\"");
  value.replace("\n", "\\n");
  value.replace("\r", "\\r");
  return value;
}

// Membaca string JSON sederhana tanpa menambah library baru.
String readJsonString(const String& json, const String& key) {
  String marker = "\"" + key + "\":\"";
  int start = json.indexOf(marker);
  if (start < 0) return "";

  start += marker.length();
  int end = start;
  while (end < json.length()) {
    if (json[end] == '"' && (end == start || json[end - 1] != '\\')) break;
    end++;
  }
  return json.substring(start, end);
}

// =====================================================
// FUNGSI KONTROL AKTUATOR - LOGIKA ASLI
// =====================================================
void setLED(bool state) {
  ledState = state;
  digitalWrite(RELAY_LED, state ? RELAY_ON : RELAY_OFF);

  Serial.print("[LED] ");
  Serial.println(state ? "ON (Kontinu)" : "OFF");
}

void setBuzzer(bool state) {
  buzzerState = state;
  digitalWrite(RELAY_BUZZER, state ? RELAY_ON : RELAY_OFF);

  Serial.print("[BUZZER] ");
  Serial.println(state ? "ON" : "OFF");
}

void setMotor(bool state) {
  motorState = state;
  digitalWrite(RELAY_MOTOR, state ? RELAY_ON : RELAY_OFF);

  Serial.print("[MOTOR] ");
  Serial.println(state ? "ON" : "OFF");
}

void allOff() {
  birdRepellerActive = false;

  setLED(false);
  setBuzzer(false);
  setMotor(false);

  ledOverrideActive = false;

  Serial.println("[ACTUATOR] ALL OFF");
}

void startBirdRepeller() {
  setBuzzer(true);
  setMotor(true);

  birdRepellerActive = true;
  birdRepellerStart = millis();

  Serial.println("[BIRD REPELLER] AKTIF (Timer 10 Detik Berjalan)...");
  sendHeartbeatToCloud();
}

void stopBirdRepeller() {
  setBuzzer(false);
  setMotor(false);

  birdRepellerActive = false;

  Serial.println("[BIRD REPELLER] SELESAI (Auto-OFF 10 Detik)");
  sendHeartbeatToCloud();
}

// =====================================================
// FUNGSI RTC - LOGIKA ASLI
// =====================================================
String getRTCString() {
  if (!rtcAvailable) return "RTC_OFFLINE";

  DateTime now = rtc.now();
  char buffer[25];
  snprintf(
    buffer,
    sizeof(buffer),
    "%04d-%02d-%02d_%02d:%02d:%02d",
    now.year(), now.month(), now.day(),
    now.hour(), now.minute(), now.second()
  );
  return String(buffer);
}

// Sinkronisasi jam RTC dari server. Dipakai saat boot dan berkala supaya
// jadwal tetap tepat walaupun baterai RTC habis atau RTC kembali ke 2000.
// Hanya menambah fungsi ini; logika jadwal/aktuator tidak diubah.
bool syncRtcFromServer() {
  if (!rtcAvailable || WiFi.status() != WL_CONNECTED) return false;

#if USE_TLS
  WiFiClientSecure client;
  client.setInsecure();
  client.setHandshakeTimeout(10);
#else
  WiFiClient client;
  client.setTimeout(5000);
#endif
  HTTPClient http;
  http.setConnectTimeout(5000);
  http.setTimeout(5000);
  if (!http.begin(client, timeUrl)) return false;

  int code = http.GET();
  bool synced = false;

  if (code == HTTP_CODE_OK) {
    String response = http.getString();
    int key = response.indexOf("\"epoch\":");
    if (key >= 0) {
      int start = key + 8;
      int end = start;
      while (end < (int)response.length() && isDigit(response[end])) end++;
      if (end > start) {
        unsigned long long epoch =
          strtoull(response.substring(start, end).c_str(), nullptr, 10);
        // Tolak nilai yang jelas tidak masuk akal (< Nov 2023).
        if (epoch > 1700000000ULL) {
          time_t localEpoch = (time_t)(epoch + timezoneOffsetSeconds);
          struct tm localTime;
          gmtime_r(&localEpoch, &localTime);
          rtc.adjust(DateTime(
            localTime.tm_year + 1900,
            localTime.tm_mon + 1,
            localTime.tm_mday,
            localTime.tm_hour,
            localTime.tm_min,
            localTime.tm_sec
          ));
          synced = true;
        }
      }
    }
  }
  http.end();

  if (synced) {
    Serial.print("[RTC] Jam disinkronkan dari server: ");
    Serial.println(getRTCString());
  } else {
    Serial.printf("[RTC] Sinkronisasi server gagal (HTTP %d), jam RTC lama dipakai\n", code);
  }
  return synced;
}

// =====================================================
// JADWAL DARI SERVER (dapat diubah dari dashboard)
// =====================================================
int parseScheduleHour(const String& json, const char* key, int fallback) {
  String marker = String("\"") + key + "\":\"";
  int keyIndex = json.indexOf(marker);
  if (keyIndex < 0) return fallback;

  int start = keyIndex + marker.length();
  if (start + 2 > (int)json.length()) return fallback;

  // Format server selalu "HH:MM"; dua karakter pertama adalah jam.
  int hour = json.substring(start, start + 2).toInt();
  return (hour >= 0 && hour <= 23) ? hour : fallback;
}

bool applySchedule(int startHour, int endHour, bool persist) {
  if (startHour < 0 || startHour > 23) return false;
  if (endHour < 1 || endHour > 23) return false;
  if (startHour >= endHour) return false;

  bool changed = (startHour != dayStartHour) || (endHour != dayEndHour);
  dayStartHour = startHour;
  dayEndHour = endHour;

  if (persist) {
    prefs.begin("agropuma", false);
    prefs.putUChar("dayStart", (uint8_t)startHour);
    prefs.putUChar("dayEnd", (uint8_t)endHour);
    prefs.end();
  }

  if (changed) {
    Serial.printf("[SCHEDULE] Mode Siang %02d:00-%02d:00 diterapkan\n", startHour, endHour);
  }
  return true;
}

void loadScheduleFromPrefs() {
  prefs.begin("agropuma", true);
  uint8_t savedStart = prefs.getUChar("dayStart", 6);
  uint8_t savedEnd = prefs.getUChar("dayEnd", 18);
  prefs.end();

  if (!applySchedule(savedStart, savedEnd, false)) {
    dayStartHour = 6;
    dayEndHour = 18;
  }
  Serial.printf("[SCHEDULE] Jadwal tersimpan: %02d:00-%02d:00\n", dayStartHour, dayEndHour);
}

bool fetchScheduleFromServer() {
  if (WiFi.status() != WL_CONNECTED) return false;

#if USE_TLS
  WiFiClientSecure client;
  client.setInsecure();
  client.setHandshakeTimeout(10);
#else
  WiFiClient client;
  client.setTimeout(5000);
#endif
  HTTPClient http;
  http.setConnectTimeout(5000);
  http.setTimeout(5000);
  if (!http.begin(client, scheduleUrl)) return false;

  int code = http.GET();
  bool applied = false;

  if (code == HTTP_CODE_OK) {
    String response = http.getString();
    int startHour = parseScheduleHour(response, "dayStart", -1);
    int endHour = parseScheduleHour(response, "dayEnd", -1);
    if (startHour >= 0 && endHour >= 0) {
      applied = applySchedule(startHour, endHour, true);
    }
  }
  http.end();

  if (!applied) {
    Serial.printf("[SCHEDULE] Ambil jadwal gagal (HTTP %d), pakai jadwal tersimpan\n", code);
  }
  return applied;
}

// =====================================================
// JADWAL OTOMATIS
// =====================================================
bool isDayHour(int hour) {
  return hour >= dayStartHour && hour < dayEndHour;
}

// 0 berarti pengusir burung nonaktif (mode malam).
int birdIntervalMinutesForHour(int hour) {
  if (!isDayHour(hour)) return 0;
  if (hour == dayStartHour || hour >= dayEndHour - 1) {
    return BIRD_PEAK_INTERVAL_MIN;
  }
  return BIRD_DAY_INTERVAL_MIN;
}

// Titik awal jendela interval agar jadwal selalu jatuh di menit yang rapi.
int birdWindowStartMinute(int hour) {
  if (hour == dayStartHour) return dayStartHour * 60;
  if (hour >= dayEndHour - 1) return hour * 60;
  return (dayStartHour + 1) * 60;
}

void checkAutomaticSchedule() {
  if (!rtcAvailable) return;

  DateTime now = rtc.now();
  int currentHour = now.hour();
  int currentMinute = now.minute();
  int currentDayMinute = currentHour * 60 + currentMinute;
  bool isDayTime = isDayHour(currentHour);

  if (ledOverrideActive) {
    if (millis() - ledOverrideStart >= LED_OVERRIDE_DURATION) {
      ledOverrideActive = false;
      Serial.println("[OVERRIDE] Waktu override lampu habis (1 menit). Kembali ke mode otomatis.");
    }
  }

  if (ledOverrideActive) {
    if (ledState != ledOverrideTargetState) setLED(ledOverrideTargetState);
  } else {
    if (isDayTime) {
      if (ledState) setLED(false);
    } else {
      if (!ledState) setLED(true);
    }
  }

  if (isDayTime) {
    int interval = birdIntervalMinutesForHour(currentHour);
    int windowStart = birdWindowStartMinute(currentHour);
    uint32_t currentEpochMinute = now.unixtime() / 60;
    bool isTriggerTime = interval > 0 && (currentDayMinute - windowStart) % interval == 0;

    if (isTriggerTime && currentEpochMinute != lastTriggeredEpochMinute) {
      lastTriggeredEpochMinute = currentEpochMinute;

      if (!birdRepellerActive) {
        startBirdRepeller();
        Serial.printf(
          "[AUTO] Jadwal Burung %02d:%02d (tiap %d menit, nyala 10 detik)\n",
          currentHour, currentMinute, interval
        );
      }
    }
  }
}

// =====================================================
// EKSEKUSI COMMAND - MAPPING ASLI, DIPAKAI HTTP & CLOUD
// =====================================================
bool executeCommand(String command, String parameter) {
  command.trim();
  parameter.trim();

  Serial.println("\n[COMMAND] CMD: " + command + " | PARAM: " + parameter);

  bool executed = false;

  if (command == "BIRD" || command == "HALAU") {
    if (parameter == "ON" || parameter == "START") {
      startBirdRepeller();
      executed = true;
    } else if (parameter == "OFF") {
      stopBirdRepeller();
      executed = true;
    }
  } else if (command == "LED") {
    if (parameter == "ON" || parameter == "OFF") {
      bool target = (parameter == "ON");
      setLED(target);

      // Hitung mundur hanya berlaku bila lampu dipaksa menyimpang dari jadwal.
      // Menekan tombol untuk kembali ke keadaan otomatis justru mematikan
      // hitungan, bukan memulai yang baru.
      bool automaticOn = rtcAvailable && !isDayHour(rtc.now().hour());
      ledOverrideActive = !(rtcAvailable && target == automaticOn);
      ledOverrideStart = millis();
      ledOverrideTargetState = target;
      executed = true;
    }
  } else if (command == "BUZZER") {
    if (parameter == "ON") {
      setBuzzer(true);
      executed = true;
    } else if (parameter == "OFF") {
      setBuzzer(false);
      executed = true;
    }
  } else if (command == "MOTOR") {
    if (parameter == "ON") {
      setMotor(true);
      executed = true;
    } else if (parameter == "OFF") {
      setMotor(false);
      executed = true;
    }
  } else if (command == "ALL") {
    if (parameter == "OFF") {
      allOff();
      executed = true;
    }
  }

  return executed;
}

// =====================================================
// CLOUD HEARTBEAT
// =====================================================
void sendHeartbeatToCloud() {
  if (WiFi.status() != WL_CONNECTED) return;

#if USE_TLS
  WiFiClientSecure client;
  client.setInsecure();
  client.setHandshakeTimeout(10);
#else
  WiFiClient client;
  client.setTimeout(5000);
#endif
  HTTPClient http;

  if (!http.begin(client, serverNextJsUrl)) {
    Serial.println("[HEARTBEAT] Gagal membuka koneksi cloud.");
    return;
  }

  http.addHeader("Content-Type", "application/json");
  String payload = "{";
  payload += "\"deviceId\":\"" DEVICE_ID "\",";
  payload += "\"rtc\":\"" + jsonEscape(getRTCString()) + "\",";
  payload += "\"led\":\"" + String(ledState ? "ON" : "OFF") + "\",";
  payload += "\"buzzer\":\"" + String(buzzerState ? "ON" : "OFF") + "\",";
  payload += "\"motor\":\"" + String(motorState ? "ON" : "OFF") + "\",";
  payload += "\"birdRepeller\":\"" + String(birdRepellerActive ? "RUNNING" : "IDLE") + "\",";

  // Mode dan sisa kontrol manual ikut dilaporkan supaya dashboard di perangkat
  // mana pun memakai nilai yang sama dengan alat, bukan hitungan sendiri.
  String modeText = "";
  if (rtcAvailable) {
    modeText = isDayHour(rtc.now().hour()) ? "SIANG" : "MALAM";
  }
  long overrideRemainMs = 0;
  if (ledOverrideActive) {
    overrideRemainMs = (long)LED_OVERRIDE_DURATION - (long)(millis() - ledOverrideStart);
    if (overrideRemainMs < 0) overrideRemainMs = 0;
  }
  payload += "\"mode\":\"" + modeText + "\",";
  payload += "\"override\":" + String((overrideRemainMs + 999) / 1000) + ",";
  payload += "\"online\":true";
  payload += "}";

  int code = http.POST(payload);
  Serial.printf("[HEARTBEAT] HTTP %d\n", code);
  if (code > 0) {
    lastGatewayRx = millis();
    gatewayTimeoutReported = false;
  }
  http.end();
}

// =====================================================
// CLOUD ACK & COMMAND POLLING
// =====================================================
void acknowledgeCloudCommand(
  String commandId,
  String command,
  String parameter,
  bool success
) {
  if (WiFi.status() != WL_CONNECTED || commandId.length() == 0) return;

#if USE_TLS
  WiFiClientSecure client;
  client.setInsecure();
  client.setHandshakeTimeout(10);
#else
  WiFiClient client;
  client.setTimeout(5000);
#endif
  HTTPClient http;
  if (!http.begin(client, commandAckUrl)) return;

  http.addHeader("Content-Type", "application/json");
  String payload = "{";
  payload += "\"deviceId\":\"" DEVICE_ID "\",";
  payload += "\"commandId\":\"" + jsonEscape(commandId) + "\",";
  payload += "\"command\":\"" + jsonEscape(command) + "\",";
  payload += "\"parameter\":\"" + jsonEscape(parameter) + "\",";
  payload += "\"status\":\"" + String(success ? "SUCCESS" : "FAILED") + "\",";
  payload += "\"ack\":\"" + jsonEscape(success ? "Executed by AGROPUMA1" : "Invalid command or parameter") + "\"";
  payload += "}";

  int code = http.POST(payload);
  Serial.printf("[COMMAND ACK] HTTP %d (%s)\n", code, success ? "SUCCESS" : "FAILED");
  http.end();
}

void pollCloudCommand() {
  if (WiFi.status() != WL_CONNECTED) return;

#if USE_TLS
  WiFiClientSecure client;
  client.setInsecure();
  client.setHandshakeTimeout(10);
#else
  WiFiClient client;
  client.setTimeout(5000);
#endif
  HTTPClient http;
  if (!http.begin(client, commandUrl)) return;

  int code = http.GET();
  if (code == HTTP_CODE_OK) {
    String response = http.getString();
    int commandMarker = response.indexOf("\"command\":");

    if (commandMarker >= 0 && response.indexOf("\"command\":null") < 0) {
        String commandId = readJsonString(response, "commandId");
        String command = readJsonString(response, "command");
        String parameter = readJsonString(response, "parameter");

        if (commandId.length() > 0 && command.length() > 0) {
          lastGatewayRx = millis();
          gatewayTimeoutReported = false;
          bool executed = executeCommand(command, parameter);
          acknowledgeCloudCommand(commandId, command, parameter, executed);
        }
    } else {
      lastGatewayRx = millis();
      gatewayTimeoutReported = false;
    }
  }
  http.end();
}

// =====================================================
// ENDPOINT STATUS LOKAL - DIPERTAHANKAN
// =====================================================
void handleGetStatus() {
  lastGatewayRx = millis();
  gatewayTimeoutReported = false;
  server.sendHeader("Access-Control-Allow-Origin", "*");

  String json = "{";
  json += "\"success\":true,";
  json += "\"deviceId\":\"AGROPUMA1\",";
  json += "\"deviceData\":{";
  json += "\"rtc\":\"" + getRTCString() + "\",";
  json += "\"led\":\"" + String(ledState ? "ON" : "OFF") + "\",";
  json += "\"buzzer\":\"" + String(buzzerState ? "ON" : "OFF") + "\",";
  json += "\"motor\":\"" + String(motorState ? "ON" : "OFF") + "\"";
  json += "}}";

  server.send(200, "application/json", json);
}

// =====================================================
// ENDPOINT COMMAND LOKAL - DIPERTAHANKAN
// =====================================================
void handleCommand() {
  server.sendHeader("Access-Control-Allow-Origin", "*");

  if (!server.hasArg("cmd") || !server.hasArg("param")) {
    server.send(400, "application/json", "{\"success\":false,\"message\":\"Missing cmd or param\"}");
    return;
  }

  String command = server.arg("cmd");
  String parameter = server.arg("param");
  lastGatewayRx = millis();
  gatewayTimeoutReported = false;
  bool executed = executeCommand(command, parameter);

  if (executed) {
    server.send(200, "application/json", "{\"success\":true,\"acknowledged\":true}");
  } else {
    server.send(400, "application/json", "{\"success\":false,\"message\":\"Invalid command or parameter\"}");
  }
}

// =====================================================
// STATUS SERIAL - DIPERTAHANKAN
// =====================================================
void printStatus() {
  Serial.println();
  Serial.println("========== AGROPUMA1 STATUS ==========");
  Serial.print("LED (Kontinu) : ");
  Serial.println(ledState ? "ON" : "OFF");
  Serial.print("BUZZER        : ");
  Serial.println(buzzerState ? "ON" : "OFF");
  Serial.print("MOTOR         : ");
  Serial.println(motorState ? "ON" : "OFF");
  Serial.print("BIRD REPELLER : ");
  Serial.println(birdRepellerActive ? "RUNNING" : "IDLE");
  Serial.print("LED OVERRIDE  : ");
  Serial.println(ledOverrideActive ? "ACTIVE (1 Min Timeout)" : "OFF");
  Serial.print("RTC           : ");
  Serial.println(getRTCString());
  Serial.println("====================================");
}

void processSerialCommand(String cmd) {
  cmd.trim();

  if (cmd == "BIRD") {
    startBirdRepeller();
  } else if (cmd == "LED_ON") {
    setLED(true);
  } else if (cmd == "LED_OFF") {
    setLED(false);
  } else if (cmd == "ALL_OFF") {
    allOff();
  } else if (cmd == "STATUS") {
    printStatus();
  } else {
    Serial.println("[LOCAL] Gunakan perintah: BIRD, LED_ON, LED_OFF, ALL_OFF, STATUS");
  }
}

// =====================================================
// LCD I2C 20x4 - PENAMPIL SAJA
// =====================================================
// Seluruh isi di bawah ini hanya membaca variabel yang sudah ada. Tidak ada
// satu pun keputusan kontrol (relay, jadwal, override, heartbeat) yang diubah.
//
// Baris 1: AGROPUMA, atau satu peringatan bila ada gangguan.
// Baris 2: mode dan jam.
// Baris 3: alat yang sedang aktif.
// Baris 4: perubahan berikutnya untuk alat di baris 3.

uint8_t detectLcdAddress() {
  const uint8_t candidates[2] = { 0x27, 0x3F };
  for (uint8_t i = 0; i < 2; i++) {
    Wire.beginTransmission(candidates[i]);
    if (Wire.endTransmission() == 0) return candidates[i];
  }
  return 0;
}

// Isi sisa baris dengan spasi supaya huruf lama tidak tertinggal.
void lcdPad(char* out, const char* text) {
  memset(out, ' ', LCD_COLS);
  out[LCD_COLS] = '\0';
  size_t len = strlen(text);
  if (len > LCD_COLS) len = LCD_COLS;
  memcpy(out, text, len);
}

// Teks kiri, nilai rata kanan di kolom 20.
void lcdCompose(char* out, const char* left, const char* right) {
  memset(out, ' ', LCD_COLS);
  out[LCD_COLS] = '\0';
  size_t llen = strlen(left);
  if (llen > LCD_COLS) llen = LCD_COLS;
  memcpy(out, left, llen);
  size_t rlen = strlen(right);
  if (rlen > LCD_COLS) rlen = LCD_COLS;
  memcpy(out + (LCD_COLS - rlen), right, rlen);
}

// Tulis satu baris hanya bila isinya berbeda dari yang sudah tampil.
void lcdWriteRow(uint8_t row, const char* text) {
  char buf[LCD_COLS + 1];
  lcdPad(buf, text);
  if (memcmp(buf, lcdCache[row], LCD_COLS) == 0) return;
  lcd->setCursor(0, row);
  lcd->print(buf);
  memcpy(lcdCache[row], buf, LCD_COLS + 1);
}

void lcdBegin() {
  uint8_t addr = detectLcdAddress();
  if (addr == 0) {
    Serial.println("[LCD] Tidak ditemukan di 0x27 atau 0x3F. Layar dilewati.");
    return;
  }

  lcd = new LiquidCrystal_I2C(addr, LCD_COLS, LCD_ROWS);
  lcd->init();
  // init() memanggil Wire.begin() tanpa pin; kembalikan ke pin RTC.
  Wire.begin(RTC_SDA, RTC_SCL);
  lcd->backlight();
  lcd->noCursor();
  lcd->noBlink();

  lcdReady = true;
  Serial.printf("[LCD] Ditemukan di 0x%02X\n", addr);

  lcdWriteRow(0, "       SIHAMA       ");
  lcdWriteRow(1, "  LCD 20x4 siap");
  lcdWriteRow(2, "  Menampilkan status");
  lcdWriteRow(3, "  Kendali dari web");
  delay(1500);
  // Layar uji bukan isi sebenarnya: kosongkan cache agar render pertama
  // menulis keempat baris.
  memset(lcdCache, 0, sizeof(lcdCache));
}

// Menit berikutnya pengusir akan berbunyi, memakai aturan yang sama dengan
// checkAutomaticSchedule(). Tidak mengubah fungsi aslinya.
int nextBirdDayMinute(int fromDayMinute) {
  for (int offset = 1; offset <= 1440; offset++) {
    int dm = (fromDayMinute + offset) % 1440;
    int hour = dm / 60;
    if (!isDayHour(hour)) continue;
    int interval = birdIntervalMinutesForHour(hour);
    if (interval <= 0) continue;
    if ((dm - birdWindowStartMinute(hour)) % interval == 0) return dm;
  }
  return -1;
}

void renderLcd() {
  if (!lcdReady) return;

  char line[LCD_COLS + 1];
  char right[8];

  int hour = 0;
  int minute = 0;
  if (rtcAvailable) {
    DateTime now = rtc.now();
    hour = now.hour();
    minute = now.minute();
  }
  int dayMinute = hour * 60 + minute;
  bool isDay = rtcAvailable && isDayHour(hour);

  // Baris 1: nama alat, atau satu peringatan dengan prioritas paling fatal.
  if (!rtcAvailable) {
    lcdWriteRow(0, "Jadwal mati (RTC)");
  } else if (WiFi.status() != WL_CONNECTED) {
    lcdWriteRow(0, "WiFi putus, offline");
  } else if (millis() - lastGatewayRx > GATEWAY_TIMEOUT_MS) {
    lcdWriteRow(0, "Server tidak jawab");
  } else {
    lcdWriteRow(0, "       SIHAMA       ");
  }

  // Baris 2: mode dan jam.
  if (!rtcAvailable) {
    lcdCompose(line, "MODE ?", "--:--");
  } else {
    snprintf(right, sizeof(right), "%02d:%02d", hour, minute);
    lcdCompose(line, isDay ? "SIANG" : "MALAM", right);
  }
  lcdWriteRow(1, line);

  if (!rtcAvailable) {
    // Tanpa jam, jadwal otomatis memang tidak berjalan.
    lcdWriteRow(2, "Kendali manual");
    lcdWriteRow(3, "");
    return;
  }

  bool autoLampOn = !isDay;
  bool lampDeviates = (ledState != autoLampOn);

  if (ledOverrideActive && lampDeviates) {
    // Override didahulukan: ini satu-satunya keadaan yang menyimpang dari jadwal.
    long remain = (long)LED_OVERRIDE_DURATION - (long)(millis() - ledOverrideStart);
    if (remain < 0) remain = 0;
    long secs = (remain + 999) / 1000;
    lcdWriteRow(2, ledState ? "Lampu nyala  manual" : "Lampu mati   manual");
    if (isDay) {
      snprintf(line, sizeof(line), "Padam dalam %ld dtk", secs);
    } else {
      snprintf(line, sizeof(line), "Nyala dalam %ld dtk", secs);
    }
    lcdWriteRow(3, line);
    return;
  }

  if (birdRepellerActive) {
    lcdWriteRow(2, "Pengusir burung ON");
  } else if (isDay) {
    lcdWriteRow(2, "Pengusir burung siap");
  } else {
    lcdWriteRow(2, "Lampu wereng nyala");
  }

  if (isDay || birdRepellerActive) {
    int nextMin = nextBirdDayMinute(dayMinute);
    if (nextMin < 0) {
      lcdWriteRow(3, "");
    } else {
      snprintf(right, sizeof(right), "%02d:%02d", nextMin / 60, nextMin % 60);
      lcdCompose(line, "Bunyi jam", right);
      lcdWriteRow(3, line);
    }
  } else {
    snprintf(right, sizeof(right), "%02d:00", dayStartHour);
    lcdCompose(line, "Padam jam", right);
    lcdWriteRow(3, line);
  }
}

void lcdTick() {
  if (!lcdReady) return;
  if (millis() - lastLcdTick < LCD_TICK_MS) return;
  lastLcdTick = millis();
  renderLcd();
}

// =====================================================
// SETUP - LOGIKA PERANGKAT DIPERTAHANKAN
// =====================================================
void setup() {
  Serial.begin(SERIAL_BAUD);
  delay(1000);

  pinMode(RELAY_LED, OUTPUT);
  pinMode(RELAY_BUZZER, OUTPUT);
  pinMode(RELAY_MOTOR, OUTPUT);
  allOff();

  Wire.begin(RTC_SDA, RTC_SCL);
  if (!rtc.begin()) {
    rtcAvailable = false;
    Serial.println("[RTC] Warning: DS3231 tidak terdeteksi!");
  } else {
    rtcAvailable = true;
    Serial.println("[RTC] DS3231 Aktif.");
    // rtc.adjust(DateTime(2026, 9, 8, 18, 10, 10));
  }

  lcdBegin();

  // Pakai jadwal terakhir yang tersimpan supaya tetap benar walau offline.
  loadScheduleFromPrefs();

  Serial.println();
  Serial.print("[WIFI] Menghubungkan ke ");
  Serial.println(ssid);  WiFi.setHostname("agropuma1");
  WiFi.begin(ssid, password);

  int attempts = 0;
  while (WiFi.status() != WL_CONNECTED && attempts < 20) {
    delay(500);
    Serial.print(".");
    attempts++;
  }

  if (WiFi.status() == WL_CONNECTED) {
    Serial.println("\n[WIFI] Berhasil terhubung!");
    Serial.print("[IP DHCP OTOMATIS] http://");
    Serial.println(WiFi.localIP());

    if (!MDNS.begin("agropuma1")) {
      Serial.println("[mDNS] Gagal menginisialisasi mDNS!");
    } else {
      Serial.println("[mDNS] Aktif! Akses alat via: http://agropuma1.local");
    }

    // Sinkronkan jam paling awal supaya heartbeat pertama sudah membawa
    // waktu yang benar dan jadwal tidak memakai tanggal 2000.
    syncRtcFromServer();
    lastRtcSync = millis();
    fetchScheduleFromServer();
    lastScheduleFetch = millis();
    sendHeartbeatToCloud();
  } else {
    Serial.println("\n[WIFI] Gagal terhubung!");
    // Tanpa internet RTC tetap jalan dari baterai. Begitu WiFi tersambung,
    // jam langsung disinkronkan: cek lagi 1 menit kemudian, bukan 6 jam.
    lastRtcSync = millis() - (rtcSyncInterval - 60000UL);
  }

  server.on("/status", handleGetStatus);
  server.on("/command", handleCommand);
  server.begin();

  lastGatewayRx = millis();
  Serial.println("\n[DEVICE] READY - AGROPUMA1 (Cloud Heartbeat + Command Queue Active)");
}

// =====================================================
// MAIN LOOP - LOGIKA AKTUATOR & WAKTU DIPERTAHANKAN
// =====================================================
void loop() {
  server.handleClient();

  lcdTick();

  if (Serial.available()) {
    String cmd = Serial.readStringUntil('\n');
    processSerialCommand(cmd);
  }

  if (millis() - lastHeartbeat >= heartbeatInterval) {
    lastHeartbeat = millis();
    sendHeartbeatToCloud();
  }

  if (millis() - lastCommandPoll >= commandPollInterval) {
    lastCommandPoll = millis();
    pollCloudCommand();
  }

  // Resync jam RTC tiap 6 jam. Kalau WiFi sedang putus, coba lagi berikutnya.
  if (millis() - lastRtcSync >= rtcSyncInterval) {
    lastRtcSync = millis();
    if (!syncRtcFromServer()) {
      // Gagal (mis. WiFi/server belum siap): coba lagi 1 menit lagi.
      lastRtcSync = millis() - (rtcSyncInterval - 60000UL);
    }
  }

  // Ambil jadwal terbaru tiap 1 menit. Kalau gagal, coba lagi 20 detik lagi.
  if (millis() - lastScheduleFetch >= scheduleFetchInterval) {
    lastScheduleFetch = millis();
    if (!fetchScheduleFromServer()) {
      lastScheduleFetch = millis() - (scheduleFetchInterval - scheduleRetryInterval);
    }
  }

  if (birdRepellerActive && millis() - birdRepellerStart >= BIRD_REPELLER_DURATION) {
    stopBirdRepeller();
  }

  checkAutomaticSchedule();

  if (!gatewayTimeoutReported && millis() - lastGatewayRx >= GATEWAY_TIMEOUT_MS) {
    Serial.println("\n[WARNING] Tidak ada komunikasi dari GATEWAY / Portal > 60 detik.");
    gatewayTimeoutReported = true;
  }
}